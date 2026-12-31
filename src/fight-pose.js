import {Quaternion as Q,Vector3 as V,Euler} from 'three'
import {clamp,turn,mix,decay} from './geo.js'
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
    if(/Arm|Hand/.test(bone.name))continue
    const curve=track.createInterpolant()
    if(track.name==='Hips.position')root=curve
    else if(bone===actor.hips)hip=curve
    else (/Leg|Foot|Toe/.test(bone.name)?legs:body).push({bone,curve})
  }
  return {duration:clip.duration,root,hip,legs,body}
}
function arm(actor,side){
  const solver=side>0?actor.weaponHands.left:actor.weaponHands.right
  const {upper,wrist,hand}=solver.arm
  return {side,solver,upper,elbow:wrist,hand,axis:solver.axis,palm:solver.inward,
    length:solver.span+.027,goal:new V()}
}
function phase(a){
  const move=a.move
  const wind=clamp(a.age/move.hit)
  const recover=clamp((a.age-move.hit)/(move.end-move.hit))
  const hook=a.kind==='hook',shove=a.kind==='shove'
  const coil=Math.sin(Math.PI*smooth(wind/.733))
  const drive=smooth((wind-.091)/.909)*(1-smooth((recover-.063)/.642))
  const follow=Math.sin(Math.PI*clamp(recover/.639))
  // Each source holds its extended arm for a different length of time.
  // Map both peaks to the exact same instant the simulation tests contact.
  const peak=move.hand<0?.292:.258
  const retime=wind<1?peak*mix(wind,smooth(wind),.26):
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
  reset(){this.beat=this.plant=null;this.guard=this.raised=this.strength=0}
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
    if(this.beat&&(actor.crouch>.001||actor.treads)){
      // The crouch sample puts the pelvis well behind the feet. Move
      // over the planted foot to meet a distant target, then sit back.
      const point=g.melee.active.point
      const distance=point?Math.hypot(point.p[0]-g.p[0],point.p[1]-g.p[1]):.82
      // Both hands reach down together on a low push. Shift the weight
      // earlier, without lifting the pelvis away from the lower target.
      const low=shove?this.beat.low:0
      const reach=smooth((distance-.42+.132*low)/.377)*drive*weight*(1-actor.move)
      const lunge=reach*actor.crouch
      const rise=point?smooth((point.y-g.y-1.06)/.313):0
      const short=actor.name==='female-mechanic'
      const slide=((shove?.224:.177)+(short?.103:.028)*rise)*lunge
      // The authored forward plant is suppressed on steps. Reach over
      // the stair stance without shifting a boot off its chosen tread.
      const stair=actor.treads?.amount||0
      hips.position.z+=slide+stair*reach*(1-actor.crouch)*(shove?.184:.081)
      hips.position.y+=(.081*(1-low)+(short?.28:.139)*rise)*lunge
      if(!this.plant){
        this.plant={step:0,weight:0,wind,recover}
        for(const foot of this.heel)foot.set(0,0,0)
      }
      const hold=local(0,0,-slide)
      for(const foot of this.heel)foot.add(hold)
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
    const yaw=clamp(this.beat?turn(g.yaw,g.camYaw):actor.look,-.57,.57)*(this.beat?.17:.76)
    const tilt=clamp((g.pitch-.13)*.47,-.19,.35)
    const aim=local(-Math.sin(yaw),-.12-tilt-(this.beat?.low||0)*drive*.55,Math.cos(yaw))
    const align=unitRotation(face,aim,weight*.97)
    const half=new Q().slerp(align,.5)
    turnJoint(this.neck,half)
    this.neck.updateWorldMatrix(true,false)
    turnJoint(head,half)
  }
  fit(actor,g,dt){
    const a=g.melee?.active
    if(!g.melee&&g.attack||actor.brace<.001||g.interaction||g.seat||g.vault||g.evading||g.air||g.swimming){
      this.reset()
      return
    }
    this.plant=null
    // Let the elbows gather before the fists arrive at the cheekbones.
    // Only filter the displayed guard. A live strike owns its timing.
    const high=g.focus&&!g.equip.gun?1:0
    this.raised=decay(this.raised,high,18,dt)
    const weight=this.guard=a?Math.max(this.guard,smooth(a.age/(a.move.hit*.754))):decay(this.guard,actor.brace,16,dt)
    const beat=this.beat=a?phase(a):null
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
      // Drop over the planted feet to reach a crawler or fallen body.
      // The same descent rolls a pushing hand palm-down at contact.
      beat.low=a.point?smooth((g.y+1.02-a.point.y)/.451):0
      const drop=beat.low*drive*(1-actor.crouch*.68)
      swivel=side*(coil*(hook?.375:.146)-drive*(hook?.361:.107)-follow*(hook?.417:.09))
      lean+=drive*(shove?.213:.117)-coil*(hook?.04:.091)+follow*.052+.68*drop
      hips.position.y-=weight*(coil*(hook?.073:.037)+drive*.012+follow*.024+.186*drop)
    }
    this.strength=weight
    lowerBack.rotateY(swivel*.615*weight)
    chest.rotateY(swivel*.385*weight)
    head.rotateY((-swivel*.811-clamp(beat?turn(g.yaw,g.camYaw):actor.look,-.55,.55)*.28)*weight)
    chest.rotateZ((recoil*(block?.side||0)*.103+.015*Math.sin(actor.breath*.57))*weight)
    hips.position.y+=weight*(.006*breath-.018*recoil)
    this.balance(actor,g,natural,weight,lean)
  }
  // Advance the lead boot on the approach, then let the trailing boot
  // recover. The existing foot solver still owns ground and stair contact.
  sole(leg,actor,target){
    if(!this.plant||actor.treads)return
    const {step,weight,wind,recover}=this.plant
    // A deep strike drops the pelvis farther than a normal walking
    // step. Keep the planted shoe on the measured floor as knees flex.
    if(this.beat?.low||this.plant.low)target.y=Math.max(target.y,leg.shadow.y+leg.soleHeight+.004)
    if(this.beat&&actor.crouch){
      const flat=(1-actor.move)*actor.crouch*this.beat.drive
      target.y=mix(target.y,leg.shadow.y+leg.soleHeight+.004,flat)
      leg.shadow.opacity=Math.max(leg.shadow.opacity,flat)
    }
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
    const local=(x,y,z)=>new V(x,y,z).applyQuaternion(root.quaternion)
    const aimed=a?.point?new V(a.point.p[0]-g.p[0],a.point.y-g.y,a.point.p[1]-g.p[1]).add(root.position):null
    const entry=b&&b.wind<1?actor.weaponHands.entry||0:0
    for(const {side,solver,goal,length} of this.arms){
      const swing=b&&(b.shove||side===a.move.hand)
      const front=side>0
      const intensity=swing?b.drive:0
      const raised=Math.max(this.raised,b?.drive||0)
      // Set the wrists below the cheekbones. The knuckles extend above
      // them. Keep the lead glove forward and the other by the jaw so
      // both eyes can look down the line of travel while guarding.
      const ready=front?mix(-.108,-.006,raised):mix(-.142,-.027,raised)
      goal.set(side*mix(.163,.137,raised),ready+.012*actor.move*side*Math.sin(actor.phase),
        front?.337:.224).applyQuaternion(root.quaternion).add(head)
      let blend=w
      if(swing){
        const home=aimed?.clone()||local(0,(g.crouch?1.01:1.327)-g.pitch*.096,a.reach+.041).add(root.position)
        const path=local(b.shove?side*(.128-.026*b.low):b.hook?-b.follow*.211:side*.012,b.hook?.016:b.shove?-.029:0,0)
        home.add(path)
        if(b.shove){
          const forward=local(0,0,1)
          const reach=home.clone().sub(pos(solver.arm.upper)).dot(forward)
          const limit=.227-.18*b.low
          if(reach<limit)home.addScaledVector(forward,limit-reach)
        }
        goal.add(local(side*(b.hook?.167:.056)*b.coil,-.079*b.coil,-.055*b.coil))
        goal.lerp(home,intensity)
        if(entry){
          // The first strike from a lowered arm goes directly to the
          // target. Later strikes begin at the already lifted guard.
          const t=mix(b.wind,smooth(b.wind),.438),arc=4*t*(1-t)
          const start=solver.start.clone().applyQuaternion(root.quaternion).add(root.position)
          start.lerp(home,t).add(local(side*arc*(b.hook?.207:.044),.078*arc,.039*arc))
          goal.lerp(start,entry)
          blend=mix(w,smooth(b.wind/.456),entry)
        }
      }
      solver.fist(root,goal,length,intensity,b?.shove,swing&&b.hook,blend,b?.low)
      const key=front?'x':'y'
      const close=b?.shove?.11:.981+.176*intensity
      actor.bend[key]=mix(actor.bend[key],close,w)
    }
  }
}

// Profiles in the survivor frame. Arc across the body, vertical arc,
// roll into contact, grip travel on the wind-up and counter-rotation.
// The longer arcs start in the shoulders, then the elbow and finally the
// wrist. The simulation owns the clock, including pauses at contact.
const strokes={
  stab:   [.14,.23,.31,.128,.041,.29],
  cut:    [1.02,.47,1.11,.092,.123,.43],
  chop:   [.29,1.62,.14,.035,.376,.39],
  sweep:  [1.34,.41,1.32,.056,.156,.57],
  bash:   [.76,1.02,.68,.058,.244,.44],
  stun:   [.54,.45,.52,.064,.093,.29],
  fist:   [.09,.12,.47,.083,.062,.37],
  thrust: [.17,.14,.16,.132,.042,.31],
  saw:    [.32,.21,.19,.049,.029,.18],
  chain:  [1.58,.73,.34,.031,.268,.54]
}
const panStroke=[1.05,1.49,.68,.08,.341]
const sword={family:'sweep',grip:0,length:907,mass:1.21}
const bump=(x,peak,end)=>smooth(x/peak)*(1-smooth((x-peak)/(end-peak)))

// Ease into the backswing, then carry the head of the tool through the
// strike. The two cubic segments share a nonzero velocity at contact in
// seconds, even when the attack and recovery have unequal durations.
// Only the simulation's hit pause should arrest the tool at that instant.
function swing(pose,move,wind,recover,apex,size){
  const run=move.hit*(1-apex),through=.31
  const exit=(move.end-move.hit)*through
  const speed=Math.min(1.48/run,1.78/exit)
  const u=clamp((wind-apex)/(1-apex)),v=clamp(recover/through)
  pose.coil=size*(wind<apex?smooth(wind/apex):1-smooth(u)+speed*run*u*u*(1-u))
  pose.follow=size*(.84*smooth(v)+speed*exit*v*(1-v)*(1-v))*(1-smooth((recover-through)/.61))
}

class MeleePose{
  position=new V()
  rotation=new Q()
  contactAngle=new Q()
  angle=new Euler()
  inverse=new Q()
  mid=new V()
  goal=new V()
  anchor=new V()
  shoulder=new V()
  up=new V()
  side=new V()
  swivel=new Q()
  lean=new Q()
  guard=0
  body(actor,g,dt){
    const {fight,hips,root,lowerBack,chest,head}=actor
    fight.reset()
    const style=blades[g.equip.blade]||sword
    const a=g.melee?.active,kind=a?.kind,f=style.family
    const heavy=clamp(style.mass/2.6),saw=f==='saw',point=f==='thrust'||f==='stab'||f==='fist'
    const wind=a?clamp(a.age/a.move.hit):0
    const recover=a?clamp((a.age-a.move.hit)/(a.move.end-a.move.hit)):0
    this.contact=a?.point?smooth((wind-.56)/.44)*(1-smooth(recover/.22)):0
    const reverse=kind==='return',final=kind==='turn',counter=kind==='riposte'
    const dir=this.dir=reverse?-1:1
    const size=(counter?.29:final?1.13:reverse?.91:1)*(.93+.13*heavy)
    const anticipate=point?.35:f==='chain'?.56:.46+.055*heavy
    this.swinging=!point&&!saw
    if(a&&this.swinging)swing(this,a.move,wind,recover,anticipate,size)
    else{
      this.coil=bump(wind,anticipate,1)*size
      this.follow=bump(recover,point?.16:saw?.32:.274,point?.67:.87)*size
    }
    const {coil,follow}=this
    const start=counter?0:point?.154:.239
    const drive=this.drive=smooth((wind-start)/(1-start))*
      (1-smooth((recover-(saw?.36:point?.028:.062))/(saw?.56:point?.59:.78)))
    const guardTime=!a?1:1-smooth(wind/.47)*(1-smooth((recover-.56)/.44))
    if(this.style!==style||actor.time<=dt){this.style=style;this.raised=0}
    this.raised=decay(this.raised,g.focus?1:0,g.focus?14:13,dt)
    const guard=this.guard=smooth(this.raised)*guardTime
    const event=g.melee?.event
    const block=this.block=event?.kind==='guard'||event?.kind==='parry'?
      bump(g.time-event.at,.048,.247):0
    const planted=(1-actor.move)*(1-actor.crouch)*(actor.treads?0:1)
    const lift=clamp((g.y+1.06-(a?.point?.y??g.y+1.06))*1.38)*(1-actor.crouch)
    const shift=(.075+.032*heavy+(point?.027:0))*drive-.035*coil-.041*block
    const sway=.029*dir*(follow-coil)
    const short=clamp((.58-style.length*.001)/.37)
    const deep=this.deep=a?.point?smooth((g.y+.81-a.point.y)/.4)*short:0
    const drop=coil*(.018+.036*heavy)+drive*(.014+(.071+.181*short)*lift)+follow*(.019+.024*heavy)
    hips.position.z+=shift*planted
    hips.position.x+=sway*planted
    hips.position.y-=drop*(1-.71*actor.crouch)
    // Feed the existing terrain solver the inverse pelvis displacement.
    // This prevents a second step when Combat already moved the root.
    if(a&&planted>.02){
      fight.heel[0].set(-sway*planted,0,-shift*planted).applyQuaternion(root.quaternion)
      fight.heel[1].copy(fight.heel[0])
      fight.plant={step:a.step||0,weight:planted,wind,recover,low:deep}
    }
    const twist=strokes[f][5]
    const windTorso=bump(wind,anticipate*.85,.93)*size
    const press=smooth((wind-.19)/.74)*(1-smooth(recover/.85))
    const turnIn=(style.grip?.107:point?.927:.794)*press+dir*(follow*.72-windTorso)*twist
    const twistAngle=turnIn+.116*guard
    const bend=drive*(.226+.073*heavy+.46*lift+.39*deep*actor.crouch)+.089*follow-.063*coil-.12*block
      -actor.crouch*(.24+(style.grip?.268:.12)*drive)
    const up=this.up.set(0,1,0).applyQuaternion(root.quaternion)
    const side=this.side.set(1,0,0).applyQuaternion(root.quaternion)
    const lean=this.lean,swivel=this.swivel
    // World axes avoid binding the move to a particular scan's spine roll.
    for(const joint of [lowerBack,chest,head]){
      const amount=joint===head?-.79:joint===chest?.43:.57
      joint.parent.updateWorldMatrix(true,false)
      lean.setFromAxisAngle(side,bend*amount)
      swivel.setFromAxisAngle(up,twistAngle*amount)
      turnJoint(joint,swivel.multiply(lean))
    }
  }
  fit(actor,g){
    const {root,driver}=actor,[off,main]=driver.arms
    const {left,right}=actor.weaponHands
    const {goal,angle,rotation,mid,anchor,style,guard,dir,drive,coil,follow,block}=this
    const a=g.melee?.active,f=style.family,two=style.grip>0
    const saw=f==='saw',fist=f==='fist',point=fist||f==='stab'||f==='thrust'
    const overhead=f==='chop',sweep=f==='sweep',chain=f==='chain'
    const pan=style.n===149
    const [arc,lift,roll,pull,rise]=pan?panStroke:strokes[f]
    const heavy=clamp(style.mass/2.6)
    const step=Math.sin(actor.phase)*actor.move*(1-drive)
    const breath=.006*Math.sin(actor.breath)
    const buzz=saw?.004*Math.sin(g.time*(style.n===145?87:111))*(1+drive):0
    root.updateMatrixWorld(true)
    mid.setFromMatrixPosition(main.upper.matrixWorld).lerp(goal.setFromMatrixPosition(off.upper.matrixWorld),.5)
    const length=style.length*.001,low=actor.crouch
    if(a?.point){
      goal.set(a.point.p[0]-g.p[0],a.point.y-g.y,a.point.p[1]-g.p[1]).add(root.position).sub(mid)
      goal.applyQuaternion(this.inverse.copy(root.quaternion).invert())
    }else goal.set(0,-.092-clamp(g.pitch,-.68,.84)*.65,.71+length)
    // Aim along the remaining length after the grip is extended, rather
    // than adding the full length to the shoulder-to-target distance.
    // The crouch clip brings the head and shoulders forward. Pass the
    // rear of the cue beside the ribs and the motor housing below the jaw.
    const waist=low*(style.n===144?.139:two?.059:.023)
    const contactX=clamp(goal.x*.61-(two?.074:.033)-waist,-.29,.235)
    const ordinary=clamp(goal.y*(point?.66:.49)-low*(two?.213:.024),-.389,.143)
    const contactY=mix(ordinary,clamp(goal.y+.87*length,-.589,-.23),this.deep)
    // A thrust lands at the ferrule. Leave room for the broader head
    // of a swinging tool to pass through the same contact plane.
    const strike=f==='thrust'||style.n===150?.982:.91
    const contactZ=clamp(goal.z-length*strike,two?.263:.301-.14*this.deep,two?.519:.656)
    const forward=Math.max(.198,goal.z-contactZ)
    const tilt=clamp(Math.atan2(contactY-goal.y,forward),-.49,1.07)
    const aim=clamp(Math.atan2(goal.x-contactX,forward),-.84,.84)
    // A hanging tool rests outside the knee. Keep the longer heads
    // and a crouched swing clear of the floor without hiking the wrist.
    const hanging=this.swinging&&!two&&!chain
    const idle=(saw?.211:two?.344:fist?.513:chain?1.16:hanging?mix(.93,.39,smooth((length-.44)/.47)):.759)
      -low*(chain?.62:two?.214:hanging?.29:.107)
    const back=dir<0
    const cross=dir*(follow-coil)
    // Strike with the face of the club or the taped blade of the
    // hockey stick, both offset from the shaft after the wrist rolls.
    const offset=style.n===143?.167:style.n===142?.082:0
    const pitch=mix(idle-(saw?.29:two?.89:hanging?1.69:1.4)*guard,tilt-.22*offset,drive)
      -lift*coil+lift*(overhead?.51:.62)*follow*(1-low*.52)+.034*step-.12*block+buzz+actor.balance.carryPitch
    const yaw=mix(two?.516:hanging?-.328:-.191,aim-dir*offset,drive)+arc*cross+.19*guard+.041*step+actor.balance.carryYaw
    // Show the pan's face from behind the hip, roll it up to guard
    // and turn the broad underside into the strike.
    const bank=(pan?mix(.56+.54*guard,dir*roll,drive):.081+dir*roll*(drive+coil*.44+follow*.34))+.177*block+actor.balance.carryRoll
    rotation.setFromEuler(angle.set(pitch,yaw,bank,'YXZ')).premultiply(root.quaternion)
    const windX=back?(two?.195:.317):point?.052:two?.069:.143
    const fan=dir*follow*(sweep||chain?.246:point?.038:.143)
    const homeX=two?-.113:fist?-.179:hanging?-.31:-.264
    const homeY=saw?-.317:two?-.249:fist?-.16:hanging?-.414:-.306
    const high=guard*(saw?.069:two?.163:hanging?.348:.241)
    const homeZ=saw?.314:two?.286:hanging?.146+.115*guard:.27
    // Keep the butt of the long handles and the extinguisher body
    // outside the chest as the wrists cross back over the shoulder.
    const clearance=f==='thrust'||style.n===133?.322:style.n===125?.294:saw||style.n===150?.266:two?.21:.117
    const radial=Math.max(clearance,low*(two?.356:.285),
      mix(homeZ,contactZ,drive)-pull*coil-.061*block+.066*guard-.078*follow)
    anchor.set(mix(homeX,contactX,drive)-dir*windX*coil+fan,
      mix(homeY+high+low*(two?-.023:.051),contactY,drive)+rise*coil*(1-.51*low)
        -(overhead?.183:.069)*follow*(1-low*.59)+.021*step+breath+.031*block+buzz+actor.balance.carryLift,
      radial).applyQuaternion(root.quaternion).add(mid)
    // A short arm can move the whole tool when we constrain the wrists.
    // Aim once more from that reachable grip as the contact beat arrives.
    // The flexible chain and the offset sports heads have their own arcs.
    const settle=this.contact&&!chain&&style.n!==143&&style.n!==142
    for(let pass=0;pass<=(settle?1:0);pass++){
      if(pass){
        const line=this.side.copy(goal).applyQuaternion(root.quaternion).add(mid).sub(anchor)
        const span=line.length(),offset=style.n===111?-.081:style.n===103?-.031:0
        // Correct the centre of the sweep for reach. Correcting its
        // animated head instead would pin it to a foe before contact.
        const neutral=this.swinging?this.contactAngle.setFromEuler(angle.set(tilt,aim,bank,'YXZ')).premultiply(root.quaternion):rotation
        const face=this.up.set(0,offset,Math.max(.1,span)).normalize().applyQuaternion(neutral)
        const correction=this.lean.setFromUnitVectors(face,line.normalize())
        const weight=this.contact*smooth((span-.142)/.204)
        rotation.premultiply(this.swivel.identity().slerp(correction,weight))
      }
      left.socket.set(0,saw?.126:style.n===150?.082:0,style.grip*.001)
      actor.weaponHands.melee(actor,this,two)
      right.constrain(anchor)
      if(two){left.constrain(anchor);right.constrain(anchor)}
    }
    right.solve(main,anchor,root,'melee')
    this.position.copy(main.palm).applyMatrix4(main.hand.matrixWorld)
    if(two)left.solve(off,this.position,root,'melee')
    else{
      // A counterweight for a long arc, a compact guard for short tools.
      const brace=fist?1:guard+(1-guard)*(.43*coil+.82*drive+.53*follow)
      const palm=this.shoulder.set(.251+.082*drive+.038*heavy,-.387+.362*brace,
        .191+.142*brace-(sweep||chain?.136:.066)*drive).applyQuaternion(root.quaternion).add(mid)
      left.grip(-1.49-.79*brace,0,-.25,.48+.32*guard+.15*drive)
      left.prepare(root,root.quaternion,palm)
      left.constrain(palm)
      left.solve(off,palm,root,'melee')
      actor.bend.x=fist?1:left.bend
    }
  }
}
