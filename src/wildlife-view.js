import {animalFrame as frame,skinDepth} from './fauna-skin.js'
import * as T from 'three'
import {dist2} from './geo.js'
import {compressed} from './files.js'
import {animalFalls} from './cattle-pose.js'
import {animalLimit} from './wildlife.js'

// Two levels share UVs, weights and vertices. Use views into the original
// data where possible. Only joint indices + the second weight need unpacking.
export function readAnimal(bytes){
  const n=new DataView(bytes).getUint32(0,true)
  const info=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,n)))
  let offset=Math.ceil((n+4)/4)*4
  const palette=new Uint16Array(bytes,offset,info.floats)
  offset+=palette.byteLength
  const {vertices:count,bones}=info
  const packed=new Uint8Array(bytes,offset,count*16)
  const attribute=(Type,width,size,start)=>new T.InterleavedBufferAttribute(
    new T.InterleavedBuffer(new Type(bytes,offset,count*width),width),size,start,true)
  const position=attribute(Int16Array,8,3,0)
  const uv=attribute(Uint16Array,8,2,3)
  const normal=attribute(Int8Array,16,3,10)
  const joints=new Float32Array(count*3)
  for(let i=0;i<count;i++){
    joints[3*i]=packed[i*16+13];joints[3*i+1]=packed[i*16+14];joints[3*i+2]=packed[i*16+15]/255
  }
  const rigJoints=new T.BufferAttribute(joints,3)
  offset+=packed.byteLength
  const meshes=[info.near,info.far].map(n=>{
    const geo=new T.BufferGeometry()
    geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes,offset,n),1))
    offset+=2*n
    for(const [key,a] of Object.entries({position,uv,normal,rigJoints}))geo.setAttribute(key,a)
    const cross=new T.InstancedBufferAttribute(new Float32Array(2*animalLimit),2)
    geo.setAttribute('crossPose',cross.setUsage(T.DynamicDrawUsage))
    return geo
  })
  const poses=new T.DataTexture(palette,bones*4,info.floats/(16*bones),T.RGBAFormat,T.HalfFloatType)
  poses.needsUpdate=true
  return {clips:info.clips,meshes,poses,jpeg:new Uint8Array(bytes,offset)}
}

async function load(view,key){
  const data=await compressed(GAME_FILES.animals[key]).arrayBuffer()
  const model=readAnimal(data)
  animalFalls(model,key)
  const {clips,meshes,poses,jpeg}=model
  const url=URL.createObjectURL(new Blob([jpeg],{type:'image/jpeg'}))
  let coat
  try{coat=await new T.TextureLoader().loadAsync(url)}finally{URL.revokeObjectURL(url)}
  coat.flipY=false;coat.anisotropy=4
  const mat=view.material({coat:{value:coat},poses:{value:poses}})
  mat.defines.WILDLIFE=1
  const lod=meshes.map((geo,i)=>{
    const mesh=new T.InstancedMesh(geo,mat,animalLimit)
    mesh.count=0;mesh.visible=false;mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,new T.Color(1,1,1))
    mesh.instanceColor.setUsage(T.DynamicDrawUsage)
    if(!i){mesh.layers.enable(1);mesh.layers.enable(2)}
    view.scene.add(mesh)
    return mesh
  })
  return {clips,lod,depth:skinDepth(model)}
}

const m=new T.Matrix4(),e=new T.Euler(),tint=new T.Color()
export function pose(animal,clips,origin){
  // All originals face +Z. Elsewhere's zero heading faces north (-Z).
  const {yaw,p,y,size,bank,pitch,action,phase}=animal
  e.set(-pitch,Math.PI-yaw,bank,'YXZ')
  m.makeRotationFromEuler(e)
  const a=m.elements
  for(let j=0;j<12;j++)a[j]*=size
  const slide=animal.slide,duration=slide?.duration??.4
  if(slide&&phase<duration){
    const s=slide,f=phase/duration,t=1-(1-f)**2
    m.setPosition(s.p[0]-origin[0]+(p[0]-s.p[0])*t,s.y+(y-s.y)*(s.duration?f*f:t),s.p[1]-origin[1]+(p[1]-s.p[1])*t)
  }else m.setPosition(p[0]-origin[0],y,p[1]-origin[1])
  const f=frame(clips[action],phase)
  a[3]=Math.floor(f);a[7]=f-a[3]
  return m
}

const range2=229**2
const distance2=(g,a)=>dist2(a.p,g.p)+(g.y-a.y)**2

export class WildlifeView{
  models=new Map()
  requests=new Map()
  request(view,key){
    if(!this.requests.has(key)){
      const promise=load(view,key).then(rig=>{this.models.set(key,rig)})
        .catch(error=>console.warn('Wildlife asset',key,error))
      this.requests.set(key,promise)
    }
    return this.requests.get(key)
  }
  // Resolve the species visible at arrival before revealing the first frame.
  // A moving player can still discover new species without delaying a frame.
  prepare(view,g){
    const kinds=new Set()
    for(const a of g.wildlife.animals)if(distance2(g,a)<=range2)kinds.add(a.kind)
    return Promise.all(Array.from(kinds,key=>this.request(view,key)))
  }
  sync(view,g,shadows){
    for(const rig of this.models.values())for(const mesh of rig.lod)mesh.count=0
    for(const a of g.wildlife.animals){
      const d2=distance2(g,a)
      if(d2>range2)continue
      const key=a.kind
      const rig=this.models.get(key)
      if(!rig){
        this.request(view,key)
        continue
      }
      const {clips,lod}=rig
      const near=d2<((g.glasses||g.photo?119:view.quality?48:29)*a.size)**2
      a.skinDepth=rig.depth;a.lod=near?0:1
      const mesh=lod[a.lod],i=mesh.count++
      const cross=mesh.geometry.attributes.crossPose
      mesh.setMatrixAt(i,pose(a,clips,view.origin))
      mesh.setColorAt(i,tint.fromArray(a.tint))
      const other=clips[a.last]
      if(other&&a.blend>0)cross.setXY(i,Math.round(frame(other,a.previous)),a.blend)
      else cross.setXY(i,0,0)
      if(shadows<10&&d2<19**2&&a.air<.5)view.uniforms.soles.value[shadows++].set(
        m.elements[12],a.y,m.elements[14],Math.min(1,a.radius*2.4)*(1-a.air*2))
    }
    for(const rig of this.models.values())for(const mesh of rig.lod){
      mesh.visible=mesh.count>0
      if(mesh.visible){
        mesh.geometry.attributes.crossPose.needsUpdate=mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true
      }
    }
  }
}
