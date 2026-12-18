import {fitRider} from './cycles/rider.js'
import {isBike} from './cycles/catalogue.js'
import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {carDoors,ease,latchPoint} from './boarding.js'
import {coachPlan,driverMount} from './coach/plan.js'
import {decay,clamp,turn,heading,sub,lerp,mix} from './geo.js'
import {reach,palmSocket} from './grip.js'
import {selector,lever,clutch} from './gearbox.js'
import {cabins,shiftPoint,ringPoint,wheelCenter,wheelTilt,turnRange,rim} from './cabin.js'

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
    const {root,hips}=actor,b=g.board,v=g.vehicles[g.driving||b.id]
    if(isBike(v)){
      fitRider(this,actor,g,v,coachPlan(v),new Q().setFromEuler(carRotation(v)),dt)
      actor.bend.setScalar(b?.bike?.31+.6*b.hold:.91)
      actor.feet.reset()
      actor.swing.reset()
      actor.phase=actor.lastSpeed=actor.speed=actor.move=actor.jog=actor.sprint=0
      actor.motion=null;actor.lastYaw=g.yaw
      return
    }
    const cushion=driverMount(v)
    const hip=g.passenger?[cushion[0],cushion[1],-cushion[2]]:cushion
    const [forward,height]=adjust[actor.name]
    const steer=(v.steer||0)*turnRange
    const shift=g.passenger||b||g.dead?0:selector(v)
    this.brake=decay(this.brake,v.brake?1:0,10,dt)
    const glance=clamp(turn(v.yaw,g.camYaw),-1,1)
    this.look=decay(this.look,glance*.65+steer*.37,9,dt)
    const seated=b?b.seated:1
    actor.head.rotateY((-this.look-(g.passenger?.061:.164))*seated)
    actor.head.rotateX((-.042+this.brake*.046)*seated)
    actor.lowerBack.rotateX((.119+this.brake*.101)*seated)
    actor.chest.rotateZ(-steer*.048+.046*shift)
    if(g.dead){
      const drop=clamp((g.time-g.deathTime)*1.52)
      actor.head.rotateX(.54*drop);actor.chest.rotateX(.33*drop)
    }
    const q=new Q().setFromEuler(carRotation(v))
    const footOrigin=root.position.clone()
    const origin=footOrigin.clone().add(new V(v.p[0]-g.p[0],v.y-g.y+(v.ride||0),v.p[1]-g.p[1]))
    if(v.tumble){
      origin.x-=v.u[1]*v.tumble.offset
      origin.z+=v.u[0]*v.tumble.offset
    }
    const at=p=>p.applyQuaternion(q).add(origin)
    const hipGoal=at(new V(hip[0]+forward,hip[1]+height,hip[2]))
    root.quaternion.copy(q).multiply(bodyAxis)
    if(b){
      const f=b.progress
      const yaw=b.yaw+turn(b.yaw,b.direction??heading(sub(b.goal,b.p))+(b.exit?Math.PI:0))*b.stepping
      const outward=-1.16*(1-ease((f-.22)/.16))+.91*ease((f-.298)/.18)*(1-ease((f-.536)/.265))
      const reachYaw=v.yaw+outward*b.side
      const angle=yaw+turn(yaw,reachYaw)*ease((b.approach-.64)/.36)
      const stand=new Q().setFromEuler(new Euler(0,Math.PI-angle,0))
      root.quaternion.slerp(stand,1-seated)
      const p=b.walk??lerp(b.p,b.goal,b.approach)
      root.position.set(footOrigin.x+p[0]-g.p[0],g.space.ground(p),footOrigin.z+p[1]-g.p[1])
      const duck=ease((f-.206)/.253)*(1-ease((f-.583)/.22))
      const short=cabins[b.k].sill<1.109
      actor.lowerBack.rotateX(duck*(short?.601:.21))
      actor.head.rotateX(duck*.19)
      actor.chest.rotateZ(-b.side*duck*.173)
      root.updateMatrixWorld(true)
      const outside=pos(hips)
      // The source walk has fore/aft hip motion. Anchor the pelvis on
      // the approach line when stepping back out of the footwell.
      outside.x=mix(outside.x,root.position.x,b.stepping)
      outside.z=mix(outside.z,root.position.z,b.stepping)
      hipGoal.lerp(outside,1-seated)
      // Lower the head by folding the spine. Keep the pelvis high enough
      // for the legs to clear the sill before settling into a low seat.
      hipGoal.y+=duck*(short?.092:b.k===3?.253:.167)
      const standHeight=actor.name==='hiker'?.967:actor.name==='fisherman'?.885:.899
      const ceiling=root.position.y+standHeight
      hipGoal.y-=Math.max(0,hipGoal.y-ceiling)*ease((f-.191)/.092)*(1-ease((f-.437)/.106))
    }
    root.updateMatrixWorld(true)
    root.position.add(hipGoal.sub(pos(hips)))
    root.updateMatrixWorld(true)
    const wheel=new V(...wheelCenter(hip,cabins[v.model||0].column))
    for(let i=0;i<2;i++){
      const {upper,lower,boot}=actor.feet.legs[i]
      const leg=rotation(boot)
      const press=g.passenger||b?0:i===1?this.brake:clutch(v)
      const foot=new V(hip[0]+.565+press*.05,Math.max(.281,hip[1]-.346)-.022*press,hip[2]+(i?.136:-.125)-press*.061)
      let target=at(foot)
      if(b){
        const lead=(i===0)===(b.side===1)
        const t=ease((b.progress-(lead?.322:.478))/(lead?.309:.343))
        if(!t&&b.progress<.158)continue
        const [tail]=b.mount??carDoors[b.k]
        const step=at(new V(tail+(lead?.119:-.091),0,b.side*(lead?1.266:1.564)))
        step.y=g.space.ground(b.goal)+(actor.name==='female-mechanic'?.141:.159)
        const arc=ease((t-.042)/.958)
        step.lerp(target,arc)
        step.y+=Math.sin(Math.pow(t,.83)*Math.PI)*(cabins[b.k].sill<1.109?.356:b.k===3?.683:.505)
        const plant=ease((b.progress-.174)/.113)
        target=pos(boot).lerp(step,plant)
        const floor=g.space.ground(b.goal)+(actor.name==='female-mechanic'?.141:.158)
        target.y=Math.max(target.y,floor)
      }
      reach(upper,lower,boot,target,new V(.28,.17,i?.051:-.051).applyQuaternion(q))
      place(boot,leg)
    }
    if(b&&b.progress<.493){
      let depth=0
      const p=new V(),mesh=actor.mesh,src=mesh.geometry.attributes.position
      for(const leg of actor.feet.legs)for(const j of leg.indices){
        mesh.applyBoneTransform(j,p.fromBufferAttribute(src,j)).applyMatrix4(mesh.matrixWorld)
        const surface=g.space.ground([p.x-footOrigin.x+g.p[0],p.z-footOrigin.z+g.p[1]])
        depth=Math.max(depth,surface-p.y)
      }
      if(depth>0){
        root.position.y+=depth*(1-ease((b.progress-.432)/.061))
        root.updateMatrixWorld(true)
      }
    }
    for(const hand of this.arms){
      if(g.passenger&&(!b||b.progress>.577)){
        const target=at(new V(hip[0]+.35,hip[1]+.172,hip[2]+hand.side*.16))
        reach(hand.upper,hand.wrist,hand.hand,target,new V(-.097,-.25,hand.side*.121).applyQuaternion(q),b?ease((b.progress-.577)/.291):1)
        continue
      }
      const {side}=hand,angle=steer+side*1.476
      const target=hand.goal.copy(at(new V(...ringPoint(rim,angle)).add(wheel)))
      let orientation=q.clone().multiply(new Q().setFromEuler(new Euler(steer-side*.0948,0,-wheelTilt,'ZXY'))).multiply(hand.offset)
      if(shift&&side===-1){
        const tilt=lever(v)*.311
        const p=at(new V(...shiftPoint(hip,tilt)))
        target.lerp(p,shift)
        target.y+=.053*Math.sin(shift*Math.PI)
        const hold=q.clone().multiply(new Q().setFromEuler(new Euler(.517,.135,tilt-.682,'ZXY'))).multiply(hand.offset)
        orientation.slerp(hold,shift)
      }
      let weight=1
      if(b){
        const f=b.progress
        const handle=side===b.side?ease(f/.127)*(1-ease((f-.27)/.168)):0
        weight=Math.max(handle,b.hold)
        if(!weight)continue
        if(handle){
          target.copy(at(new V(...latchPoint(b))))
          orientation=q.clone().multiply(new Q().setFromEuler(new Euler(.13,b.side*1.11,-.624,'YXZ'))).multiply(hand.offset)
        }
        orientation=rotation(hand.hand).slerp(orientation,weight)
      }
      const goal=target.clone().sub(hand.palm.clone().applyQuaternion(orientation))
      if(weight<1)goal.lerp(pos(hand.hand),1-weight)
      const hint=new V(.052,-.35,side*.084).applyQuaternion(q)
      reach(hand.upper,hand.wrist,hand.hand,goal,hint,weight)
      place(hand.hand,orientation)
    }
    actor.bend.setScalar(g.passenger?.281:b?mix(.265,.879,b.hold):.879)
    actor.feet.reset()
    actor.swing.reset()
    actor.phase=actor.lastSpeed=actor.speed=actor.move=actor.jog=actor.sprint=0
    actor.motion=null;actor.lastYaw=g.yaw
  }
}

