import {rationBatch} from './food-props.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compressed} from './files.js'
import {firePlume} from './fire.js'
import {geometry} from './actors.js'

// Locations in each mesh's bind pose, in metres. A rigid accessory uses the
// same transform as a vertex that is fully weighted to the upper spine.
const sockets={
  hiker:{roll:[0,.927,-.186],lamp:[-.119,1.213,.219]},
  'female-mechanic':{pack:[0,.856,-.187],lamp:[-.124,1.175,.132]},
  fisherman:{pack:[0,.90,-.268],lamp:[-.12,1.17,.214]}
}
async function loadProp(view,key){
  const bytes=await compressed(GAME_FILES.gear[key]).arrayBuffer()
  const gltf=await new GLTFLoader().parseAsync(bytes,'')
  const m=gltf.scene.getObjectByProperty('isMesh',true)
  const tex=m.material.map
  tex.colorSpace=T.NoColorSpace;tex.anisotropy=4;tex.needsUpdate=true
  m.material.dispose()
  m.material=view.material({gearTex:{value:tex},gearKind:{value:key==='pack'?1:key==='lamp'?2:key==='roll'?3:0}})
  m.material.defines.GEAR=1
  m.layers.enable(1)
  m.removeFromParent()
  return m
}

function ration(name,view){
  const obj=new T.Mesh(geometry(rationBatch(name)),view.mat)
  obj.layers.enable(1);obj.layers.enable(3)
  view.scene.add(obj)
  return obj
}
export class Gear{
  async init(view){
    if(this.ready)return this.ready
    this.plume=firePlume(view)
    this.props={}
    this.slots={}
    this.rations=new Map()
    this.root=new T.Group()
    view.scene.add(this.root)
    this.root.matrixAutoUpdate=false
    this.ready=Promise.all(Object.keys(GAME_FILES.gear).map(async key=>{
      const model=await loadProp(view,key)
      this.props[key]=model
      if(key==='lamp'){
        this.slots[key]=model.clone()
        this.slots[key].layers.enable(3)
        this.root.add(this.slots[key])
      }
    }))
    await this.ready
    const {lamp}=this.slots
    lamp.rotation.x=.101
    this.lens=new T.Mesh(new T.SphereGeometry(.016,10,7),new T.MeshBasicMaterial({color:0xffefbb}))
    this.lens.position.set(0,.149,.032)
    lamp.add(this.lens)
  }
  object(type){
    const m=this.props[type==='dropped'?'pack':type]
    if(!m)return null
    // These geometries join the placed-object lifetime in View. Materials and
    // maps live for the whole session, including travel and subsequent runs.
    const a=new T.Mesh(m.geometry.clone(),m.material)
    a.layers.enable(1);a.layers.enable(2)
    if(type==='fire')a.add(this.plume.clone())
    if(type==='dropped')a.scale.setScalar(.58)
    return a
  }
  sync(view,g){
    const actor=view.player
    const visible=actor.root.visible&&!g.driving&&!g.board&&!g.helm
    const grip=actor.grip
    for(const m of this.rations.values())m.visible=false
    if(visible&&grip.enabled&&grip.scale>.001){
      const key=grip.item
      if(!this.rations.has(key))this.rations.set(key,ration(key,view))
      const prop=this.rations.get(key)
      prop.visible=true;prop.position.copy(grip.position)
      prop.quaternion.copy(grip.rotation)
      prop.scale.setScalar(grip.scale)
    }
    // Clothing, scarves and luggage are part of the fitted body.
    // The light is a separate prop attached to the animated spine.
    this.root.visible=visible&&g.torch
    if(!this.root.visible)return
    const {lamp}=this.slots
    if(this.actor!==actor){
      this.actor=actor
      lamp.position.fromArray(sockets[actor.name].lamp)
      this.joint=actor.mesh.skeleton.bones.findIndex(b=>b.name==='Spine01')
    }
    const s=actor.mesh.skeleton,bone=s.bones[this.joint]
    bone.updateWorldMatrix(true,false)
    this.root.matrix.multiplyMatrices(bone.matrixWorld,s.boneInverses[this.joint])
    this.root.matrixWorldNeedsUpdate=true
    lamp.visible=g.torch
    if(lamp.visible)this.lens.getWorldPosition(view.uniforms.lampOrigin.value)
  }
}

