import {at,clamp,dist,dist2,unit,sub} from './geo.js'
import {reserve} from './field-state.js'
import {mountLayout} from './mount-layout.js'
import {armedVehicle,mountPoint,mountProfile,mountState} from './mount-core.js'
import {aimMount,gunnerSeat,leaveMount,mountSightMode,releaseMount} from './mount-aim.js'
import {mountedImpact,mountedSight} from './mount-impact.js'

function notice(g,s,text){
  s.notice=text
  s.until=g.time+1.35
  if(!g.serverReplica&&s.beep!==text)g.sound('empty')
  s.beep=text
}

function rearm(g,v,s,m,spec){
  if(v.airborne||Math.abs(v.v)>.5)return notice(g,s,'Stop on the ground to rearm')
  const ammo=Math.min(spec.ammo-m.ammo,reserve(g))
  const items=spec.heavy==='rocket'?['fw174']:['fw172','grenade']
  const delta={}
  if(ammo)delta.ammo=-ammo
  let extra=0
  for(const id of items){
    const count=Math.min(spec.ordnance-m.ordnance-extra,g.bag[id]||0)
    if(count){delta[id]=-count;extra+=count}
  }
  if(!ammo&&!extra){
    if(m.ammo===spec.ammo&&m.ordnance===spec.ordnance)return notice(g,s,'Both racks full')
    return notice(g,s,spec.heavy==='rocket'?'Need spare ammo or rockets':'Need spare ammo or grenades')
  }
  if(!g.serverReplica){
    if(!g.exchange(delta))return notice(g,s,'Check pack')
    m.ammo+=ammo
    m.ordnance+=extra
    v.modified=true
  }
  s.notice='Rearmed  ·  +'+ammo+' rounds  /  +'+extra+' '+spec.heavy+(extra===1?'':'s')
  s.until=g.time+1.7
  g.sound('reloadDone')
}

function ordnance(v,s,m,shot,spec){
  if(!mountLayout(v).pod)return {...shot,kind:spec.heavy}
  const pod=mountPoint(v,mountLayout(v).pod,-m.side)
  const {p,y}=s.point
  return {...pod,dir:unit(sub(p,pod.p)),
    pitch:Math.atan2(pod.y-y,dist(p,pod.p)),kind:spec.heavy,range:spec.range,
    pivot:shot.pivot}
}

function shoot(g,v,s,m,shot,heavy){
  const end=mountedImpact(g,v,shot)
  m.at=g.time
  m.flash=.07
  if(heavy)s.until=0
  m.heavy=heavy
  if(heavy)m.side=-m.side
  m.kills+=end.kills
  v.modified=true
  s.point=end
  s.next=g.time+.044
  const traces=g.mountTraces??=[]
  if(traces.length>=16)traces.shift()
  traces.push({vehicle:v.id,a:at(shot.p,shot.y),b:at(end.p,end.y),time:g.time,
    surface:end.surface,kind:shot.kind,hits:end.hits,kills:end.kills})
  g.sound(end.id,shot.p,heavy?1:.72,shot.y)
}

function launch(g,v,s,m,shot,spec){
  if(!m.ordnance)return notice(g,s,'Rack empty')
  const round=ordnance(v,s,m,shot,spec)
  const end=mountedSight(g,v,round)
  // A pod can have a clear view past one side of a doorway even if
  // the other pod, or the sight itself, is obstructed. Check both.
  if(s.point.surface==='air'||end.surface==='air')return notice(g,s,'Aim at a surface or infected')
  if(end.distance<5||dist2(v.p,end.p)+(v.y+.91-end.y)**2<8**2||s.point.distance<5)
    return notice(g,s,'Too close for explosives')
  m.ordnance--
  m.cooldown=spec.delay
  shoot(g,v,s,m,round,true)
  return true
}

// Next horde replenishes the seat in use, just as it replenishes the
// survivor's handheld kit. Parked vehicles keep their own supply records.
export function resupplyMount(g){
  const v=armedVehicle(g)
  if(!v)return
  const m=mountState(v,g.time),spec=mountProfile(v)
  Object.assign(m,{ammo:spec.ammo,ordnance:spec.ordnance,at:g.time,heat:0,hot:false,wait:0,
    cooldown:0,flash:0,heavy:false})
  releaseMount(g)
  if(g.gunner)Object.assign(g.gunner,{target:null,track:null,scan:0,next:0,offset:0,until:0})
  v.modified=true
}

export function mountedStep(g,i,dt){
  const v=armedVehicle(g)
  if(g.gunner&&g.gunner.id!==v?.id)leaveMount(g)
  if(!v)return
  const s=gunnerSeat(g,v),spec=mountProfile(v),m=mountState(v,g.time)
  if(i.mountSight!==undefined)mountSightMode(g,v,s,i.mountSight)
  if(i.mountCycle||s.auto&&i.mountAuto===false)releaseMount(g)
  if(i.mountAuto!==undefined)s.auto=s.sight&&i.mountAuto
  if(v.waiting||g.waitingTerrain||!g.space.get(v.p)){
    releaseMount(g)
    s.target=null
    m.flash=0
    return
  }
  // Time parked counts towards cooling, including when another vehicle
  // was in use. Never accrue "banked" rounds or a burst on boarding.
  const elapsed=Math.max(dt,Math.min(10,g.time-m.at))
  if(m.heat||m.cooldown||m.wait||m.flash)m.at=g.time
  m.flash=Math.max(0,m.flash-elapsed)
  m.cooldown=Math.max(0,m.cooldown-elapsed)
  const wait=m.wait-elapsed
  m.wait=Math.max(0,wait)
  const cool=!i.mountFire||m.hot||!m.ammo?elapsed:elapsed-dt
  m.heat=Math.max(0,m.heat-cool*.29)
  if(m.hot&&m.heat<=.26)m.hot=false
  if(!i.mountFire&&!i.mountHeavy)s.beep=null
  const shot=aimMount(g,v,s,m,i,dt)
  if(i.mountLoad){
    releaseMount(g)
    rearm(g,v,s,m,spec)
    return
  }
  if(g.serverReplica)return
  // A click can be shorter than the first turn of the gun. Allow
  // only that initial alignment to finish, never queue a cooldown shot.
  const turning=s.slewing&&!s.limit
  if(i.mountHeavy&&!m.cooldown)s.heavyUntil=g.time+.14
  if(i.mountFire&&!m.wait&&!m.hot)s.primaryUntil=g.time+.14
  if(s.heavyUntil>g.time&&!turning){
    s.heavyUntil=0
    if(launch(g,v,s,m,shot,spec))return
  }
  if(!(s.primaryUntil>g.time)||m.hot){if(!i.mountFire)s.firing=false;return}
  if(m.wait||turning&&s.track)return
  s.primaryUntil=0
  if(!m.ammo)return notice(g,s,'Belt empty')
  m.wait=spec.period+(s.firing?clamp(wait,-dt,0):0)
  s.firing=true
  m.heat=Math.min(1,m.heat+1/spec.burst)
  m.hot=m.heat>=1-1e-9
  m.ammo--
  shoot(g,v,s,m,shot,false)
}
