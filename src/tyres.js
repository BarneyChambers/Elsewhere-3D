import {clamp,TAU} from './geo.js'
import {pressureLoss} from './tyre-condition.js'

// Index order matches the springs and wheel meshes, rear pair before
// front pair, left before right. Loads are fractions of supported weight.
// Pitch and roll transfer load between axles/sides. The remaining twist
// moves load between diagonals without adding to either axle or side.
export function contactLoads(v,road){
  const front=v.frontLoad,right=v.sideLoad??.5
  const w=v.supported??=[0,0,0,0]
  if(road.single){
    // Only the rear pair carries lateral load transfer. Split the front
    // patch equally across its two slots so a lean cannot steer it.
    w[1]=(1-front)*right
    w[0]=(1-front)*(1-right)
    w[2]=w[3]=front*.5
  }else{
    const [a,b,c,d]=v.flex
    const twist=clamp((a+d-b-c)*.641,-.168,.168)
    w[0]=(1-front)*(1-right)+twist
    w[1]=(1-front)*right-twist
    w[2]=front*(1-right)-twist
    w[3]=front*right+twist
  }
  let total=0
  for(let i=0;i<4;i++){
    const reaches=clamp((v.flex[i]+.165)*21)
    total+=w[i]=Math.max(0,w[i])*(v.airborne?0:reaches)
  }
  const on=total>.001
  const norm=on?1/total:0
  for(let i=0;i<4;i++)w[i]*=norm
  const patch=road.patch
  let drag=0
  for(let i=0;i<4;i++)drag+=w[i]*patch[i].drag
  // Doubling the vertical load gives less than twice the useful grip.
  // A heavily loaded outside wheel cannot replace a lifted one entirely.
  const rearBias=w[1]/Math.max(.001,w[0]+w[1])
  const frontBias=w[3]/Math.max(.001,w[2]+w[3])
  const rear=(w[0]*patch[0].grip+w[1]*patch[1].grip)*(1-.49*(rearBias-.5)**2)
  const nose=(w[2]*patch[2].grip+w[3]*patch[3].grip)*(1-.49*(frontBias-.5)**2)
  // Keep the weather multiplier exactly once when replacing the initial
  // equal-weight estimate with the actual contact forces.
  const wet=road.friction
  road.frontGrip=nose*wet/front
  road.rearGrip=rear*wet/(1-front)
  road.grip=(nose+rear)*wet
  road.drag=on?drag:0
  if(road.single){
    const balance=2*w[0]*w[1]/Math.max(.001,w[0]+w[1])
    road.splitGrip=balance*(patch[1].grip-patch[0].grip)*wet
    road.splitDrag=balance*(patch[1].drag-patch[0].drag)
    return on
  }
  const left=w[0]+w[2],rightSide=w[1]+w[3]
  const dl=w[0]*patch[0].drag+w[2]*patch[2].drag
  const dr=w[1]*patch[1].drag+w[3]*patch[3].drag
  const gl=w[0]*patch[0].grip+w[2]*patch[2].grip
  const gr=w[1]*patch[1].grip+w[3]*patch[3].grip
  road.splitGrip=2*(gr*left-gl*rightSide)*wet
  road.splitDrag=2*(dr*left-dl*rightSide)
  return on
}

// Steering travel differs on the inside and outside of a tight turn.
// Both front wheels describe circles around the same point on the rear
// axle. The steering wheel in the cabin follows the centre control angle.
export function wheelSteer(angle,fit,side){
  if(fit.single)return angle
  const turn=Math.tan(angle)
  return Math.atan(turn/(1-turn*side*(fit.z-.11)/(fit.axle[1]-fit.axle[0])))
}

export function rollWheels(v,fit,rotation,lock,powerSlip,frontDrive,dt,slide=v.lateral*dt){
  const rearRadius=fit.rolling?.[0]??fit.hub,frontRadius=fit.rolling?.[1]??fit.hub
  const start=(v.travel||0)/frontRadius%TAU
  const rear=v.rearTurn??(v.travel||0)/rearRadius%TAU
  const phases=v.wheelPhases??=[rear,rear,start,start]
  for(let i=0;i<4;i++){
    const burn=v.burnAxles&(1<<(i>>1))
    if(lock&&i<2&&!burn)continue
    const side=i%2?1:-1,steer=i<2?0:wheelSteer(v.wheelAngle,fit,side)
    const track=fit.single&&i>=2?0:fit.z-.11
    const along=rotation-track*side*v.spin*dt
    const across=slide+fit.axle[i>>1]*v.spin*dt
    const slip=burn?v.burnout*dt*23:powerSlip*(i<2?1-frontDrive:frontDrive)*dt*4
    const rolling=along*Math.cos(steer)+across*Math.sin(steer)
    const radius=(i<2?rearRadius:frontRadius)*(1-.211*pressureLoss(v,fit,i))
    phases[i]=(phases[i]+(rolling+slip)/radius)%TAU
  }
  v.rearTurn=v.burnAxles&1?phases[0]:(rear+(lock?0:rotation/rearRadius))%TAU
}
