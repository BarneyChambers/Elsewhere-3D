import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Footing} from './footing.js'
import {compressed} from './files.js'
import {clamp,decay,turn,TAU} from './geo.js'

export const outfits={hiker:'Hiker', 'female-mechanic':'Mechanic',fisherman:'Fisherman'}
export async function loadRig(name){
  const data=await compressed(GAME_FILES.rigs[name]).arrayBuffer()
  const gltf=await new GLTFLoader().parseAsync(data,'')
  const meshes=[]
  gltf.scene.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)})
  meshes.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
  const mesh=meshes[0]
  if(!mesh)throw Error('Missing character skin in '+name)
  mesh.frustumCulled=false
  // The custom world shader does lighting in display RGB.
  for(const t of [mesh.material.map,mesh.material.normalMap])if(t){
    t.colorSpace=THREE.NoColorSpace;t.anisotropy=4;t.needsUpdate=true
  }
  return {root:gltf.scene,mesh,meshes,animations:gltf.animations}
}

// Derive clothing boundaries once from anatomical weights on the imported
// skeleton. The patterns stay in the rest pose while the body moves.
export function clothingMasks(name,mesh){
  const {position:p,skinIndex,skinWeight}=mesh.geometry.attributes
  const bones=mesh.skeleton.bones,css=new Float32Array(4*p.count)
  const mechanic=name==='female-mechanic',hiker=name==='hiker'
  const top=hiker?1.466:mechanic?1.35:1.39
  const waist=hiker?1.028:mechanic?.993:.946
  const parts=bones.map(b=>/Hand|Finger|Thumb|Index|Pinky/.test(b.name)?0:/Foot|Toe/.test(b.name)?1:/Spine|Hips|Shoulder/.test(b.name)?2:/Arm/.test(b.name)?3:-1)
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i)
    const coverage=[0,0,0,0]
    for(let k=0;k<4;k++){
      const part=parts[skinIndex.getComponent(i,k)]
      if(part!==-1)coverage[part]+=skinWeight.getComponent(i,k)
    }
    const hand=smooth((coverage[0]-.17)/.37)
    const foot=smooth((coverage[1]-.18)/.51)
    const back=hiker?smooth((z+.095)/.05):1
    const vest=smooth((coverage[2]-.4)/.5)*smooth((y-waist)/.022)*smooth((top-y+.042*smooth((x-.078)/.044))/.025)
    const torso=Math.max(vest,smooth((coverage[2]-.3)/.4)*smooth((y-waist+.105)/.084)*smooth((top+.043-y)/.048))
    css.set([hand,foot,vest*back,Math.max(torso*back,smooth((coverage[3]-.15)/.5))*(1-hand)],i*4)
  }
  return new THREE.BufferAttribute(css,4)
}
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
const mod=x=>x-Math.floor(x)
// All movement is in place. Share a left-foot contact phase between different
// gait periods, advancing it by actual movement after collision resolution.
export class Survivor{
  static async create(view,name){
    return new Survivor(view,name,await loadRig(name))
  }
  constructor(view,name,{root,mesh,animations}){
    this.name=name;this.root=root;this.mesh=mesh
    const base=mesh.material
    mesh.layers.enable(1)
    mesh.geometry.setAttribute('wearRegion',clothingMasks(name,mesh))
    this.worn=new THREE.Vector4()
    mesh.material=view.material({worn:{value:this.worn},clothColor:{value:base.map},clothNormals:{value:base.normalMap},jacket:{value:name==='hiker'?1:0}})
    mesh.material.defines.SURVIVOR=1
    base.dispose()
    this.clips=Object.fromEntries(animations.map(a=>[a.name,a]))
    this.mixer=new THREE.AnimationMixer(root)
    this.actions={}
    for(const a of animations){
      const act=this.actions[a.name]=this.mixer.clipAction(a)
      act.setEffectiveWeight(0).play()
      act.paused=true
    }
    this.head=root.getObjectByName('Head')
    this.chest=root.getObjectByName('Spine')
    this.hips=root.getObjectByName('Hips')
    this.hand=root.getObjectByName('LeftHand')
    this.elbow=root.getObjectByName('LeftForeArm')
    this.lowerBack=root.getObjectByName('Spine02')
    this.arc=['Spell_Simple_Idle_Loop','Spell_Simple_Shoot'].map(name=>{
      const clip=this.clips[name]
      const rotation=t=>({bone:root.getObjectByName(t.name.split('.')[0]),sample:t.createInterpolant()})
      return {duration:clip.duration,hips:rotation(clip.tracks.find(t=>t.name==='Hips.quaternion')),
        rotations:clip.tracks.filter(t=>t.name.endsWith('.quaternion')&&!/Hips|Leg|Foot|Toe/.test(t.name)).map(rotation)}
    })
    this.feet=new Footing(root,mesh)
    this.reset()
  }
  reset(){
    this.feet.restore();this.feet.reset()
    this.phase=this.move=this.jog=this.sprint=this.crouch=this.swim=0
    this.time=0;this.speed=0;this.jump=0;this.land=0;this.air=false
    this.lastYaw=null;this.lean=0;this.look=0;this.tilt=0;this.motion=null
    this.arcMix=0;this.back=0;this.goLeft=0;this.goRight=0
    this.previousHit=0;this.strike='Punch_Jab';this.lastInteraction=null
  }
  pose(g,t,dt){
    const outfit=g.equip
    this.worn.set(outfit.hands?1:0,outfit.feet==='boots'?1:outfit.feet==='trainers'?2:0,
      outfit.body==='vest'?1:outfit.body==='coat'?2:0,g.swimming?1:g.room?0:g.rain||0)
    this.feet.restore()
    this.root.rotation.y=Math.PI-g.yaw
    const speed=g.speed
    this.speed=decay(this.speed,speed,speed>this.speed?15:18,dt)
    this.move=decay(this.move,smooth(this.speed/1.09),18,dt)
    this.jog=decay(this.jog,smooth((this.speed-1.75)/1.07),17,dt)
    this.sprint=decay(this.sprint,smooth((this.speed-3.69)/1.51),12,dt)
    this.crouch=decay(this.crouch,g.crouch?1:0,13,dt)
    this.swim=decay(this.swim,g.swimming?1:0,7,dt)
    this.time+=dt
    // Camera-relative locomotion uses actual directional clips. Square the
    // direction cosines so diagonal travel blends to unit total weight.
    const [vx,vz]=g.velocity,k=1/Math.max(.18,Math.hypot(vx,vz))
    const pinned=(g.focus||g.cooldown>0)&&!g.vault&&!g.evading&&!g.swimming
    const lateral=pinned?(vx*Math.cos(g.camYaw)+vz*Math.sin(g.camYaw))*k:0
    const backward=pinned?(vz*Math.cos(g.camYaw)-vx*Math.sin(g.camYaw))*k:0
    this.goLeft=decay(this.goLeft,Math.min(0,lateral)**2,15,dt)
    this.goRight=decay(this.goRight,Math.max(0,lateral)**2,15,dt)
    this.back=decay(this.back,Math.max(0,backward)**2,15,dt)
    const side=this.goLeft+this.goRight
    const forward=Math.max(0,1-this.back-side)
    const runStride=(1-this.jog)*1.42+this.jog*(2.69+this.sprint*.74)
    const stride=this.crouch*1.4+(1-this.crouch)*(forward*runStride+side*2.27+this.back*1.8)
    this.phase=mod(this.phase/TAU+Math.max(.42,speed)*dt/stride)*TAU
    const phase=this.phase/TAU
    const layers=[]
    const loop=(name,weight,at=this.time/this.clips[name].duration)=>{
      if(weight>.00001)layers.push({name,weight,f:mod(at)})
    }
    const overlay=(name,weight,f)=>{
      if(weight<=0)return
      weight=clamp(weight)
      for(const l of layers)l.weight*=1-weight
      layers.push({name,weight,f:clamp(f,0,.99998)})
    }
    const walk=(1-this.crouch)*this.move
    loop('Idle_Loop',(1-this.crouch)*(1-this.move)+walk*side*.29)
    loop('walk',walk*forward*(1-this.jog),phase+.54)
    loop('Walking_Backwards',walk*this.back,phase+.838)
    loop('Running_Strafe_Left',walk*this.goLeft*.71,phase+.175)
    loop('Running_Strafe_Right',walk*this.goRight*.71,phase+.175)
    loop('run',walk*forward*this.jog*(1-this.sprint),phase+.366)
    loop('Sprint_Loop',walk*forward*this.jog*this.sprint,phase+.107)
    loop('Crouch_Idle_Loop',this.crouch*(1-this.move))
    loop('Crouch_Fwd_Loop',this.crouch*this.move,phase+.402)
    if(g.air&&!this.air){this.jump=0;this.land=0}
    if(!g.air&&this.air)this.land=.34
    this.air=g.air
    if(this.air){
      this.jump+=dt
      overlay('Jump_Loop',smooth(this.jump/.145),.08+this.jump*.32)
    }else if(this.land>0){
      this.land=Math.max(0,this.land-dt)
      overlay('Jump_Land',smooth(this.land/.26),.018+(.34-this.land)*.78)
    }
    if(g.gesture&&g.gesture!==this.lastInteraction){
      this.lastInteraction=g.gesture
      this.motion={name:g.gesture.name,start:this.time,length:g.gesture.length}
    }
    if(this.motion){
      const {name,start,length}=this.motion,f=(this.time-start)/length
      overlay(name,smooth(f*6)*smooth((1-f)*3)*(1-.62*this.move),f)
      if(f>=1)this.motion=null
    }
    if(g.attack>this.previousHit)this.strike=this.strike==='Punch_Jab'?'Punch_Cross':'Punch_Jab'
    this.previousHit=g.attack
    if(g.attack>0){
      const f=1-g.attack
      overlay(this.strike,smooth(f*6)*smooth((1-f)*3.6),.08+.89*f)
    }
    if(g.evading){
      const f=g.evading.progress
      overlay(g.evading.clip,smooth(f*7)*smooth((1-f)*5),f)
    }
    if(g.vault){
      const f=g.vault.progress
      overlay('ClimbUp_1m',smooth(f*7.5)*smooth((1-f)*7),f)
    }
    if(g.stagger>0)overlay('Hit_Chest',smooth(g.stagger*4)*.82,1-g.stagger/.46)
    if(this.swim>.001){
      for(const l of layers)l.weight*=1-this.swim
      loop('Swim_Idle_Loop',this.swim*(1-this.move))
      loop('Swim_Fwd_Loop',this.swim*this.move)
    }
    if(g.dead){
      const elapsed=g.time-g.deathTime
      overlay('Death01',smooth(elapsed/.13),elapsed/Math.min(1.58,this.clips.Death01.duration))
    }
    for(const action of this.used||[])action.setEffectiveWeight(0)
    this.used=[]
    for(const {name,weight,f} of layers){
      const action=this.actions[name]
      action.time=f*this.clips[name].duration
      action.setEffectiveWeight(weight)
      this.used.push(action)
    }
    this.mixer.update(0)
    const emitting=!g.dead&&!g.vault&&g.equip.pulse&&(g.focus||g.cooldown>0)&&!g.evading
    this.arcMix=decay(this.arcMix,emitting&&!g.swimming&&!g.stagger?1:0,emitting?22:11,dt)
    if(this.arcMix>.001){
      const shot=g.cooldown>0
      const clip=this.arc[shot?1:0]
      const at=shot?(1-g.cooldown/.43)*clip.duration:this.time%clip.duration
      const sample=new THREE.Quaternion()
      const base=this.hips.quaternion.clone().invert().multiply(sample.fromArray(clip.hips.sample.evaluate(at)))
      // Apply the source hip rotation to the lower spine instead of the
      // animated legs, preserving foot contacts during an upper-body action.
      for(const {bone,sample:curve} of clip.rotations){
        if(!bone)continue
        sample.fromArray(curve.evaluate(at))
        if(bone===this.lowerBack)sample.premultiply(base)
        bone.quaternion.slerp(sample,this.arcMix)
      }
      this.chest.rotateX(clamp(g.pitch,-.64,.8)*this.arcMix*.61)
    }
    // Small grounded offsets, reactive torso and gaze. Actions remain on the
    // same skeleton, so changing direction never swaps out a rendered model.
    if(g.dead)return
    const yawRate=turn(this.lastYaw??g.yaw,g.yaw)/Math.max(dt,.0001)
    this.lastYaw=g.yaw
    this.lean=decay(this.lean,clamp(-yawRate*.046,-.21,.21)*this.jog,7,dt)
    this.look=decay(this.look,clamp(turn(g.yaw,g.camYaw),-.81,.81),10,dt)
    this.tilt=decay(this.tilt,clamp(g.pitch-.12,-.54,.52),10,dt)
    this.chest.rotateZ(this.lean)
    this.chest.rotateY(-this.look*.29)
    this.head.rotateY(-this.look*.68)
    this.head.rotateX(this.tilt*.81)
    this.hips.position.y+=this.swim*(1.21-.86*this.move)-walk*forward*((1-this.jog)*.034+this.jog*(1-this.sprint)*.019)
    this.feet.step(g,this,dt)
  }
  dispose(){
    this.root.removeFromParent()
    this.mixer.stopAllAction()
    this.mesh.skeleton.dispose()
    this.mesh.geometry.dispose()
    const m=this.mesh.material
    m.uniforms.clothColor.value.dispose();m.uniforms.clothNormals.value.dispose();m.dispose()
  }
}

