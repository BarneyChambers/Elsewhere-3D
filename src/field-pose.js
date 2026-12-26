import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,decay,mix} from './geo.js'
import {guns} from './field-kit.js'
import {reach} from './grip.js'
import {heldProp} from './field-state.js'
import {aimBreath,dryResponse,recoil,reloadMotion,mechanism,stance} from './field-motion.js'
import {weaponFit} from './weapon-design.js'

const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const palmTurn=new Q().setFromAxisAngle(new V(0,1,0),-Math.PI/2)
export const visibleProp=g=>heldProp(g)&&!g.air

// A sphere of possible prop origins for this wrist. Project both palms
// together, so a short arm pulls the piece in instead of losing contact
// with its fore-end. The rifle and sleeves keep this fit in the eye pass.
export class Contact{
  center=new V()
  offset=new V()
  socket=new V()
  orientation=new Q()
  local=new Q()
  target=new V()
  hint=new V()
  prepare(arm,rotation,angle,blend){
    const {hand,wrist,upper,palm,offset}=arm
    const q=this.orientation.copy(rotation).multiply(this.local.setFromEuler(angle)).multiply(palmTurn).multiply(offset)
    if(blend<.999)q.slerp(this.local.setFromRotationMatrix(hand.matrixWorld),1-blend)
    this.offset.copy(palm).applyQuaternion(q)
    this.socket.applyQuaternion(rotation)
    this.center.setFromMatrixPosition(upper.matrixWorld).add(this.offset).sub(this.socket)
    this.radius=wrist.position.length()+hand.position.length()-.004
  }
  constrain(at){
    const distance=this.center.distanceToSquared(at)
    if(distance>this.radius*this.radius)at.lerp(this.center,1-this.radius/Math.sqrt(distance))
  }
  solve(arm,at,root,blend){
    const {upper,wrist,hand,side}=arm
    const target=this.target.copy(at).add(this.socket).sub(this.offset)
    if(blend<.999)target.lerp(this.hint.setFromMatrixPosition(hand.matrixWorld),1-blend)
    this.hint.set(-side*.29,-.54,.032).applyQuaternion(root.quaternion)
    reach(upper,wrist,hand,target,this.hint)
    hand.quaternion.copy(this.local.setFromRotationMatrix(wrist.matrixWorld).invert().multiply(this.orientation)).normalize()
    hand.updateMatrixWorld(true)
  }
}

// The three upper-body clips use the same animated bones. Keep a sample
// cursor for each channel and blend them continuously through raise, shot
// and recovery. No AnimationActions, tracks or temporary rigs per shot.
function clipLayer(actor,name){
  const clip=actor.clips[name]
  const curves=new Map()
  for(const t of clip.tracks){
    if(!t.name.endsWith('.quaternion')||/Leg|Foot|Toe/.test(t.name))continue
    curves.set(t.name.split('.')[0],t.createInterpolant())
  }
  return {duration:clip.duration,curves,base:new Q()}
}
const channels=Object.keys(reloadMotion())
export class FieldPose{
  position=new V()
  rotation=new Q()
  bearing=new Q()
  angle=new Euler(0,0,0,'YXZ')
  mid=new V()
  forward=new V()
  anchor=new V()
  edit=new V()
  sample=new Q()
  mixIn=new Q()
  base=new Q()
  cycle=reloadMotion()
  interrupted=reloadMotion()
  mechanics={}
  response={}
  breathing={}

  constructor(actor){
    this.right=actor.weaponHands?.right||new Contact()
    this.left=actor.weaponHands?.left||new Contact()
    if(actor.weaponHands){
      const sk=actor.mesh.skeleton
      const short=actor.name==='female-mechanic'
      this.cheek=short?.027:actor.name==='fisherman'?.041:.038
      this.seat=short?.135:actor.name==='fisherman'?.192:.173
      this.reach=short?.34:0
      const bind=sk.boneInverses[sk.bones.indexOf(actor.head)]
      this.headRest=new Q().setFromRotationMatrix(bind).invert()
      this.eye=new V(-.032,.101,.144).applyQuaternion(this.headRest.clone().invert())
    }
    const [idle,aim,shot]=this.clips=['Pistol_Idle_Loop','Pistol_Aim_Neutral','Pistol_Shoot'].map(name=>clipLayer(actor,name))
    this.joints=[]
    for(const [name,curve] of idle.curves){
      if(name==='Hips')continue
      const joint=actor.root.getObjectByName(name)
      if(joint)this.joints.push({joint,idle:curve,aim:aim.curves.get(name),shot:shot.curves.get(name)})
    }
    this.reset()
  }
  reset(){
    this.raise=this.blend=this.lift=this.sway=this.pull=this.draw=this.age=0
    this.ready=this.release=this.carry=0
    this.aimPitch=this.shot=0
    this.show=false;this.id=null
    reloadMotion(0,{},this.cycle)
  }
  layer(actor,g,dt){
    const held=visibleProp(g)&&!actor.motion&&!g.interaction
    const id=held?g.equip.gun:null,style=guns[id]
    const age=g.shotFX&&id===g.shotFX.id?g.time-g.shotFX.time:Infinity
    const kick=held&&recoil(g,this.response),busy=held&&g.reload
    if(id!==this.id){
      this.id=id;this.age=this.release=0
      reloadMotion(0,{},this.cycle)
    }
    this.show=!!held
    const active=held&&(g.focus||age<Math.max(.56,style.period)||busy)
    // A shot from low ready can precede the stock reaching the shoulder.
    // Hold the muzzle on the firing ray and let the hands finish the lift.
    const live=kick&&actor.balance?.fired===g.shotFX.time
    this.shot=live?1-smooth((age-.14)/.073):0
    this.aimPitch=clamp(live?mix(actor.balance.elevation,g.pitch,smooth((age-.03)/.11)):g.pitch,-.95,1.08)
    if(actor.weaponHands){
      // Travel in seconds in either direction. Reversing a half-raise
      // should retrace the arc, even on a low-rate frame.
      this.carry=clamp(this.carry+dt*(held?6.1:-4.41))
      this.blend=smooth(this.carry)
      this.ready=clamp(this.ready+dt*(active?(kick?7.1:5.55):-4.2))
      this.raise=smooth(this.ready)
    }else{
      this.blend=decay(this.blend,held?1:0,held?24:23,dt)
      this.raise=decay(this.raise,active?1:0,kick?59:active?18:12,dt)
    }
    if(this.blend<.001&&!held)return false
    this.age+=dt*(kick||busy?2.1:1)
    this.draw=held?1-smooth(this.age/stance(style).draw):0
    const lead=actor.weaponHands&&kick?.28+.72*smooth(age/.027):1
    this.lift=(kick?.hand||0)*lead+.17*dryResponse(g)
    this.sway=(kick?.yaw||0)*lead
    this.pull=(kick?.drive||0)*lead
    const r=this.cycle
    if(busy){
      this.release=0
      reloadMotion(busy.progress,style,r,style.size-g.loaded[id])
    }
    else if(r.lower>0){
      // Keep the working hand on the magazine while it returns, then
      // release it. Only the displayed pose survives a cancellation.
      if(!this.release)Object.assign(this.interrupted,r)
      const f=this.release=clamp(this.release+dt/(kick?.172:.231))
      const box=this.interrupted.feed>0
      for(const key of channels){
        const phase=box&&key==='feed'?f/.54:box&&key==='clasp'?(f-.54)/.46:f
        r[key]=this.interrupted[key]*(1-smooth(phase))
      }
    }
    if(held)mechanism(g,this.mechanics,r)

    const [idle,aim,shot]=this.clips
    const impact=kick&&!busy?clamp(kick.body)*lead*.81:0
    const t=actor.time%idle.duration,u=actor.time%aim.duration
    const f=impact?clamp(age/Math.min(.49,style.period))*shot.duration:0
    const {sample,mixIn,base}=this
    base.copy(actor.hips.quaternion).invert()
    idle.base.fromArray(idle.curves.get('Hips').evaluate(t)).premultiply(base)
    aim.base.fromArray(aim.curves.get('Hips').evaluate(u)).premultiply(base)
    if(impact)shot.base.fromArray(shot.curves.get('Hips').evaluate(f)).premultiply(base)
    for(const j of this.joints){
      const spine=j.joint===actor.lowerBack
      sample.fromArray(j.idle.evaluate(t))
      mixIn.fromArray(j.aim.evaluate(u))
      if(spine){sample.premultiply(idle.base);mixIn.premultiply(aim.base)}
      sample.slerp(mixIn,this.raise)
      if(impact){
        mixIn.fromArray(j.shot.evaluate(f))
        if(spine)mixIn.premultiply(shot.base)
        sample.slerp(mixIn,impact)
      }
      j.joint.quaternion.slerp(sample,this.blend)
    }
    const long=held&&!stance(style).short
    const brace=long?this.raise*(1-r.lower):0
    const stride=actor.sprint*(1-this.raise)
    actor.chest.rotateX((clamp(g.pitch,-.68,.78)*this.raise*.54*(1-.73*r.lower)+.12*(1-this.raise)
      -.113*(kick?.body||0)*lead+.086*r.travel+.046*brace+.066*stride)*this.blend)
    actor.chest.rotateY((.14*r.sweep-this.sway-(actor.weaponHands?.215+.253*this.reach:.087)*brace)*this.blend)
    actor.chest.rotateZ((-.042*brace+.059*r.turn)*this.blend)
    actor.head.rotateX((.242*r.lower-.04*brace)*this.blend)
    actor.head.rotateZ(.074*brace*this.blend)
    return held
  }
  // Bring the face onto the sight line before solving the elbows. The
  // stock rests against the right shoulder, while the sight follows the
  // right eye. Recoil then pivots around the seat, not the muzzle.
  sight(actor,g,fit,hold,bob){
    const {root,head}=actor
    const {rotation,forward,angle,anchor,base,sample,mixIn,raise,cycle}=this
    const small=hold.short,heavy=fit.tube||g.equip.gun==='fw100'
    const brace=this.blend*raise*(1-cycle.lower)
    const pitch=this.aimPitch
    const line=base.copy(this.bearing).multiply(sample.setFromEuler(angle.set(pitch,0,0)))
    const rest=sample.setFromRotationMatrix(head.parent.matrixWorld).invert().multiply(line)
      .multiply(mixIn.setFromEuler(angle.set(.031,small?0:-.035,small||heavy?.061:.277))).multiply(this.headRest)
    head.quaternion.slerp(rest,brace)
    head.updateMatrixWorld(true)
    const shoulder=forward.setFromMatrixPosition(actor.driver.arms[1].upper.matrixWorld)
    const local=this.edit.copy(this.eye).applyMatrix4(head.matrixWorld).sub(shoulder)
      .applyQuaternion(mixIn.copy(line).invert())
    const x=heavy?-.031:small?local.x:clamp(local.x-this.cheek,.009,.103)
    const y=heavy?(fit.tube?.047:-.119):clamp(local.y-fit.sight-(small?.026:.019),.019,small?.181:.115)
    const depth=small?hold.reach+.073:Math.max(.343,fit.heel*.001+(heavy?.158:this.seat))
    const arm=local.set(x,y+.003*bob,0).applyQuaternion(line).add(shoulder)
    arm.add(forward.set(0,0,depth-(small?hold.drive:.021)*this.pull).applyQuaternion(rotation))
    if(!small){
      anchor.add(forward.set(-.048-.052*this.reach,.021+.102*this.reach,.127).applyQuaternion(root.quaternion))
      actor.weaponHands.shoulder(line,(.38+this.reach)*this.blend+.29*brace+.61*this.reach*(this.blend-brace))
    }
    anchor.lerp(arm,brace)
  }
  fit(actor,g){
    if(!this.show)return
    const {root,driver}=actor,id=g.equip.gun,style=guns[id],fit=weaponFit(id,g.gunOptics?.[id]),hold=stance(style)
    const {right,left,rotation,angle,forward,mid,mechanics:m,cycle:r}=this
    const action=this.raise,rest=1-action,t=this.lift,draw=this.draw*(1-this.shot)
    const [off,main]=driver.arms
    const a=style.action,small=hold.short,run=actor.sprint*rest
    const stride=Math.sin(actor.phase)*actor.move
    const bob=Math.sin(actor.phase*2-.43)*actor.move
    const sway=aimBreath(g,this.breathing)
    const breath=g.focus?sway?.pitch||0:Math.sin(actor.breath)*(.0016+actor.exertion*.0027)
    const rack=Math.max(m.cycle,m.cock)
    const lever=a==='lever'?rack:0,slide=a==='pump'?rack:0
    const open=a==='break'?m.open:0
    const cant=a==='cylinder'?.87:a==='tube'?.27:a==='break'?.21:.54
    const low=actor.weaponHands?.75+.25*actor.sprint:1
    // Town rigs share the aim solver but have their own posture layer.
    const sling=small||!actor.balance?0:rest*actor.balance.lowered*(1-actor.sprint)*(1-actor.crouch)
    const carry=1-this.shot,down=rest*carry
    const pitch=mix(down*hold.drop*low+(1-down)*this.aimPitch,.034,r.lower)
      -t*hold.rise-.091*r.bounce+draw*.49+.064*slide+.071*lever-.074*open
      +breath+carry*(.106*run+.037*run*bob+.024*sling+(actor.balance?.carryPitch||0))
    const yaw=down*hold.yaw*low+r.turn*(small?.39:.51)-this.sway-(sway?.yaw||0)-.16*draw+
      carry*(stride*(.009+.028*run)+.29*run+.022*sling+(actor.balance?.carryYaw||0))
    const roll=rest*.11+r.turn*cant+this.sway+draw*.28+run*(.31+.065*stride)-.091*lever+(actor.balance?.carryRoll||0)
    this.bearing.copy(root.quaternion)
    if(actor.balance?.sightTurn)this.bearing.multiply(this.sample.setFromEuler(angle.set(0,-actor.balance.sightTurn,0)))
    rotation.copy(this.bearing).multiply(this.sample.setFromEuler(angle.set(pitch,yaw,roll)))
    root.updateMatrixWorld(true)
    mid.setFromMatrixPosition(main.upper.matrixWorld).lerp(forward.setFromMatrixPosition(off.upper.matrixWorld),.5)
    forward.set(0,0,hold.reach-hold.drive*this.pull-(small?.16:.049)*r.lower-.09*draw-.026*slide).applyQuaternion(rotation)
    const at=this.anchor.set((small?-.085:-.128)-.032*r.turn-.052*draw-.033*run,
      .037*action-.048*rest+.008*bob-.115*r.lower-.021*r.bounce-.137*draw-.042*run+breath-.036*sling+(actor.balance?.carryLift||0),
      rest*(small?.054:.077)+.069*r.turn+.014*run*stride-.024*sling).applyQuaternion(root.quaternion).add(mid).add(forward)
    if(actor.weaponHands)this.sight(actor,g,fit,hold,bob)

    // The working palm traces the visible mechanism. Slide and box
    // magazines ride with the hand. Pumps stay gripped for the stroke.
    const palm=left.socket.fromArray(fit.support)
    palm.z-=.071*slide
    const detached=a==='slide'||a==='auto'
    const handOff=r.clasp
    const edit=this.edit.fromArray(fit.feed)
    if(detached){
      edit.x+=m.travelX+.014;edit.y+=m.travelY;edit.z+=m.travelZ
    }else{
      if(a==='cylinder')edit.x+=.055*m.open
      if(a==='tube')edit.x+=.089
      if(a==='break')edit.y+=.032*m.open
      if(a==='lever'||a==='pump')edit.y+=.032*r.press-.024
      if(r.travel)palm.lerp(actor.weaponHands?.pocket(actor,this)||forward.set(.208,-.271,-.088),r.travel)
    }
    palm.lerp(edit,handOff)
    if(!detached&&r.sweep>0)palm.x+=.074*r.sweep*(1-handOff)*(actor.weaponHands?1-r.travel:1)
    const bow=style.number===190
    const spent=g.shotFX?.id===id?(g.time-g.shotFX.time)/style.period:1
    const bolt=a==='bolt'&&!bow&&!g.reload?(actor.weaponHands?
      smooth((spent-.038)/.219)*(1-smooth((spent-.752)/.223)):smooth(m.cycle*3.2)):0
    const work=Math.max(r.work,bolt)
    if(work&&(!actor.weaponHands||a!=='bolt'||bow)){
      if(bow)edit.set(.018,fit.muzzle[1]+.018,.17-.156*m.cock)
      else edit.set(a==='bolt'?-.039:.034,fit.muzzle[1]+.011,(a==='bolt'?0:.032)-.067*rack)
      palm.lerp(edit,work)
      if(actor.weaponHands){
        const lift=work*(1-work)
        palm.x+=.131*lift
        palm.y+=.212*lift
      }
    }
    const lower=detached?m.feed:r.travel
    if(actor.weaponHands)actor.weaponHands.field(actor,this,style,fit,lever,lower,work)
    else{
      left.prepare(off,rotation,angle.set(.052+.36*lower-.189*work,.122+.38*handOff,
        (fit.sidearm?.31:.61)-.66*handOff-.29*lower+.342*work),this.blend)
      right.prepare(main,rotation,angle.set(-.087+.289*lever,.194,.078),this.blend)
    }
    right.constrain(at);left.constrain(at);right.constrain(at)
    const blend=actor.weaponHands?1:this.blend
    right.solve(main,at,root,blend)
    this.position.copy(main.palm).applyMatrix4(main.hand.matrixWorld)
    left.solve(off,this.position,root,blend)
    if(!actor.weaponHands)actor.bend.set(mix(actor.bend.x,.83-.28*lower-.21*r.sweep+.13*handOff-.074*work,this.blend),
      mix(actor.bend.y,.891+.041*t-.14*lever,this.blend))
  }
}
