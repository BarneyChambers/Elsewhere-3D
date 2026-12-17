import {Quaternion as Q,Vector3 as V,Euler} from 'three'
import {clamp,turn,mix,decay} from './geo.js'
import {palmSocket,reach} from './grip.js'
import {Contact} from './field-pose.js'
import {blades} from './melee-kit.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const pos=bone=>new V().setFromMatrixPosition(bone.matrixWorld)
const rot=bone=>new Q().setFromRotationMatrix(bone.matrixWorld)
const at=bone=>bone.getWorldPosition(new V())
const unitRotation=(from,to,w)=>new Q().slerp(new Q().setFromUnitVectors(from.normalize(),to.normalize()),w)
function turnJoint(bone,rotation){
  const parent=rot(bone.parent)
  bone.quaternion.premultiply(parent.clone().invert().multiply(rotation).multiply(parent)).normalize()
}

// On the hiker scan, some of the backpack strap follows the upper arm.
// Restore the sleeve/torso boundary once, fading out at the shoulder seam.
// Redistribute the existing weights, keeping their sum and bind pose intact.
export function fitSleeves(mesh){
  const arm=mesh.skeleton.bones.map(b=>/Arm|Shoulder/.test(b.name))
  const {position,skinWeight,skinIndex}=mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
    const y=position.getY(i),x=Math.abs(position.getX(i))
    if(y>1.343||y<1.075||x<.085||x>.289)continue
    const edge=x-(.204+(1.217-y)*.312),sleeve=edge>0
    const w=smooth((1.343-y)/.109)*smooth(sleeve?(edge-.005)/.025:(.014-edge)/.027)
    if(!w)continue
    let main=-1
    for(let k=0;k<4;k++){
      if(arm[skinIndex.getComponent(i,k)]!==sleeve)continue
      if(main<0||skinWeight.getComponent(i,k)>skinWeight.getComponent(i,main))main=k
    }
    if(main<0||!skinWeight.getComponent(i,main))continue
    for(let k=0;k<4;k++){
      if(arm[skinIndex.getComponent(i,k)]===sleeve)continue
      const amount=skinWeight.getComponent(i,k)
      skinWeight.setComponent(i,k,amount*(1-w))
      skinWeight.setComponent(i,main,skinWeight.getComponent(i,main)+amount*w)
    }
  }
}

// Separate lower and upper tracks, keeping the hips' original rotation for
// the spine. We can redirect a swing without replacing a step or a crouch.
function source(actor,name){
  const clip=actor.clips[name],legs=[],body=[]
  let hip,root
  for(const track of clip.tracks){
    const bone=actor.root.getObjectByName(track.name.split('.')[0])
    const curve=track.createInterpolant()
    if(track.name==='Hips.position')root=curve
    else if(bone===actor.hips)hip=curve
    else (/Leg|Foot|Toe/.test(bone.name)?legs:body).push({bone,curve})
  }
  return {duration:clip.duration,root,hip,legs,body}
}
function arm(actor,side){
  const bone=n=>actor.root.getObjectByName((side>0?'Left':'Right')+n)
  const sk=actor.mesh.skeleton,hand=bone('Hand')
  const bind=sk.boneInverses[sk.bones.indexOf(hand)]
  const {a,c}=palmSocket(actor.name,-side)
  return {side,upper:bone('Arm'),elbow:bone('ForeArm'),hand,
    axis:a.transformDirection(bind),palm:c.multiplyScalar(side).transformDirection(bind),
    length:actor.name==='female-mechanic'?.096:.111}
}
function phase(a){
  const move=a.move
  const wind=clamp(a.age/move.hit)
  const recover=clamp((a.age-move.hit)/(move.end-move.hit))
  const hook=a.kind==='hook',shove=a.kind==='shove'
  const coil=Math.sin(Math.PI*clamp(wind/.769))
  const drive=smooth((wind-.286)/.714)*(1-smooth((recover-.063)/.642))
  const follow=Math.sin(Math.PI*clamp(recover/.639))
  // Each source holds its extended arm for a different length of time.
  // Map both peaks to the exact same instant the simulation tests contact.
  const peak=move.hand<0?.292:.258
  const retime=wind<1?.141*smooth(wind/.357)+(peak-.141)*smooth((wind-.357)/.643):
    peak+(.985-peak)*smooth(recover/.885)
  return {hook,shove,wind,recover,coil,drive,follow,at:shove?0:retime}
}
export class FightPose{
  constructor(actor){
    this.weapon=new MeleePose()
    this.left=source(actor,'Punch_Jab')
    this.right=source(actor,'Punch_Cross')
    this.arms=[arm(actor,1),arm(actor,-1)]
    this.neck=actor.root.getObjectByName('neck')
    this.look=actor.root.getObjectByName('headfront')
    this.heel=[new V(),new V()]
    this.center=actor.name==='hiker'?-.047:actor.name==='fisherman'?-.063:-.043
    this.reset()
  }
  reset(){this.beat=this.plant=null;this.strength=0}
  // Match the line of pelvis, chest and eyes in the survivor's frame.
  // Retargeted clips otherwise cant the hips backwards by nearly 30 degrees.
  balance(actor,g,natural,weight,lean){
    const {root,hips,lowerBack,chest,head}=actor
    const local=(x,y,z)=>new V(x,y,z).applyQuaternion(root.quaternion)
    const {drive=0,coil=0,shove=false,wind=0,recover=0}=this.beat||{}
    if(natural>.05){
      const stance=natural*weight
      for(const [i,leg] of actor.feet.legs.entries())leg.boot.getWorldPosition(this.heel[i])
      const support=hips.quaternion.clone()
      const torso=at(lowerBack).sub(at(hips))
      turnJoint(hips,unitRotation(torso,local(0,1,.094+lean*.36),stance))
      const preserve=hips.quaternion.clone().invert().multiply(support)
      for(const leg of actor.feet.legs)leg.upper.quaternion.premultiply(preserve)
      const pelvis=this.center+drive*(shove?.159:.061)-coil*.033
      hips.position.z+=(pelvis-hips.position.z)*stance
      for(const [i,leg] of actor.feet.legs.entries())this.heel[i].sub(at(leg.boot)).y=0
      this.plant={step:g.melee?.active?.step||0,weight:natural,wind,recover}
    }
    const upper=at(chest).sub(at(lowerBack))
    const sway=upper.dot(local(1,0,0))/.276
    turnJoint(lowerBack,unitRotation(upper,local(clamp(sway,-.193,.193),1,.208+lean+actor.crouch*.231),weight))
    if(shove){
      // Square the two palms to the same plane as the arms extend together.
      const span=at(this.arms[0].upper).sub(at(this.arms[1].upper))
      const yaw=Math.atan2(span.dot(local(0,0,1)),span.dot(local(1,0,0)))
      turnJoint(lowerBack,new Q().setFromAxisAngle(local(0,1,0),yaw*drive*weight))
    }
    const face=at(this.look).sub(at(head))
    const yaw=clamp(turn(g.yaw,g.camYaw),-.57,.57)*(this.beat?.17:.76)
    const tilt=clamp((g.pitch-.13)*.47,-.19,.35)
    const aim=local(-Math.sin(yaw),-.12-tilt,Math.cos(yaw))
    const align=unitRotation(face,aim,weight*.97)
    const half=new Q().slerp(align,.5)
    turnJoint(this.neck,half)
    this.neck.updateWorldMatrix(true,false)
    turnJoint(head,half)
  }
  fit(actor,g){
    this.reset()
    const a=g.melee?.active
    let weight=actor.brace
    if(!g.melee&&g.attack||weight<.001||g.interaction||g.seat||g.vault||g.evading||g.air||g.swimming)return
    const beat=this.beat=a?phase(a):null
    if(a)weight=Math.max(weight,smooth(a.age/(a.move.hit*.814)))
    const src=a?.move.hand<0?this.right:this.left
    const at=(beat?.at||0)*src.duration
    const natural=clamp(1-actor.move*.913)*(1-actor.crouch)*(actor.treads?0:1)
    const base=weight*natural
    const target=new Q()
    const hips=actor.hips
    const rest=target.fromArray(src.hip.evaluate(at))
    hips.quaternion.slerp(rest,base)
    hips.position.lerp(new V().fromArray(src.root.evaluate(at)),base)
    const adjust=hips.quaternion.clone().invert().multiply(rest)
    if(base>.001)for(const {bone,curve} of src.legs){
      bone.quaternion.slerp(target.fromArray(curve.evaluate(at)),base)
    }
    for(const {bone,curve} of src.body){
      target.fromArray(curve.evaluate(at))
      if(bone===actor.lowerBack)target.premultiply(adjust)
      bone.quaternion.slerp(target,weight)
    }
    const {lowerBack,chest,head}=actor
    const side=a?.move.hand||0
    actor.fist.value=weight*(beat?.shove?1-smooth(beat.drive*1.7):1)
    const block=g.melee?.event
    const hit=block?.kind==='guard'||block?.kind==='parry'?g.time-block.at:1
    const recoil=Math.sin(Math.PI*clamp(hit/.168))
    const breath=Math.sin(actor.breath)
    let swivel=0,lean=.057+.012*breath-recoil*.171
    if(beat){
      const {drive,coil,follow,hook,shove}=beat
      swivel=side*(coil*(hook?.375:.146)-drive*(hook?.361:.107)-follow*(hook?.417:.09))
      lean+=drive*(shove?.213:.117)-coil*(hook?.04:.091)+follow*.052
      hips.position.y-=weight*(coil*(hook?.073:.037)+drive*.012+follow*.024)
    }
    this.strength=weight
    lowerBack.rotateY(swivel*.615*weight)
    chest.rotateY(swivel*.385*weight)
    head.rotateY((-swivel*.811-clamp(turn(g.yaw,g.camYaw),-.55,.55)*.28)*weight)
    chest.rotateZ((recoil*(block?.side||0)*.103+.015*Math.sin(actor.breath*.57))*weight)
    hips.position.y+=weight*(.006*breath-.018*recoil)
    this.balance(actor,g,natural,weight,lean)
  }
  // Advance the lead boot on the approach, then let the trailing boot
  // recover. The existing foot solver still owns ground and stair contact.
  sole(leg,actor,target){
    if(!this.plant)return
    const {step,weight,wind,recover}=this.plant
    const left=!leg.offset
    const travel=Math.min(.165,step*.54)
    const lift=left?Math.sin(Math.PI*wind):Math.sin(Math.PI*clamp((recover-.09)/.756))
    const lag=left?-.118*travel*lift:travel*(1-smooth((recover-.09)/.756))
    const back=lag*weight
    const rise=lift*weight*Math.min(.09,step*.48)
    const dir=new V(0,0,-back).applyQuaternion(actor.root.quaternion).add(this.heel[left?0:1])
    target.add(dir);target.y+=rise
    leg.shadow.x+=dir.x;leg.shadow.z+=dir.z
    leg.shadow.opacity*=1-clamp(rise/.107)
  }
  // Use the actual wrist sockets after lower-body IK. The hand contacts
  // the shared world point even when a frame crosses a GPU origin rebase.
  hands(actor,g){
    const w=this.strength
    if(w<.001)return
    const root=actor.root,head=pos(actor.head)
    const a=g.melee?.active,b=this.beat
    const rotator=root.quaternion
    const local=(x,y,z)=>new V(x,y,z).applyQuaternion(rotator)
    const aimed=a?.point?new V(a.point.p[0]-g.p[0],a.point.y-g.y,a.point.p[1]-g.p[1]).add(root.position):null
    for(const {side,upper,elbow,hand,axis,length,palm} of this.arms){
      const swing=b&&(b.shove||side===a.move.hand)
      const front=side>0
      const intensity=swing?b.drive:0
      const raised=g.focus&&!g.equip.gun
      const rest=local(side*(raised?.136:.169),raised?-.021:front?-.071:-.103,front?.271:.173).add(head)
      const current=pos(hand),goal=current.clone()
      if(swing){
        const home=aimed?.clone()||local(0,(g.crouch?1.01:1.327)-g.pitch*.096,a.reach+.041).add(root.position)
        const path=local(b.shove?side*.128:b.hook?b.coil*.179-b.follow*.211:side*.019,
          b.hook?.052:b.shove?-.089:0,0)
        home.add(path)
        // Give a hook a rounded path and keep the free hand high.
        goal.lerp(rest,.487)
        if(b.hook)goal.add(local(.229*b.coil,-.143*b.coil,-.065*b.coil))
        goal.lerp(home,intensity)
      }else goal.lerp(rest,raised?.88:.686)
      goal.lerp(current,1-w)
      const away=b?.hook&&swing?.395:.106
      const hint=local(side*away,b?.hook&&swing?-.106:-.386,-.116)
      reach(upper,elbow,hand,goal,hint,w,(b?.shove?.047:length)*intensity*w)
      const original=rot(hand)
      const from=axis.clone().applyQuaternion(original)
      const aligned=pos(hand).sub(pos(elbow)).normalize()
      if(b?.shove)aligned.lerp(local(side*.128,.964,.228),smooth(intensity*1.33)).normalize()
      // Keep the authored forearm roll, aligning only the wrist direction.
      const correction=new Q().setFromUnitVectors(from,aligned)
      const amount=w*(.412+.588*intensity)
      const desired=new Q().slerp(correction,amount).multiply(original)
      if(b?.shove){
        const face=palm.clone().applyQuaternion(desired),front=local(0,0,1)
        const twist=Math.atan2(aligned.dot(front.clone().crossVectors(face,front)),face.dot(front))
        desired.premultiply(new Q().setFromAxisAngle(aligned,twist*intensity*w))
      }
      hand.quaternion.copy(rot(elbow).invert().multiply(desired)).normalize()
      hand.updateMatrixWorld(true)
    }
  }
}

// Retarget the same strike clock as combat.js after grounding and torso
// animation. The main palm is the model origin. A long haft gets a second
// constrained contact instead of dragging the free hand through the wood.
class MeleePose{
  position=new V()
  rotation=new Q()
  left=new Contact()
  right=new Contact()
  angle=new Euler()
  inverse=new Q()
  mid=new V()
  goal=new V()
  anchor=new V()
  guard=0
  fit(actor,g,dt){
    const style=blades[g.equip.blade]
    if(!style)return
    const {root,driver}=actor,[off,main]=driver.arms
    const {left,right,goal,angle,rotation,mid,anchor}=this
    const a=g.melee?.active
    const family=style.family,two=style.grip>0
    const fist=family==='fist',thrust=fist||family==='thrust'||family==='stab'
    const chop=family==='chop',saw=family==='saw',chain=family==='chain'
    const direction=a?.kind==='return'?-1:1
    const wind=a?clamp(a.age/a.move.hit):0
    const recover=a?clamp((a.age-a.move.hit)/(a.move.end-a.move.hit)):0
    const coil=Math.sin(Math.PI*(thrust?clamp(wind/.816):wind))
    const drive=smooth((wind-.266)/.734)*(1-smooth((recover-(saw?.31:.074))/.648))
    const follow=Math.sin(Math.PI*clamp(recover/(saw?.863:.738)))
    const event=g.melee?.event
    const block=event?.kind==='guard'||event?.kind==='parry'?Math.sin(Math.PI*clamp((g.time-event.at)/.236)):0
    if(this.style!==style||actor.time<=dt){this.style=style;this.guard=0}
    this.guard=decay(this.guard,g.focus?1:0,g.focus?23:17,dt)
    // Unwind the guard before the backswing, otherwise the raised grip
    // and a heavy overhead clip can pull the handle into the head.
    const guard=this.guard*(1-smooth(wind/.367)*(1-smooth((recover-.58)/.42)))
    const step=Math.sin(actor.phase)*actor.move*(1-drive)
    const sweep=thrust?.132:chop?.38:saw?.41:chain?1.64:1.27
    const lateral=direction*(follow-coil)*sweep
    const height=chop?1.49:family==='bash'?.87:thrust?.19:.44
    const buzz=saw?.006*Math.sin(g.time*101)*(1+drive):0
    root.updateMatrixWorld(true)
    mid.setFromMatrixPosition(main.upper.matrixWorld).lerp(goal.setFromMatrixPosition(off.upper.matrixWorld),.5)
    if(a?.point){
      goal.set(a.point.p[0]-g.p[0],a.point.y-g.y,a.point.p[1]-g.p[1]).add(root.position).sub(mid)
      goal.applyQuaternion(this.inverse.copy(root.quaternion).invert())
    }else goal.set(0,-.139-clamp(g.pitch,-.68,.84)*.58,1.08)
    const tilt=clamp(Math.atan2(-goal.y,goal.z),-.61,1.02)
    const aim=clamp(Math.atan2(goal.x,goal.z),-.79,.79)
    const idle=two?.287:fist?.55:chain?1.18:style.length<400?.781:.498
    const pitch=mix(idle-(saw?.54:two?1.13:1.51)*guard,tilt,drive)-height*coil+.609*height*follow
      +.063*step-.208*block+buzz
    const yaw=mix(two?.59:-.33,aim,drive)+lateral+.26*guard*(1-drive)+.061*step
    const roll=(two?.13:.21)+direction*(chop?.13:thrust?.17:1.12)*drive+.19*block+.11*follow
    rotation.setFromEuler(angle.set(pitch,yaw,roll,'YXZ')).premultiply(root.quaternion)
    const forward=mix(two?.238:.253,clamp(goal.z-style.reach,two?.192:.22,two?.411:.558),drive)
    anchor.set(mix(two?-.131:-.266,clamp(goal.x,-.29,.26),drive)+.112*lateral,
      mix((two?-.221:-.307)+.248*guard,clamp(goal.y*.43,-.36,.136),drive)
        +coil*(chop?.352:.116)-.101*follow+.017*step+.046*block+buzz,
      forward-(saw?.047:.167)*coil-.104*block+.043*guard*(1-drive)).applyQuaternion(root.quaternion).add(mid)
    // The knuckles lead with the wrist, the handles lie across the palm.
    right.prepare(main,rotation,fist?angle.set(.037,.067,0,'XYZ'):angle.set(1.09,1.39,-.163,'XYZ'),1)
    right.constrain(anchor)
    if(two){
      left.socket.set(0,saw?.126:style.n===150?.082:0,style.grip*.001)
      left.prepare(off,rotation,angle.set(-.912,-1.264,.213,'XYZ'),1)
      left.constrain(anchor);right.constrain(anchor)
    }
    right.solve(main,anchor,root,1)
    this.position.copy(main.palm).applyMatrix4(main.hand.matrixWorld)
    if(two)left.solve(off,this.position,root,1)
    actor.bend.set(two?.91:guard?.82:.51,fist?1:.913)
  }
}
