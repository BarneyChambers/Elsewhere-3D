import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,decay,mix} from './geo.js'
import {guns} from './field-kit.js'
import {reach} from './grip.js'
import {heldProp} from './field-state.js'
import {dryResponse,recoil,reloadMotion} from './field-motion.js'

const pos=joint=>new V().setFromMatrixPosition(joint.matrixWorld)
const rot=joint=>new Q().setFromRotationMatrix(joint.matrixWorld)
const q=(x,y,z)=>new Q().setFromEuler(new Euler(x,y,z,'YXZ'))
export const visibleProp=g=>heldProp(g)&&!g.air&&!g.climbing

// A locomotion-independent upper-body layer from the same retargeted
// library as the walk cycle. Sample once per frame, after restoring the
// local bone transforms, so posing never accumulates across frames.
export class FieldPose{
  constructor(actor){
    this.clips=['Pistol_Idle_Loop','Pistol_Aim_Neutral','Pistol_Shoot'].map(name=>{
      const clip=actor.clips[name]
      const transform=t=>({joint:actor.root.getObjectByName(t.name.split('.')[0]),sample:t.createInterpolant()})
      return {
        duration:clip.duration,hips:transform(clip.tracks.find(t=>t.name==='Hips.quaternion')),
        joints:clip.tracks.filter(t=>t.name.endsWith('.quaternion')&&!/Hips|Leg|Foot|Toe/.test(t.name)).map(transform)
      }
    })
    this.position=new V();this.rotation=new Q()
    this.reset()
  }
  reset(){this.raise=0;this.blend=0;this.show=false;this.lift=0;this.cycle=reloadMotion()}
  layer(actor,g,dt){
    const held=visibleProp(g)&&!actor.motion&&!g.interaction
    const age=g.shotFX?g.time-g.shotFX.time:Infinity
    const style=guns[g.shotFX?.id]
    const kick=recoil(g),busy=held&&g.reload
    const hit=held&&age<(style?.period??0)&&!busy
    this.show=!!held
    this.blend=decay(this.blend,held?1:0,held?22:23,dt)
    this.raise=decay(this.raise,held&&(g.focus||age<.57||busy)?1:0,hit?60:15,dt)
    this.lift=(kick?.hand||0)+.17*dryResponse(g)
    this.sway=(kick?.yaw||0)
    this.cycle=reloadMotion(busy?busy.progress:0)
    if(this.blend<.001)return false
    const clip=this.clips[hit?2:g.focus||busy?1:0]
    const at=hit?age/style.period*clip.duration:actor.time%clip.duration
    const sample=new Q()
    const base=actor.hips.quaternion.clone().invert().multiply(sample.fromArray(clip.hips.sample.evaluate(at)))
    for(const {joint,sample:curve} of clip.joints){
      if(!joint)continue
      sample.fromArray(curve.evaluate(at))
      if(joint===actor.lowerBack)sample.premultiply(base)
      joint.quaternion.slerp(sample,this.blend)
    }
    const cycle=this.cycle
    actor.chest.rotateX((clamp(g.pitch,-.68,.78)*this.raise*.54*(1-.73*cycle.lower)+.12*(1-this.raise)-.1*(kick?.body||0)+.086*cycle.travel)*this.blend)
    actor.chest.rotateY((.14*cycle.sweep-this.sway)*this.blend)
    actor.head.rotateX(.242*cycle.lower*this.blend)
    return held
  }
  // Pin the painted prop between the two animated palms. Use the same
  // bind-space palm markers as driving, across all three character rigs.
  fit(actor,g){
    if(!this.show)return
    const {root,driver}=actor,small=g.equip.gun==='courier'
    root.updateMatrixWorld(true)
    const [left,right]=driver.arms
    const local=(x,y,z)=>new V(x,y,z).applyQuaternion(root.quaternion)
    const action=this.raise,rest=1-action,t=this.lift,r=this.cycle
    const sway=Math.sin(actor.phase)*actor.move
    const pitch=mix(rest*(small?.92:.51)+action*clamp(g.pitch,-.95,1.08),.034,r.lower)-t*(small?.33:.225)-r.bounce*.124
    this.rotation.copy(root.quaternion).multiply(q(pitch,rest*(small?-.04:.61)+sway*.016+r.turn*.55-this.sway,rest*.08+r.turn*.44+this.sway))
    const mid=pos(right.upper).lerp(pos(left.upper),.5)
    const reachZ=small?.466:.285
    const forward=new V(0,0,reachZ-.099*t-(small?.18:.053)*r.lower).applyQuaternion(this.rotation)
    const at=this.position.copy(mid).add(local((small?-.095:-.142)-.056*r.turn,
      .034*action-.039*rest+.009*sway-.123*r.lower-.033*r.bounce,rest*(small?.057:.078)+.09*r.turn)).add(forward)
    const point=at.clone()
    const set=(hand,center,support)=>{
      const side=hand.side
      const swing=support?q(.064+.49*r.travel,.142+.58*r.clasp,.482-.86*r.sweep):q(-.08,.201,.084)
      const orientation=this.rotation.clone().multiply(swing).multiply(q(0,-Math.PI/2,0)).multiply(hand.offset)
      const target=center.clone().sub(hand.palm.clone().applyQuaternion(orientation))
      if(this.blend<.995)target.lerp(pos(hand.hand),1-this.blend)
      reach(hand.upper,hand.wrist,hand.hand,target,local(-side*.27,-.53,.04))
      const localRotation=rot(hand.wrist).invert().multiply(orientation)
      hand.hand.quaternion.slerp(localRotation,this.blend)
      hand.hand.updateMatrixWorld(true)
      return pos(hand.hand).add(hand.palm.clone().applyQuaternion(rot(hand.hand)))
    }
    // If the requested pose exceeds the arm length, the prop follows the
    // hand. This also handles entering and leaving a pose mid-stride.
    at.copy(set(right,point,false))
    const other=(small?new V(.015,-.024,.015):new V(.002,-.004,g.equip.gun==='grouse'?.192:.188)).applyQuaternion(this.rotation).add(at)
    if(r.lower>0){
      other.lerp(mid.clone().add(local(.235,-.427,.127)),r.travel)
      other.add(local(.079*r.sweep,-.046*r.sweep+.034*r.bounce,.052*r.sweep))
      other.lerp(at.clone().add(local(.058,-.033+.055*r.bounce,.045)),r.clasp)
    }
    set(left,other,true)
    actor.bend.set(mix(actor.bend.x,.81-r.travel*.48-r.sweep*.16,this.blend),mix(actor.bend.y,.89,this.blend))
  }
}
