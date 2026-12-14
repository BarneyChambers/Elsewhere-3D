import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {decay,clamp,turn} from './geo.js'
import {reach,palmSocket} from './grip.js'
import {cabins,ringPoint,wheelCenter,wheelTilt,turnRange,rim} from './cabin.js'

const pos=b=>new V().setFromMatrixPosition(b.matrixWorld)
const rotation=b=>new Q().setFromRotationMatrix(b.matrixWorld)
const bodyAxis=new Q().setFromAxisAngle(new V(0,1,0),Math.PI/2)
const adjust={hiker:[0,0],'female-mechanic':[.034,.038],fisherman:[.015,-.018]}

export function carRotation(v,e=new Euler()){
  return e.set(v.bank||0,-Math.atan2(v.u[1],v.u[0]),v.pitch||0,'YZX')
}
function place(bone,q){
  bone.quaternion.copy(rotation(bone.parent).invert().multiply(q)).normalize()
  bone.updateMatrixWorld(true)
}
function arm(actor,side){
  const name=side===1?'Right':'Left'
  const hand=actor.root.getObjectByName(name+'Hand'),wrist=hand.parent
  const {a,b,c,palm}=palmSocket(actor.name,side)
  const s=actor.mesh.skeleton,bind=s.boneInverses[s.bones.indexOf(hand)]
  const axis=new Q().setFromRotationMatrix(new Matrix4().makeBasis(a,b,c))
  const origin=new Q().setFromRotationMatrix(bind)
  return {side,hand,wrist,upper:wrist.parent,palm:palm.applyQuaternion(origin),
    offset:axis.invert().multiply(origin.invert()),goal:new V()}
}
// Retain the movement of the authored driving clip. Place its pelvis on the
// cushion, then solve all four endpoints in the car's suspension frame.
export class Driver{
  constructor(actor){
    this.arms=[arm(actor,-1),arm(actor,1)]
    this.brake=this.look=0
  }
  fit(actor,g,dt){
    const {root,hips}=actor,v=g.vehicles[g.driving]
    const {hip}=cabins[v.model%4]
    const [forward,height]=adjust[actor.name]
    const steer=(v.steer||0)*turnRange
    this.brake=decay(this.brake,v.brake?1:0,10,dt)
    const glance=clamp(turn(v.yaw,g.camYaw),-1,1)
    this.look=decay(this.look,glance*.65+steer*.37,9,dt)
    actor.head.rotateY(-this.look)
    actor.head.rotateX(-.042+this.brake*.046)
    actor.lowerBack.rotateX(.119+this.brake*.101)
    actor.chest.rotateZ(-steer*.048)
    if(g.dead){
      const drop=clamp((g.time-g.deathTime)*1.52)
      actor.head.rotateX(.54*drop);actor.chest.rotateX(.33*drop)
    }
    const q=new Q().setFromEuler(carRotation(v))
    const origin=root.position.clone()
    origin.y+=v.y-g.y+(v.ride||0)
    const at=p=>p.applyQuaternion(q).add(origin)
    const hipGoal=at(new V(hip[0]+forward,hip[1]+height,hip[2]))
    root.quaternion.copy(q).multiply(bodyAxis)
    root.updateMatrixWorld(true)
    root.position.add(hipGoal.sub(pos(hips)))
    root.updateMatrixWorld(true)
    const wheel=new V(...wheelCenter(hip))
    for(let i=0;i<2;i++){
      const {upper,lower,boot}=actor.feet.legs[i]
      const leg=rotation(boot)
      const press=i===1?this.brake:0
      const foot=new V(hip[0]+.565+press*.05,Math.max(.281,hip[1]-.346)-.022*press,hip[2]+(i?.136:-.125)-press*.061)
      reach(upper,lower,boot,at(foot),new V(.28,.17,i?.051:-.051).applyQuaternion(q))
      place(boot,leg)
    }
    for(const hand of this.arms){
      const {side}=hand,angle=steer+side*1.476
      const target=hand.goal.copy(at(new V(...ringPoint(rim,angle)).add(wheel)))
      const orientation=q.clone().multiply(new Q().setFromEuler(new Euler(steer-side*.0948,0,-wheelTilt,'ZXY'))).multiply(hand.offset)
      const goal=target.clone().sub(hand.palm.clone().applyQuaternion(orientation))
      const hint=new V(.052,-.35,side*.084).applyQuaternion(q)
      reach(hand.upper,hand.wrist,hand.hand,goal,hint)
      place(hand.hand,orientation)
    }
    actor.bend.set(.879,.879)
    actor.feet.reset()
    actor.swing.reset()
    actor.phase=actor.lastSpeed=actor.speed=actor.move=actor.jog=actor.sprint=0
    actor.motion=null;actor.lastYaw=g.yaw
  }
}

