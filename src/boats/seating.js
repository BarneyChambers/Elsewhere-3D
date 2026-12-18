import {Euler,Quaternion as Q,Vector3 as V} from 'three'
import {clamp,turn} from '../geo.js'
import {reach} from '../grip.js'
import {position,rotation,orient,bootHeights,reachShoulders,forward} from '../cycles/limbs.js'
import {boatRider,wheelAngle,wheelTilt} from './rig.js'

const facingBow=new Q().setFromAxisAngle(new V(0,1,0),Math.PI)

// The actor and the boat are siblings of the same rebased scene. Start
// with the hull origin and solve the pelvis before reaching for controls.
export function sitAboard(actor,g){
  const b=g.helm,seat=g.helmSeat??0
  const rig=boatRider(b.plan,seat,b.steer)
  const {root,hips,lowerBack,head,chest}=actor
  if(!rig){root.visible=false;return}
  const q=new Q().setFromEuler(new Euler(b.pitch,-b.yaw,b.roll,'YXZ'))
  const origin=root.position.clone().add(new V(b.p[0]-g.p[0],b.y-g.y,b.p[1]-g.p[1]))
  const point=p=>new V(...p).applyQuaternion(q).add(origin)
  root.quaternion.copy(q).multiply(facingBow)
  root.updateMatrixWorld(true)
  root.position.add(point(rig.p).sub(position(hips)))
  const wheel=!seat&&!b.plan.tiller
  const twist=wheel?wheelAngle(b.steer):0
  const lean=seat?.024:b.plan.layout==='race'?.29:.094
  lowerBack.rotateX(lean+Math.abs(twist)*.112)
  lowerBack.rotateY(wheel?-.127*twist:seat?0:.197)
  chest.rotateZ(-twist*.101)
  head.rotateY(-clamp(turn(b.yaw,g.camYaw),-1.3,1.3)*.63)
  head.rotateX(g.dead?.74:clamp(g.pitch*.41,-.26,.3)-.12)
  root.updateMatrixWorld(true)

  const hands=actor.driver.arms.map(hand=>{
    const {side,upper,wrist,palm}=hand
    const length=position(upper).distanceTo(position(wrist))+position(wrist).distanceTo(position(hand.hand))
    const orientation=wheel?q.clone().multiply(forward).multiply(new Q().setFromEuler(
      new Euler(twist-side*.092,0,-wheelTilt,'ZXY'))).multiply(hand.offset):rotation(hand.hand)
    const target=point(side>0?rig.rightHand:rig.leftHand)
    const goal=target.clone().sub(palm.clone().applyQuaternion(orientation))
    return {hand,goal,orientation,length}
  })
  // Start a turn by leaning over the wheel. Shorter arms also need
  // some forward travel of the shoulder girdle at full lock. Measure
  // each wrist before solving so a taller driver keeps a relaxed elbow.
  for(let i=0;wheel&&i<4;i++){
    let gap=0
    for(const {hand,goal,length} of hands){
      gap=Math.max(gap,position(hand.upper).distanceTo(goal)-length+.009)
    }
    if(gap<.003)break
    lowerBack.rotateX(Math.min(.079,gap*2.1))
    lowerBack.updateMatrixWorld(true)
  }
  reachShoulders(hands)
  for(const [i,{upper,lower,boot}] of actor.feet.legs.entries()){
    const target=point(i?rig.rightFoot:rig.leftFoot)
    target.add(new V(0,bootHeights[actor.name],.046).applyQuaternion(q))
    const rot=rotation(boot)
    reach(upper,lower,boot,target,new V(i?.081:-.081,.19,-.412).applyQuaternion(q))
    orient(boot,rot)
  }
  for(const {hand,goal,orientation} of hands){
    const pole=new V(hand.side*.185,-.31,.148).applyQuaternion(q)
    reach(hand.upper,hand.wrist,hand.hand,goal,pole)
    orient(hand.hand,orientation)
  }
}
