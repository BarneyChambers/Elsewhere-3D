import {Vector3 as V,Quaternion as Q,Euler,Matrix4} from 'three'
import {clamp,mix} from './geo.js'
import {garments} from './wardrobe/catalogue.js'

const angle=new Euler(0,0,0,'XYZ')
const point=new V(),normal=new V(),axis=new V(),across=new V(),joint=new V(),tangent=new V()
const matrix=new Matrix4(),turn=new Q(),body=new Q(),basis=new Q()
const roll=new Q()
const upperFrom=new Q(),lowerFrom=new Q(),handFrom=new Q()
const pi=Math.PI
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const face=(x,y,z)=>basis.setFromEuler(angle.set(x,y,z))

// A common hinge shared by the two sleeve segments avoids sudden changes
// in twist when an animated arm swings through its rest direction.
function frame(hinge,direction){
  return basis.setFromRotationMatrix(matrix.makeBasis(hinge,direction,across.crossVectors(hinge,direction)))
}
function bindFrame(orientation,to){
  const direction=to.clone().applyQuaternion(orientation).normalize()
  const hinge=new V(-1,0,0).addScaledVector(direction,direction.x).normalize()
  return frame(hinge,direction).invert().multiply(orientation).clone()
}

// The hand joint belongs to the source rig, but its visible replacement
// has a different palm plane. Measure from the wardrobe wrist in bind
// space. The closed fingers make a diagonal tunnel from index to pinkie.
class Palm{
  socket=new V()
  offset=new V()
  center=new V()
  shift=new V()
  pad=new V()
  local=new V()
  orientation=new Q()
  start=new V()
  constructor(actor,arm){
    const {hand,wrist,upper,side}=arm
    this.arm=arm
    this.original=arm.palm
    const sk=actor.mesh.skeleton
    const rest=b=>new Q().setFromRotationMatrix(sk.boneInverses[sk.bones.indexOf(b)]).invert()
    this.bind=rest(hand)
    this.relative=this.bind.clone().invert().multiply(rest(wrist))
    this.upper=bindFrame(rest(upper),wrist.position)
    this.lower=bindFrame(rest(wrist),hand.position)
    this.a=wrist.position.length()
    this.b=hand.position.length()
    this.radius=this.a+this.b-.005
    const tilt=actor.name==='female-mechanic'?.264:.33,inv=this.bind.clone().invert()
    this.axis=new V(-side*tilt,-1,.07).normalize().applyQuaternion(inv)
    this.inward=new V(side,-tilt,0).normalize().applyQuaternion(inv)
    this.knuckle=frame(this.inward,this.axis).clone().invert()
    this.span=actor.name==='female-mechanic'?.095:actor.name==='fisherman'?.097:.102
  }
  wear(state){
    const side=this.arm.side,other=side>0?'left':'right'
    const item=state?.items.find(item=>item.side!==other&&garments[item.id].slot==='gloves')
    const hard=item?.id==='mittens'||item?.id==='boxingGloves'
    const glove=this.glove=!!item
    this.calibration=face(glove?-.49:-.61,side*(glove?.145:-.142),0).clone().multiply(this.bind)
    this.pad.set(side*(hard?.067:glove?.022:.018),-this.span-(glove?.009:0),.007)
      .applyQuaternion(turn.copy(this.bind).invert())
  }
  grip(x,y,z,bend,dx=0,dy=0,dz=0){
    this.orientation.copy(face(x,y,z))
    this.bend=bend
    this.shift.set(dx,dy,dz)
  }
  change(w,x,y,z,bend,dx=0,dy=0,dz=0){
    if(w<=0)return
    this.orientation.slerp(face(x,y,z),w)
    this.bend=mix(this.bend,bend,w)
    this.shift.lerp(point.set(dx,dy,dz),w)
  }
  // Parallel-transport a low, outward elbow about the shoulder. Unlike
  // projecting a fixed hint, this pole cannot flip at a straight-down
  // reload, or pass through the chest on the way back up.
  elbow(goal,b){
    const {arm:{upper,side},a}=this
    const start=point.setFromMatrixPosition(upper.matrixWorld)
    axis.subVectors(goal,start)
    const d=clamp(axis.length(),Math.abs(a-b)+.002,a+b-.002)
    const h=(a*a-b*b+d*d)/(2*d)
    axis.normalize()
    tangent.set(0,0,1).applyQuaternion(body)
    turn.setFromUnitVectors(tangent,axis)
    normal.set(-side*this.flare,-1,0).normalize().applyQuaternion(body).applyQuaternion(turn)
    joint.copy(start).addScaledVector(axis,h).addScaledVector(normal,Math.sqrt(Math.max(0,a*a-h*h)))
    return joint
  }
  prepare(root,rotation,at){
    const {arm,orientation:q,shift,pad,socket,local}=this
    body.copy(root.quaternion)
    socket.applyQuaternion(rotation)
    shift.applyQuaternion(rotation)
    q.premultiply(rotation).multiply(this.calibration)
    // Estimate the elbow including the span of the palm. Keep the
    // knuckles within a comfortable arc of the supporting forearm.
    const goal=this.center.copy(at).add(socket).add(shift)
    const elbow=this.elbow(goal,this.b+this.span*.91)
    tangent.copy(this.axis).applyQuaternion(q)
    const line=axis.subVectors(goal,elbow).normalize()
    const flex=tangent.angleTo(line)
    const limit=this.flare>.54?.524:.42
    if(flex>limit){
      turn.setFromUnitVectors(tangent,line)
      q.premultiply(basis.identity().slerp(turn,1-limit/flex))
    }
    // Keep the model's original datum available to the pack and peers.
    // The active palm offset is released before any non-weapon pose.
    arm.palm=local.copy(pad).sub(point.copy(shift).applyQuaternion(turn.copy(q).invert()))
    this.offset.copy(local).applyQuaternion(q)
    this.center.setFromMatrixPosition(arm.upper.matrixWorld).add(this.offset).sub(socket)
  }
  constrain(at){
    const d=this.center.distanceToSquared(at)
    if(d>this.radius*this.radius)at.lerp(this.center,1-this.radius/Math.sqrt(d))
  }
  // Extend through the knuckles, then open toward the target for a
  // two-handed push. The guard rolls into the punch along the forearm.
  fist(root,goal,length,drive,shove,hook,blend,low=0){
    this.flare=.34+drive*(hook?1.31:.31)
    body.copy(root.quaternion)
    const reach=this.elbow(goal,this.b+length)
    const direction=axis.subVectors(goal,reach).normalize()
    const push=shove?smooth(drive*1.14):0
    if(push){
      tangent.set(-this.arm.side*.093,.935-.87*low,.39+.61*low).normalize().applyQuaternion(body)
      direction.lerp(tangent,push).normalize()
    }
    const spin=mix(.398,hook?1.16:pi/2,drive)
    tangent.set(0,0,1).applyQuaternion(body)
    turn.setFromUnitVectors(tangent,direction)
    normal.set(this.arm.side*Math.cos(spin),-Math.sin(spin),0).applyQuaternion(body).applyQuaternion(turn)
    this.orientation.copy(frame(normal,direction)).multiply(this.knuckle)
    const target=this.center.copy(goal).addScaledVector(direction,-mix(length,.067,push)).addScaledVector(normal,-.019*push)
    this.place(target,root,blend,0)
  }
  solve(arm,at,root,mode){
    const target=this.center.copy(at).add(this.socket).sub(this.offset)
    this.place(target,root,1,mode==='melee'?null:arm.side*1.3)
  }
  place(target,root,blend,bias){
    const {arm}=this,{upper,wrist,hand}=arm
    if(blend<1){
      upperFrom.copy(upper.quaternion)
      lowerFrom.copy(wrist.quaternion)
      handFrom.copy(hand.quaternion)
    }
    body.copy(root.quaternion)
    const elbow=this.elbow(target,this.b)
    const hinge=normal.cross(axis).normalize()
    const above=tangent.subVectors(elbow,point).normalize()
    const up=turn.copy(frame(hinge,above)).multiply(this.upper)
    const below=axis.subVectors(target,elbow).normalize()
    const down=frame(hinge,below).multiply(this.lower)
    // Share pronation between the sleeve, forearm and wrist. Measure it
    // about the forearm, with the angle seam on the back of the hand.
    const delta=body.copy(this.orientation).multiply(this.relative).multiply(roll.copy(down).invert())
    const x=delta.x*below.x+delta.y*below.y+delta.z*below.z
    const spin=2*Math.atan2(x,delta.w)-(bias??0)
    // The backhand can take a long handle across the angle seam. Blend
    // that twist toward a neutral sleeve, leaving the grasp itself exact.
    const twist=bias===null?2*Math.atan2(Math.sin(spin),1.76+Math.cos(spin)):
      clamp(Math.atan2(Math.sin(spin),Math.cos(spin))+bias,-3.17,3.17)
    up.premultiply(roll.setFromAxisAngle(above,twist*.215))
    down.premultiply(roll.setFromAxisAngle(below,twist*.658))
    upper.quaternion.setFromRotationMatrix(upper.parent.matrixWorld).invert().multiply(up).normalize()
    wrist.quaternion.copy(up).invert().multiply(down).normalize()
    hand.quaternion.copy(down).invert().multiply(this.orientation).normalize()
    if(blend<1){
      upper.quaternion.slerp(upperFrom,1-blend)
      wrist.quaternion.slerp(lowerFrom,1-blend)
      hand.quaternion.slerp(handFrom,1-blend)
    }
    upper.updateMatrixWorld(true)
  }
}

export class WeaponHands{
  constructor(actor){
    const [off,main]=actor.driver.arms
    this.left=new Palm(actor,off)
    this.right=new Palm(actor,main)
    const joints=[actor.lowerBack,actor.chest,actor.head]
    for(const {upper,wrist,hand} of actor.driver.arms)joints.push(upper.parent,upper,wrist,hand)
    this.previous=joints.map(joint=>({joint,from:new Q()}))
    this.turn=new Q()
    this.curl=actor.bend.clone()
    const sk=actor.mesh.skeleton
    this.waist=new Q().setFromRotationMatrix(sk.boneInverses[sk.bones.indexOf(actor.hips)])
    this.pouch=new V()
  }
  restore(){
    const {left,right}=this
    left.arm.palm=left.original
    right.arm.palm=right.original
  }
  // Snapshot the displayed pose before the mixer restores its channels.
  // Relative rotations still follow the character through an origin shift.
  select(actor,g){
    const id=g.equip.gun||g.equip.blade||null
    if(!g.melee?.active||id||!actor.poseSaved)this.entry=0
    else if(!actor.fight.beat){
      this.entry=1-actor.fight.strength
      if(this.entry){
        matrix.copy(actor.root.matrixWorld).invert()
        for(const {solver,hand,axis,length} of actor.fight.arms){
          solver.start.copy(axis).multiplyScalar(length).applyMatrix4(hand.matrixWorld).applyMatrix4(matrix)
        }
      }
    }
    if(!actor.poseSaved||g.driving||g.board||g.helm||g.dead){this.id=id;this.remaining=0;return}
    if(this.id===id)return
    this.id=id
    this.remaining=1
    const held=actor.fieldPose.show?actor.fieldPose:actor.blade?actor.fight.weapon:null
    this.switching=!!held
    if(held)this.turn.copy(actor.root.quaternion).invert().multiply(held.rotation)
    this.curl.copy(actor.bend)
    for(const {joint,from} of this.previous)from.copy(joint.quaternion)
  }
  settle(actor,g,dt){
    if(!this.remaining)return
    const {root,fieldPose,fight}=actor
    const pose=fieldPose.show?fieldPose:actor.blade?fight.weapon:null
    if(g.dead||g.driving||g.board||g.interaction||g.air||g.vault||g.evading||g.swimming||g.seat||
      g.effects?.toss||actor.motion||!pose&&g.attack>0){this.remaining=0;return}
    const attack=g.melee?.active
    this.remaining=clamp(this.remaining-dt/(pose?.192:.16))
    if(attack)this.remaining=Math.min(this.remaining,clamp(1-attack.age/(.61*attack.move.hit)))
    const w=smooth(this.remaining)
    if(!w)return
    for(const {joint,from} of this.previous)joint.quaternion.slerp(from,w)
    actor.bend.lerp(this.curl,w)
    if(pose){
      const {hand,palm}=this.right.arm
      hand.updateWorldMatrix(true,false)
      pose.position.copy(palm).applyMatrix4(hand.matrixWorld)
      if(this.switching)pose.rotation.slerp(turn.copy(root.quaternion).multiply(this.turn),w)
    }
  }
  // Roll the support shoulder into a long reach before testing the
  // forearm limits. The shorter rig otherwise pulls the stock through
  // the collar to keep a hand on the far end.
  shoulder(line,w){
    if(!w)return
    const {upper}=this.left.arm,clavicle=upper.parent
    const from=axis.setFromMatrixPosition(upper.matrixWorld).sub(point.setFromMatrixPosition(clavicle.matrixWorld)).normalize()
    const to=normal.set(.43,.052,.91).normalize().applyQuaternion(line)
    turn.setFromUnitVectors(from,to)
    basis.identity().slerp(turn,w)
    body.setFromRotationMatrix(clavicle.parent.matrixWorld)
    clavicle.quaternion.premultiply(turn.copy(body).invert().multiply(basis).multiply(body)).normalize()
    clavicle.updateMatrixWorld(true)
  }
  wear(actor){
    const {left,right}=this
    if(this.state===actor.fitted)return
    this.state=actor.fitted
    left.wear(actor.fitted)
    right.wear(actor.fitted)
    const front=actor.fitted?.items.some(item=>item.id==='pouches')
    const belt=actor.fitted?.items.some(item=>garments[item.id].slot==='utilityBelt')
    this.pouch.set(front?.124:belt?.16:.18,.032,front?.245:.181).applyQuaternion(this.waist)
  }
  // A turn of the receiver must not turn the supply pocket through the
  // shoulder. Reach toward the worn belt in hip space, then come forward.
  pocket(actor,pose){
    this.wear(actor)
    const {cycle:r,anchor,rotation}=pose
    const belt=point.copy(this.pouch).applyMatrix4(actor.hips.matrixWorld)
    belt.add(axis.set(.038*r.sweep,0,.088*actor.crouch).applyQuaternion(actor.root.quaternion))
    return belt.sub(anchor).applyQuaternion(turn.copy(rotation).invert())
  }
  prepare(actor,rotation,at,two=true){
    const {left,right}=this
    right.socket.setScalar(0)
    right.prepare(actor.root,rotation,at)
    if(two){
      left.prepare(actor.root,rotation,at)
      actor.bend.x=left.bend
    }
    actor.bend.y=right.bend
  }
  field(actor,pose,style,fit,lever,lower,work){
    this.wear(actor)
    const {left,right}=this
    const {cycle:r,rotation,anchor}=pose
    const n=style.number
    const side=fit.sidearm
    const vertical=fit.tube||n===51||n===54||n===55||n===100
    left.flare=.54
    right.flare=fit.traditional?.98:.54
    if(fit.traditional)right.grip(-.608,.175,.29,.453+.036*pose.lift-.07*lever,-.009,-.022,-.039)
    else right.grip(-1.26+.26*lever,.122,.338,.584+.04*pose.lift-.15*lever,-.002,-.041,-.023)
    if(side)left.grip(-1.206,-.09,-.48,.689,.011,-.041,-.036)
    else if(vertical)left.grip(-1.48,0,-.57,.66,0,-.013,0)
    else left.grip(.04,-.112,-1.48,.435,0,n===190?-.002:.015,-.012)
    left.change(r.clasp,-1.47,0,-.78,.64,-.014,0,0)
    left.change(lower,-1.33,0,-1.06,.52,-.014,0,0)
    if(style.action==='bolt'&&n!==190&&work){
      // The knob sits on the trigger side. Leave the other hand under
      // the fore-end and follow the same stroke as the animated part.
      const back=n===74||n===82?-.139:-.013
      const slide=Math.max(pose.mechanics.cycle,pose.mechanics.cock)
      const reach=work*(1-work)
      right.change(work,-.97,.07,.64,.77,-.047,fit.traditional?.031:fit.muzzle[1]+.003,
        (fit.traditional?.029:back)-.057*slide-(right.glove?.012:.007))
      right.shift.x-=.143*reach
      right.bend-=.68*reach
      work=0
    }
    left.change(work,-.21,0,-.59,.51,.019,.008,0)
    left.bend-=.62*Math.max(r.clasp*(1-r.clasp),work*(1-work))
    this.prepare(actor,rotation,anchor)
  }
  melee(actor,pose,two){
    this.wear(actor)
    const {left,right}=this,{style,rotation,anchor}=pose
    const n=style.n,f=style.family
    left.flare=right.flare=.54
    if(n>=137&&n<=139)right.grip(-pi/2,0,.43,.74)
    else if(f==='fist')right.grip(-pi/2,0,.16,.99,0,0,.005)
    else if(n===133)right.grip(-pi/2,0,.54,.73,0,.061,.033)
    // Keep the wrist below the butt through the release. Crossing the
    // shaft's centreline would roll the palm over during the recovery.
    else if(two&&f!=='saw'&&n!==150)right.grip(0,0,mix(-1.28,-1.91,pose.drive),.82)
    else right.grip(0,0,.98,style.length<400?.96:.82)
    if(two){
      if(f==='saw')left.grip(0,-pi/2,-.91,.75,.02,0,0)
      else left.grip(0,0,-1.85,n===150?.43:.75)
    }
    this.prepare(actor,rotation,anchor,two)
  }
}
