import {add,dist2,right} from './geo.js'
import {guns} from './field-kit.js'
import {handling,shotPower} from './fire-control.js'
import {blades,weaponMove} from './melee-kit.js'
import {ordnance} from './ordnance.js'
import {moves} from './combat.js'
import {strikeBonus} from './skills.js'
import {blastProfile} from './effects.js'
import {landing} from './raid-throws.js'
import {head,trunk,arms,legs,leftArm,leftLeg,limbs} from './injury.js'
import {raiderChest,raiderHeight} from './raider-injury.js'
import {throughCabin} from './raider-hit.js'
import {resetCar} from './car-impact.js'
import {canCarjack,driverExit,getawayDriver,hitGetaway,recoverGetaway} from './getaway.js'
import {roleName} from './raider-kit.js'
import {findPosts} from './raider-sites.js'
import {clearScar,mergeMask,rememberScar,validMissing} from './raid-state.js'
import {advanceRaids,raidId,raidNotice,raidRows,receiveRaids,receiveStreetCar,streetRow,validGetaway,validRaidChannel} from './raid-channel.js'

// The private two-seat relay has a 16 KiB envelope. Infected, doors and
// loot receipts keep their existing budgets. Trim the farthest guards first.
const encoder=new TextEncoder()
const bytes=v=>encoder.encode(JSON.stringify(v)).length
const power=n=>Number.isFinite(n)&&n>0&&n<=400
const ticket=n=>Number.isSafeInteger(n)&&n>0
const resident=id=>raidId(id)&&id.startsWith('raid/')
const validWound=(hp,mask)=>Number.isInteger(hp)&&hp>=0&&hp<=124&&validMissing(mask)&&(!hp||mask<15)
const validReceipt=row=>Array.isArray(row)&&row.length===3&&ticket(row[0])&&validWound(row[1],row[2])
const direct=Object.values(guns).filter(g=>g.family!=='launcher')
const strongest=Math.max(...direct.map(g=>g.power))
const heaviest=Math.max(...Object.values(blades).map(b=>weaponMove(b,'riposte').damage))
const launcher=id=>Object.hasOwn(guns,id)&&guns[id].family==='launcher'

// The private world shares a held prop and a pose, never an inventory,
// skill sheet or camera. Use catalogue limits for the older body-only
// receipt. Only a checked weapon and body region may sever a limb.
function detail(source){
  const part=source?.part
  if(!source?.weapon)return part==='head'||part===head?'head':'body'
  const row=[part==='head'?head:part==='body'||!part?trunk:part,source.weapon]
  if(source.blast)row.push([source.from?.[0],source.blastY,source.from?.[1]])
  return row
}

function contact(type,raw){
  if(raw==='head'||raw==='body')return {part:raw==='head'?head:trunk}
  if(!Array.isArray(raw)||raw.length!==(type==='blast'?3:2))return
  const [part,weapon,point]=raw
  if(typeof weapon!=='string'||!(part===head||part===trunk||limbs.includes(part)))return
  if(type==='blast'){
    if(part!==trunk||!Array.isArray(point)||point.length!==3||!point.every(Number.isFinite)||
      weapon!=='grenade'&&!Object.hasOwn(ordnance,weapon)&&!launcher(weapon))return
    return {part,weapon,from:[point[0],point[2]],blastY:point[1]}
  }
  if(type==='melee'){
    if(part===head||weapon!=='sword'&&!Object.hasOwn(blades,weapon))return
  }else if(type!=='shot'||!Object.hasOwn(guns,weapon)||launcher(weapon)&&weapon!=='fw188')return
  return {part,weapon}
}

// Re-test cover to the struck side and height, including a knee below a
// windowsill, a lowered head and a seated casualty. The leader owns the
// silhouette, current door state and true distance for damage falloff.
function mark(a,part,now){
  const chest=raiderChest(a,now)
  if(part===head)return {p:a.p,y:a.y+raiderHeight(a,now)}
  if(part&(arms|legs)){
    const low=part&legs,side=part&(leftArm|leftLeg)?-1:1
    return {p:add(a.p,right(a.yaw),side*(low?.132:.25)),y:a.y+(low?chest*.36:chest-.066)}
  }
  return {p:a.p,y:a.y+chest}
}

function blastPower(g,target,v,hit){
  const {weapon,from,blastY}=hit
  const {power,radius,kind}=blastProfile({source:weapon,fast:launcher(weapon)})
  const fire=kind==='fire'
  if(!power||fire&&v||hit.value>power)return
  const y=v?target.y-.18:target.y+Math.min(fire?.84:.91,raiderChest(target,g.time))
  const d=Math.sqrt(dist2(from,target.p)+(fire?0:(y-blastY)**2))
  if(d>=radius||fire&&Math.abs(y-blastY)>1.94||
    g.space.cast(from,blastY,target.p,y,.022,v?.id,false,!fire)<.999)return
  return fire?power:Math.min(hit.value,power*Math.pow(1-d/radius,.724))
}

function damage(g,p,a,v,hit){
  const {part,type,value,weapon}=hit
  const melee=type==='melee',vehicle=type==='vehicle',blast=type==='blast'
  if(vehicle!==!!p.car||a.missing&part||v&&part!==head&&part!==trunk)return
  const distance=Math.sqrt(dist2(a.p,p.p))
  if(distance>(melee?5:vehicle?7:v?110:72))return
  const origin=p.y+(vehicle?.77:p.crouch?.97:1.37)
  if(blast&&weapon){
    const evidence=landing(g,hit)
    if(evidence){
      if(evidence.hits.has(hit.id))return
      hit.from=evidence.e.p
      hit.blastY=evidence.e.y
      const amount=blastPower(g,a,v,hit)
      if(amount)evidence.hits.add(hit.id)
      return amount
    }
  }
  const to=v?a:mark(a,part,g.time),ignore=v?.id||p.car?.id
  if(g.space.cast(p.p,origin,to.p,to.y,melee?.069:.025,ignore,false,!melee&&!vehicle)<.997)return
  if(vehicle){
    if(part!==trunk||!Number.isFinite(p.speed))return
    // Allow one pose interval for the initial impact and deceleration.
    return Math.min(value,Math.max(0,Math.abs(p.speed)+3-1.2)*14)
  }
  if(blast){
    if(!weapon)return value<=256?value:undefined
    // Without a witnessed flight, require a direct view of both the
    // target and the bounded landing. Never infer a throw from damage.
    const amount=blastPower(g,a,v,hit)
    if(amount&&g.space.cast(p.p,origin,hit.from,hit.blastY,.019,ignore,false,true)>=.997)return amount
    return
  }
  if(melee){
    const style=blades[weapon]
    if(Math.abs(a.y-p.y)>.84||distance>(weapon==='sword'?2.6:style?1.85+style.reach:3.2))return
    const maximum=style?weaponMove(style,'riposte').damage:weapon==='sword'?moves.riposte.damage:heaviest
    if(value<=(maximum+strikeBonus(10))*1.17)return value
    return
  }
  if(v&&weapon&&!throughCabin(v,{p:p.p,y:origin},a))return
  if(!weapon){
    const id=p.kit?.[0]
    const cap=Object.hasOwn(guns,id)&&!launcher(id)?shotPower(id,distance,part,false):strongest*(part===head?1.48:1)
    return value<=cap?value:undefined
  }
  if(handling[weapon].range&&distance>handling[weapon].range+.4)return
  // A bolt keeps its launch damage and can land after switching weapons.
  if(weapon==='fw190')return value===guns[weapon].power?value:undefined
  if(value>shotPower(weapon,0,part,false)||value<shotPower(weapon,1000,part,false))return
  return Math.min(value,shotPower(weapon,distance,part,false))
}

// These channels are optional deltas. Validate them before accepting the
// snapshot sequence so a damaged update cannot consume a later correction.
export function validRaidProjection({raids,raidTime,chase,raidRetired,raidScars}){
  const time=Number.isFinite(raidTime)&&raidTime>=0&&raidTime<=1e9
  return (raids==null?raidTime==null||time:validRaidChannel(raids)&&time)&&
    (raidRetired===undefined||Array.isArray(raidRetired)&&raidRetired.length<=32&&raidRetired.every(resident))&&
    (raidScars===undefined||Array.isArray(raidScars)&&raidScars.length<=24&&raidScars.every(validReceipt))&&
    (chase==null||validGetaway(chase))
}

// After 32 seconds the body leaves the actor channel. A visitor can still
// have an earlier living copy. Share its terminal ID without a phantom body.
function retired(g,p){
  const ids=[]
  for(const site of g.raids.sites.values())if(dist2(site.p,p)<80**2){
    for(let i=0;i<4;i++){
      const id=site.id+'/'+i
      if(!g.raids.actors.has(id)&&Object.hasOwn(g.killed,id))ids.push(id)
      if(ids.length===32)return ids
    }
  }
  return ids
}

function carOf(g,peer){
  for(const v of g.traffic.cars.values())if(v.getaway&&v.driverHP>0&&dist2(peer.p,v.p)<110**2)return v
}

// Re-evaluate the same driver-side reach and wall checks as solo play,
// using the visitor's last accepted pose and the leader's collision grid.
function canClaim(g,peer,v){
  if(!peer||peer.car||peer.dead||peer.paused||peer.air||!v)return false
  return !!driverExit(g,v)&&canCarjack({space:g.space,traffic:g.traffic,p:peer.p,y:peer.y,
    room:g.space.room(peer.p,peer.y),canReachCar:g.canReachCar},v)
}

export class RaidRelay{
  constructor(world){
    this.world=world
    this.g=world.g
    this.hits=new Map()
    this.visible=new Map()
    this.strikes=new Map()
    this.defeats=[]
    this.claimed=new Set()
    this.reset()
  }
  reset(){
    this.lastAttack=0
    this.tickets=new Map()
    this.held=new Map()
    this.waiting=[]
  }
  trackTicket(n,row){
    if(!this.tickets.has(n)&&this.tickets.size>=256)this.tickets.delete(this.tickets.keys().next().value)
    this.tickets.set(n,row)
  }
  consumeAttack(n){
    if(!ticket(n)||n<=this.lastAttack||this.tickets.has(n))return false
    this.lastAttack=n
    this.trackTicket(n,{})
    return true
  }
  // Only static household members have the same identity in two independent
  // simulations. Two unrelated getaway cars can have the same street plate.
  retain(id){
    if(this.claimed.size>=256)this.claimed.delete(this.claimed.values().next().value)
    this.claimed.add(id)
  }
  condition(a,source){
    if(this.local||!resident(a.id))return
    const {g,world:w}=this
    if(w.host){
      if(!a.hp)this.retain(a.id)
      return
    }
    const group=g.raids.groups.get(a.group)
    const credit=!a.hp&&!source.infected&&!source.visitor
    const cleared=credit&&g.raids.sites.has(a.group)&&group?.members.every(m=>m.hp<=0)
    this.report(a.id,a.hp,a.p,a.missing,credit,cleared)
  }
  report(id,hp,p,missing=0,credit=false,cleared=false){
    const w=this.world,old=w.conditions.get(id)
    if(old){
      if(!old.row[2])return
      hp=Math.min(hp,old.row[2])
      if(hp)missing=mergeMask(old.row[3],missing)
      if(hp===old.row[2]&&missing===(old.row[3]||0))return
    }
    if(!old&&w.conditions.size>=256)for(const [key,r] of w.conditions)if(r.origin){
      w.conditions.delete(key)
      break
    }
    // The retry window starts at the next encounter. A long journey on
    // separate streets need not produce requests while out of range.
    const row=['resident',id,hp]
    if(missing)row.push(missing)
    w.conditions.set(id,{row,origin:p.slice(),ticket:++w.ticket,until:0,
      next:0,delay:.25,counter:credit?'raiders':null,cleared})
  }
  // A report changes wounds only. Derive the house and its occupants from
  // the leader's sectors, never from a position, loadout or bag on the wire.
  settle(id,hp,window,missing=0,n){
    const {g,world:w}=this
    if(!resident(id)||!ticket(n)||!validWound(hp,missing)||g.space.metro(w.peer.p,w.peer.y))return
    const previous=this.tickets.get(n)
    if(previous&&(previous.id!==id||previous.hp!==hp||previous.missing!==missing))return
    const first=this.visible.get(id)
    if(w.reunion!=null&&w.elapsed>w.reunion&&(first==null||w.elapsed-first>window))return
    const r=g.raids,a=r.actors.get(id),site=r.sites.get(id.slice(0,-2)),p=a?.post||site?.p
    if(!p||dist2(p,w.peer.p)>126**2)return
    const dead=Object.hasOwn(g.killed,id)
    if(!dead&&!a&&!r.shared.scars.has(id)&&(!site||Number(id.at(-1))>=findPosts(g.space,site).length))return
    this.trackTicket(n,{id,hp,missing})
    if(dead){
      const own=this.claimed.has(id)||g.drops.some(f=>f.kind==='raider'&&f.id==='drop/'+id)
      return own&&!hp?'claimed':'applied'
    }
    if(hp){
      if(a){
        a.hp=Math.min(a.hp,hp)
        a.missing=mergeMask(a.missing,missing)
      }else rememberScar(r.shared,id,Math.min(hp,id.endsWith('/0')?124:90),missing)
    }else{
      g.killed[id]=g.clock
      clearScar(r.shared,id)
      if(a){a.hp=a.speed=0;a.missing=missing|a.missing;a.state='dead';a.deathAt=g.time}
    }
    return 'applied'
  }
  release(){
    this.notice=this.glance=this.claim=this.request=this.sentCar=null
    this.hits.clear()
    this.visible.clear()
    this.retired=null
    this.strikes.clear()
    this.waiting.length=0
    this.held.clear()
    this.defeats.length=0
    if(!this.local)return
    const g=this.g,r=g.raids,traffic=g.traffic
    // Bring the local group back without a second loot roll.
    for(const a of this.local.actors.values()){
      if(Object.hasOwn(g.killed,a.id)&&a.hp>0)a.hp=0
      if(a.hp<=0){
        const body=this.bodies.get(a.id)
        a.missing|=body?.missing||0
        a.state='dead'
        a.deathAt??=Math.min(body?.at??g.time,g.time)
      }
    }
    for(const id of this.local.scars.keys())if(Object.hasOwn(g.killed,id))clearScar(this.local,id)
    r.shared=this.local
    r.remote=false
    r.notice=r.glance=null
    this.local=null
    this.bodies=null
    g.trafficReplica=false
    const changed=traffic.cars.size||this.cars.size
    traffic.cars=this.cars
    this.cars=null
    if(changed)g.reindex(false)
  }
  update(dt,joined){
    if(!joined){this.release();return}
    if(this.local){
      advanceRaids(this.g,performance.now())
      this.g.traffic.advanceReplica(dt)
    }
  }
  raidShot(a,amount){
    if(this.world.host&&this.visible.has(a.id)&&power(amount)&&amount<=22)
      this.hits.set(a.id,{time:this.g.time,amount})
  }
  // The house can be outside the actor budget on either seat. Send back a
  // worse wound on the same receipt, without sending an arbitrary actor id.
  corrections(packet){
    const g=this.g,{actors,scars,lost}=g.raids.shared
    for(const [n] of packet.confirmed||[]){
      const sent=this.tickets.get(n)
      if(!sent?.hp)continue
      const {id}=sent,a=actors.get(id)
      const hp=Object.hasOwn(g.killed,id)?0:a?.hp??scars.get(id)
      const mask=a?.missing??lost?.get(id)??0
      if(validWound(hp,mask)&&(hp!==sent.hp||mask!==sent.missing))
        (packet.raidScars??=[]).push([n,hp,mask])
    }
  }
  remember(id,hp,missing){
    const {g,local}=this,own=local.actors.get(id)
    hp=Math.min(hp,own?.hp??local.scars.get(id)??hp)
    // In the one incompatible combination (all four limbs gone on two
    // living copies), the leader's established pose wins on both seats.
    missing=mergeMask(missing,own?.missing??local.lost?.get(id))
    if(own){
      own.hp=hp
      own.missing=missing
    }else if((missing||hp<(id.endsWith('/0')?124:90))&&
      (local.scars.has(id)||g.raids.sites.has(id.slice(0,-2)))){
      if(mergeMask(local.lost?.get(id),missing)!==missing)clearScar(local,id)
      rememberScar(local,id,hp,missing)
    }
    return missing
  }
  corrected(packet){
    if(!Array.isArray(packet.confirmed)||packet.confirmed.length>24)return
    const {g,world:w}=this
    for(const row of packet.confirmed){
      if(!Array.isArray(row)||row.length!==2||row[1]!=='applied'&&row[1]!=='claimed')continue
      const [n,status]=row
      const sent=this.tickets.get(n)
      if(!sent)continue
      // A normal acknowledgement without an offscreen delta consumes
      // this ticket too. A replay cannot attach a different wound later.
      this.tickets.delete(n)
      if(status!=='applied'||sent.until<=w.elapsed||w.conditions.has(sent.id))continue
      const correction=packet.raidScars?.find(c=>c[0]===n)
      if(!correction)continue
      const [,hp,missing]=correction
      if(!hp){
        g.killed[sent.id]??=g.clock
        if(this.local.actors.has(sent.id)&&!this.bodies.has(sent.id))this.bodies.set(sent.id,{missing})
      }else if(!Object.hasOwn(g.killed,sent.id))this.remember(sent.id,hp,missing)
    }
  }
  // Build the optional channels without committing a transfer. A rejected
  // send must leave the driver and car exactly where they are.
  prepare(packet,channel,joined){
    const {g,world:w}=this
    if(!g.raids||g.mode!=='survival')return
    if(!joined){
      this.release()
      channel('raids',null)
      channel('chase',null)
      return
    }
    this.corrections(packet)
    this.resolveHeld()
    const p=w.peer,car=carOf(g,p)
    const transfer=this.claim&&this.claim.car===car&&this.claim.until>=w.elapsed&&canClaim(g,p,car)
    if(this.claim)packet.carjack=[this.claim.ticket,transfer?streetRow(car):null]
    if(this.defeats.length)packet.raidDefeats=this.defeats.slice()
    channel('chase',car&&!transfer?streetRow(car):null)
    const fallen=retired(g,p.p)
    channel('raidRetired',fallen)
    const rows=raidRows(g,p.p,72,32),notice=raidNotice(g,this.notice,this.glance)
    if(rows.length){
      const left=16000-bytes({type:'world',data:packet})-bytes(notice)
      let used=0
      rows.sort((a,b)=>(a[1]-p.p[0])**2+(a[2]-p.p[1])**2-(b[1]-p.p[0])**2-(b[2]-p.p[1])**2)
      for(const [i,row] of rows.entries()){
        used+=JSON.stringify(row).length+1
        if(used>left){rows.length=i;break}
      }
    }
    const blows=[]
    for(const [id] of rows){
      const hit=this.hits.get(id)
      if(hit&&g.time-hit.time<.4&&blows.length<6)blows.push([id,hit.amount])
    }
    const actors=[rows,notice]
    channel('raids',actors)
    if(blows.length){packet.raidHits=blows;packet.raids=actors}
    if(packet.raids||packet.chase)packet.raidTime=g.time
    return {rows,car,transfer,fallen}
  }
  commit(sent){
    if(!sent)return
    const now=this.world.elapsed,seen=new Map()
    for(const [id] of sent.rows)seen.set(id,this.visible.get(id)??now)
    for(const id of sent.fallen)seen.set(id,this.visible.get(id)??now)
    this.visible=seen
    this.sentCar=sent.transfer?null:sent.car
    this.hits.clear()
    this.defeats.length=0
    this.claim=null
    if(!sent.transfer)return
    // Private fleets belong to a seat. Leave the driver and belongings
    // with the leader and the newly parked car with the approved visitor.
    const g=this.g,v=sent.car
    if(!recoverGetaway(g,v,'carjack',true))return
    delete g.vehicles[v.id]
    g.reindex(false)
    g.onSave()
  }
  command(c){
    const [kind,id,value,attack,receipt]=c
    const {g,world:w}=this,p=w.peer
    if(g.mode!=='survival'||!p||p.dead||p.paused||!w.nearby||!g.raids)return
    if(kind==='jack'){
      if(c.length!==3||this.claim||this.sentCar?.id!==id||!this.consumeAttack(value))return
      this.claim={car:this.sentCar,ticket:value,until:w.elapsed+1}
      return
    }
    const driver=kind==='driver'
    if(!power(value))return
    if(driver){
      if(c.length<4||!this.sentCar||this.sentCar.id!==id)return
    }else if(kind!=='raid'||!this.visible.has(id)||!Array.isArray(receipt)||receipt.length!==2||
      !['shot','melee','vehicle','blast'].includes(attack))return
    const n=driver?attack:receipt[0]
    const type=driver?Array.isArray(receipt)&&receipt.length===3?'blast':'shot':attack
    const region=contact(type,driver?c.length===4?'body':receipt:receipt[1])
    if(!region||!this.consumeAttack(n))return
    const hit={...region,type,n,id,value,driver,until:w.elapsed+.38}
    const tool=hit.weapon
    if(tool&&tool!=='fw190'&&type!=='blast'&&tool!==p.kit?.[0]&&!(this.held.get(tool)>=w.elapsed)){
      if(this.waiting.length<24)this.waiting.push(hit)
      return
    }
    this.resolve(hit)
  }
  // Pose and world updates run on independent clocks. A shot can reach
  // us just before the draw or just after its replacement. A stale seat
  // loses the held history and queued hits, but keeps the replay guard.
  resolveHeld(){
    const w=this.world,held=w.peer.kit?.[0]
    if(held)this.held.set(held,w.elapsed+.38)
    for(const [id,until] of this.held)if(until<w.elapsed)this.held.delete(id)
    if(!this.waiting.length)return
    this.waiting=this.waiting.filter(hit=>{
      if(hit.until<w.elapsed||w.peer.paused)return false
      if(hit.weapon!==held)return true
      this.resolve(hit)
      return false
    })
  }
  resolve(hit){
    const {g,world:w}=this,p=w.peer,{id,n,driver,part,weapon,type}=hit
    const v=driver?this.sentCar:null
    if(driver&&(!v||v.id!==id||g.traffic.cars.get(id)!==v))return
    const a=v?getawayDriver(v):g.raids.actors.get(id)
    if(!a||!v&&(!this.visible.has(id)||a.hp<=0))return
    const amount=damage(g,p,a,v,hit)
    if(!power(amount))return
    if(v){
      if(hitGetaway(g,v,amount,true)&&Object.hasOwn(g.killed,'driver/'+id)&&this.defeats.length<24)
        this.defeats.push([n,false])
      return
    }
    const source={from:hit.from||p.p,part,weapon,blastY:hit.blastY,
      melee:type==='melee',vehicle:type==='vehicle',blast:type==='blast'&&!!weapon,visitor:true,
      stun:weapon==='fw189'?2.26:type==='vehicle'?.82:undefined}
    if(g.raids.hurt(a,amount,source)&&a.hp<=0&&this.defeats.length<24){
      const site=g.raids.sites.has(a.group)&&g.raids.groups.get(a.group)?.members.every(m=>m.hp<=0)
      this.defeats.push([n,!!site])
    }
  }
  track(id,role,melee){
    const w=this.world,n=++w.ticket
    if(this.strikes.size>=48)this.strikes.delete(this.strikes.keys().next().value)
    this.strikes.set(n,{id,role,melee,until:w.elapsed+5})
    return n
  }
  sent(c){
    if(c[0]==='resident'){
      const r=this.world.conditions.get(c[1])
      if(r?.row===c)this.trackTicket(r.ticket,{id:c[1],until:r.until})
    }
    if(c[0]==='jack'&&this.request?.ticket===c[2])this.request.sent=true
    const r=this.strikes.get(c[0]==='driver'?c[3]:c[0]==='raid'?c[4][0]:0)
    if(r)r.sent=true
  }
  // Only a live acknowledgement of our own attack can award credit.
  // The leader retains the one bag and settles withdrawals via stock.
  confirm(rows){
    if(!Array.isArray(rows)||rows.length>24)return
    const g=this.g
    let changed=false
    for(const row of rows){
      if(!Array.isArray(row)||row.length!==2||typeof row[1]!=='boolean')continue
      const hit=this.strikes.get(row[0])
      if(!hit?.sent||hit.until<this.world.elapsed||g.raids.actors.get(hit.id)?.hp>0)continue
      for(const [n,other] of this.strikes)if(other.id===hit.id)this.strikes.delete(n)
      const key=hit.role==='driver'?'drivers':'raiders'
      g.killed[hit.id]??=g.clock
      g.stats[key]=(g.stats[key]||0)+1
      if(hit.melee)g.train('fight',1.7)
      if(row[1]&&key==='raiders')g.stats.holdouts=(g.stats.holdouts||0)+1
      g.message(roleName(hit.role)+' down',1.8)
      changed=true
    }
    if(changed)g.onSave()
  }
  hit(a,value,source={}){
    if(!this.local||source.infected)return false
    const w=this.world
    if(this.g.raids.actors.get(a.id)===a&&w.outbox.length<24&&Number.isFinite(value)&&value>0){
      const type=source.melee?'melee':source.blast?'blast':source.vehicle?'vehicle':'shot'
      const n=this.track(a.id,a.role,!!source.melee)
      w.outbox.push(['raid',a.id,Math.min(value,400),type,[n,detail(source)]])
    }
    return true
  }
  projected(v){
    return !!this.local&&v?.getaway&&this.g.traffic.cars.get(v.id)===v
  }
  driverHit(v,value,source){
    if(!this.projected(v))return false
    if(this.world.outbox.length<24&&Number.isFinite(value)&&value>0){
      const row=['driver',v.id,Math.min(value,400),this.track('driver/'+v.id,'driver',false)]
      if(source)row.push(detail(source))
      this.world.outbox.push(row)
    }
    return true
  }
  requestCar(v){
    if(!this.projected(v))return false
    const w=this.world
    if(w.outbox.length<24&&(!this.request||this.request.until<w.elapsed)){
      this.request={v,ticket:++w.ticket,until:w.elapsed+2}
      w.outbox.push(['jack',v.id,this.request.ticket])
    }
    return true
  }
  acceptCar(receipt){
    if(!this.request?.sent||!Array.isArray(receipt)||receipt.length!==2||receipt[0]!==this.request.ticket)return
    const {v}=this.request,g=this.g,row=receipt[1]
    this.request=null
    if(!validGetaway(row)||!this.projected(v)||row[0]!==v.id||row[7]!==v.model||row[8]!==v.variant||
      dist2(v.p,[row[1],row[2]])>6**2||Object.hasOwn(g.vehicles,v.id))return
    receiveStreetCar(g,row)
    const board=canCarjack(g,v)
    if(!g.traffic.recover(g,v,'carjack'))return
    this.cars.delete(v.id)
    resetCar(v)
    v.parked=true;v.signal=0
    g.stats.carjacks=(g.stats.carjacks||0)+1
    g.reindex(false)
    if(board)g.drive(v)
    g.onSave()
  }
  receive(packet,joined){
    const g=this.g,r=g.raids,roads=g.traffic
    if(!r||g.mode!=='survival'||!joined||packet.raids===null){this.release();return}
    if(packet.raids!==undefined){
      if(!this.local){
        this.local=r.shared
        this.bodies=new Map()
        r.remote=true
        r.shared={actors:new Map(),groups:new Map(),scars:new Map()}
        this.cars=roads.cars
        roads.cars=new Map()
        g.trafficReplica=true
        if(this.cars.size)g.reindex(false)
      }
      // The party may reunite far from the house. Reconcile each resident
      // when first in range, not on every pose or periodic refresh.
      const visible=new Map()
      for(const row of packet.raids[0])if(resident(row[0])){
        const [id,x,z,,,,hp]=row,mask=row[14]||0
        visible.set(id,this.world.elapsed)
        if(this.visible.has(id))continue
        const actor=this.local.actors.get(id)
        const own=Object.hasOwn(g.killed,id)?0:actor?.hp??this.local.scars.get(id)
        const lost=actor?.missing??this.local.lost?.get(id)??0
        if(own<hp||hp&&own&&mergeMask(mask,lost)!==mask||
          own===0&&!hp&&!this.claimed.has(id)&&g.drops.some(f=>f.id==='drop/'+id&&f.kind==='raider'))
          this.report(id,own,[x,z],lost)
      }
      this.visible=visible
      receiveRaids(g,packet.raids,packet.raidTime,g.time-packet.raidTime)
      // A guard may leave the transmitted set before the party splits.
      // Remember an observed wound immediately, never the partial AI.
      for(const a of r.actors.values())if(resident(a.id)){
        if(a.hp<1){
          // Preserve the last observed body even after it leaves the
          // projection, without putting a fatal mask on a living local.
          if(!a.hp&&this.local.actors.has(a.id)&&!this.bodies.has(a.id))
            this.bodies.set(a.id,{missing:a.missing,at:a.deathAt})
          continue
        }
        const report=this.world.conditions.get(a.id)
        if(report?.origin){
          a.hp=Math.min(a.hp,report.row[2])
          a.missing=mergeMask(a.missing,report.row[3])
        }
        if(a.hp)a.missing=this.remember(a.id,a.hp,a.missing)
      }
      if(Array.isArray(packet.raidHits)&&packet.raidHits.length<=6)for(const row of packet.raidHits){
        if(!Array.isArray(row)||row.length!==2)continue
        const [id,damage]=row,a=r.actors.get(id)
        if(a?.hp>0&&power(damage)&&damage<=22&&a.shotAt!=null&&Math.abs(a.shotAt-g.time)<.4&&a.appliedShot!==a.remoteShot){
          a.appliedShot=a.remoteShot
          r.receive(a.motion?{...a,p:a.motion.p}:a,damage)
        }
      }
    }
    if(!this.local)return
    this.corrected(packet)
    for(const id of packet.raidRetired||[]){
      if(this.retired?.has(id))continue
      const site=r.sites.get(id.slice(0,-2)),p=site?.p||this.local.actors.get(id)?.post
      if(!p||dist2(g.p,p)>96**2)continue
      if(!this.claimed.has(id)&&g.drops.some(f=>f.kind==='raider'&&f.id==='drop/'+id))this.report(id,0,p)
      g.killed[id]??=g.clock
    }
    if(packet.raidRetired)this.retired=new Set(packet.raidRetired)
    this.confirm(packet.raidDefeats)
    this.acceptCar(packet.carjack)
    // Two private drives may allocate the same plate. A projection alone
    // must not discard the visitor's drive. A dismount or death retires it.
    const id=roads.escape?.id
    if(id&&(r.actors.has('driver/'+id)||Object.hasOwn(g.killed,'driver/'+id)))roads.retireGetaway(id)
    const row=packet.chase
    if(row===undefined)return
    const valid=row&&!g.vehicles[row[0]]&&!Object.hasOwn(g.killed,'driver/'+row[0])&&dist2(g.p,[row[1],row[2]])<=125**2
    let changed=false
    for(const id of roads.cars.keys())if(!valid||row[0]!==id){
      roads.cars.delete(id)
      changed=true
    }
    if(valid){
      // A chase delta can arrive without a raid delta. Private saves
      // run on different clocks, including while the host is paused.
      const offset=row[15]&&packet.raidTime!=null?g.time-packet.raidTime:0
      if(receiveStreetCar(g,row,offset))changed=true
      roads.sim.serial=Math.max(roads.sim.serial,Number(row[0].slice(7)))
    }
    if(changed)g.reindex(false)
  }
}
