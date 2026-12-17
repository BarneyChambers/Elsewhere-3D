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
  angle=new Euler(0,0,0,'YXZ')
  mid=new V()
  forward=new V()
  anchor=new V()
  edit=new V()
  right=new Contact()
  left=new Contact()
  sample=new Q()
  mixIn=new Q()
  base=new Q()
  cycle=reloadMotion()
  mechanics={}
  response={}
  breathing={}

  constructor(actor){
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
    this.show=false;this.id=null
    reloadMotion(0,{},this.cycle)
  }
  layer(actor,g,dt){
    const held=visibleProp(g)&&!actor.motion&&!g.interaction
    const id=held?g.equip.gun:null,style=guns[id]
    const age=g.shotFX&&id===g.shotFX.id?g.time-g.shotFX.time:Infinity
    const kick=held&&recoil(g,this.response),busy=held&&g.reload
    if(id!==this.id){
      this.id=id;this.age=0
      reloadMotion(0,{},this.cycle)
    }
    this.show=!!held
    this.blend=decay(this.blend,held?1:0,held?24:23,dt)
    if(this.blend<.001)return false
    const active=held&&(g.focus||age<Math.max(.56,style.period)||busy)
    this.raise=decay(this.raise,active?1:0,kick?59:active?18:12,dt)
    this.age=kick||busy?1:this.age+dt
    this.draw=held&&!kick?1-smooth(this.age/stance(style).draw):0
    this.lift=(kick?.hand||0)+.17*dryResponse(g)
    this.sway=kick?.yaw||0
    this.pull=kick?.drive||0
    const r=this.cycle
    if(busy)reloadMotion(busy.progress,style,r,style.size-g.loaded[id])
    else if(r.lower>0){
      // Interrupting a reload clears simulation state immediately. Ease
      // only its residual pose back into the next action.
      const blend=Math.exp(-dt*(kick?37:23))
      for(const key of channels)r[key]*=blend
      if(r.lower<.0005)reloadMotion(0,style,r)
    }
    if(held)mechanism(g,this.mechanics,r)

    const [idle,aim,shot]=this.clips
    const impact=kick&&!busy?clamp(kick.body)*.81:0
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
      -.113*(kick?.body||0)+.086*r.travel+.046*brace+.066*stride)*this.blend)
    actor.chest.rotateY((.14*r.sweep-this.sway-.087*brace)*this.blend)
    actor.chest.rotateZ((-.042*brace+.059*r.turn)*this.blend)
    actor.head.rotateX((.242*r.lower-.04*brace)*this.blend)
    actor.head.rotateZ(.074*brace*this.blend)
    return held
  }
  fit(actor,g){
    if(!this.show)return
    const {root,driver}=actor,id=g.equip.gun,style=guns[id],fit=weaponFit(id),hold=stance(style)
    const {right,left,rotation,angle,forward,mid,mechanics:m,cycle:r}=this
    const action=this.raise,rest=1-action,t=this.lift,draw=this.draw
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
    const pitch=mix(rest*hold.drop+action*clamp(g.pitch,-.95,1.08),.034,r.lower)
      -t*hold.rise-.091*r.bounce+draw*.49+.064*slide+.071*lever-.074*open
      +.106*run+.037*run*bob+breath
    const yaw=rest*hold.yaw+stride*(.009+.028*run)+r.turn*(small?.39:.51)-this.sway-(sway?.yaw||0)
      +.29*run-.16*draw
    const roll=rest*.11+r.turn*cant+this.sway+draw*.28+run*(.31+.065*stride)-.091*lever
    rotation.copy(root.quaternion).multiply(this.sample.setFromEuler(angle.set(pitch,yaw,roll)))
    root.updateMatrixWorld(true)
    mid.setFromMatrixPosition(main.upper.matrixWorld).lerp(forward.setFromMatrixPosition(off.upper.matrixWorld),.5)
    forward.set(0,0,hold.reach-hold.drive*this.pull-(small?.16:.049)*r.lower-.09*draw-.026*slide).applyQuaternion(rotation)
    const at=this.anchor.set((small?-.085:-.128)-.032*r.turn-.052*draw-.033*run,
      .037*action-.048*rest+.008*bob-.115*r.lower-.021*r.bounce-.137*draw-.042*run+breath,
      rest*(small?.054:.077)+.069*r.turn+.014*run*stride).applyQuaternion(root.quaternion).add(mid).add(forward)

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
      palm.lerp(forward.set(.208,-.271,-.088),r.travel)
    }
    palm.lerp(edit,handOff)
    if(!detached&&r.sweep>0)palm.x+=.074*r.sweep*(1-handOff)
    const bow=style.number===190
    const bolt=a==='bolt'&&!bow?smooth(m.cycle*3.2):0
    const work=Math.max(r.work,bolt)
    if(work){
      if(bow)edit.set(.018,fit.muzzle[1]+.018,.17-.156*m.cock)
      else edit.set(a==='bolt'?-.039:.034,fit.muzzle[1]+.011,(a==='bolt'?0:.032)-.067*rack)
      palm.lerp(edit,work)
    }
    const lower=detached?m.feed:r.travel
    left.prepare(off,rotation,angle.set(.052+.36*lower-.189*work,.122+.38*handOff,
      (fit.sidearm?.31:.61)-.66*handOff-.29*lower+.342*work),this.blend)
    right.prepare(main,rotation,angle.set(-.087+.289*lever,.194,.078),this.blend)
    right.constrain(at);left.constrain(at);right.constrain(at)
    right.solve(main,at,root,this.blend)
    this.position.copy(main.palm).applyMatrix4(main.hand.matrixWorld)
    left.solve(off,this.position,root,this.blend)
    actor.bend.set(mix(actor.bend.x,.83-.28*lower-.21*r.sweep+.13*handOff-.074*work,this.blend),
      mix(actor.bend.y,.891+.041*t-.14*lever,this.blend))
  }
}
