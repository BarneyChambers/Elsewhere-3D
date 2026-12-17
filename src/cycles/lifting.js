import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,mix} from '../geo.js'
import {reach} from '../grip.js'
import {barCentre,gripPoint} from './rig.js'
import {position,rotation,forward,orient,smooth,bootHeights,reachShoulders} from './limbs.js'

const up=new V(0,1,0)

// Take the handlebar at its clamp and get the second hand under the
// saddle. As the bike reaches its balance point slide the leading hand
// out along the bar, release the saddle and turn towards the road.
export function liftContacts(p,b){
  const [x,y]=barCentre(p)
  const s=b.side
  const grip=gripPoint(p,s,0)
  const slide=smooth((b.rise-.54)/.46)
  return [
    [mix(x,grip[0],slide),mix(y,grip[1],slide),grip[2]*slide],
    [p.seatX-.059,p.seat-(p.pedal?.026:.041),s*(p.pedal?.043:.074)]
  ]
}

// Project the pelvis into the shared reach of the four limbs. This
// respects short arms, different boot heights and low chopper seats
// without scaling bones or allowing planted feet to slide.
function balance(root,limbs){
  const shift=new V(),gap=new V()
  for(let i=0;i<8;i++)for(const {from,goal,length} of limbs){
    gap.copy(goal).sub(from).sub(shift)
    const d=gap.length()
    if(d>length)shift.addScaledVector(gap,(d-length)/d)
  }
  root.position.add(shift)
  root.updateMatrixWorld(true)
  return shift
}
export function liftRider(actor,g,v,p,b,level,point){
  const {root,hips,lowerBack,chest,head,name}=actor
  const {pickup:k,side:s,bend,rise,pivot}=b
  const [bar,rail]=liftContacts(p,b).map(point)
  const base=point([0,0,0])
  base.y-=v.ride||0
  const local=(x,y,z)=>new V(x,y,z).applyQuaternion(level).add(base)
  const lateral=new V(0,0,s).applyQuaternion(level)
  const stance=level.clone().multiply(new Q().setFromAxisAngle(up,s*mix(Math.PI/2,.39,pivot)))
  const face=stance.clone().multiply(forward)
  const height=bootHeights[name]
  const body=name==='hiker'?.967:name==='female-mechanic'?.899:.885
  const short=name==='female-mechanic'
  const start=Math.min(k.z-.141,p.seat+.741)
  const stand=b.clearance
  const hipX=mix(k.x,p.seatX+.114,pivot)
  const stride=smooth((rise-.178)/.822)
  const ankle=mix(start,stand,stride)
  const mid=bar.clone().lerp(rail,.5)
  const handY=mid.y-base.y
  const gap=mid.clone().sub(base).dot(lateral)
  const pull=clamp(handY+.157,body-.366,body-.066)
  const bow=mix(1.287,.278,smooth((handY-.297)/.589))*(1-pivot)*bend
  const advance=clamp(ankle-gap-(short?.545:.612),-.061,.268)
  const dip=Math.sin(Math.PI*rise)*.024
  const hipY=mix(body,pull-dip,bend*(1-pivot))
  const hipZ=mix(k.z,ankle-advance*(1-pivot),bend)
  const hip=local(hipX,hipY-.049*pivot,s*(hipZ-.049*pivot))
  root.quaternion.copy(face)
  root.updateMatrixWorld(true)
  const boots=actor.feet.legs.map(({boot})=>rotation(boot))
  root.position.add(hip.sub(position(hips)))
  const rest=rotation(hips)
  const stanceHip=face.clone().multiply(new Q().setFromEuler(new Euler(bow*.47,0,0)))
  orient(hips,rest.slerp(stanceHip,bend*(1-pivot)))
  lowerBack.rotateX(bow*.526)
  chest.rotateX(bow*.121)
  root.updateMatrixWorld(true)
  // Look down between the hands, then up the road as the leg comes over.
  const look=face.clone().multiply(new Q().setFromEuler(new Euler(.656-.327*rise,-s*.137,0)))
  orient(head,rotation(head).slerp(look,bend*(1-pivot)))
  // Alternate planted boots in two short shuffles. Keep the soles level
  // even when the frame is nearly horizontal or on a cross slope.
  const legs=actor.feet.legs.map(({upper,lower,boot},i)=>{
    const side=i?1:-1,front=s===side
    const phase=stride*2
    const first=smooth((phase-(front?0:.316))/.684)
    const last=smooth((phase-(front?1:1.316))/.684)
    const step=(first+last)*.5
    const x=mix(k.x+(front?.201:-.211),p.seatX+(front?.03:-.117),pivot)
    const z=mix(k.z+(front?-.062:.076),mix(start+(front?.026:-.088),stand+(front?-.108:.083),step),bend)
    const bootGoal=local(x,height,s*z)
    const q=[v.p[0]+bootGoal.x-base.x,v.p[1]+bootGoal.z-base.z]
    const y=g.space.ground(q,v.y)
    bootGoal.y+=y-v.y+Math.abs(Math.sin(2*Math.PI*step))*.051
    const knee=new V(.63,.29,side*.473).applyQuaternion(stance)
    const from=position(upper)
    const length=from.distanceTo(position(lower))+position(lower).distanceTo(position(boot))-.004
    return {from,length,goal:bootGoal,upper,lower,boot,knee,orientation:boots[i]}
  })

  const hands=actor.driver.arms.map(hand=>{
    const {side,upper,wrist}=hand
    const leading=side===s
    const hold=b.grasp*(leading?1:1-pivot)
    const target=hand.goal.copy(leading?bar:rail)
    const shoulder=position(upper)
    const arm=target.clone().sub(shoulder).applyQuaternion(stance.clone().invert())
    const length=shoulder.distanceTo(position(wrist))+position(wrist).distanceTo(position(hand.hand))
    const pitch=Math.atan2(arm.y,Math.hypot(arm.x,arm.z))
    const yaw=-Math.atan2(arm.z,arm.x)
    const orientation=stance.clone().multiply(new Q().setFromEuler(
      new Euler(-side*Math.PI*.5,yaw,pitch,'YZX'))).multiply(hand.offset)
    orientation.slerp(rotation(hand.hand),1-hold)
    const goal=target.clone().sub(hand.palm.clone().applyQuaternion(orientation))
    goal.lerp(position(hand.hand),1-hold)
    return {hand,goal,orientation,length:length-.004,hold,from:shoulder}
  })
  const shift=balance(root,[...hands,...legs])
  // A releasing hand follows the shoulder as the weight shifts. Keeping
  // an old world-space target here would pop the wrist at release.
  for(const arm of hands)arm.goal.addScaledVector(shift,1-arm.hold)
  for(const {upper,lower,boot,goal,knee,orientation} of legs){
    reach(upper,lower,boot,goal,knee)
    orient(boot,orientation)
  }
  reachShoulders(hands)
  for(const {hand,goal,orientation} of hands){
    const pole=new V(-.08,-.29,hand.side*.301).applyQuaternion(stance)
    reach(hand.upper,hand.wrist,hand.hand,goal,pole)
    orient(hand.hand,orientation)
  }
}
