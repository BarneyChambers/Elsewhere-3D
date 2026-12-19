import {clamp,dist2,facing,mix,turn} from './geo.js'
import {driverLook,raiderLook} from './raider-kit.js'
import {clearScar,rememberScar,validMissing} from './raid-state.js'
import {patrolSignal,raiderStep} from './raid-lines.js'
import {legs,crawling} from './injury.js'
import {changeCrouch} from './raider-injury.js'

// Identity determines the kit in both builds. Never replicate a weapon
// definition, a bag, a target object or the group's decision state.
const member=/^raid\/[0-9a-z]{1,7}\/[0-9a-z]{1,7}\/[0-3]$/
const driver=/^driver\/street\/[1-9]\d{0,14}$/
const states=['guard','warn','aim','reload','flee','dead','patrol','investigate','search','pursue','return','retreat']
const phases=['warn','hostile','safe','chase','clear']
const round=n=>Math.round(n*1000)/1000
const finite=(n,limit)=>Number.isFinite(n)&&Math.abs(n)<=limit
const coordinate=n=>finite(n,2**39)
const timestamp=t=>t===null||finite(t,1e9)
const stamp=t=>Number.isFinite(t)?round(t):null
export const raidId=id=>typeof id==='string'&&(member.test(id)||driver.test(id))
export const raidDrop=d=>d.id.startsWith('drop/')&&raidId(d.id.slice(5))

export function raidRows(g,p,radius=140,limit=48){
  const active=[]
  for(const a of g.raids.actors.values())if(dist2(p,a.p)<=radius**2)active.push(a)
  if(active.length>limit){
    active.sort((a,b)=>dist2(p,a.p)-dist2(p,b.p))
    active.length=limit
  }
  return active.map(a=>{
    const row=[a.id,round(a.p[0]),round(a.p[1]),round(a.y),round(a.yaw),a.state,a.hp,
      round(a.pitch||0),round(a.speed||0),round(a.travel||0),stamp(a.shotAt),stamp(a.hitAt),stamp(a.deathAt),stamp(a.reloadAt)]
    if(a.missing||a.hitPart||a.crouched||a.moveYaw!=null)
      row.push(a.missing||0,a.hitPart||0,round(a.hitYaw||0),round(a.hitForce||0),stamp(a.moveYaw),!!a.crouched)
    return row
  })
}

export function raidNotice(g,n,glance){
  if(!n||n.until<=g.time){
    if(glance?.until>g.time)return {phase:'glance',until:glance.until,amount:round(glance.amount)}
    return null
  }
  return {phase:n.phase,p:n.p,y:n.y,text:n.text,until:n.until,end:n.end,since:n.since}
}

function validNotice(n){
  if(n?.phase==='glance')return finite(n.until,1e9)&&finite(n.amount,1)&&n.amount>=0
  return n===null||n&&phases.includes(n.phase)&&Array.isArray(n.p)&&n.p.length===2&&n.p.every(coordinate)&&
    finite(n.y,1e5)&&typeof n.text==='string'&&n.text.length<=300&&!/[<>\p{Cc}]/u.test(n.text)&&
    finite(n.until,1e9)&&(n.end==null||timestamp(n.end))&&(n.since==null||timestamp(n.since))
}

export function validRaidChannel(data){
  if(!Array.isArray(data)||data.length!==2||!Array.isArray(data[0])||data[0].length>48||!validNotice(data[1]))return false
  const seen=new Set()
  for(const row of data[0]){
    if(!Array.isArray(row)||row.length!==14&&row.length!==20)return false
    const [id,x,z,y,yaw,state,hp,pitch,speed,travel,shot,hit,death,reload,mask,part,angle,force,motion,duck]=row
    if(!raidId(id)||seen.has(id)||!coordinate(x)||!coordinate(z)||!finite(y,1e5)||!finite(yaw,1e6)||
      !states.includes(state)||!finite(hp,128)||hp<0||(hp===0)!==(state==='dead')||
      !finite(pitch,10)||!finite(speed,80)||!finite(travel,1e9)||
      !timestamp(shot)||!timestamp(hit)||!timestamp(death)||!timestamp(reload))return false
    if(row.length===20){
      if(!validMissing(mask)||mask===15&&hp>0||![0,1,2,4,8,16,32].includes(part)||!finite(angle,1e6)||
        !finite(force,1)||force<0||motion!==null&&!finite(motion,1e6)||typeof duck!=='boolean')return false
    }
    seen.add(id)
  }
  return true
}

function look(seed,id){
  return driver.test(id)?driverLook(seed,id.slice(7)):raiderLook(seed,id.slice(0,-2),Number(id.at(-1)))
}

// Compare the authority's deadline before projecting onto a guest's clock.
// A retransmit, or a small change in the relay offset, isn't a second signal.
const lastNotice=new WeakMap()
function receiveSignal(g,n,time){
  const old=lastNotice.get(g.raids)
  lastNotice.set(g.raids,n)
  if(!n||n.until<=time||n.phase!=='warn'&&n.phase!=='hostile')return
  if(old?.phase===n.phase&&Math.abs(old.until-n.until)<.15&&dist2(old.p,n.p)<.01)return
  g.sound(n.phase==='warn'?'raidWarning':'raidHostile',n.p,1,n.y,{line:n.text})
}

// Apply health and consequences immediately. Only the rendered transform
// interpolates between messages, never across a death or relocation.
export function receiveRaids(g,[rows,notice],time,offset=0){
  const raids=g.raids,seen=new Set(),now=performance.now()
  for(const [id,x,z,y,yaw,state,hp,pitch,speed,travel,shot,hit,death,reload,
    missing=0,hitPart=0,hitYaw=0,hitForce=0,moveYaw,crouched=false] of rows){
    const p=[x,z]
    if(dist2(p,g.p)>180**2||raids.remote&&hp>0&&Object.hasOwn(g.killed,id))continue
    seen.add(id)
    const old=raids.actors.get(id)
    const previous=old?.state,travelled=old?.travel,lowered=old?.crouched
    const a=old||look(g.seedInt,id)
    if((missing&legs)!==legs)a.groundedAt=undefined
    else if(old&&!crawling(old)&&hit!=null)a.groundedAt=Math.min(g.time,hit+offset)
    const fired=shot!=null&&shot!==a.remoteShot&&Math.abs(time-shot)<.5
    const struck=hit!=null&&old?.hp>0&&hit!==a.remoteHit&&Math.abs(time-hit)<.5
    const fallen=death!=null&&hp===0&&old?.hp>0&&Math.abs(time-death)<.5
    if(old?.received&&hp>0&&dist2(p,a.p)<3**2&&now-a.received<500){
      a.motion={from:a.p,yaw:a.yaw,p,end:yaw,span:clamp(now-a.received,25,125)}
    }else{a.p=p;a.yaw=yaw;a.motion=null}
    Object.assign(a,{y,state,hp,pitch,speed,travel,missing,hitPart,hitYaw,hitForce,moveYaw:moveYaw??undefined,crouched,
      received:now,remoteShot:shot,remoteHit:hit,
      shotAt:shot==null?undefined:shot+offset,hitAt:hit==null?undefined:hit+offset,
      deathAt:death==null?undefined:death+offset,reloadAt:reload==null?undefined:reload+offset})
    if(old)changeCrouch(a,lowered,g.time)
    if(g.serverReplica&&a.role!=='driver'){
      if(hp>0&&(missing||hp<(a.role==='leader'?124:90)))rememberScar(raids.shared,id,hp,missing)
      else clearScar(raids.shared,id)
    }
    if(hp===0)g.killed[id]??=g.clock
    if(!old)raids.actors.set(id,a)
    else{
      if(!notice)patrolSignal(g,a,previous)
      if(travel>travelled)raiderStep(g,a,p)
      else if(travel<travelled)a.nextStep=travel+.34
    }
    if(fired)g.sound(a.gun,p,1,y,a)
    if(struck)g.sound('raiderHit',p,.9,y,a)
    if(fallen)g.sound('bodyFall',p,1,y)
  }
  for(const id of raids.actors.keys())if(!seen.has(id))raids.actors.delete(id)
  raids.glance=notice?.phase==='glance'?{until:notice.until+offset,amount:notice.amount}:null
  if(raids.glance)notice=null
  receiveSignal(g,notice,time)
  raids.notice=notice&&{...notice,until:notice.until+offset,
    end:notice.end==null?undefined:notice.end+offset,since:notice.since==null?undefined:notice.since+offset}
}

export function advanceRaids(g,now){
  for(const a of g.raids.actors.values()){
    const m=a.motion
    if(!m)continue
    const t=clamp((now-a.received)/m.span)
    a.p=[mix(m.from[0],m.p[0],t),mix(m.from[1],m.p[1],t)]
    a.yaw=m.yaw+turn(m.yaw,m.end)*t
    if(t===1)a.motion=null
  }
}

// Suspension affects the driver's actual position on a bank or slope.
// The four event fields are absent from old street car rows.
export function streetRow(v){
  const row=[v.id,round(v.p[0]),round(v.p[1]),round(v.y),round(v.yaw),round(v.v),round(v.travel)]
  if(v.walk)return [...row,v.seed,v.attire??null]
  row.push(v.model,v.variant,round(v.fuel),v.gear,round(v.wheelAngle),!!v.parked,!!v.headlights,!!v.brake,
    v.signal||0,v.signalStart||0,v.signalUntil||0)
  if(v.getaway)row.push(v.driverHP,round(v.ride||0),round(v.pitch||0),round(v.bank||0))
  return row
}

export function validGetaway(row){
  if(!Array.isArray(row)||row.length!==22)return false
  const [id,x,z,y,yaw,v,travel,model,variant,fuel,gear,steer,parked,lights,brake,signal,start,until,hp,ride,pitch,bank]=row
  return typeof id==='string'&&/^street\/[1-9]\d{0,9}$/.test(id)&&coordinate(x)&&coordinate(z)&&finite(y,1e5)&&
    finite(yaw,1e6)&&finite(v,80)&&finite(travel,1e10)&&Number.isInteger(model)&&model>=0&&model<10&&
    Number.isSafeInteger(variant)&&variant>=0&&variant<10000&&finite(fuel,200)&&fuel>=0&&
    Number.isInteger(gear)&&finite(gear,12)&&finite(steer,2)&&typeof parked==='boolean'&&
    typeof lights==='boolean'&&typeof brake==='boolean'&&[-1,0,1,2].includes(signal)&&
    finite(start,1e9)&&finite(until,1e9)&&Number.isInteger(hp)&&hp>0&&hp<=100&&
    finite(ride,5)&&finite(pitch,Math.PI)&&finite(bank,Math.PI)
}

export function receiveStreetCar(g,row,offset=0){
  const [id,x,z,y,yaw,v,travel,model,variant,fuel,gear,wheelAngle,parked,headlights,brake,signal,signalStart,signalUntil,driverHP,ride,pitch,bank]=row
  const roads=g.traffic,old=roads.cars.get(id)
  const car=old||{id,type:'car',traffic:true,hp:100}
  if(old)roads.frames.set(car,{out:Object.create(car),p:car.p,y:car.y,yaw:car.yaw,travel:car.travel,
    ride:car.ride,pitch:car.pitch,bank:car.bank,t:-1})
  Object.assign(car,{p:[x,z],u:facing(yaw),y,yaw,v,travel,model,variant,fuel,gear,wheelAngle,
    parked,headlights,brake,signal,signalStart:signalStart+offset,signalUntil:signalUntil+offset,ride})
  if(driverHP!=null)Object.assign(car,{getaway:true,driverHP,pitch,bank,steer:clamp(wheelAngle/.51,-1,1)})
  else{delete car.getaway;delete car.driverHP}
  roads.acc=0
  if(old)g.space.reposition(car)
  else{
    roads.cars.set(id,car)
    if(car.getaway&&dist2(g.p,car.p)<120**2)g.sound('getawayHorn',car.p,1,y,car)
  }
  return !old
}
