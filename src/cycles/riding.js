import {add,clamp,decay,dist,facing,normal,turn} from '../geo.js'
import {driveControls} from '../drive-input.js'
import {electrics} from '../vehicle-electrics.js'
import {looseStep} from '../car-impact.js'
import {coastRecording,captureStep} from '../crash/record.js'
import {brushBike} from '../car-pair.js'
import {cargoWeight} from '../items.js'
import {coachPlan} from '../coach/plan.js'
import {contactPlane,settleBike,advanceBike,sidecarLoad} from './contact.js'
import {roadDirt} from '../road-dirt.js'
import {pedalForce,throttleForce,energyUse} from './transmission.js'

const approach=(a,b,d)=>a+clamp(b-a,-d,d)
const tau=2*Math.PI

// A low speed turn pivots about the rear contact. At speed, limit the bar
// angle by the lateral force the tyres can supply, then bank into that arc.
function steer(v,p,road,input,dt){
  const speed=Math.abs(v.v)
  const rate=p.cruiser?5.94:p.sport?8.7:p.sidecar?5.72:10.24
  v.steer=decay(v.steer||0,input,rate,dt)
  const angle=p.bmx?.745:p.pedal?.637:p.sport?.457:p.cruiser?.432:.573
  const available=(p.sidecar?4.2:p.sport?12.28:p.pedal?6.76:9.22)*road.grip*(v.brake?.782:1)
  const max=Math.atan2(p.base*available,speed*speed+.37)
  const projected=Math.cos(p.rake)
  v.wheelAngle=Math.min(angle,max/projected)*v.steer
  const curvature=Math.tan(v.wheelAngle*projected)/p.base
  v.spin=v.v*curvature
  v.corner=v.spin*v.v
  const target=p.sidecar?0:Math.atan(v.corner/9.81)
  v.lean=decay(v.lean||0,target,speed<1.8?13:p.pedal?9:7.23,dt)
}

function propel(g,v,p,road,controls,kg,dt){
  const {gas,lock,opposed,slow,sprint}=controls,speed=Math.abs(v.v)
  // A held back input first brakes. After a pause, walk the bike out of
  // a tight parking space. Space always holds it still, even on a hill.
  v.pushTime=gas<0&&!opposed&&!lock&&v.v<.08?(v.pushTime||0)+dt:0
  v.pushing=v.pushTime>.388
  const brake=lock||opposed||gas<0&&!v.pushing||gas>0&&v.v<-.02
  const powered=v.hp>0&&(p.pedal||v.fuel>0)
  const power=powered&&!brake&&!v.pushing?Math.max(0,gas):0
  const limit=slow?(p.pedal?3.8:8.5):Infinity
  const throttle=power*(.55+.45*clamp(v.hp/68))*clamp((limit-speed)*1.3)
  v.brake=brake||speed>limit+.28
  v.handbrake=lock
  const drive=p.pedal?pedalForce(g,v,p,throttle,sprint,kg,road.pitch,dt):throttleForce(v,p,throttle,kg,dt)
  const traction=road.grip*(p.pedal?7.36:11.81)
  const drag=p.pedal?
    (.082+(road.drag-1)*(p.trail?.216:.368))+.0031*speed**2:
    .293+road.drag*.108+.00052*speed**2+(throttle||!v.hp||!v.fuel?0:p.electric?.685:.736)
  const gravity=-9.81*Math.sin(road.pitch)*clamp(speed*1.9)
  const stop=v.brake?traction*(lock?1.17:slow&&!brake?.48:.929):0
  const previous=v.v
  if(v.pushing)v.v=approach(v.v,-1.13,dt*2.12)
  else{
    const force=gravity+Math.min(traction,drive)
    v.v=approach(v.v+force*dt,0,(stop+Math.max(.062,drag))*dt)
    v.v=clamp(v.v,0,p.max/3.6*(p.pedal?1.87:1.099))
  }
  v.accel=decay(v.accel||0,(v.v-previous)/dt,9.4,dt)
  if(!p.pedal&&powered){
    const travel=(previous+v.v)*dt*.5
    energyUse(v,p,travel,dt,kg,Math.min(traction,drive),throttle?0:.685+stop)
  }else if(p.electric)v.regen=0
  steer(v,p,road,controls.steer,dt)
}
function roll(g,v,p,dt,brush){
  if(Math.abs(v.v)<.0001){v.v=0;return 0}
  const travelled=v.v*dt,angle=v.spin*dt
  const mid=v.yaw+angle*.5,u=facing(mid)
  const next=add(add(v.p,u,travelled),normal(u),p.base*angle*.5)
  const old=v.p
  if(!advanceBike(g,v,p,next,facing(v.yaw+angle),brush))return 0
  v.yaw+=angle
  const actual=Math.min(Math.abs(travelled),dist(v.p,old))
  const sign=Math.sign(travelled)
  v.travel=(v.travel||0)+actual*sign
  if(p.pedal&&v.pedalling)v.crank=((v.crank||0)+v.rpm*tau*dt/60*actual/Math.abs(travelled))%tau
  return actual
}
function camera(g,v,initial,input,dt){
  if(g.cockpit){
    const yaw=clamp(turn(initial,g.camYaw),-1.72,1.72)
    const hold=input.looking?1:Math.exp(-7.74*dt)
    g.camYaw=v.yaw+hold*yaw
    g.pitch=.174+hold*(clamp(g.pitch,-.52,1.13)-.174)
  }else if(!input.looking){
    const to=v.yaw+v.spin*.117
    g.camYaw+=turn(g.camYaw,to)*(1-Math.exp(-(4.56+Math.min(3.1,g.speed*.157))*dt))
  }
}
export function rideStep(g,input,dt){
  const v=g.vehicles[g.driving],p=coachPlan(v)
  const controls=driveControls(input)
  controls.sprint=!!(input.run||input.pad?.slow)
  if(p.pedal&&input.pad?.slow)controls.slow=!!input.slow
  const occupied=p.sidecar&&(g.partner?.ride===v.id||g.passengerOf?.(v.id))
  const kg=p.kg+(occupied?148:74)+g.load+cargoWeight(g,'boot/'+v.id)
  const share=p.sidecar?sidecarLoad(p,kg,occupied):0
  const brush=(deck,pt,u,l,w)=>brushBike(g,v,deck,kg,pt,u,l,w)
  const initial=v.yaw
  const n=Math.max(1,Math.ceil(dt*clamp(Math.abs(v.v)*3.1,120,320))),step=dt/n
  const capture=g.rolling.size&&coastRecording(g,dt,n)
  let road=contactPlane(g.space,v,p,g,share),metres=0
  v.lateral=v.slip=v.skid=v.burnout=0
  for(let i=0;i<n;i++){
    propel(g,v,p,road,controls,kg,step)
    const travel=roll(g,v,p,step,brush)
    if(travel||v.dirt)roadDirt(g,v,road,travel,step)
    metres+=travel
    if(g.rolling.size){g.space.reposition(v);looseStep(g,step)}
    if(capture)captureStep(capture,g,capture.car)
    if(travel)road=contactPlane(g.space,v,p,g,share)
  }
  settleBike(g.space,v,p,road)
  v.springY=v.y+v.ride
  v.surface=road.surface;v.roadLabel=road.label||null;v.grip=road.grip;v.rough=road.rough
  v.metres=(v.metres||0)+metres
  g.stats[p.pedal?'cycled':'motorcycled']=(g.stats[p.pedal?'cycled':'motorcycled']||0)+metres
  g.train(p.pedal?'fitness':'drive',metres*(p.pedal?.37:.23))
  g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
  g.speed=Math.abs(v.v)
  g.velocity=[v.u[0]*v.v,v.u[1]*v.v]
  v.peakSpeed=Math.max(v.peakSpeed||0,g.speed)
  g.volume=p.pedal||p.electric?Math.min(23,g.speed*(p.pedal?.93:1.21)):
    v.hp&&v.fuel?29+Math.min(78,g.speed*1.49+v.load*23):Math.min(32,g.speed*1.3)
  electrics(g,v,dt,true)
  camera(g,v,initial,input,dt)
  g.space.reposition(v)
}
