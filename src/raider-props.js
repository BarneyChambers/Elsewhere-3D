import {Euler,Mesh,Quaternion,ShaderMaterial,Sprite,Vector3} from 'three'
import {clamp} from './geo.js'
import {flashesAllowed} from './display-options.js'
import {weaponFit} from './weapon-design.js'
import {Forge,finish} from './weapon-mesh.js'
import {weaponMesh} from './weapon-model.js'
import {setMechanism} from './weapon-finish.js'
import {crawling,disarmed} from './injury.js'

// Keep the grip, muzzle, sight and stock at their real locations even
// outside the detail radius or while a group first comes into view.
function silhouette(id){
  const b=new Forge(),f=weaponFit(id)
  const {axis,heel,nose,top,short,traditional}=f
  const metal=[0x383a40,finish.steel],grip=[0x26252c,finish.grip]
  const stock=traditional?[0x885337,finish.wood]:[0x4d5250,finish.polymer]
  const rear=short?-heel:-63,end=short?nose:Math.min(nose-30,310)
  b.loft(metal,[[rear,12,top,19],[end,short?25:10,top-8,18]])
  b.plate(grip,0,35,[[-17,22],[25,22],[6,-76],[-36,-73]])
  if(!short){
    b.plate(stock,0,44,[[-heel,axis+8],[-40,axis],[-40,19],[-heel,-46]])
    b.loft(metal,[[end-1,axis-13,axis+13,13],[nose,axis-11,axis+11,11]])
    if(traditional)b.loft(stock,[[68,0,axis,23],[end-12,0,axis,21]])
    else b.plate(grip,0,35,[[62,24],[126,24],[153,-110],[89,-117]])
  }
  if(f.optic!=='iron'){
    const d=f.optic==='scope'?192:47
    b.loft(metal,[[14-d/2,top-5,f.sight*1000+14,17],[14+d/2,top-5,f.sight*1000+14,17]])
  }
  return b.geometry()
}

// Scene lighting and finish textures are shared with the player. Each
// visible prop needs its own mechanism and flash uniforms.
function material(base){
  const {vertexShader,fragmentShader,side,uniforms:u}=base
  return new ShaderMaterial({vertexShader,fragmentShader,side,uniforms:{
    ...u,movement:{value:u.movement.value.clone()},travel:{value:u.travel.value.clone()},spin:{value:0}
  }})
}
function sprite(view,source){
  const effect=new Sprite(source.material.clone())
  view.scene.add(effect)
  return effect
}

export class RaiderProps{
  shapes=new Map()
  local=new Vector3()
  rotation=new Quaternion()
  angle=new Euler()
  begin(){
    this.promoted=false
    for(const asset of this.shapes.values())asset.used=false
  }
  shape(id,detail){
    const key=detail?id:id+'/far'
    let asset=this.shapes.get(key)
    if(!asset){
      if(detail&&this.promoted)return this.shape(id,false)
      if(detail)this.promoted=true
      asset={geometry:detail?weaponMesh(id):silhouette(id)}
      this.shapes.set(key,asset)
    }
    asset.used=true
    return asset.geometry
  }
  end(){
    for(const [key,asset] of this.shapes)if(!asset.used){
      asset.geometry.dispose()
      this.shapes.delete(key)
    }
  }
  release(e){
    for(const key of ['weapon','flash','smoke']){
      const mesh=e[key]
      if(!mesh)continue
      mesh.removeFromParent()
      mesh.material.dispose()
      e[key]=null
    }
  }
  show(view,g,e,frame,detail){
    const id=e.gun
    if(e.flash)e.flash.visible=false
    if(e.smoke)e.smoke.visible=false
    if(!id||(e.dead?!g.cache?.['drop/'+e.actor.id]?.[id]:disarmed(e.actor))){
      if(e.weapon)this.release(e)
      return
    }
    const shape=this.shape(id,detail)
    if(!e.weapon){
      e.weapon=new Mesh(shape,material(view.props.material))
      e.weapon.layers.enable(1)
      view.scene.add(e.weapon)
    }
    const w=e.weapon,a=e.actor
    w.geometry=shape
    w.position.copy(e.position);w.quaternion.copy(e.rotation)
    const grounded=crawling(a)
    if(e.dead||grounded){
      // A dropped piece lands beside the body. Search removes it on the
      // very same frame the authoritative bag no longer contains it.
      const f=clamp((g.time-((grounded?e.groundedAt:a.deathAt)??-Infinity))/.49)
      w.position.lerp(this.local.set(-.48,.031,.04+e.phase*.21),f*f)
      w.quaternion.slerp(this.rotation.setFromEuler(this.angle.set(0,-.38+.4*e.phase,Math.PI/2)),f)
    }
    w.position.applyMatrix4(frame)
    w.quaternion.premultiply(this.rotation.setFromRotationMatrix(frame))
    const age=e.dead||grounded?Infinity:g.time-(e.shotAt??-Infinity)
    const flash=age>=0&&age<.074&&flashesAllowed(view.settings)?1-age/.074:0
    setMechanism(w.material,e.dead||grounded?null:e.mechanics,flash)
    if(age<0||age>.46)return
    if(e.fired!==e.shotAt){
      e.fired=e.shotAt
      const at=e.anchor??=new Vector3()
      at.fromArray(weaponFit(id).muzzle).applyQuaternion(w.quaternion).add(w.position)
      at.x+=view.origin[0];at.z+=view.origin[1]
    }
    const at=this.local.copy(e.anchor)
    at.x-=view.origin[0];at.z-=view.origin[1]
    if(flash&&view.props.flash){
      const f=e.flash??=sprite(view,view.props.flash)
      f.visible=true;f.position.copy(at)
      f.scale.setScalar(.29+age)
      f.material.rotation=e.shotAt*41;f.material.opacity=flash
    }
    if(view.settings?.motion!==false&&view.props.smoke){
      const puff=e.smoke??=sprite(view,view.props.smoke)
      puff.visible=true;puff.position.copy(at)
      puff.position.y+=.34*age;puff.position.x+=.12*age*e.side
      puff.scale.setScalar(.14+age*.65)
      puff.material.opacity=.47*(1-age/.46)
    }
  }
}
