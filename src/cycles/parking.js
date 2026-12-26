import {add,clamp,dist2,dot,normal,sub} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {bikeBounds,parkSide,restAngle} from './balance.js'
import {isBike,hasSidecar} from './catalogue.js'
import {settleBike} from './contact.js'
import {frameLanding} from '../road-plume.js'

// Sweep a lane from the tyre line out beyond the handles. A wall, water,
// a drop or a rider standing in the way can hold the machine up.
function room(g,v,p,side,avoid){
  const a=g.space,right=normal(v.u)
  const distance=Math.max(p.top,p.barY+.092)+.065
  if(avoid){
    const d=sub(g.p,v.p)
    if(Math.abs(dot(d,v.u))<p.F+.31&&side*dot(d,right)>.04&&side*dot(d,right)<distance+.37)return false
  }
  const crouch=add(add(v.p,v.u,p.seatX+(p.barX-p.seatX)*.39),right,side*(parkedSide(p,side,v.crank)+.38))
  if(!a.get(crouch)||a.water(crouch,v.y)||Math.abs(a.height(crouch,v.y)-v.y)>.396||
    a.solid(crouch,v.y,.308,1.736,v.id))return false
  const n=Math.ceil(p.L/.45)
  for(let i=0;i<=n;i++){
    const q=add(v.p,v.u,(p.L-.397)*(i/n-.5))
    const centre=a.height(q,v.y)
    for(let z=distance-.168;z>p.left-.22;z-=.39){
      const point=add(q,right,side*z)
      if(!a.get(point)||a.water(point,v.y)||Math.abs(a.height(point,v.y)-centre)>.37||
        a.solid(point,centre+.054,.237,z<.88?p.top:1.08,v.id))return false
    }
  }
  return true
}
function freeSide(g,v,p,preferred,avoid){
  for(const side of [preferred,-preferred])if(room(g,v,p,side,avoid))return side
  return 0
}

// Decide independently of paint and equipment. A street pitch always
// regenerates the same way. Exploration also includes the delivery serial.
export function parkBike(g,v,stance='mixed'){
  if(hasSidecar(v)||stance==='stand')return
  const preferred=parkSide(v,stance!=='mixed')
  if(!preferred)return
  const p=coachPlan(v),side=freeSide(g,v,p,preferred,false)
  if(!side)return
  v.tip=restAngle(p,side,v.crank)
  settleBike(g.space,v,p)
}

export function letGo(g,v,delay=0,impulse=0){
  if(g.serverReplica&&!g.driveLoads||!isBike(v)||hasSidecar(v)||g.driving===v.id||g.driverOf?.(v.id)||v.fall)return
  const p=coachPlan(v)
  const preferred=Math.sign(impulse)||-Math.sign(dot(sub(g.p,v.p),normal(v.u)))||1
  // A shunted frame is already moving. Its swept outline resolves
  // contact as it tips, without requiring space to kneel at the bumper.
  const side=v.tip?Math.sign(v.tip):v.rolling?preferred:freeSide(g,v,p,preferred,true)
  if(!side)return
  v.modified=true
  v.fall={side,delay,speed:clamp(.286+Math.abs(impulse)*.124,.286,2.86)}
  g.fallingBikes.add(v)
}

// Damped inverted pendulum about the tyre line, followed by a short
// inelastic bounce. Only bikes currently in motion occupy this set.
export function fallStep(v,p,dt,impact){
  const f=v.fall,side=f.side
  const end=Math.abs(restAngle(p,side,v.crank))
  const length=p.seat*(p.pedal?.84:p.cruiser?.791:.749)
  let angle=Math.abs(v.tip||0)
  const n=Math.ceil(dt*180),step=dt/n
  for(let i=0;i<n;i++){
    const t=step-Math.min(step,f.delay)
    f.delay=Math.max(0,f.delay-step)
    if(!t)continue
    f.speed+=(9.81/length*Math.sin(angle+.024)-f.speed*.634)*t
    angle+=f.speed*t
    if(angle>=end){
      angle=end
      if(!f.hit){
        impact?.(f.speed,side*end)
        f.hit=true
      }
      if(f.speed<.89){delete v.fall;break}
      f.speed*=-.17
    }
  }
  v.tip=side*angle
}
export function advanceFall(g,v,p,dt){
  fallStep(v,p,dt,(speed,angle)=>{
    frameLanding(g,v,p,angle,speed)
    if(dist2(g.p,v.p)<55**2)g.sound(p.pedal?'cycleDrop':'bikeDrop',v.p,clamp(speed/4,.2,1),v.y)
    g.horde.hear(v.p,p.pedal?6:11,.58,false,v.y,null,v.id)
  })
}
export function fallingBikes(g,dt){
  for(const v of g.fallingBikes){
    if(g.vehicles[v.id]!==v||!v.fall||g.driving===v.id){
      g.fallingBikes.delete(v)
      continue
    }
    // Loose bodies advance the same pendulum on each collision substep.
    if(v.rolling)continue
    const p=coachPlan(v)
    if(!g.space.get(v.p)){
      v.tip=restAngle(p,v.fall.side,v.crank)
      delete v.fall;delete v.ride
    }else{
      advanceFall(g,v,p,dt)
      settleBike(g.space,v,p)
      g.space.reposition(v)
    }
    if(!v.fall){
      g.fallingBikes.delete(v)
      g.navVersion++
      // Shared collision decks stop following the active set at rest.
      if(g.driverOf)g.reindex()
    }
  }
}

export function parkedSide(p,side,crank){
  const {d,offset}=bikeBounds(p,restAngle(p,side,crank),crank)
  return d/2+Math.abs(offset)
}
