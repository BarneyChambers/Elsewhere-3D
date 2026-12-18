import {Vector3 as V,Quaternion as Q,Matrix4} from 'three'
import {reach} from './grip.js'
import {clamp,TAU} from './geo.js'
import {strides} from './infected-motion.js'
import {Form} from './infected-form.js'
import {boot} from './infected-body.js'

// Offline only. Work in metres and character space so all four proportions
// use the same contact speeds, with reach bounded by each actual skeleton.
const X=new V(1,0,0),Y=new V(0,1,0),Z=new V(0,0,1)
const at=joint=>new V().setFromMatrixPosition(joint.matrixWorld)
const axis=(n,a)=>new Q().setFromAxisAngle(n,a)
const smooth=t=>clamp(t)**2*(3-2*clamp(t))
// The two silhouettes of each sex carry opposite leading hands. Changing
// the manner of pursuit can also change the side bearing the weak leg.
const leads=[[1,-1,-1,1],[1,1,-1,-1],[-1,-1,1,1]]
export const leadSide=(style,model)=>leads[style][model]

export function turnBone(joint,rotation){
  const parent=joint.parent.getWorldQuaternion(new Q())
  joint.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize()
  joint.updateMatrixWorld(true)
}

// Redirect the bind-space face axis through both cervical pivots. A turn
// about the skull alone pinches the jaw into collars on a stooped rig.
export function followGaze({head,neck,inverse},aim){
  const frame=head.matrixWorld.clone().multiply(inverse)
  const forward=new V(0,0,1).transformDirection(frame)
  const turn=new Q().setFromUnitVectors(forward,aim.normalize())
  const neckTurn=new Q().slerp(turn,.59)
  turnBone(neck,neckTurn)
  turnBone(head,turn.multiply(neckTurn.invert()))
}

function orient(joint,rotation){
  joint.quaternion.copy(joint.parent.getWorldQuaternion(new Q()).invert().multiply(rotation)).normalize()
  joint.updateMatrixWorld(true)
}

export function preparePursuit(body,model){
  const {hips,mesh,arms,legs}=body
  const sk=mesh.skeleton
  const inverse=b=>sk.boneInverses[sk.bones.indexOf(b)]
  const bind=b=>inverse(b).clone().invert()
  body.height=new V().setFromMatrixPosition(bind(hips)).y
  for(const leg of legs){
    leg.toe=leg.foot.children.find(b=>b.name.endsWith('ToeBase'))
    leg.neutral=new Q().setFromRotationMatrix(bind(leg.foot))
    leg.toeRest=leg.neutral.clone().invert().multiply(new Q().setFromRotationMatrix(bind(leg.toe)))
    leg.length=leg.foot.position.length()+leg.knee.position.length()
    // Capture the actual replacement tread, including the toe weights.
    // Old GLB heels can also be weighted to a moving shin, so measuring
    // their bounds before IK can leave a visible gap after retargeting.
    const form=new Form(sk,model,0)
    boot(form,leg.side>0?'Left':'Right',leg.side)
    leg.tread=[]
    for(const [i,p] of form.points.entries())if(p.y<12){
      leg.tread.push({point:p.multiplyScalar(.001),toe:form.rig[i*4+2]})
    }
    leg.footInverse=inverse(leg.foot)
    leg.toeInverse=inverse(leg.toe)
  }
  for(const {side} of legs){
    const arm=arms[side===1?0:1]
    arm.span=arm.elbow.position.length()+arm.hand.position.length()
    // Match the finger axis and thumb edge on the actual replacement hands.
    const along=new V(.298*side,-1,[.065,.129,.307,.105][model]).normalize()
    const palm=new V(-side,-.298,0).normalize()
    const neutral=new Matrix4().makeBasis(along,palm,new V().crossVectors(along,palm))
    arm.palmBind=new Q().setFromRotationMatrix(neutral.invert().multiply(bind(arm.hand)))
  }
}

// Signed key offsets from mid-support, measured in 36ths of a stride.
// The two middle knots on the ground have the same tangent as the foot
// speed on approach and release. Between steps the leg trails, folds,
// passes close to the ground, then reaches ahead for the heel strike.
const ankle=[
  // key, fore/aft (in steps per key), tangent, sole clearance, pitch
  [-4,4,-1,0,-.066],[-2,2,-1,0,0],[2,-2,-1,0,.026],[4,-4,-1,0,.311],
  [8.5,-5.86,0,.051,1.041],[13,-5.31,.31,.145,1.38],[18,-3.1,.71,.143,1.107],
  [23,1.03,.92,.104,.473],[28,4.49,.31,.065,-.127],[30,4.91,-.15,.028,-.171],
  [32,4,-1,0,-.066]
]
function footArc(t){
  // Cubic Hermite interpolation: prescribed speed on z, centred tangents
  // for lift and heel roll. Use the same neighbours over the loop boundary.
  let k=0
  while(t>ankle[k+1][0])k++
  const a=ankle[k],b=ankle[k+1],span=b[0]-a[0],u=(t-a[0])/span
  const d=u*u*(3-2*u),out=u*(1-u)**2*span,into=u*u*(u-1)*span
  const tangent=(i,j)=>{
    const before=i?ankle[i-1]:ankle.at(-2),after=ankle[i+1]||ankle[1]
    return (after[j]-before[j])/((after[0]-before[0]+36)%36)
  }
  const sample=j=>a[j]*(1-d)+b[j]*d+out*tangent(k,j)+into*tangent(k+1,j)
  return {z:a[1]*(1-d)+b[1]*d+out*a[2]+into*b[2],lift:Math.max(0,sample(3)),pitch:sample(4)}
}

function footwork(body,style,clip,lead,key,beat,delay){
  const {legs,hips,height}=body
  const heavy=style===0,uneven=style===1,fast=clip===3
  const width=heavy?.17:uneven?.125:.083
  const load=Math.cos(beat)
  const push=Math.sin(beat-.12)**2
  const weak=uneven?lead*load:0
  hips.position.x=(heavy?.053:uneven?.066:.016)*load
  const neutral=(heavy?.812:uneven?.857:.865)+push*(fast?.087:.069)
  hips.position.y=height*(neutral-.034*weak)
  hips.position.z=-.057-.018*Math.sin(beat*2-.11)+weak*.019
  hips.updateWorldMatrix(true,true)
  const stride=strides[clip]/36
  for(const leg of legs){
    const {side,foot,toe,goal,rotation,thigh}=leg
    const t=(key-(side<0?18:0)-side*delay+40)%36-4
    const {z,lift,pitch}=footArc(t)
    // The hitching leg catches late, barely clearing the street. Keep the
    // opposite heel high to read as a recovery rather than a mirrored limp.
    const scuff=uneven&&side===lead
    const free=smooth((Math.min(t,36-t)-4)/7)
    const flick=free*(scuff?-.41:fast?.067:-.135)
    const angle=pitch+flick
    rotation.copy(axis(Y,side*((heavy?.102:.044)+free*(scuff?.257:.07))))
      .multiply(axis(X,angle)).multiply(leg.neutral)
    orient(foot,rotation)
    toe.quaternion.copy(leg.toeRest).premultiply(leg.neutral.clone().invert()
      .multiply(axis(X,-.38*smooth(angle/.8))).multiply(leg.neutral))
    toe.updateMatrixWorld(true)
    // Measure the skinned heel and toe *after* roll, before the two-bone
    // solve. Carry the rotation through the solver to preserve that contact.
    let floor=Infinity
    const heelPose=foot.matrixWorld.clone().multiply(leg.footInverse)
    const toePose=toe.matrixWorld.clone().multiply(leg.toeInverse)
    const v=new V()
    for(const probe of leg.tread){
      const heel=v.copy(probe.point).applyMatrix4(heelPose).y
      floor=Math.min(floor,heel+probe.toe*(v.copy(probe.point).applyMatrix4(toePose).y-heel))
    }
    // Tuck the heel as the body passes over the toes. A long, straight
    // trailing leg would lift both feet too far for the apex of the run.
    const tuck=smooth((t-4)/4)*smooth((18-t)/6)
    const pass=smooth((t-12)/5)*smooth((26-t)/5)
    const clearance=lift*(fast?1:.71)*(scuff?.43:heavy?.71:.83)
      +pass*(scuff?0:heavy?.012:.061)
    goal.y=at(foot).y-floor+.003+clearance
    goal.x=side*(width+free*(scuff?.079:heavy?.036:.017))
    const roll=clamp(angle,-.17,.39)*.126*(1-free)
    goal.z=-.059+z*stride+free*(scuff?.062:.015)+roll+tuck*(heavy?.052:.087)
    // Ease into extension. Shorter legs have to fold earlier in flight,
    // never yank the pelvis down to reach the other rig's heel position.
    const hip=at(thigh),d=hip.distanceTo(goal),slack=.059
    const stretch=d-(leg.length-slack-.007)
    if(stretch>0)goal.lerp(hip,(stretch-slack*Math.tanh(stretch/slack))/d)
  }
  for(const {side,thigh,knee,foot,goal,rotation} of legs){
    reach(thigh,knee,foot,goal,new V(side*(heavy?.15:.085),0,.72))
    orient(foot,rotation)
  }
}

// Author the reach in a shoulder-relative frame. The hands fire in
// opposition to the loaded leg, but the elbow opens before the wrist
// catches up. The weak arm in a hitch swings by its own momentum.
function grasp(arm,style,side,lead,beat,clip,accent){
  const {upper,elbow,hand,span}=arm
  const main=side===lead
  // The carried arm hangs on the catch, the other comes through late.
  // Warp just the reach. The feet stay on the distance clock.
  const swing=beat+(side>0?Math.PI:0)
  const drive=swing+(main?.16:-.21)+.23*Math.sin(swing-.9)
  const wind=Math.sin(drive+.45)
  const sweep=Math.cos(drive+.43)
  const open=.5+.5*sweep
  const recoil=Math.sin(2*drive-.93)
  let spread,high,forward,droop
  if(style===0){
    // A clubbing overhand pull. One hand stays high like a hook while
    // the trailing arm rakes out along the ribs to arrest the fall.
    spread=(main?.244:.325)-.114*sweep-.094*wind
    high=(main?-.114:-.628)+.337*sweep-.206*wind+.078*recoil
    forward=(main?.618:.24)+(main?.255:.523)*sweep
    droop=.537+.19*wind
  }else if(style===1){
    // A carried shoulder and a limp, back-swept hand. Keep a visible
    // gap at the elbow when the trailing foot passes under the pelvis.
    spread=main?.419-.164*wind:.29-.218*sweep
    high=main?-.821+.091*wind:-.234+.254*sweep-.21*wind
    forward=main?-.344+.353*Math.cos(drive-.52):.497+.342*sweep
    droop=main?.56:.526+.174*wind
  }else{
    // Both hands scoop towards the target, offset in time and depth.
    // Open on the recovery, converge on the reach, drop to catch again.
    spread=.124-.256*sweep-.096*wind
    high=(main?.239:-.083)+.277*sweep-.184*wind+.057*recoil
    forward=(main?.846:.802)+.168*sweep
    droop=.604+.19*wind
  }
  const hook=style===1?!main:main
  high+=accent+(clip===3?.062:-.046)
  if(clip===1){
    // Feel ahead with a bent wrist. Let the other hand hang by the
    // thigh on the heavy walk. Keep both out in the grasping gait.
    high=.69*high+(hook?.026:style===2?-.188:-.304)
    if(hook)forward=.64+.38*forward
    else forward*=.831
    droop+=hook?.243:.086
  }else if(hook){
    forward+=.096
    droop+=.125*recoil
  }
  const shoulder=at(upper)
  const offset=new V(side*spread,high,forward)
  // Ease to a bent-arm limit, never through a straight elbow.
  const r=offset.length()
  if(r>.837)offset.multiplyScalar((.837+.122*Math.tanh((r-.837)/.122))/r)
  const target=shoulder.clone().addScaledVector(offset,span)
  reach(upper,elbow,hand,target,new V(side*(.75-.29*open),-.53,-.676))
  const fingers=at(hand).sub(at(elbow)).normalize()
  fingers.add(new V(-side*(.146+.054*wind),-droop,.106*recoil)).normalize()
  const palm=new V(-side,-.38*open,.189*wind)
  palm.addScaledVector(fingers,-palm.dot(fingers)).normalize()
  const basis=new Matrix4().makeBasis(fingers,palm,new V().crossVectors(fingers,palm))
  orient(hand,new Q().setFromRotationMatrix(basis).multiply(arm.palmBind))
}

export function pursue(body,style,model,clip,key,delay){
  const {head,neck,lower,back,arms}=body
  const lead=leadSide(style,model),fast=clip===3
  const beat=TAU*(key-delay*Math.cos(key*TAU/36))/36
  if(clip!==1)footwork(body,style,clip,lead,key,beat,delay)
  const accent=[.031,-.027,-.072,.074][model]
  const drop=Math.cos(2*beat-.51)
  const catchUp=Math.sin(beat+.53)
  const strain=lead*Math.cos(beat-.34)
  // Buckle once per stride. The head pitches down *after* the chest,
  // then fixes on the target while the shoulder is still recovering.
  const buckle=Math.max(0,lead*Math.cos(beat-.2))**4
  const chin=Math.max(0,lead*Math.cos(beat-.67))**4
  const pitch=[.493,.581,.735][style]+(fast?.114:clip===1?-.026:0)+.058*drop-.42*accent+.136*buckle
  const list=[.102,.258,-.096][style]*lead+.138*catchUp+lead*.09*buckle
  // Retain the source pelvis and thoracic twist. Distribute the hunch
  // instead of hinging the entire upper body forward at the waist.
  const axisNow=at(neck).sub(at(lower)).normalize()
  const line=new V(Math.sin(list),Math.cos(pitch),Math.sin(pitch)).normalize()
  const bend=new Q().setFromUnitVectors(axisNow,line)
  const early=new Q().slerp(bend,.59)
  turnBone(lower,early)
  turnBone(back,bend.multiply(early.invert()))
  turnBone(back,axis(Y,.194*Math.cos(beat+.7)+(style===1?.193:.066)*lead))
  for(const [i,arm] of arms.entries()){
    const side=i?-1:1
    const pull=-side*Math.cos(beat+.81)
    const hitch=lead===side?(style===1?-.31:.11)+.118*buckle:-.106*buckle
    turnBone(arm.upper.parent,axis(Y,-side*(.231+.146*pull))
      .multiply(axis(Z,side*(.088*drop+.144*pull+hitch))))
    grasp(arm,style,side,lead,beat,clip,side===lead?accent:-accent)
  }
  // The chin dips after the shoulder takes the load, then reacquires
  // the target. Roll around the actual sightline, not the rig's local Z.
  const aim=new V(.126*Math.sin(beat-.64)+lead*(.054-.19*chin),
    -.08-.059*Math.cos(2*beat-1.19)-.23*chin-(style===1?.051*strain:0),1).normalize()
  followGaze(body,aim)
  const frame=head.matrixWorld.clone().multiply(body.inverse)
  const right=X.clone().transformDirection(frame)
  const level=new V().crossVectors(Y,aim).normalize()
  const roll=Math.atan2(right.y,right.dot(level))
  const loll=style===1?-1:1
  turnBone(head,axis(aim,lead*loll*([.212,.28,.108][style]+.197*chin-.09*strain)+.06*drop-roll))
}
