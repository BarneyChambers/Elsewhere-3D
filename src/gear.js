import {satchelMesh} from './outerwear.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compressed} from './files.js'
import {firePlume} from './fire.js'
import {Batch,T as surface} from './mesh.js'
import {geometry} from './actors.js'

const V=T.Vector3
// Locations in each mesh's bind pose, in metres. A rigid accessory uses the
// same transform as a vertex that is fully weighted to the upper spine.
const sockets={
  hiker:{roll:[0,.927,-.186],lamp:[-.119,1.213,.219]},
  'female-mechanic':{
    pack:[0,.856,-.187],lamp:[-.124,1.175,.132],
    strap:[[.11,1.26,-.184],[.113,1.368,-.098],[.117,1.38,-.031],[.117,1.324,.072],[.114,1.252,.127],[.112,1.178,.128],[.143,1.093,.066],[.17,1.043,-.033],[.147,.996,-.16]]
  },
  fisherman:{
    pack:[0,.90,-.268],lamp:[-.12,1.17,.214],
    strap:[[.108,1.31,-.242],[.138,1.395,-.176],[.155,1.41,-.042],[.147,1.351,.169],[.116,1.274,.211],[.118,1.155,.207],[.158,1.064,.192],[.213,1.01,.037],[.166,.955,-.164]]
  }
}
function harness(sockets){
  const batch=new Batch()
  for(const side of [-1,1]){
    const curve=new T.CatmullRomCurve3(sockets.strap.map(([x,y,z])=>new V(side*x,y,z)))
    let prev
    for(let i=0;i<=36;i++){
      const t=i/36,v=curve.getPoint(t),tan=curve.getTangent(t)
      const width=t<.63?.023:.017
      const forward=tan.clone().cross(new V(1,0,0)).normalize()
      const lateral=forward.clone().cross(tan).normalize()
      const ring=[]
      for(const [x,y] of [[1,-1],[1,1],[-1,1],[-1,-1]]){
        ring.push(v.clone().addScaledVector(lateral,x*width).addScaledVector(forward,y*.006).toArray())
      }
      if(prev){
        for(let j=0;j<4;j++){
          const k=(j+1)%4
          batch.quad(prev[j],prev[k],ring[k],ring[j],i===19||i===22?0x977356:j===1?0x39372e:0x222321,surface.cloth,.11,.071,null,0,.071*i)
        }
      }
      prev=ring
    }
  }
  return geometry(batch.bake())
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
  const m=new Batch(),o=[0,0]
  const tube=(h,l,r,c,t=surface.metal,r2=r)=>m.pole(o,h,l,r,c,t,14,r2)
  if(name==='flask'){
    tube(-.113,.178,.043,0x466973)
    tube(.065,.032,.043,0x52777e,surface.metal,.024)
    tube(.096,.034,.019,0x809a96)
    tube(.12,.009,.022,0xd2dad1)
    tube(-.116,.011,.044,0x434744)
    tube(-.028,.057,.044,0xbdc1a0,surface.cloth)
    tube(.011,.008,.0446,0x91743a)
  }else if(name==='soda'||name==='tin'){
    const h=name==='tin'?.092:.13,r=name==='tin'?.044:.035
    tube(-h/2,h,r,name==='tin'?0xa86542:0xd68832)
    for(const sign of [-1,1])tube(sign*h/2-.004,.008,r+.001,0xa3a69f)
    tube(-.017,.029,r+.0006,0xdacc9c,surface.cloth)
  }else{
    m.box(o,-.041,.067,.104,.044,0xb27e45,surface.slab,[1,0],true)
    m.box(o,-.046,.072,.06,.052,0xc2b58d,surface.cloth,[1,0],true)
  }
  const obj=new T.Mesh(geometry(m.bake()),view.mat)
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
      if(['pack','lamp','roll'].includes(key)){
        this.slots[key]=model.clone()
        this.slots[key].layers.enable(3)
        this.root.add(this.slots[key])
      }
    }))
    await this.ready
    const {pack,roll,lamp}=this.slots
    pack.rotation.y=Math.PI
    roll.scale.set(1,.76,.81)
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
    const visible=actor.root.visible&&!g.driving&&!g.board
    const grip=actor.grip
    for(const m of this.rations.values())m.visible=false
    if(visible&&grip.enabled&&grip.scale>.001){
      const item=grip.item
      const key=item==='soda'?'soda':['water','dirty','tea'].includes(item)?'flask':['beans','fish','stew','jam'].includes(item)?'tin':'snack'
      if(!this.rations.has(key))this.rations.set(key,ration(key,view))
      const prop=this.rations.get(key)
      prop.visible=true;prop.position.copy(grip.position)
      prop.quaternion.copy(grip.rotation)
      prop.scale.setScalar(grip.scale)
    }
    const small=g.equip.back==='satchel',large=g.equip.back==='ruck'
    const wearing=large||small||g.equip.back==='pack'
    this.root.visible=visible&&(wearing||g.torch)
    if(!this.root.visible)return
    const {pack,lamp,roll}=this.slots
    if(this.actor!==actor){
      this.actor=actor
      const parts=sockets[actor.name]
      for(const [key,m] of Object.entries(this.slots)){
        if(parts[key])m.position.fromArray(parts[key])
      }
      if(this.satchel){this.satchel.removeFromParent();this.satchel.geometry.dispose()}
      this.satchel=new T.Mesh(satchelMesh(actor.name),view.mat)
      this.satchel.layers.enable(1);this.satchel.layers.enable(3);this.root.add(this.satchel)
      if(this.straps){this.straps.removeFromParent();this.straps.geometry.dispose();this.straps=null}
      if(parts.strap){
        this.straps=new T.Mesh(harness(parts),view.mat)
        this.straps.layers.enable(1);this.straps.layers.enable(3);this.root.add(this.straps)
      }
      const s=actor.mesh.skeleton
      this.joint=s.bones.findIndex(b=>b.name==='Spine01')
    }
    const s=actor.mesh.skeleton,bone=s.bones[this.joint]
    bone.updateWorldMatrix(true,false)
    this.root.matrix.multiplyMatrices(bone.matrixWorld,s.boneInverses[this.joint])
    this.root.matrixWorldNeedsUpdate=true
    this.satchel.visible=small
    pack.visible=wearing&&!small&&actor.name!=='hiker'
    pack.scale.setScalar(large?1.16:1)
    roll.visible=large
    if(large&&pack.visible){
      roll.position.copy(pack.position)
      roll.position.y+=.62
      roll.position.z-=.084
    }
    lamp.visible=g.torch
    if(this.straps)this.straps.visible=pack.visible
    if(lamp.visible)this.lens.getWorldPosition(view.uniforms.lampOrigin.value)
  }
}

