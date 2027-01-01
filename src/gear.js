import {rationBatch} from './food-props.js'
import {looseGeometry,looseMaterial} from './drop-models.js'
import {items} from './items.js'
import {packed} from './food/packed.js'
import {Batch} from './mesh.js'
import {firstAid} from './item-models/care.js'
import {pieces} from './item-models/shapes.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compressed} from './files.js'
import {firePlume} from './fire.js'
import {geometry} from './actors.js'
import {ServiceTools} from './service-tools.js'
import {anchorLamp} from './human/anchors.js'

// Depth at a stitch on the front of the fitted shirt, including
// pockets, harnesses and outer layers. Probe in the bind pose only
// when the torch first meets a new mesh. No raycasts during motion.
function front({attributes:{position:p},index},x,y){
  let depth=-Infinity
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    const ay=p.getY(a)-y,by=p.getY(b)-y,cy=p.getY(c)-y
    if(ay>0&&by>0&&cy>0||ay<0&&by<0&&cy<0)continue
    const ax=p.getX(a)-x,bx=p.getX(b)-x,cx=p.getX(c)-x
    const u=bx*cy-by*cx,v=cx*ay-cy*ax,w=ax*by-ay*bx
    if((u<0||v<0||w<0)&&(u>0||v>0||w>0))continue
    const sum=u+v+w
    if(sum)depth=Math.max(depth,(u*p.getZ(a)+v*p.getZ(b)+w*p.getZ(c))/sum)
  }
  return depth
}

function fitLamp(lamp,geometry,spine){
  const p=lamp.position.setFromMatrixPosition(spine)
  const x=p.x-.05*p.y,y=p.y-.013
  const top=front(geometry,x,y),base=front(geometry,x,y-.084)
  // Seat the neck just below the lens against the chest. Limit the
  // pitch so a raised pocket cannot tip the handle out horizontally.
  const angle=Number.isFinite(top-base)?T.MathUtils.clamp((top-base)/.084-.12,-.375,.04):0
  lamp.rotation.x=angle
  p.set(x,y-.122*Math.cos(angle),(Number.isFinite(top)?top:p.z+.14)+.015-.122*Math.sin(angle))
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

function heldItem(name,view,companion=false,fabric){
  let shape,material=view.mat
  if(companion){
    // The open bottle is slimmer than a sealed inventory bottle.
    const batch=new Batch()
    const aid=name==='bandage'
    if(aid)firstAid(pieces(batch),name)
    else packed(pieces(batch),name,true)
    shape=geometry(batch.bake())
    if(aid)shape.translate(0,-.047,0)
    const radius=aid?.78:.73
    shape.scale(radius,aid?1.11:1,radius)
  }else if(items[name]?.group==='Provisions')shape=geometry(rationBatch(name))
  else{
    shape=looseGeometry(name,view.player.mesh.skeleton,fabric)
    if(!shape)return
    const size=shape.boundingBox.getSize(new T.Vector3())
    const scale=Math.min(1,.36/Math.max(size.x,size.y,size.z))
    shape.center().scale(scale,scale,scale)
    material=looseMaterial(name,view)
  }
  const obj=new T.Mesh(shape,material)
  obj.layers.enable(1)
  if(!companion)obj.layers.enable(3)
  view.scene.add(obj)
  return obj
}
function fitItem(prop,grip){
  prop.visible=true
  prop.position.copy(grip.position)
  prop.quaternion.copy(grip.rotation)
  prop.scale.setScalar(grip.scale)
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
    this.lens=new T.Mesh(new T.CircleGeometry(.0178,24),new T.MeshBasicMaterial({color:0xffefbb}))
    this.lens.position.set(0,.155,.039)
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
    if(actor.service?.visible||this.service){
      this.service??=new ServiceTools()
      this.service.sync(view,visible&&actor.service)
    }
    const grip=actor.grip
    for(const m of this.rations.values())if(m)m.visible=false
    if(visible&&grip.enabled&&grip.scale>.001){
      const id=grip.item,fabric=g.fabrics?.[id]
      const key=fabric?[id,fabric.color,fabric.pattern].join('/'):id
      if(!this.rations.has(key)){
        // Rotating through a whole backpack should not permanently
        // attach every item model to the scene.
        if(this.rations.size>=4){
          const [old,mesh]=this.rations.entries().next().value
          mesh?.removeFromParent()
          mesh?.geometry.dispose()
          this.rations.delete(old)
        }
        this.rations.set(key,heldItem(id,view,false,fabric))
      }
      const prop=this.rations.get(key)
      if(prop){
        fitItem(prop,grip)
        if(actor.humanPropOffset)prop.position.add(actor.humanPropOffset)
        if(actor.inventoryPreview)prop.updateMatrixWorld()
      }
    }
    const friend=view.friend,drink=friend?.grip,pose=friend?.face?.conversation
    if(this.water)this.water.visible=false
    if(this.bandage)this.bandage.visible=false
    if(friend?.root?.visible&&drink?.enabled&&drink.item==='water'&&drink.scale>.001){
      this.water??=heldItem('water',view,true)
      fitItem(this.water,drink)
    }else if(friend?.root?.visible&&pose?.active&&pose.aid!=null&&pose.bandage?.scale>.001){
      this.bandage??=heldItem('bandage',view,true)
      fitItem(this.bandage,pose.bandage)
    }
    // Clothing, scarves and luggage are part of the fitted body.
    // The light is a separate prop attached to the animated spine.
    this.root.visible=visible&&g.torch&&!!actor.clothes
    if(!this.root.visible)return
    if(anchorLamp(this,actor.humanAvatar)){
      this.fitting=null
      this.lens.getWorldPosition(view.uniforms.lampOrigin.value)
      return
    }
    const {lamp}=this.slots,{geometry,skeleton:s}=actor.clothes
    if(this.fitting!==geometry.id){
      this.fitting=geometry.id
      this.joint=s.bones.findIndex(b=>b.name==='Spine')
      fitLamp(lamp,geometry,this.root.matrix.copy(s.boneInverses[this.joint]).invert())
    }
    const bone=s.bones[this.joint]
    bone.updateWorldMatrix(true,false)
    this.root.matrix.multiplyMatrices(bone.matrixWorld,s.boneInverses[this.joint])
    this.root.matrixWorldNeedsUpdate=true
    this.lens.getWorldPosition(view.uniforms.lampOrigin.value)
  }
}

