import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,mix} from '../geo.js'
import {reach} from '../grip.js'
import {barCentre,gripPoint} from './rig.js'
import {position,rotation,forward,orient,smooth,bootHeights,reachShoulders} from './limbs.js'

const up=new V(0,1,0)

// During the crossfade from the authored walk, a boot on the high
// side can sink before the lift takes its weight. Sample the existing
// sole vertices only until the four-limb solve has full control.
export function groundApproach({mesh,feet,root},g,v,b,origin,blend){
  const point=new V(),source=mesh.geometry.attributes.position
  const oy=origin.y-v.y-(v.ride||0)
  let adjustment=-Infinity
  for(const {indices,probe} of feet.legs)for(const i of indices){
    mesh.applyBoneTransform(i,point.fromBufferAttribute(source,i)).applyMatrix4(mesh.matrixWorld)
    probe[0]=v.p[0]+point.x-origin.x
    probe[1]=v.p[1]+point.z-origin.z
    adjustment=Math.max(adjustment,g.space.ground(probe,g.y)+oy+.005-point.y)
  }
  if(!Number.isFinite(adjustment))return
  root.position.y+=clamp(adjustment,-.045,.064)*smooth((blend-b.bend)/.223)
  root.updateMatrixWorld(true)
}

// Take the handlebar at its clamp and get the second hand under the
// saddle. As the bike reaches its balance point slide the leading hand
// out along the bar, release the saddle and turn towards the road.
export function liftContacts(p,b,steer=0){
  const [x,y]=barCentre(p)
  const s=b.side
  const grip=gripPoint(p,s,steer)
  const slide=smooth((b.rise-.54)/.46)
  const brace=b.hand?b.pivot:0
  return [
    [mix(x,grip[0],slide),mix(y,grip[1],slide),grip[2]*slide],
    [p.seatX-.059,p.seat+mix(p.pedal?-.026:-.041,p.pedal?-.004:.012,brace),
      s*(p.pedal?mix(.043,.062,brace):mix(.074,p.offroad?.091:.117,brace))]
  ]
}

// A signed distance clock keeps the loaded foot on the ground through
// changes of speed and plays the step backwards when backing a bike out.
function walking(h,front){
  const weight=clamp(h.kg/288),stride=1.047-.205*weight
  const phase=h.walk/stride+(front?.75:.25),t=phase-Math.floor(phase)
  const swing=clamp((t-.263)/.474)
  const arc=Math.sin(Math.PI*swing)**2*smooth(Math.abs(h.speed)/.379)
  return {x:stride*(smooth(swing)-t),lift:.087*arc,roll:(.119-.356*swing)*arc}
}

function tread(g,v,leg,goal,boot,q,side,s,step,lift,pivot,level){
  const {profile}=leg
  const a=g.space,along=v.u
  const grade=clamp((a.ground([q[0]+.17*along[0],q[1]+.17*along[1]],v.y)-
    a.ground([q[0]-.09*along[0],q[1]-.09*along[1]],v.y))/.26,-.34,.34)
  const across=clamp((a.ground([q[0]-.093*along[1],q[1]+.093*along[0]],v.y)-
    a.ground([q[0]+.093*along[1],q[1]-.093*along[0]],v.y))/.186,-.34,.34)
  const yaw=s*mix(Math.PI/2,.097,pivot)-side*.089
  boot.copy(level).multiply(new Q().setFromUnitVectors(up,new V(-grade,1,-across).normalize()))
    .multiply(new Q().setFromAxisAngle(up,yaw)).multiply(forward)
  if(step?.roll)boot.multiply(new Q().setFromAxisAngle(new V(1,0,0),step.roll))
  boot.multiply(profile.bind)
  if(profile.toe)profile.toe.quaternion.copy(profile.localToe)
  const floor=a.ground(q,v.y)
  goal.y=floor+profile.bottom*Math.hypot(1,grade,across)+.005+mix(lift,step?.lift||0,pivot)
}

// Project the pelvis into the shared reach of the four limbs. This
// respects short arms, different boot heights and low chopper seats
// without scaling bones or allowing planted feet to slide.
function balance(root,limbs,floor){
  const shift=new V(),gap=new V()
  for(let i=0;i<8;i++)for(const {from,goal,length,room} of limbs){
    gap.copy(goal).sub(from).sub(shift)
    const d=gap.length()
    if(d>length){
      shift.addScaledVector(gap,(d-length)/d)
      if(shift.y<floor)shift.y=floor
    }
    else if(room&&d<room){
      // Keep room to fold an elbow beneath a high, close bar. Move
      // across the stance rather than pulling the boots off the road.
      const span=Math.hypot(gap.x,gap.z)
      const gain=1-Math.sqrt(room*room-gap.y*gap.y)/Math.max(span,.001)
      shift.x+=gap.x*gain;shift.z+=gap.z*gain
    }
  }
  root.position.add(shift)
  root.updateMatrixWorld(true)
  return shift
}
export function liftRider(actor,g,v,p,b,level,point){
  const {root,hips,lowerBack,chest,head,name}=actor
  const {pickup:k,side:s,bend,rise,pivot}=b
  const [bar,rail]=liftContacts(p,b,b.hand?v.wheelAngle:0).map(point)
  const base=point([0,0,0])
  base.y-=v.ride||0
  const local=(x,y,z)=>new V(x,y,z).applyQuaternion(level).add(base)
  const lateral=new V(0,0,s).applyQuaternion(level)
  const stance=level.clone().multiply(new Q().setFromAxisAngle(up,s*mix(Math.PI/2,b.hand?.717:.39,pivot)))
  const face=stance.clone().multiply(forward)
  const height=bootHeights[name]
  const body=name==='hiker'?.967:name==='female-mechanic'?.899:.885
  const short=name==='female-mechanic'
  const start=Math.min(k.z-.141,p.seat+.741)
  const push=b.hand?clamp(b.hand.speed*1.16,-1,1):0
  const high=b.hand?smooth((bar.y-base.y-.833)/.368):0
  const stand=b.hand?clamp(p.handleW+.251+.087*high,.564,.739):b.clearance
  const hipX=mix(k.x,p.seatX+(b.hand?.063-.167*high+.032*push:.114),pivot)
  const stride=smooth((rise-.178)/.822)
  const ankle=mix(start,stand,stride)
  const mid=bar.clone().lerp(rail,.5)
  const handY=mid.y-base.y
  const gap=mid.clone().sub(base).dot(lateral)
  const pull=clamp(handY+.157,body-.366,body-.066)
  // A tall city bar is close to the chest. Lean into a low, loaded
  // machine, but keep the chin clear of a swept grip on full lock.
  const stretch=b.hand?(bar.x-base.x)*v.u[0]+(bar.z-base.z)*v.u[1]-p.seatX:0
  const low=smooth((stretch-.323)/.167)*smooth((.991+base.y-bar.y)/.226)
  const driving=b.hand?clamp(.396+.127*push-.329*high+.41*(.818-p.seat)+.31*(v.pitch||0)+.412*low,.093,.814):0
  const bow=mix(mix(1.287,.278,smooth((handY-.297)/.589)),driving,pivot)*bend
  const advance=clamp(ankle-gap-(short?.545:.612),-.061,.268)
  const dip=Math.sin(Math.PI*rise)*.024
  const hipY=mix(body,pull-dip,bend*(1-pivot))
  const hipZ=mix(k.z,ankle-advance*(1-pivot),bend)
  const hip=local(hipX,hipY-(b.hand?.081-.034*high:.049)*pivot,s*(hipZ-.049*pivot))
  root.quaternion.copy(face)
  root.updateMatrixWorld(true)
  const boots=actor.feet.legs.map(({boot})=>rotation(boot))
  root.position.add(hip.sub(position(hips)))
  const rest=rotation(hips)
  const stanceHip=face.clone().multiply(new Q().setFromEuler(new Euler(bow*.47,0,0)))
  orient(hips,rest.slerp(stanceHip,bend*(b.hand?1:1-pivot)))
  lowerBack.rotateX(bow*.526)
  chest.rotateX(bow*.121)
  root.updateMatrixWorld(true)
  // Look down between the hands, then up the road as the leg comes over.
  const reverse=Math.max(0,-push)
  const look=face.clone().multiply(new Q().setFromEuler(new Euler(
    .656-.327*rise+(b.hand?pivot*(.121*reverse-.129):0),-s*(.137+(b.hand?(.511-.86*reverse)*pivot:0)),0)))
  orient(head,rotation(head).slerp(look,bend*(b.hand?1:1-pivot)))
  // Alternate planted boots in two short shuffles. Keep the soles level
  // even when the frame is nearly horizontal or on a cross slope.
  const legs=actor.feet.legs.map((leg,i)=>{
    const {upper,lower,boot}=leg
    const side=i?1:-1,front=s===side
    const phase=stride*2
    const first=smooth((phase-(front?0:.316))/.684)
    const last=smooth((phase-(front?1:1.316))/.684)
    const step=(first+last)*.5
    const walk=b.hand&&pivot?walking(b.hand,front):null
    const x=mix(k.x+(front?.201:-.211),p.seatX+(walk?.x??(front?.03:-.117)),pivot)
    let z=mix(k.z+(front?-.062:.076),mix(start+(front?.026:-.088),stand+(front?-.108:.083),step),bend)
    if(walk)z=mix(z,stand+(front?.113:-.113),pivot)
    const bootGoal=local(x,height,s*z)
    const q=[v.p[0]+bootGoal.x-base.x,v.p[1]+bootGoal.z-base.z]
    const lift=Math.abs(Math.sin(2*Math.PI*step))*.051
    if(b.hand)tread(g,v,leg,bootGoal,boots[i],q,side,s,walk,lift,pivot,level)
    else bootGoal.y+=g.space.ground(q,v.y)-v.y+lift
    const knee=new V(.63,.29,side*.473).applyQuaternion(stance)
    // Knees follow the boots up the road while the shoulders stay
    // turned towards the saddle. This also clears the rear pedal.
    if(walk)knee.lerp(new V(.614,.07,side*.132-s*.043).applyQuaternion(level),pivot)
    const from=position(upper)
    const length=from.distanceTo(position(lower))+position(lower).distanceTo(position(boot))-.004
    return {from,length,goal:bootGoal,upper,lower,boot,knee,orientation:boots[i]}
  })

  const hands=actor.driver.arms.map(hand=>{
    const {side,upper,wrist}=hand
    const leading=side===s
    const hold=b.grasp*(leading||b.hand?1:1-pivot)
    const target=hand.goal.copy(leading?bar:rail)
    const shoulder=position(upper)
    const arm=target.clone().sub(shoulder).applyQuaternion(stance.clone().invert())
    const length=shoulder.distanceTo(position(wrist))+position(wrist).distanceTo(position(hand.hand))
    const pitch=Math.atan2(arm.y,Math.hypot(arm.x,arm.z))
    const yaw=-Math.atan2(arm.z,arm.x)
    const orientation=stance.clone().multiply(new Q().setFromEuler(
      new Euler(-side*Math.PI*.5,yaw,pitch,'YZX'))).multiply(hand.offset)
    if(b.hand&&pivot){
      const angle=leading?-(v.wheelAngle||0)+s*.32:s*1.849
      orientation.slerp(level.clone().multiply(new Q().setFromEuler(
        new Euler(-side*Math.PI*.5,angle,leading?-.432:-.403,'YZX'))).multiply(hand.offset),pivot)
    }
    orientation.slerp(rotation(hand.hand),1-hold)
    const goal=target.clone().sub(hand.palm.clone().applyQuaternion(orientation))
    goal.lerp(position(hand.hand),1-hold)
    const room=b.hand?pivot*(leading?.296:.257):0
    return {hand,goal,orientation,length:length-.004,hold,from:shoulder,room}
  })
  // When backing a low drop bar down a slope, fold at the waist and
  // use the clavicles before driving a bent knee into the ground.
  const shift=balance(root,[...hands,...legs],b.hand?-.123-(1-pivot):-Infinity)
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
    if(b.hand&&pivot){
      const leading=hand.side===s
      pole.lerp(new V(leading?-.166:-.339,-.212,s*(leading?.291:.154)).applyQuaternion(level),pivot)
    }
    reach(hand.upper,hand.wrist,hand.hand,goal,pole)
    if(b.hand&&pivot&&b.grasp>.4){
      // Roll a bent wrist round its fixed grip. The elbow may be much
      // closer to the bar on the inside of a turn than on the outside.
      const arm=hand.goal.clone().sub(position(hand.wrist)).normalize()
      const fingers=hand.palm.clone().applyQuaternion(orientation)
      const flex=arm.angleTo(fingers)
      if(flex>.855){
        const align=new Q().setFromUnitVectors(fingers.normalize(),arm)
        const strength=smooth((b.grasp-.4)/.6)
        orientation.premultiply(new Q().slerp(align,pivot*strength*(1-.855/flex)))
        goal.lerp(hand.goal.clone().sub(hand.palm.clone().applyQuaternion(orientation)),strength)
        reach(hand.upper,hand.wrist,hand.hand,goal,pole)
      }
    }
    orient(hand.hand,orientation)
  }
}
