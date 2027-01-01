import {inHands} from './action-bar.js'
import {validExpiry,splitExpiry,spoil} from './food/freshness.js'
import {phrase} from './message-format.js'
import {dist2,turn,clamp,hash} from './geo.js'
import {useDoor,openAmount,slideTime} from './interaction.js'
import {nearbyDoors,canReachPanel} from './pocket-doors.js'
import {connectFridge} from './household.js'
import {skies} from './climate.js'
import {heavyInfected} from './infected-identity.js'
import {visitorSite} from './night-population.js'
import {roadsideSites} from './road-population.js'
import {citySites} from './city-population.js'
import {sendLights,readLights} from './coop-lights.js'
import {autoWear,items,change} from './items.js'
import {infected,MAX_INFECTED,openReach,exposedSurvivor} from './horde.js'
import {observeCondition,populateAt,presentAt,restoreMetro,withInjury} from './population.js'
import {currentCall,hearCall} from './pursuit-cues.js'
import {outfits} from './professions.js'
import {validAttire} from './wardrobe/encounters.js'
import {confirmedPieces,maxSelection,receiveSet,requestedSet} from './wardrobe/dressing.js'
import {validFabrics,removeDyes} from './wardrobe/recovery.js'
import {dyeLots,splitDyes} from './wardrobe/fabric-stack.js'
import {RaidRelay,validRaidProjection} from './raid-relay.js'
import {privateSignals,hearVisitor} from './raid-signals.js'
import {observeThrows} from './raid-throws.js'
import {adoptRoomClock,guestRaids,remainingDates} from './coop-save.js'
import {hasRegrown,pickedClean} from './fieldwork.js'
import {reserveParcel} from './stock/parcels.js'

// Here "host" means the current simulation leader. Either seat can lead.
// Terrain and the actor catalogue already exist on both computers.
const period=.125,radius=96,visibility=56,maxActors=40,maxCommands=12,reportWindow=8
const number=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi
const integer=(n,lo,hi)=>Number.isSafeInteger(n)&&n>=lo&&n<=hi
const sequence=n=>integer(n,1,Number.MAX_SAFE_INTEGER)
// Atlas building IDs include a tilde between the block and its lot.
// Restrict keys to single-byte characters that need no JSON escaping so
// the worst-case channel sizes remain within the room frame budget.
const key=s=>typeof s==='string'&&/^[A-Za-z0-9_.,:+/#@|=() ~-]{1,96}$/.test(s)&&s!=='prototype'&&!Object.hasOwn(Object.prototype,s)
const list=(a,n)=>Array.isArray(a)&&a.length<=n
// Only a unique, multi-unit withdrawal can carry an exact Qty. This
// optional annotation never grants stock or changes an item or amount.
function exactRequests({commands,exact}){
  if(!list(commands,maxCommands)||!list(exact,maxCommands))return
  const tickets=new Set()
  for(const ticket of exact){
    if(!sequence(ticket)||tickets.has(ticket))return
    const rows=commands.filter(c=>list(c,5)&&(c[0]==='take'||c[0]==='outfit')&&c[4]===ticket)
    if(rows.length!==1||rows[0][0]!=='take'||!integer(rows[0][3],2,10000))return
    tickets.add(ticket)
  }
  return tickets
}
const quantize=n=>Math.round(n*100)
// The legacy ceiling exceeds an unarmoured actor's full health. A guard
// takes just one fifth of the hit, so carry up to one full heavy defeat.
const hitLimit=z=>heavyInfected(z.attire)?98*5:140
const groundDrop=(g,f)=>key(f.id)&&f.id.startsWith('drop/')&&
  (/^drop\/[0-9]+$/.test(f.id)||Object.hasOwn(g.killed,f.id.slice(5)))
// Keep story supplies and private lockers available to both survivors.
const shared=(g,f)=>!f.storage&&!f.companion&&!f.caravan&&!f.vehicle&&key(f.id)&&
  f.id!==g.mission?.cache&&f.id!=='signal/box'&&!f.id.startsWith('drop/')
const nearest=(p,a,b)=>dist2(p,a.p)-dist2(p,b.p)
const changes=()=>({stock:new Set(),doors:new Set()})
// Bind a take to the colours the guest saw. The leader derives the
// actual lots locally. A second reservation must not silently substitute
// a different dye, nor can a client supply a new colour in its request.
const fabricKey=(f,total,n)=>hash(JSON.stringify(dyeLots(splitDyes(f,total,n).taken,n)
  .map(({color,pattern,n})=>[color,pattern,n])))>>>0
function checkedBag(bag){
  if(!bag||Array.isArray(bag)||typeof bag!=='object')return
  const keys=Object.keys(bag)
  if(keys.length<=32&&keys.every(id=>Object.hasOwn(items,id)&&integer(bag[id],1,10000)))return {...bag}
}
function standing(g,peer){
  const result=nearbyDoors(g.space,peer,32).filter(f=>key(f.id)).sort((a,b)=>nearest(peer.p,a,b))
  return result.slice(0,20).map(f=>[f.id,g.space.open.has(f.id)])
}
function stock(g,peer,reserved){
  const result=[]
  let size=0
  const sources=g.space.nearby(peer.p,'containers',6,g.space.room(peer.p,peer.y)).filter(f=>shared(g,f))
  for(const f of g.drops)if(dist2(f.p,peer.p)<=36&&groundDrop(g,f))sources.push(f)
  for(const f of sources.sort((a,b)=>nearest(peer.p,a,b))){
    if(!Object.hasOwn(g.cache,f.id))continue
    g.checkStorage(f.id)
    const pending=reserved.get(f.id)
    const bag=checkedBag(pending?.bag??(hasRegrown(g,f)?g.peekLoot(f):g.cache[f.id]))
    if(!bag||groundDrop(g,f)&&!Object.keys(bag).length)continue
    const row=[f.id,bag]
    const fabrics=pending?pending.fabrics:g.storedFabrics[f.id]
    if(groundDrop(g,f)){
      row.push(quantize(f.p[0]),quantize(f.y),quantize(f.p[1]))
      if(fabrics)row.push(fabrics)
    }else if(fabrics)row.push(null,null,null,fabrics)
    size+=JSON.stringify(row).length
    if(size>2800||result.length>=16)break
    result.push(row)
  }
  return result
}
// Nearby players can be on independent floors. Only share the horde
// that the leader is actually simulating. Doors and supplies stay shared.
function sharedLayer(g,peer,other=!!g.space.metro(peer.p,peer.y)){
  const below=!!g.space.metro(g.p,g.y)
  return below===other?below:null
}
function actors(g,peer,metro,below,armourHP){
  const p=peer.p
  const visible=g.enemies.filter(z=>dist2(z.p,p)<=visibility**2&&key(z.id)&&(z.hp>0||g.time-z.deadTime<4))
  // Keep the normal nearest-first order when everything fits. If the
  // relay is full, favour this deck before the other levels.
  const tier=z=>!!z.metro!==below?2:below&&Math.abs(z.floorY-peer.y)>2.4?1:0
  const full=visible.length>maxActors
  return visible.sort((a,b)=>(full&&tier(a)-tier(b))||nearest(p,a,b)).slice(0,maxActors)
    .map((z,i)=>{
      if(z.metro)metro.push(i)
      if(heavyInfected(z.attire)&&z.hp>0&&!Number.isInteger(z.hp))armourHP.push([i,z.hp])
      return [z.id,z.outfit,quantize(z.p[0]),quantize(z.p[1]),z.floorY===undefined?null:quantize(z.floorY),
        quantize(turn(0,z.yaw)),Math.ceil(Math.max(z.hp,0)),quantize(z.speed),quantize(z.attack),quantize(z.fall),z.missing||0,
        ...(z.attire?[z.attire]:[])]
    })
}
function validActor(row){
  if(!Array.isArray(row)||row.length!==11&&!(row.length===12&&validAttire(row[11])))return false
  const [id,outfit,x,z,y,yaw,hp,speed,attack,fall,missing]=row
  return key(id)&&typeof outfit==='string'&&Object.hasOwn(outfits,outfit)&&integer(x,-5e9,5e9)&&integer(z,-5e9,5e9)&&
    (y===null||integer(y,-2e6,2e6))&&integer(yaw,-315,315)&&integer(hp,0,1000)&&integer(speed,0,5000)&&
    integer(attack,0,100)&&integer(fall,0,100)&&integer(missing,0,hp?15:31)
}

// A separated guest owns combat on the inactive layer. Accept a condition
// only for a resident or known spawn near that survivor's observed position.
// All identity, placement, occupation and belongings still come from the game.
function findSpawn(g,id){
  if(id.startsWith('night/'))return visitorSite(g,id)
  for(const d of g.space.sectors.values()){
    if(id.startsWith('street/'+d.key+'/'))return citySites(d).find(f=>f.id===id&&presentAt(g,f))
    if(id.startsWith('verge/'+d.key+'/'))return roadsideSites(d).find(f=>f.id===id&&presentAt(g,f))
    const slot=d.spawns.find(f=>f.id===id)||d.cluster?.spots.find(f=>f.id===id)
    if(slot)return slot
  }
}
// On pruning, a body becomes an ordinary pile with the same outfit and
// source ID. A survivor's own dropped items and party mirrors are separate.
const belongings=(f,id)=>f.id==='drop/'+id&&!!f.outfit
function applyCondition(g,split,id,hp,missing,metro,localKill){
  if(!split||split.metro!==metro||g.time>split.until||
    !number(hp,0,98)||!integer(missing,0,hp?15:31))return
  const resident=g.enemies.find(z=>z.id===id)
  const local=resident||findSpawn(g,id)
  if(!local||!!local.metro!==metro||dist2(local.p,split.p)>populateAt**2)return
  if(Object.hasOwn(g.killed,id)){
    // A leader may have defeated the same guard independently while
    // transport was blocked. A relayed death has no local payout.
    if(resident?.hp<=0&&!resident.dropped)return
    const own=localKill||g.drops.some(f=>belongings(f,id))
    return own&&!hp?'claimed':'applied'
  }
  const z=resident||withInjury(g,infected(id,local.p,g.seedInt))
  if(z.hp<=0)return
  // Absolute observations are idempotent. A delayed report can never
  // restore a limb, increase health or pay for the same defeat twice.
  const next=Math.min(z.hp,hp),lost=(z.missing||0)|missing
  if(next===z.hp&&lost===(z.missing||0))return 'applied'
  observeCondition(g,z,next,lost)
  // The leader knows the identity but even a retained actor may be
  // frozen at an earlier position or on a different deck. Only the
  // player who saw the death can establish a temporary clear area.
  if(!next&&resident){
    z.deadTime=g.time
    z.attack=z.speed=0
    z.fall=1
  }
  return 'applied'
}

// Older readers require exactly 11 or 12 fields per actor. Attach sorted
// row indexes to the same replacement without changing those rows.
function validActorMetro(indices,count){
  if(!list(indices,count))return false
  let previous=-1
  for(const i of indices){
    if(!integer(i,previous+1,count-1))return false
    previous=i
  }
  return true
}

// Keep the integer health column for older peers. Fractional wounds travel
// beside the sorted rows so promoting a guest cannot heal an armoured guard.
function validArmourHP(values,actors){
  if(!list(values,actors.length))return false
  let previous=-1
  for(const pair of values){
    if(!list(pair,2)||pair.length!==2)return false
    const [i,hp]=pair
    if(!integer(i,previous+1,actors.length-1)||!number(hp,0,98)||Number.isInteger(hp)||
      !heavyInfected(actors[i][11])||Math.ceil(hp)!==actors[i][6])return false
    previous=i
  }
  return true
}

export class CoopWorld{
  constructor(game,{host,send,refresh=()=>{}}){
    this.g=game
    this.host=host
    this.send=send
    this.refresh=refresh
    this.sent=this.ticket=0
    this.conditions=new Map()
    this.confirmations=new Map()
    this.localKills=new Map()
    this.raids=new RaidRelay(this)
    this.elapsed=0
    // Survive transport resets and replacement of the simulation leader.
    // Save reconciliation consumes these before applying an older checkpoint.
    game.coopDirty??=changes()
    game.coopLive??=changes()
    this.reset()
    game.coopWorld=this
    for(const note of game.finds||[])reserveParcel(game,note)
  }
  stale(){
    this.lastClock=undefined
    this.raids.release()
    this.release()
    const changed=this.clearDrops()
    this.waiting=true
    this.peer=null
    this.visitorPose=null
    this.signals=null
    this.throws=null;this.throwing=false;this.nextThrow=0
    this.litUntil=0
    this.lights=[]
    this.sentLights=null
    this.heardAt=-Infinity
    // A missing pose can be a slow tab. Keep replay guards and outstanding
    // receipts for the same seat, but never execute stale actions on return.
    for(const c of this.outbox||[])if(c[0]==='take'||c[0]==='outfit')this.pending.delete(c[4])
    for(const request of this.requests||[])request.cancelled=true
    this.outbox=[]
    this.separated=null
    this.reunion=null
    this.confirmations.clear()
    this.previous={}
    this.shared=new Set()
    this.pursued=new WeakSet()
    this.cooldown=this.full=this.lastBite=0
    this.bitten=null
    if(changed)this.refresh()
  }
  reset(){
    this.stale()
    this.raids.reset()
    this.waiting=false
    this.seen=this.lastTicket=0
    this.heardLine=null
    this.pending=new Map()
    this.requests=[]
  }
  dispose(){
    this.reset()
    if(this.g.coopWorld===this)delete this.g.coopWorld
  }
  get nearby(){return !!this.peer&&dist2(this.peer.p,this.g.p)<=radius**2}
  get visitor(){
    const p=this.peer
    return this.host&&this.nearby&&!p.dead&&!p.paused&&!p.car&&!p.passenger&&!p.helm&&!p.pilot?this.visitorPose:null
  }
  raidHit(a,power,source){return this.raids.hit(a,power,source)}
  raidSnapshot(){return guestRaids(this.raids.local,this.g.killed)}
  raidCondition(a,source){this.raids.condition(a,source)}
  raidShot(a,power){this.raids.raidShot(a,power)}
  raidNotice(notice){if(this.host)this.raids.notice=notice}
  projectedCar(v){return this.raids.projected(v)}
  getawayHit(v,power,source){return this.raids.driverHit(v,power,source)}
  carjack(v){return this.raids.requestCar(v)}
  update(dt,peer){
    if(!peer||this.g.ready===false){
      if(this.peer)this.stale()
      return
    }
    this.peer=peer
    // Render samples are replaced every frame. AI recognises one visitor
    // throughout an approach, including the step back after a warning.
    if(this.host){
      const pose=this.visitorPose??={}
      pose.p=peer.p;pose.y=peer.y
      pose.speed=peer.speed;pose.crouch=peer.crouch
      pose.torch=this.litUntil>this.elapsed
    }
    this.waiting=false
    if(!this.nearby){
      this.release()
      if(this.clearDrops())this.refresh()
    }
    if(this.following){
      if(this.followedMetro!==sharedLayer(this.g,peer))this.release()
      else this.interpolate(dt)
    }
    // Movement and world messages have independent send clocks. Keep a
    // valid split as soon as the leader observes it, even between sends.
    const g=this.g
    let layer=null
    if(this.host&&this.nearby&&g.mode==='survival'){
      const other=!!g.space.metro(peer.p,peer.y)
      layer=sharedLayer(g,peer,other)
      if(layer===null&&!peer.dead){
        const split=this.separated??={p:[0,0]}
        split.p[0]=peer.p[0];split.p[1]=peer.p[1]
        split.metro=other
        split.until=g.time+reportWindow
      }
    }
    if(this.raids.local)this.raids.update(dt,this.nearby&&!g.dead&&!peer.dead&&sharedLayer(g,peer)===false)
    // Bound retries even when the simulation is paused.
    this.elapsed=Math.max(this.elapsed+dt,g.time)
    if(this.host){
      observeThrows(this,layer===false)
      if(layer!==false||peer.dead||g.dead)this.reunion=null
      else this.reunion??=this.elapsed+reportWindow
    }
    this.cooldown-=dt
    this.full-=dt
    if(this.cooldown>0)return
    this.cooldown=period
    sendLights(this)
    if(this.host)this.snapshot(layer)
    else{
      const signals=privateSignals(this)
      if(this.outbox.length||this.conditions.size||signals)this.intent(signals)
    }
  }
  intent(signals){
    const commands=this.outbox.slice(0,maxCommands),ordinary=commands.length
    const packet={kind:'intent',seq:this.sent+1,commands}
    // Keep the five-field command readable by older hosts. Tie Qty to
    // its ticket, not a queue position that can change across retries.
    for(const c of commands)if(c[0]==='take'&&c[3]>1&&this.pending.get(c[4])?.mode==='exact')
      (packet.exact??=[]).push(c[4])
    // An enqueued wound can beat the pose that proves the split. Retry
    // absolute conditions alone until the leader observes them. Tickets
    // travel beside the unchanged five-field commands for older readers.
    for(const [id,r] of this.conditions){
      if(r.origin&&!r.until){
        if(!this.nearby||this.peer.dead||dist2(this.g.p,r.origin)>126**2)continue
        r.until=this.elapsed+reportWindow
      }
      if(this.elapsed>=r.until){this.conditions.delete(id);continue}
      if(!this.nearby||this.elapsed<r.next||commands.length>=maxCommands)continue
      packet.reports??=Array(ordinary).fill(0)
      packet.reports.push(r.ticket)
      commands.push(r.row)
    }
    if(signals)packet.signals=signals.data
    if(!commands.length&&!signals||this.send(packet)===false)return
    signals?.commit()
    for(const [i,c] of commands.entries()){
      this.raids.sent(c)
      if(c[0]==='take'||c[0]==='outfit')this.pending.get(c[4]).sent=true
      if(i<ordinary)continue
      const r=this.conditions.get(c[1])
      if(r?.row!==c)continue
      r.next=this.elapsed+r.delay
      r.delay=Math.min(2,r.delay*2)
    }
    this.sent++
    this.outbox.splice(0,ordinary)
  }
  snapshot(layer){
    const g=this.g,peer=this.peer,nearby=this.nearby,full=this.full<=0
    const packet={kind:'snapshot',seq:this.sent+1},next={}
    const reserved=new Map()
    if(this.requests.length)packet.receipts=this.requests.map(request=>this.reserve(request,reserved))
    // Each channel is a complete replacement. Never advance a baseline
    // when the transport is congested. A full refresh heals late joins.
    const channel=(name,data,baseline=data)=>{
      next[name]=JSON.stringify(baseline)
      if(full||next[name]!==this.previous[name]||name==='stock'&&(packet.receipts||
        packet.confirmed?.some(([,status])=>status==='claimed')))packet[name]=data
    }
    const actorMetro=[],armourHP=[]
    if(this.confirmations.size)packet.confirmed=[...this.confirmations]
    const crowd=layer===null?null:actors(g,peer,actorMetro,layer,armourHP)
    const call=crowd&&currentCall(g,peer.p,this.lastCall)
    if(call)packet.call=call.row.slice()
    channel('actors',crowd,[layer,crowd,actorMetro,armourHP])
    channel('doors',nearby?standing(g,peer):[])
    channel('stock',nearby?stock(g,peer,reserved):[])
    if(full)packet.clock=[g.clock,g.climateControl?.sky||'',g.climateControl?.rate??1]
    // Bundle contact with the matching authoritative pose. A congested
    // link must not deliver an old blow long after the recovery window.
    if(this.bitten&&g.time<this.lastBite&&crowd?.some(row=>row[0]===this.bitten&&row[6]>0)){
      packet.bite=this.bitten
      packet.actors=crowd
    }
    if(packet.actors){
      packet.actorMetro=actorMetro
      // An empty list still tells the guest this leader accepts full hits.
      if(crowd.some(row=>heavyInfected(row[11])))packet.armourHP=armourHP
    }
    const raid=this.raids.prepare(packet,channel,layer===false&&!peer.dead&&!g.dead)
    if(Object.keys(packet).length===2||this.send(packet)===false)return
    this.sent++
    this.raids.commit(raid)
    this.confirmations.clear()
    if(call)this.lastCall=call
    this.previous=next
    this.shared=new Set(crowd?.map(row=>row[0]))
    this.requests=[]
    // The transport accepted the receipts. Until this point neither a
    // congested socket nor a peer leaving can subtract anything from play.
    for(const {f,bag,fabrics,dates} of reserved.values()){
      g.cache[f.id]=bag
      if(dates)g.storedExpiry[f.id]=dates
      if(fabrics)g.storedFabrics[f.id]=fabrics
      else delete g.storedFabrics[f.id]
      g.checkStorage(f.id)
      if(groundDrop(g,f)&&!Object.keys(bag).length)g.cleanDrop(f)
      else pickedClean(g,f)
    }
    if(reserved.size){this.refresh();g.onSave()}
    this.bitten=null
    if(full)this.full=1
  }
  receive(packet){
    if(packet?.kind!==(this.host?'intent':'snapshot')||!sequence(packet.seq)||packet.seq<=this.seen)return
    if(packet.lights!==undefined){
      if(this.waiting)return
      const lights=readLights(this.g,packet.lights)
      if(!lights)return
      this.seen=packet.seq
      this.lights=lights
      return
    }
    const exact=this.host&&packet.exact!==undefined?exactRequests(packet):null
    if(exact===undefined||!this.host&&!validRaidProjection(packet))return
    const live=!this.host&&this.g.mode==='survival'&&list(packet.actors,maxActors)&&packet.actors.every(validActor)
    if(!this.host&&packet.actorMetro!==undefined&&(!live||!validActorMetro(packet.actorMetro,packet.actors.length)))return
    if(!this.host&&packet.armourHP!==undefined&&(!live||!validArmourHP(packet.armourHP,packet.actors)))return
    this.seen=packet.seq
    if(this.host){
      if(!list(packet.commands,maxCommands))return
      if(packet.signals&&this.nearby){
        const layer=sharedLayer(this.g,this.peer)
        if(layer!==null)hearVisitor(this,packet.signals,layer)
      }
      const tickets=list(packet.reports,maxCommands)&&packet.reports.length===packet.commands.length?packet.reports:null
      for(const [i,c] of packet.commands.entries()){
        const ticket=tickets?.[i],result=this.command(c,ticket,exact)
        if(result&&sequence(ticket)&&this.confirmations.size<2*maxCommands)
          this.confirmations.set(ticket,result)
      }
      return
    }
    const g=this.g,clock=packet.clock
    if(this.peer&&list(clock,3)&&number(clock[0],0,1e9)&&(clock[1]===''||skies.includes(clock[1]))&&number(clock[2],0,60)){
      adoptRoomClock(g,clock[0],this.lastClock)
      this.lastClock=clock[0]
      if(g.mode==='explore')g.climateControl={sky:clock[1],rate:clock[2]}
    }
    let refresh=false,taken=false
    if(this.conditions.size&&list(packet.confirmed,2*maxCommands)){
      for(const receipt of packet.confirmed)if(this.confirm(receipt))refresh=taken=true
    }
    if(list(packet.receipts,24))for(const receipt of packet.receipts)if(this.accept(receipt)){
      refresh=true
      if(receipt[1])taken=true
    }
    if(this.nearby){
      if(list(packet.doors,20))this.applyDoors(packet.doors)
      if(list(packet.stock,16))refresh=this.applyStock(packet.stock)||refresh
      const layer=live?sharedLayer(g,this.peer):null
      if(layer!==null)this.follow(packet.actors,packet.actorMetro,layer,packet.armourHP)
      else if(live||packet.actors===null)this.release()
      this.raids.receive(packet,!this.peer.dead&&!g.dead&&sharedLayer(g,this.peer)===false)
      if(packet.call&&this.following)hearCall(g,packet.call)
      if(layer!==null&&key(packet.bite)&&exposedSurvivor(g)&&g.time>=this.lastBite){
        const t=this.targets.get(packet.bite),z=t?.actor
        // t.p is the contact sample. The animated mesh may still be
        // interpolating from the other side of a newly closed door.
        if(z?.hp>0&&dist2(t.p,g.p)<2.4**2&&g.space.get(t.p)&&openReach(g,z,t.p,z.floorY??g.space.height(t.p),g)){
          g.bite(z,t.p);this.lastBite=g.time+.4
        }
      }
    }
    if(refresh)this.refresh()
    if(taken)g.onSave()
  }
  door(id,open){
    if(this.host||!key(id))return
    if(!this.nearby)this.g.coopDirty.doors.add(id)
    else if(this.outbox.length<24)this.outbox.push(['door',id,open])
  }
  applyDoors(rows){
    const g=this.g,local=new Map(nearbyDoors(g.space,g,42).map(f=>[f.id,f]))
    for(const row of rows){
      if(!list(row,2)||!key(row[0])||typeof row[1]!=='boolean')continue
      const [id,open]=row,f=local.get(id)
      if(!f)continue
      g.coopLive.doors.add(id)
      g.coopDirty.doors.delete(id)
      if(g.space.open.has(id)===open)continue
      const from=openAmount(g,f)
      if(open)g.space.open.add(id)
      else g.space.open.delete(id)
      const length=f.roller?1.186:f.pocket?slideTime:.32
      g.doorTimers[id]={from,to:+open,until:g.time+length,length}
      g.navVersion++
      if(dist2(f.p,g.p)<12**2)g.sound(open?'door':'doorShut',f.p,1,f.y)
    }
  }
  command(c,ticket,exact){
    if(!list(c,5)||!key(c[1]))return
    const g=this.g,p=this.peer,[kind,id,value]=c
    const tick=sequence(c[4])&&c[4]>this.lastTicket
    const dyed=kind==='take'&&list(value,2)&&integer(value[1],0,0xffffffff)
    const item=dyed?value[0]:value
    const take=kind==='take'&&typeof item==='string'&&Object.hasOwn(items,item)&&integer(c[3],1,10000)
    const outfit=kind==='outfit'&&integer(value,0,0xffffffff)&&integer(c[3],1,maxSelection)
    if(tick&&(take||outfit)){
      this.lastTicket=c[4]
      const wanted=take?{item,n:c[3],swatch:dyed?value[1]:undefined,exact:exact?.has(c[4])}:{set:{stamp:value,selection:c[3]}}
      if(this.requests.length<24)this.requests.push({id,...wanted,ticket:c[4],cancelled:!this.nearby||p.dead||!!p.car})
      return
    }
    if(!this.nearby||p.dead)return
    if(kind==='raid'||kind==='driver'||kind==='jack'){
      if(!g.dead&&sharedLayer(g,p)===false)this.raids.command(c)
    }else if(kind==='resident'&&(c.length===3||c.length===4)&&sequence(ticket)&&g.mode==='survival'){
      return this.raids.settle(id,value,reportWindow,c[3],ticket)
    }else if(kind==='condition'&&g.mode==='survival'){
      return applyCondition(g,this.separated,id,value,c[3],c[4],this.localKills.get(id)>this.elapsed)
    }else if(kind==='door'&&typeof value==='boolean'){
      const f=nearbyDoors(g.space,p,6).find(d=>d.id===id)
      if(f&&Math.abs(p.y-f.y)<2&&g.space.open.has(id)!==value&&
        (!f.pocket||canReachPanel(g.space,p,f,!value)))useDoor(g,f,null,p)
      // Echo even a denied or simultaneous action to correct prediction.
      delete this.previous.doors
    }else if(kind==='hit'&&this.shared.has(id)&&typeof c[3]==='boolean'){
      const z=g.enemies.find(z=>z.id===id)
      if(!z||z.hp<=0||!number(value,0,hitLimit(z))||dist2(z.p,p.p)>(c[3]?5:visibility)**2)return
      const y=z.floorY??g.space.height(z.p)
      if(g.space.cast(p.p,p.y+1,z.p,y+1,.025)<.98)return
      g.horde.hurt(z,value,1,{p:p.p,name:p.name},c[3])
    }
  }
  // Reserve from the host's actual source first. Guest inventory never
  // receives a requested quantity until the host has committed that take.
  requestLoot(f,id,n,mode='take'){
    if(this.settling||typeof f.id!=='string')return false
    const remote=this.drops?.get(f.id)?.source
    if(f.id.startsWith('drop/party/')&&(!remote||!this.nearby))return true
    if(this.host)return false
    if(!remote&&!shared(this.g,f))return false
    if(this.waiting){this.g.message('Waiting for a connection');return true}
    if(!this.nearby){
      // Legacy peer play allows independent foraging outside the shared
      // radius. Command stock on both levels always needs a host receipt.
      if(f.military==='command'||f.reserve==='military'&&f.metro&&f.id.includes('/maze/')){
        this.g.message('Move within '+radius+' m of the host to take command supplies.')
        return true
      }
      this.g.coopDirty.stock.add(f.id)
      return false
    }
    if(this.outbox.length>=24||this.pending.size>=24){this.g.message('Waiting for supplies');return true}
    const ticket=++this.ticket
    n=Math.min(10000,n)
    // Hold the source dye across a delayed receipt, even if a ground
    // pile or a staff drawer leaves streaming range.
    if(mode==='outfit'){
      const set=requestedSet(this.g.storedFabrics[f.id],id)
      this.pending.set(ticket,{f,set,n:1,mode})
      this.outbox.push(['outfit',remote||f.id,set.stamp,set.selection,ticket])
      this.g.message('Waiting for the outfit')
    }else{
      const fabric=this.g.storedFabrics[f.id]?.[id],total=this.g.cache[f.id]?.[id]
      const requested=fabric?Math.min(total,n):n
      this.pending.set(ticket,{f,id,n:requested,mode,fabric,total,previous:mode==='carry'?inHands(this.g):undefined})
      const item=fabric?[id,fabricKey(fabric,total,requested)]:id
      this.outbox.push(['take',remote||f.id,item,requested,ticket])
    }
    return true
  }
  reserve({id,item,n,ticket,cancelled,set,swatch,exact},reserved){
    const g=this.g,p=this.peer
    let amount=0,expiry=null
    if(!cancelled&&this.nearby&&!p.dead&&!p.car){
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
        if(f.fitting==='fridge')connectFridge(g,f)
        g.checkStorage(id)
        const pending=reserved.get(id),bag=pending?.bag??{...g.cache[id]}
        const dates=pending?pending.dates:g.storedExpiry[id]&&{...g.storedExpiry[id]}
        let fabrics=pending?pending.fabrics:g.storedFabrics[id]
        const ids=set&&confirmedPieces(bag,fabrics,set)
        if(ids){
          for(const key of ids){
            change(bag,key,-1)
            fabrics=removeDyes(fabrics,key,(bag[key]||0)+1,1)
          }
          reserved.set(id,{f,bag,fabrics,dates})
          amount=1
        // A concurrent pickup or expiry must not silently reduce a
        // confirmed Qty. Ordinary stack pickups still take what fits.
        }else if(!set&&(!exact||bag[item]>=n)&&(amount=Math.min(n,bag[item]||0))){
          const dye=fabrics?.[item]
          if(swatch!==undefined?(!dye||n!==amount||fabricKey(dye,bag[item],n)!==swatch):dye)
            return [ticket,0,null]
          if(dates?.[item]!=null){
            const portions=splitExpiry(dates[item],bag[item],amount)
            expiry=portions.taken
            if(portions.left!=null)dates[item]=portions.left
            else delete dates[item]
          }
          change(bag,item,-amount)
          fabrics=removeDyes(fabrics,item,(bag[item]||0)+amount,amount)
          reserved.set(id,{f,bag,fabrics,dates})
        }
      }
    }
    return [ticket,amount,expiry]
  }
  // Settle only what was sent. The visible shelf can have a different
  // number of units, especially after two requests in the same tick.
  receiveFood(f,id,amount,expiry,carry){
    const g=this.g,food={[id]:amount},dates={[id]:expiry}
    spoil(food,dates,id,g.clock)
    const bag=g.cache[f.id]??={}
    if(g.storedExpiry[f.id])delete g.storedExpiry[f.id][id]
    for(const [item,n] of Object.entries(food)){
      bag[item]=n
      if(dates[item]!=null)g.storeUntil(f.id,item,dates[item])
      const accepted=g.transfer(f,item,n)
      if(carry&&accepted&&item===id)g.holdItem(id,false)
      if(accepted>=n)continue
      const overflow=g.addDrop(g.p,'dropped',null,{[item]:n-accepted})
      const left=g.storedExpiry[f.id]?.[item]
      if(left!=null){
        g.storeUntil(overflow.id,item,left)
        delete g.storedExpiry[f.id][item]
      }
      delete bag[item]
      g.message('Backpack full · supplies left at your feet')
    }
    g.checkStorage(f.id)
  }
  accept(receipt){
    if(!list(receipt,3))return
    const [ticket,amount,expiry]=receipt,request=this.pending.get(ticket)
    if(!request?.sent||!integer(amount,0,request.n))return
    if(expiry!==null&&(!items[request.id]?.perish||!validExpiry(expiry,amount,t=>number(t,0,1e9))))return
    this.pending.delete(ticket)
    const {f,id,mode,fabric}=request,g=this.g
    if(!amount){
      g.message(mode==='exact'&&request.n>1?phrase('inventory.sharedRetry','{name} unavailable · check the quantity and retry',{name:items[id].name}):'Supplies unavailable')
      return true
    }
    const mirror=f.id.startsWith('drop/party/')
    const carry=mode==='carry'&&inHands(g)===request.previous
    if(!mirror)g.coopLive.stock.add(f.id)
    this.settling=true
    try{
      if(request.set){
        receiveSet(g,f,request.set)
        return true
      }
      if(expiry!==null){
        this.receiveFood(f,id,amount,expiry,carry)
        return true
      }
      const bag=g.cache[f.id]??={}
      bag[id]=fabric?.spares?request.total:Math.max(amount,bag[id]||0)
      if(fabric)(g.storedFabrics[f.id]??={})[id]=fabric
      if(g.storedExpiry[f.id])delete g.storedExpiry[f.id][id]
      // Earlier receipts may already have filled the slot. Only an explicit
      // Wear action can replace gear that is now in use.
      const equip=mode==='wear'||mode==='auto'&&autoWear(g,id,f)
      const accepted=equip?g.wearFrom(f,id):g.transfer(f,id,amount)
      if(carry&&accepted)g.holdItem(id,false)
      if(accepted<amount){
        // The player may have filled the remaining slots while waiting.
        change(bag,id,accepted-amount)
        const dye=g.storedFabrics[f.id]?.[id],total=(bag[id]||0)+amount-accepted
        if(dye){
          const remaining=removeDyes(g.storedFabrics[f.id],id,total,amount-accepted)
          if(remaining)g.storedFabrics[f.id]=remaining
          else delete g.storedFabrics[f.id]
        }
        const overflow=g.addDrop(g.p,'dropped',null,{[id]:amount-accepted})
        if(dye)g.storedFabrics[overflow.id]={[id]:splitDyes(dye,total,amount-accepted).taken}
        g.message('Backpack full · supplies left at your feet')
      }
    }finally{
      this.settling=false
      // An older host can still grant a partial receipt. Honour its
      // payment exactly once and explain the smaller delivery.
      if(mode==='exact'&&amount<request.n)g.message(phrase('inventory.sharedPartial','{name} · received {amount} of {requested}',
        {name:items[id].name,amount,requested:request.n}))
      if(mirror&&!this.drops?.has(f.id)){
        delete g.cache[f.id]
        delete g.storedExpiry[f.id]
        delete g.storedFabrics[f.id]
      }
    }
    return true
  }
  clearDrops(keep){
    if(!this.drops?.size)return false
    const g=this.g
    let changed=false
    for(const [id,{f}] of this.drops)if(!keep?.has(id)){
      g.drops=g.drops.filter(d=>d!==f)
      delete g.cache[id]
      delete g.storedExpiry[id]
      delete g.storedFabrics[id]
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
      if(!list(row,6)||!key(row[0]))continue
      const [source,raw,x,y,z,fabrics]=row,bag=checkedBag(raw)
      if(!bag||fabrics!==undefined&&!validFabrics(fabrics,bag))continue
      let id=source
      if(source.startsWith('drop/')){
        if(source.length===5||source.startsWith('drop/party/')||!Object.keys(bag).length||
          !integer(x,-5e9,5e9)||!integer(z,-5e9,5e9)||!integer(y,-2e6,2e6)||dist2(g.p,[x/100,z/100])>100)continue
        // A blocked confirmation can arrive after the leader's stock row.
        // Keep the local bag until settled, never display both inventories.
        if(source.startsWith('drop/raid/')&&g.drops.some(f=>f.kind==='raider'&&f.id===source))continue
        id='drop/party/'+source.slice(5)
        keep.add(id)
        this.drops??=new Map()
        if(!this.drops.has(id)||!g.drops.includes(this.drops.get(id).f)){
          const f={id,p:[x/100,z/100],y:y/100,kind:'dropped',name:'Shared supplies'}
          this.drops.set(id,{source,f})
          g.drops.push(f)
        }
      }else{
        if(!local.has(id)||fabrics&&(x!==null||y!==null||z!==null))continue
        g.coopLive.stock.add(id)
        g.coopDirty.stock.delete(id)
        if(Object.keys(bag).length)delete g.harvest.regrowth[id]
      }
      if(JSON.stringify(g.storedFabrics[id])!==JSON.stringify(fabrics)){
        if(fabrics)g.storedFabrics[id]={...fabrics}
        else delete g.storedFabrics[id]
        changed=true
      }
      if(JSON.stringify(g.cache[id])!==JSON.stringify(bag)){
        const dates=remainingDates(g.storedExpiry[id],g.cache[id],bag)
        if(dates)g.storedExpiry[id]=dates
        else delete g.storedExpiry[id]
        g.cache[id]=bag
        changed=true
      }
    }
    return this.clearDrops(keep)||changed
  }
  bite(id){
    if(this.shared.has(id)&&this.g.time>=this.lastBite){
      this.bitten=id
      this.lastBite=this.g.time+.421
    }
  }
  confirm(receipt){
    if(!list(receipt,2)||!sequence(receipt[0])||receipt[1]!=='applied'&&receipt[1]!=='claimed')return
    for(const [id,r] of this.conditions)if(r.ticket===receipt[0]){
      if(!r.next||r.until<=this.elapsed)return
      this.conditions.delete(id)
      if(r.origin&&!r.row[2]&&receipt[1]==='applied')this.raids.retain(id)
      if(receipt[1]!=='claimed'||r.row[2]>0)return
      // Both seats felled their copy before they could communicate.
      // Keep the leader's drop. Never take anything out of a backpack.
      const g=this.g
      if(!Object.hasOwn(g.killed,id))return
      const i=g.drops.findIndex(f=>r.origin?f.kind==='raider'&&f.id==='drop/'+id:belongings(f,id))
      if(i>=0){
        const [f]=g.drops.splice(i,1)
        delete g.cache[f.id]
        delete g.storedExpiry[f.id]
        delete g.storedFabrics[f.id]
      }
      if(r.counter&&g.stats[r.counter]>0)g.stats[r.counter]--
      if(r.cleared&&g.stats.holdouts>0)g.stats.holdouts--
      return true
    }
  }
  reportCondition(z,helper){
    const g=this.g
    if(this.following||!this.nearby||g.mode!=='survival'||!key(z.id))return false
    if(this.host){
      // A corpse and its drop may both be gone before the delayed hit.
      // Keep the leader's own defeats only for the reconciliation window.
      if(z.hp<=0&&this.separated?.metro===!!z.metro&&g.time<=this.separated.until){
        for(const [id,until] of this.localKills){
          if(until>this.elapsed)break
          this.localKills.delete(id)
        }
        this.localKills.set(z.id,this.elapsed+reportWindow)
        // Materialize this reward before acknowledging any other copy.
        return true
      }
      return false
    }
    if(sharedLayer(g,this.peer)!==null||!!z.metro!==!!g.space.metro(g.p,g.y))return false
    // Coalesce a burst into one result. A new hit gets a new ticket so
    // an earlier confirmation cannot retire a more recent wound.
    const row=['condition',z.id,Math.max(0,z.hp),z.missing||0,!!z.metro]
    this.conditions.set(z.id,{row,ticket:++this.ticket,until:this.elapsed+reportWindow,
      next:0,delay:period*2,counter:helper?.raider?null:helper?'assists':'kills'})
    return true
  }
  hit(z,power,melee){
    if(!this.following)return false
    if(this.outbox.length<24)this.outbox.push(['hit',z.id,clamp(power,0,this.armourHits?hitLimit(z):140),!!melee])
    return true
  }
  follow(rows,actorMetro,layer,armourHP){
    const g=this.g,next=new Map()
    if(this.following&&this.followedMetro!==layer)this.release()
    if(!this.following){
      this.dormant=g.enemies
      this.followedMetro=layer
      this.following=true
    }
    this.armourHits=armourHP!==undefined
    let mark=0,wound=0
    for(const [i,row] of rows.entries()){
      const below=actorMetro?.[mark]===i
      if(below)mark++
      const [id,outfit,x,z,y,yaw,rounded,speed,attack,fall,missing,attire]=row
      const hp=armourHP?.[wound]?.[0]===i?armourHP[wound++][1]:rounded
      const p=[x/100,z/100]
      if(dist2(p,g.p)>(visibility+20)**2||next.has(id)||hp>0&&Object.hasOwn(g.killed,id))continue
      const a=this.targets?.get(id)?.actor||infected(id,p,g.seedInt,false,outfit)
      a.attire=attire
      if(actorMetro)a.metro=below||undefined
      if(!hp&&a.hp>0)a.deadTime=g.time
      if(dist2(a.p,p)>4**2)a.p=p
      const local=this.conditions.get(id)?.row
      if(local&&hp>0)observeCondition(g,a,Math.min(hp,local[2]),missing|local[3])
      else observeCondition(g,a,hp,missing)
      a.floorY=y===null?undefined:y/100;a.speed=speed/100;a.attack=attack/100;a.fall=fall/100
      if(!actorMetro)restoreMetro(g,a,p)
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
      if(a.hp<=0||!!a.metro!==this.followedMetro)continue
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
    // Take over at the last confirmed position, even if a handoff arrived
    // between the network update and its last interpolation frame.
    this.interpolate(period)
    g.enemies=g.enemies.filter(z=>z.hp<=0||!Object.hasOwn(g.killed,z.id))
    // Only the followed layer was authoritative inside the relay radius.
    // Keep nearby guards on the other layer, with its own population cap.
    const remaining=[MAX_INFECTED,MAX_INFECTED]
    for(const z of g.enemies)remaining[z.metro?1:0]--
    for(const z of this.dormant){
      const layer=z.metro?1:0
      if(remaining[layer]<=0||this.targets.has(z.id)||Object.hasOwn(g.killed,z.id))continue
      const distance=dist2(g.p,z.p)
      if(distance>=populateAt**2||!!z.metro===this.followedMetro&&distance<=visibility**2)continue
      g.enemies.push(withInjury(g,z))
      remaining[layer]--
    }
    this.targets=this.dormant=null
    this.following=false
    g.horde.cooldown=0
  }
}
