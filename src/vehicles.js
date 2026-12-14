import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Coachwork,vehicleFit} from './coachwork.js'
import {compressed} from './files.js'
import {dist2,hash,add,normal,clamp} from './geo.js'

const names=['rusty-abandoned-car','rusty-abandoned-suv','rusty-old-pickup-truck','rusty-old-van',
  '1990s-family-sedan','1980s-boxy-station-wagon','compact-cargo-van','compact-pickup-truck']
const limit=400
const paint=[0xd3d2c8,0x96a9af,0xb5806b,0x778a87,0xa49e92,0x896450,0xacadb4,0x879284]
const tint=paint.map(n=>new THREE.Color((n>>16)/200,((n>>8)&255)/200,(n&255)/200))

async function vehicleType(name,view){
  const data=await compressed(GAME_FILES.cars[name]).arrayBuffer()
  const scene=(await new GLTFLoader().parseAsync(data,'')).scene
  const parts=[]
  scene.traverse(o=>{if(o.isMesh)parts.push(o)})
  parts.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
  const tex=parts[0].material.map
  tex.colorSpace=THREE.NoColorSpace;tex.anisotropy=4;tex.needsUpdate=true
  return parts.map((p,lod)=>{
    const geo=p.geometry
    if(geo.attributes.color){geo.setAttribute('dyed',geo.attributes.color);geo.deleteAttribute('color')}
    const material=view.material({vehiclePaint:{value:tex}})
    material.defines.VEHICLE=1
    if(lod)material.defines.DISTANT=1
    const mesh=new THREE.InstancedMesh(geo,material,limit)
    mesh.setColorAt(0,tint[0]);mesh.count=0;mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    if(lod===0){mesh.layers.enable(1);mesh.layers.enable(2)}
    view.scene.add(mesh)
    return mesh
  })
}
// Plane of best fit through the four tyre contact points, correcting for
// asymmetric wheelbase. A hub can straddle a still-streaming neighbour.
export function suspension(space,v,fit){
  const [rear,front]=fit.axle,width=fit.z-.11
  const side=normal(v.u)
  const elevation=(x,z)=>{
    const p=add(add(v.p,v.u,x),side,z)
    return space.get(p)?space.height(p):v.y
  }
  const a=elevation(rear,-width),b=elevation(rear,width)
  const c=elevation(front,-width),d=elevation(front,width)
  const rise=(c+d-a-b)*.5/(front-rear)
  v.pitch=clamp(Math.atan(rise),-.43,.43)
  v.bank=clamp(Math.atan((a-b+c-d)*.25/width*Math.cos(v.pitch)),-.32,.32)
  v.ride=clamp((a+b+c+d)*.25-rise*(front+rear)*.5-v.y,-.36,.36)-.013
}
export class Fleet{
  async init(view){
    if(this.bands)return
    this.bands=await Promise.all(names.map(n=>vehicleType(n,view)))
    this.m=new THREE.Matrix4()
    this.detail=new Coachwork(view)
    this.euler=new THREE.Euler()
    this.candidates=[]
  }
  sync(view,g){
    const origin=view.origin,q=view.quality,near=[23,37,58][q]**2,far=[88,126,169][q]**2
    for(const pair of this.bands)for(const m of pair)m.count=0
    this.detail.clear()
    const list=this.candidates
    list.length=0
    const addCandidate=(v,drivable)=>{
      const d=dist2(g.p,v.p)
      if(d>far)return
      list.push({v,d,drivable})
    }
    for(const tile of g.space.sectors.values())for(const v of tile.wrecks)addCandidate(v,false)
    for(const v of Object.values(g.vehicles))addCandidate(v,true)
    list.sort((a,b)=>a.d-b.d)
    let n=0,shade=0
    const shadows=view.uniforms.tyres.value
    for(const s of shadows)s.set(0,0,0,0)
    for(const {v,d,drivable} of list){
      if(drivable&&shade<shadows.length)shadows[shade++].set(v.p[0]-origin[0],v.p[1]-origin[1],v.u[0],v.u[1])
      const model=v.model%4+(drivable?4:0)
      const mesh=this.bands[model][d<near&&n++<[10,22,38][q]?0:1]
      if(mesh.count>=limit)continue
      const m=this.m,i=mesh.count++
      // Tilt the body to the common terrain, including on graded mountain roads.
      if(v.ride===undefined||v.pitch===undefined||v.id===g.driving){
        suspension(g.space,v,vehicleFit[v.model%4])
      }
      m.makeRotationFromEuler(this.euler.set(v.bank,-Math.atan2(v.u[1],v.u[0]),v.pitch,'YZX'))
      m.setPosition(v.p[0]-origin[0],v.y+v.ride,v.p[1]-origin[1])
      const a=m.elements
      // Bottom row is reserved by the vertex shader, outside the affine part.
      a[15]=2;a[3]=drivable?1:0;a[7]=v.id===g.driving?(v.headlights?2:1):0;a[11]=v.brake&&v.id===g.driving?1:0
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,tint[hash(v.id)%tint.length])
      if(drivable&&d<[15,26,39][q]**2)this.detail.add(g,v,m)
    }
    this.detail.flush()
    for(const pair of this.bands)for(const b of pair){
      b.visible=b.count>0
      if(b.count){b.instanceMatrix.needsUpdate=true;b.instanceColor.needsUpdate=true}
    }
  }
}

