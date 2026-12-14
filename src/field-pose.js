import {Vector3 as V,Quaternion as Q,Euler} from 'three'
import {clamp,decay,mix} from './geo.js'
import {guns} from './field-kit.js'
import {reach} from './grip.js'

const pos=joint=>new V().setFromMatrixPosition(joint.matrixWorld)
const rot=joint=>new Q().setFromRotationMatrix(joint.matrixWorld)
const q=(x,y,z)=>new Q().setFromEuler(new Euler(x,y,z,'YXZ'))
export const visibleProp=g=>!!g.equip.gun&&!g.dead&&!g.flight&&!g.driving&&!g.board&&!g.swimming&&!g.vault&&!g.seat&&!g.evading&&!g.attack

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
  reset(){this.raise=0;this.blend=0;this.show=false;this.lift=0}
  layer(actor,g,dt){
    const held=visibleProp(g)&&!actor.motion&&!g.interaction
    const age=g.shotFX?g.time-g.shotFX.time:Infinity
    const style=guns[g.shotFX?.id]
    const hit=held&&age<(style?.period??0)
    this.show=!!held
    this.blend=decay(this.blend,held?1:0,held?22:23,dt)
    this.raise=decay(this.raise,held&&(g.focus||age<.57)?1:0,hit?60:14,dt)
    this.lift=hit?Math.sin(clamp(age/.16)*Math.PI)*Math.exp(-age*7)*(style?.weight||1):0
    if(this.blend<.001)return false
    const clip=this.clips[hit?2:g.focus?1:0]
    const at=hit?age/style.period*clip.duration:actor.time%clip.duration
    const sample=new Q()
    const base=actor.hips.quaternion.clone().invert().multiply(sample.fromArray(clip.hips.sample.evaluate(at)))
    for(const {joint,sample:curve} of clip.joints){
      if(!joint)continue
      sample.fromArray(curve.evaluate(at))
      if(joint===actor.lowerBack)sample.premultiply(base)
      joint.quaternion.slerp(sample,this.blend)
    }
    actor.chest.rotateX((clamp(g.pitch,-.68,.78)*this.raise*.54+.12*(1-this.raise))*this.blend)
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
    const action=this.raise,rest=1-action,t=this.lift
    const sway=Math.sin(actor.phase)*actor.move
    const pitch=rest*(small?.92:.51)+action*clamp(g.pitch,-.85,.94)-t*.18
    this.rotation.copy(root.quaternion).multiply(q(pitch,rest*(small?-.04:.61)+sway*.016,rest*.08))
    const mid=pos(right.upper).lerp(pos(left.upper),.5)
    const reachZ=small?.466:.285
    const forward=new V(0,0,reachZ-.054*t).applyQuaternion(this.rotation)
    const at=this.position.copy(mid).add(local(small?-.095:-.142,.034*action-.039*rest+.009*sway,rest*(small?.057:.078))).add(forward)
    const point=at.clone()
    const set=(hand,center,support)=>{
      const side=hand.side
      const swing=support?q(.064,.142,.482):q(-.08,.201,.084)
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
    const other=(small?new V(.04,-.015,.002):new V(.008,.002,g.equip.gun==='grouse'?.192:.188)).applyQuaternion(this.rotation).add(at)
    set(left,other,true)
    actor.bend.set(mix(actor.bend.x,.81,this.blend),mix(actor.bend.y,.89,this.blend))
  }
}
