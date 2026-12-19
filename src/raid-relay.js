import {dist2} from './geo.js'
import {resetCar} from './car-impact.js'
import {canCarjack,driverExit,getawayDriver,hitGetaway,recoverGetaway} from './getaway.js'
import {roleName} from './raider-kit.js'
import {findPosts} from './raider-sites.js'
import {advanceRaids,raidId,raidNotice,raidRows,receiveRaids,receiveStreetCar,streetRow,validGetaway,validRaidChannel} from './raid-channel.js'

// The private two-seat relay has a 16 KiB envelope. Infected, doors and
// loot receipts keep their existing budgets. Trim the farthest guards first.
const encoder=new TextEncoder()
const bytes=v=>encoder.encode(JSON.stringify(v)).length
const power=n=>Number.isFinite(n)&&n>0&&n<=400
const ticket=n=>Number.isSafeInteger(n)&&n>0
const resident=id=>raidId(id)&&id.startsWith('raid/')

// These channels are optional deltas. Validate them before accepting the
// snapshot sequence so a damaged update cannot consume a later correction.
export function validRaidProjection({raids,raidTime,chase,raidRetired}){
  const time=Number.isFinite(raidTime)&&raidTime>=0&&raidTime<=1e9
  return (raids==null?raidTime==null||time:validRaidChannel(raids)&&time)&&
    (raidRetired===undefined||Array.isArray(raidRetired)&&raidRetired.length<=32&&raidRetired.every(resident))&&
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
    this.report(a.id,a.hp,a.p,credit,cleared)
  }
  report(id,hp,p,credit=false,cleared=false){
    const w=this.world,old=w.conditions.get(id)
    if(old&&old.row[2]<=hp)return
    if(w.conditions.size>=256)for(const [key,r] of w.conditions)if(r.origin){
      w.conditions.delete(key)
      break
    }
    // The retry window starts at the next encounter. A long journey on
    // separate streets need not produce requests while out of range.
    w.conditions.set(id,{row:['resident',id,hp],origin:p.slice(),ticket:++w.ticket,until:0,
      next:0,delay:.25,counter:credit?'raiders':null,cleared})
  }
  // A report changes health only. Derive the house and its occupants from
  // the leader's sectors, never from a position, loadout or bag on the wire.
  settle(id,hp,window){
    const {g,world:w}=this
    if(!resident(id)||!Number.isInteger(hp)||hp<0||hp>124||g.space.metro(w.peer.p,w.peer.y))return
    const first=this.visible.get(id)
    if(w.reunion!=null&&w.elapsed>w.reunion&&(first==null||w.elapsed-first>window))return
    const r=g.raids,a=r.actors.get(id),site=r.sites.get(id.slice(0,-2)),p=a?.post||site?.p
    if(!p||dist2(p,w.peer.p)>126**2)return
    if(Object.hasOwn(g.killed,id)){
      const own=this.claimed.has(id)||g.drops.some(f=>f.kind==='raider'&&f.id==='drop/'+id)
      return own&&!hp?'claimed':'applied'
    }
    const scars=r.shared.scars
    if(!a&&!scars.has(id)&&(!site||Number(id.at(-1))>=findPosts(g.space,site).length))return
    if(hp){
      if(a)a.hp=Math.min(a.hp,hp)
      else scars.set(id,Math.min(scars.get(id)??(id.endsWith('/0')?124:90),hp))
    }else{
      g.killed[id]=g.clock
      scars.delete(id)
      if(a){a.hp=a.speed=0;a.state='dead';a.deathAt=g.time}
    }
    return 'applied'
  }
  release(){
    this.notice=this.claim=this.request=this.sentCar=null
    this.hits.clear()
    this.visible.clear()
    this.retired=null
    this.strikes.clear()
    this.defeats.length=0
    if(!this.local)return
    const g=this.g,r=g.raids,traffic=g.traffic
    // Bring the local group back without a second loot roll.
    for(const a of this.local.actors.values()){
      if(Object.hasOwn(g.killed,a.id)&&a.hp>0)a.hp=0
      if(a.hp<=0){a.state='dead';a.deathAt??=g.time}
    }
    for(const id of this.local.scars.keys())if(Object.hasOwn(g.killed,id))this.local.scars.delete(id)
    r.shared=this.local
    r.remote=false
    r.notice=null
    this.local=null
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
    const p=w.peer,car=carOf(g,p)
    const transfer=this.claim&&this.claim.car===car&&this.claim.until>=w.elapsed&&canClaim(g,p,car)
    if(this.claim)packet.carjack=[this.claim.ticket,transfer?streetRow(car):null]
    if(this.defeats.length)packet.raidDefeats=this.defeats.slice()
    channel('chase',car&&!transfer?streetRow(car):null)
    const fallen=retired(g,p.p)
    channel('raidRetired',fallen)
    const rows=raidRows(g,p.p,72,32),notice=raidNotice(g,this.notice)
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
  command([kind,id,value,attack,receipt]){
    const {g,world:w}=this,p=w.peer
    if(g.mode!=='survival'||!p||p.dead||p.paused||!w.nearby||!g.raids)return
    if(kind==='jack'){
      if(this.claim||!ticket(value)||this.sentCar?.id!==id)return
      this.claim={car:this.sentCar,ticket:value,until:w.elapsed+1}
    }else if(kind==='driver'&&power(value)&&ticket(attack)){
      const v=this.sentCar
      if(!v||v.id!==id||p.car||g.traffic.cars.get(id)!==v||dist2(v.p,p.p)>110**2)return
      const seat=getawayDriver(v)
      if(g.space.cast(p.p,p.y+1.25,seat.p,seat.y,.025,id,false,true)>.99&&hitGetaway(g,v,value,true)&&
        Object.hasOwn(g.killed,'driver/'+id)&&this.defeats.length<24)this.defeats.push([attack,false])
    }else if(kind==='raid'&&this.visible.has(id)&&power(value)){
      const a=g.raids.actors.get(id)
      const melee=attack==='melee',vehicle=attack==='vehicle',blast=attack==='blast'
      if(!a||a.hp<=0||!Array.isArray(receipt)||receipt.length!==2||!ticket(receipt[0])||
        !['shot','melee','vehicle','blast'].includes(attack)||vehicle!==!!p.car||
        dist2(a.p,p.p)>(melee?5:vehicle?7:72)**2||g.space.cast(p.p,p.y+1.25,a.p,a.y+1.15,.025,null,false,!melee&&!vehicle)<.99)return
      if(g.raids.hurt(a,value,{from:p.p,part:receipt[1]==='head'?'head':'body',melee,vehicle,blast,visitor:true})&&
        a.hp<=0&&this.defeats.length<24){
        const site=g.raids.sites.has(a.group)&&g.raids.groups.get(a.group)?.members.every(m=>m.hp<=0)
        this.defeats.push([receipt[0],!!site])
      }
    }
  }
  track(id,role,melee){
    const w=this.world,n=++w.ticket
    if(this.strikes.size>=48)this.strikes.delete(this.strikes.keys().next().value)
    this.strikes.set(n,{id,role,melee,until:w.elapsed+5})
    return n
  }
  sent(c){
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
      if(!hit?.sent||hit.until<this.world.elapsed)continue
      this.strikes.delete(row[0])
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
      w.outbox.push(['raid',a.id,Math.min(value,400),type,[n,source.part==='head'?'head':'body']])
    }
    return true
  }
  projected(v){
    return !!this.local&&v?.getaway&&this.g.traffic.cars.get(v.id)===v
  }
  driverHit(v,value){
    if(!this.projected(v))return false
    if(this.world.outbox.length<24&&Number.isFinite(value)&&value>0)
      this.world.outbox.push(['driver',v.id,Math.min(value,400),this.track('driver/'+v.id,'driver',false)])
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
      for(const [id,x,z,,,,hp] of packet.raids[0])if(resident(id)){
        visible.set(id,this.world.elapsed)
        if(this.visible.has(id))continue
        const own=Object.hasOwn(g.killed,id)?0:this.local.actors.get(id)?.hp??this.local.scars.get(id)
        if(own<hp||own===0&&!hp&&!this.claimed.has(id)&&g.drops.some(f=>f.id==='drop/'+id&&f.kind==='raider'))
          this.report(id,own,[x,z])
      }
      this.visible=visible
      receiveRaids(g,packet.raids,packet.raidTime,g.time-packet.raidTime)
      // A guard may leave the transmitted set before the party splits.
      // Remember an observed wound immediately, never the partial AI.
      for(const a of r.actors.values())if(a.hp>=1){
        const own=this.local.actors.get(a.id)
        const report=this.world.conditions.get(a.id)
        if(report?.origin)a.hp=Math.min(a.hp,report.row[2])
        if(own)own.hp=Math.min(own.hp,a.hp)
        else if(r.sites.has(a.group)&&a.hp<(a.role==='leader'?124:90))
          this.local.scars.set(a.id,Math.min(a.hp,this.local.scars.get(a.id)??a.hp))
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
