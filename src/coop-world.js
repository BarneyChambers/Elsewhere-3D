import {dist2,turn,clamp} from './geo.js'
import {useDoor} from './interaction.js'
import {skies} from './climate.js'
import {items,change} from './items.js'
import {infected,MAX_INFECTED} from './horde.js'
import {outfits} from './professions.js'
import {hasRegrown,pickedClean} from './fieldwork.js'

// The host owns a small area around the guest while both are in streaming
// range. Terrain and the actor catalogue already exist on both computers.
const period=.125,radius=96,visibility=56,maxActors=40,maxCommands=12
const number=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
const sequence=n=>integer(n,1,Number.MAX_SAFE_INTEGER)
// Atlas building IDs include a tilde between the block and its lot.
// Restrict keys to single-byte characters that need no JSON escaping so
// the worst-case channel sizes remain within the room frame budget.
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.,:+/#@|=() ~-]{1,96}$/.test(s)&&s!=='prototype'&&!Object.hasOwn(Object.prototype,s)
const list=(a,n)=>Array.isArray(a)&&a.length<=n
const quantize=n=>Math.round(n*100)
const groundDrop=(g,f)=>key(f.id)&&f.id.startsWith('drop/')&&
  (/^drop\/[0-9]+$/.test(f.id)||Object.hasOwn(g.killed,f.id.slice(5)))
// Keep story supplies and private lockers available to both survivors.
const shared=(g,f)=>!f.storage&&!f.companion&&!f.caravan&&!f.vehicle&&key(f.id)&&
  f.id!==g.mission?.cache&&f.id!=='signal/box'&&!f.id.startsWith('drop/')
const nearest=(p,a,b)=>dist2(p,a.p)-dist2(p,b.p)
function checkedBag(bag){
  if(!bag||Array.isArray(bag)||typeof bag!=='object')return
  const keys=Object.keys(bag)
  if(keys.length<=32&&keys.every(id=>Object.hasOwn(items,id)&&integer(bag[id],1,10000)))return {...bag}
}
function standing(g,p){
  const result=g.space.nearby(p,'doors',32).filter(f=>key(f.id)).sort((a,b)=>nearest(p,a,b))
  return result.slice(0,20).map(f=>[f.id,g.space.open.has(f.id)])
}
function stock(g,peer){
  const result=[]
  let size=0
  const sources=g.space.nearby(peer.p,'containers',6,g.space.room(peer.p,peer.y)).filter(f=>shared(g,f))
  for(const f of g.drops)if(dist2(f.p,peer.p)<=36&&groundDrop(g,f))sources.push(f)
  for(const f of sources.sort((a,b)=>nearest(peer.p,a,b))){
    if(!Object.hasOwn(g.cache,f.id))continue
    g.checkStorage(f.id)
    const bag=checkedBag(hasRegrown(g,f)?g.peekLoot(f):g.cache[f.id])
    if(!bag)continue
    const row=[f.id,bag]
    if(groundDrop(g,f))row.push(quantize(f.p[0]),quantize(f.y),quantize(f.p[1]))
    size+=JSON.stringify(row).length
    if(size>2800||result.length>=16)break
    result.push(row)
  }
  return result
}
function actors(g,p){
  return g.enemies.filter(z=>dist2(z.p,p)<=visibility**2&&key(z.id)&&(z.hp>0||g.time-z.deadTime<4))
    .sort((a,b)=>nearest(p,a,b)).slice(0,maxActors)
    .map(z=>[z.id,z.outfit,quantize(z.p[0]),quantize(z.p[1]),z.floorY===undefined?null:quantize(z.floorY),
      quantize(turn(0,z.yaw)),Math.ceil(Math.max(z.hp,0)),quantize(z.speed),quantize(z.attack),quantize(z.fall),z.missing||0])
}
function validActor(row){
  if(!Array.isArray(row)||row.length!==11)return false
  const [id,outfit,x,z,y,yaw,hp,speed,attack,fall,missing]=row
  return key(id)&&typeof outfit==='string'&&Object.hasOwn(outfits,outfit)&&integer(x,-5e9,5e9)&&integer(z,-5e9,5e9)&&
    (y===null||integer(y,-2e6,2e6))&&integer(yaw,-315,315)&&integer(hp,0,1000)&&integer(speed,0,5000)&&
    integer(attack,0,100)&&integer(fall,0,100)&&integer(missing,0,31)
}

export class CoopWorld{
  constructor(game,{host,send,refresh=()=>{}}){
    this.g=game
    this.host=host
    this.send=send
    this.refresh=refresh
    this.sent=this.ticket=0
    this.reset()
    game.coopWorld=this
  }
  reset(){
    this.release()
    this.clearDrops()
    this.peer=null
    this.seen=this.lastTicket=0
    this.outbox=[]
    this.pending=new Map()
    this.receipts=[]
    this.previous={}
    this.shared=new Set()
    this.pursued=new WeakSet()
    this.cooldown=this.full=this.lastBite=0
    this.bitten=null
  }
  dispose(){
    this.reset()
    if(this.g.coopWorld===this)delete this.g.coopWorld
  }
  get nearby(){return !!this.peer&&dist2(this.peer.p,this.g.p)<=radius**2}
  get visitor(){
    const p=this.peer
    return this.host&&this.nearby&&!p.dead&&!p.paused&&!p.car?p:null
  }
  update(dt,peer){
    if(!peer||this.g.ready===false){
      if(this.peer)this.reset()
      return
    }
    this.peer=peer
    if(!this.nearby){this.release();this.clearDrops()}
    if(this.following)this.interpolate(dt)
    this.cooldown-=dt
    this.full-=dt
    if(this.cooldown>0)return
    this.cooldown=period
    if(this.host)this.snapshot()
    else if(this.outbox.length){
      const commands=this.outbox.slice(0,maxCommands)
      if(this.send({kind:'intent',seq:this.sent+1,commands})!==false){
        this.sent++
        this.outbox.splice(0,commands.length)
      }
    }
  }
  snapshot(){
    const g=this.g,peer=this.peer,nearby=this.nearby,full=this.full<=0
    const packet={kind:'snapshot',seq:this.sent+1},next={}
    // Each channel is a complete replacement. Never advance a baseline
    // when the transport is congested. A full refresh heals late joins.
    const channel=(name,data)=>{
      next[name]=JSON.stringify(data)
      if(full||next[name]!==this.previous[name])packet[name]=data
    }
    const crowd=nearby&&g.mode==='survival'?actors(g,peer.p):null
    channel('actors',crowd)
    channel('doors',nearby?standing(g,peer.p):[])
    channel('stock',nearby?stock(g,peer):[])
    if(full)packet.clock=[g.clock,g.climateControl?.sky||'',g.climateControl?.rate??1]
    if(this.receipts.length)packet.receipts=this.receipts.slice(0,24)
    if(this.bitten)packet.bite=this.bitten
    if(Object.keys(packet).length===2||this.send(packet)===false)return
    this.sent++
    this.previous=next
    this.shared=new Set(crowd?.map(row=>row[0]))
    this.receipts.splice(0,24)
    this.bitten=null
    if(full)this.full=1
  }
  receive(packet){
    if(!this.peer||packet?.kind!==(this.host?'intent':'snapshot')||!sequence(packet.seq)||packet.seq<=this.seen)return
    this.seen=packet.seq
    if(this.host){
      if(!list(packet.commands,maxCommands)||this.receipts.length>24)return
      for(const c of packet.commands)this.command(c)
      return
    }
    const g=this.g,clock=packet.clock
    if(list(clock,3)&&number(clock[0],0,1e9)&&(clock[1]===''||skies.includes(clock[1]))&&number(clock[2],0,60)){
      g.clock=clock[0]
      if(g.mode==='explore')g.climateControl={sky:clock[1],rate:clock[2]}
    }
    let refresh=false
    if(list(packet.receipts,24))for(const receipt of packet.receipts)if(this.accept(receipt))refresh=true
    if(this.nearby){
      if(list(packet.doors,20))this.applyDoors(packet.doors)
      if(list(packet.stock,16))refresh=this.applyStock(packet.stock)||refresh
      if(g.mode==='survival'&&list(packet.actors,maxActors)&&packet.actors.every(validActor))this.follow(packet.actors)
      if(packet.actors===null)this.release()
      if(key(packet.bite)&&this.following&&!g.dead&&!g.driving){
        const z=this.targets.get(packet.bite)?.actor
        if(z?.hp>0&&dist2(z.p,g.p)<2.4**2&&g.time>=this.lastBite){g.bite(z);this.lastBite=g.time+.4}
      }
    }
    if(refresh)this.refresh()
  }
  door(id,open){
    if(!this.host&&this.nearby&&key(id)&&this.outbox.length<24)this.outbox.push(['door',id,open])
  }
  applyDoors(rows){
    const g=this.g,local=new Map(g.space.nearby(g.p,'doors',42).map(f=>[f.id,f]))
    for(const row of rows){
      if(!list(row,2)||!key(row[0])||typeof row[1]!=='boolean')continue
      const [id,open]=row,f=local.get(id)
      if(!f||g.space.open.has(id)===open)continue
      if(open)g.space.open.add(id)
      else g.space.open.delete(id)
      const length=f.roller?1.186:.32
      g.doorTimers[id]={from:+!open,to:+open,until:g.time+length,length}
      g.navVersion++
      if(dist2(f.p,g.p)<12**2)g.sound(open?'door':'doorShut',f.p,1,f.y)
    }
  }
  command(c){
    if(!list(c,5)||!key(c[1]))return
    const g=this.g,p=this.peer,[kind,id,value]=c
    if(kind==='take'&&sequence(c[4])&&c[4]>this.lastTicket&&typeof value==='string'&&Object.hasOwn(items,value)&&integer(c[3],1,10000)){
      this.lastTicket=c[4]
      this.take(id,value,c[3],c[4])
      return
    }
    if(!this.nearby||p.dead)return
    if(kind==='door'&&typeof value==='boolean'){
      const f=g.space.nearby(p.p,'doors',6).find(d=>d.id===id)
      if(f&&Math.abs(p.y-f.y)<2&&g.space.open.has(id)!==value)useDoor(g,f)
      // Echo even a denied or simultaneous action to correct prediction.
      delete this.previous.doors
    }else if(kind==='hit'&&this.shared.has(id)&&number(value,0,140)&&typeof c[3]==='boolean'){
      const z=g.enemies.find(z=>z.id===id)
      if(!z||z.hp<=0||dist2(z.p,p.p)>(c[3]?5:visibility)**2)return
      const y=z.floorY??g.space.height(z.p)
      if(g.space.cast(p.p,p.y+1,z.p,y+1,.025)<.98)return
      g.horde.hurt(z,value,1,{p:p.p,name:p.name},c[3])
    }
  }
  // Reserve from the host's actual source first. Guest inventory never
  // receives a requested quantity until the host has committed that take.
  requestLoot(f,id,n,equip){
    if(this.host||this.settling||!this.nearby)return false
    const remote=this.drops?.get(f.id)?.source
    if(!remote&&!shared(this.g,f))return false
    if(this.outbox.length>=24||this.pending.size>=24){this.g.message('Waiting for the host');return true}
    const ticket=++this.ticket
    this.pending.set(ticket,{f,id,n,equip})
    this.outbox.push(['take',remote||f.id,id,n,ticket])
    return true
  }
  take(id,item,n,ticket){
    const g=this.g,p=this.peer
    let amount=0,expiry=null
    if(this.nearby&&!p.dead&&!p.car){
      const room=g.space.room(p.p,p.y)
      const ground=id.startsWith('drop/')
      const f=ground?g.drops.find(f=>f.id===id&&groundDrop(g,f)):
        g.space.nearby(p.p,'containers',4,room).find(f=>f.id===id&&shared(g,f))
      if(f&&dist2(p.p,f.p)<=4**2&&Math.abs(f.y-p.y)<2.5&&(!f.room||f.room===room?.id)&&
        g.space.cast(p.p,p.y+1.34,f.p,f.y+.28,.012,f.id)>.985){
        if(!Object.hasOwn(g.cache,id)||hasRegrown(g,f)){
          g.stockContainer(f)
          delete g.harvest.regrowth[id]
        }
        if(f.fitting==='fridge')g.fridges[id]??={checked:g.clock}
        g.checkStorage(id)
        amount=Math.min(n,g.cache[id][item]||0)
        if(amount){
          expiry=g.storedExpiry[id]?.[item]??null
          change(g.cache[id],item,-amount)
          if(ground&&!Object.keys(g.cache[id]).length)g.drops=g.drops.filter(d=>d!==f)
          else pickedClean(g,f)
          this.refresh()
        }
      }
    }
    this.receipts.push([ticket,amount,expiry])
  }
  accept(receipt){
    if(!list(receipt,3))return
    const [ticket,amount,expiry]=receipt,request=this.pending.get(ticket)
    if(!request||!integer(amount,0,request.n)||!(expiry===null||number(expiry,0,1e9)))return
    this.pending.delete(ticket)
    const {f,id,equip}=request,g=this.g
    if(!amount){g.message('Supplies unavailable');return true}
    const bag=g.cache[f.id]??={}
    bag[id]=Math.max(amount,bag[id]||0)
    if(expiry!==null)g.storeUntil(f.id,id,expiry)
    this.settling=true
    try{
      const accepted=equip?g.wearFrom(f,id):g.transfer(f,id,amount)
      if(accepted<amount){
        // The player may have filled the remaining slots while waiting.
        change(bag,id,accepted-amount)
        const overflow=g.addDrop(g.p,'dropped',null,{[id]:amount-accepted})
        if(expiry!==null)g.storeUntil(overflow.id,id,expiry)
        g.message('Backpack full · supplies left at your feet')
      }
    }finally{this.settling=false}
    return true
  }
  clearDrops(keep){
    if(!this.drops?.size)return false
    const g=this.g
    let changed=false
    for(const [id,{f}] of this.drops)if(!keep?.has(id)){
      g.drops=g.drops.filter(d=>d!==f)
      // A live loot panel can still reference this source for one refresh.
      g.cache[id]={}
      this.drops.delete(id)
      changed=true
    }
    return changed
  }
  applyStock(rows){
    const g=this.g,keep=new Set()
    const local=new Set(g.space.nearby(g.p,'containers',10,g.space.room(g.p,g.y)).filter(f=>shared(g,f)).map(f=>f.id))
    let changed=false
    for(const row of rows){
      if(!list(row,5)||!key(row[0]))continue
      const [source,raw,x,y,z]=row,bag=checkedBag(raw)
      if(!bag)continue
      let id=source
      if(source.startsWith('drop/')){
        if(!integer(x,-5e9,5e9)||!integer(z,-5e9,5e9)||!integer(y,-2e6,2e6)||dist2(g.p,[x/100,z/100])>100)continue
        id='drop/party/'+source.slice(5)
        keep.add(id)
        this.drops??=new Map()
        if(!this.drops.has(id)){
          const f={id,p:[x/100,z/100],y:y/100,kind:'dropped',name:'Shared supplies'}
          this.drops.set(id,{source,f})
          g.drops.push(f)
        }
      }else if(!local.has(id))continue
      if(JSON.stringify(g.cache[id])!==JSON.stringify(bag)){
        g.cache[id]=bag
        changed=true
      }
    }
    return this.clearDrops(keep)||changed
  }
  // A guest in view can draw pursuit. Reuse the horde's staggered vision
  // schedule instead of doing another visibility pass over every actor.
  sense(z,ground,distance){
    const p=this.peer,g=this.g
    if(this.shared.has(z.id)&&dist2(z.p,p.p)<Math.min(distance,p.crouch?7:17)**2&&Math.abs(ground-p.y)<1.08&&
      g.space.cast(z.p,ground+1,p.p,p.y+1,.065)>.99){
      this.pursued.add(z)
      z.sight=Math.min(z.sight,.16)
      z.alert=5
      z.memory=p.p.slice()
    }else this.pursued.delete(z)
  }
  bite(id){
    if(this.shared.has(id)&&this.g.time>=this.lastBite){
      this.bitten=id
      this.lastBite=this.g.time+.421
    }
  }
  hit(z,power,melee){
    if(!this.following)return false
    if(this.outbox.length<24)this.outbox.push(['hit',z.id,clamp(power,0,140),!!melee])
    return true
  }
  follow(rows){
    const g=this.g,next=new Map()
    if(!this.following){
      this.dormant=g.enemies
      this.following=true
    }
    for(const [id,outfit,x,z,y,yaw,hp,speed,attack,fall,missing] of rows){
      const p=[x/100,z/100]
      if(dist2(p,g.p)>(visibility+20)**2||next.has(id))continue
      const a=this.targets?.get(id)?.actor||infected(id,p,g.seedInt,false,outfit)
      if(!hp&&a.hp>0){a.deadTime=g.time;g.killed[id]=g.clock;a.dropped=true}
      if(dist2(a.p,p)>4**2)a.p=p
      a.hp=hp;a.floorY=y===null?undefined:y/100;a.speed=speed/100;a.attack=attack/100;a.fall=fall/100;a.missing=missing
      next.set(id,{actor:a,p,yaw:yaw/100})
    }
    this.targets=next
    this.blend=period
    g.enemies=Array.from(next.values(),v=>v.actor)
    this.interpolate(0)
  }
  interpolate(dt){
    const g=this.g,h=g.horde,alpha=this.blend>0?Math.min(1,dt/this.blend):1
    this.blend-=dt
    h.count=h.alerted=h.pressure=0
    h.nearest=Infinity;h.tangle=0
    for(const {actor:a,p,yaw} of this.targets.values()){
      a.p[0]+=(p[0]-a.p[0])*alpha
      a.p[1]+=(p[1]-a.p[1])*alpha
      a.yaw+=turn(a.yaw,yaw)*alpha
      a.phase=(a.phase+dt*Math.max(.5,a.speed*2.42/a.scale))%(Math.PI*2)
      if(a.hp<=0)continue
      h.count++
      const distance=Math.sqrt(dist2(g.p,a.p))
      if(distance<5)h.pressure++
      if(a.speed>1||a.attack>0)h.alerted++
      h.nearest=Math.min(h.nearest,distance)
    }
  }
  release(){
    if(!this.following)return
    const g=this.g
    for(const z of this.dormant){
      if(g.enemies.length>=MAX_INFECTED)break
      if(!this.targets.has(z.id)&&!Object.hasOwn(g.killed,z.id)&&dist2(g.p,z.p)>visibility**2&&dist2(g.p,z.p)<180**2)g.enemies.push(z)
    }
    this.targets=this.dormant=null
    this.following=false
    g.horde.cooldown=0
  }
}
