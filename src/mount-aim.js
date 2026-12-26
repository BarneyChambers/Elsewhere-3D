import {clamp,dist2,heading,sub,turn} from './geo.js'
import {heavyInfected} from './infected-identity.js'
import {heightOf} from './injury.js'
import {barrelShot,mountPoint,mountProfile} from './mount-core.js'
import {mountedSight} from './mount-impact.js'

export function gunnerSeat(g,v){
  if(g.gunner?.id!==v.id){
    leaveMount(g)
    g.gunner={id:v.id,sight:false,auto:false,next:0,scan:0}
  }
  return g.gunner
}

export function releaseMount(g){
  const s=g.gunner
  if(!s)return
  s.primaryUntil=s.heavyUntil=0
  s.firing=false
}

export function leaveMount(g){
  const s=g.gunner
  if(!s)return
  const v=g.vehicles[s.id]||g.planes?.get(s.id)
  if(v?.mount)v.mount.flash=0
  delete g.gunner
}

export function mountSightMode(g,v,s,on){
  if(s.sight===on)return
  releaseMount(g)
  s.sight=s.auto=on
  s.target=null
  s.scan=s.next=0
  if(on){
    s.cab=!!g.cockpit
    if(g.driving)g.cockpit=false
  }else{
    if(g.driving)g.cockpit=s.cab
    g.camYaw=v.yaw
    g.pitch=g.pilot?(v.nose?.118:.355):.147
  }
}

// The target can change posture after a hit. Aim at the moving torso,
// including its physics pose, rather than the old upright head position.
function target(g,z,pivot,v,spec){
  if(z.hp<=0||dist2(z.p,pivot.p)>spec.range**2)return
  const body=z.ragdoll?.joints?.[1]
  const p=body?[body.x,body.z]:z.p
  const y=body?body.y:(z.floorY??g.space.height(p))+heightOf(z)*z.scale
  const delta=sub(p,pivot.p),d=Math.hypot(...delta),dy=pivot.y-y
  const yaw=heading(delta),pitch=Math.atan2(dy,d)
  if(pitch>spec.down||pitch< -spec.up||Math.abs(turn(v.yaw,yaw))>spec.arc)return
  const distance=Math.hypot(d,dy)
  if(distance<2.25||distance>spec.range||!g.space.get(p))return
  return {id:z.id,p,y,distance,yaw,pitch,armoured:heavyInfected(z.attire)}
}

function visible(g,v,pivot,aim){
  const probe=barrelShot(v,pivot,aim.yaw,aim.pitch)
  // Check the same obstructions (including roof profiles) as a real shot.
  // Another infected in front takes priority over the selected back row.
  probe.range=aim.distance
  return mountedSight(g,v,probe).target===aim.id
}

function acquire(g,s,v,pivot,spec,cycle){
  const candidates=[]
  s.crowded=false
  for(const z of g.enemies){
    if(z.hp>0&&dist2(z.p,v.p)<10**2)s.crowded=true
    const a=target(g,z,pivot,v,spec)
    if(!a)continue
    const dx=turn(g.camYaw,a.yaw),dy=g.pitch-a.pitch
    if(!s.sight&&(Math.abs(dx)>.27||Math.abs(dy)>.32))continue
    // Keep most changes inside the current view, then sweep the rest of
    // the bearing. The pilot can always take over by moving the sight.
    a.score=dx*dx+dy*dy+(.004*a.distance)**2
    a.order=(dx+Math.PI*2)%(Math.PI*2)
    candidates.push(a)
  }
  candidates.sort(cycle?(a,b)=>a.order-b.order:(a,b)=>a.score-b.score)
  const old=cycle&&s.target
  const count=candidates.length
  // A packed street on the other side of a wall must not cost a full
  // line-of-sight test for every resident on every simulation step.
  const start=cycle?0:(s.offset||0)%Math.max(count,1)
  for(let i=0;i<Math.min(count,10);i++){
    const a=candidates[(start+i)%count]
    if(a.id!==old&&visible(g,v,pivot,a)){
      s.offset=0
      return a
    }
  }
  s.offset=start+10>=count?0:start+10
}

function tracking(g,v,s,pivot,spec,cycle){
  let focus
  if(s.target!=null){
    const z=g.enemies.find(z=>z.id===s.target)
    focus=z&&target(g,z,pivot,v,spec)
    if(focus&&!s.sight&&(Math.abs(turn(g.camYaw,focus.yaw))>.32||Math.abs(g.pitch-focus.pitch)>.36))focus=null
    if(focus&&s.scan<=g.time&&!visible(g,v,pivot,focus))focus=null
    if(!focus)s.scan=s.offset=0
  }
  if(cycle||s.scan<=g.time){
    if(!focus||cycle)focus=acquire(g,s,v,pivot,spec,cycle)||focus
    s.scan=g.time+(focus?.1:.2)
  }
  return focus
}

export function aimMount(g,v,s,m,i,dt){
  const spec=mountProfile(v),pivot=mountPoint(v)
  // Acquire in a narrow chase cone before the first click, so a quick
  // tap fires exactly where the visible, stabilised reticle is pointing.
  const focus=(!s.sight||s.auto)&&tracking(g,v,s,pivot,spec,i.mountCycle)
  s.target=focus?.id
  s.track=focus||null
  const desired=focus?.yaw??g.camYaw,elevation=focus?.pitch??g.pitch
  const az=clamp(turn(v.yaw,desired),-spec.arc,spec.arc)
  const el=clamp(elevation,-spec.up,spec.down)
  const slew=dt*spec.rate
  if(spec.arc===Math.PI)m.yaw+=clamp(turn(m.yaw,desired),-slew,slew)
  else{
    const old=clamp(turn(v.yaw,m.yaw),-spec.arc,spec.arc)
    m.yaw=v.yaw+old+clamp(az-old,-slew,slew)
  }
  m.yaw=turn(0,m.yaw)
  m.pitch=clamp(m.pitch+clamp(el-m.pitch,-slew,slew),-spec.up,spec.down)
  s.slewing=Math.abs(turn(m.yaw,desired))>.012||Math.abs(m.pitch-el)>.012
  s.limit=Math.abs(turn(v.yaw,desired))>spec.arc+.001||Math.abs(elevation-el)>.001
  if(s.sight){
    g.camYaw=v.yaw+az
    g.pitch=el
  }
  const shot=barrelShot(v,pivot,m.yaw,m.pitch)
  s.barrel=shot
  const launch=m.ordnance&&!m.cooldown&&(i.mountHeavy||s.heavyUntil>g.time)
  if(!s.point||s.next<=g.time||launch){
    s.point=mountedSight(g,v,shot)
    s.next=g.time+.074
  }
  return shot
}
