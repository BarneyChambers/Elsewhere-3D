import {classics} from './classics.js'
import * as THREE from 'three'
import {VehicleShadows} from './vehicle-shadows.js'
import {TouringFleet} from './caravan-view.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {FleetTrim} from './fleet-trim.js'
import {crushWreck} from './wreck-body.js'
import {Coachwork,vehicleFit} from './coachwork.js'
import {carDoors} from './boarding.js'
import {carRotation} from './driver.js'
import {cabins} from './cabin.js'
import {compressed} from './files.js'
import {dist2,hash} from './geo.js'
import {coats,paintCode,depotCoats} from './garage.js'
import {suspension} from './vehicle-surface.js'
import {installStyle,setStyle,uploadVehicle} from './vehicle-style.js'
import {visiblePaint,schemes} from './paint-range.js'
import {series} from './range.js'
import {arrivalHeight} from './exploration-cars.js'
import {trafficWheels,springUniforms,springPose,installDamage,setDamage,sidePanels} from './vehicle-finish.js'
export {suspension,names as vehicleAssets}

const names=['rusty-abandoned-car','rusty-abandoned-suv','rusty-old-pickup-truck','rusty-old-van',
  '1990s-family-sedan','1980s-boxy-station-wagon','compact-cargo-van','compact-pickup-truck',...classics.map(v=>v.file)]
const limit=400
const paint=[0xe4d8a5,0x639da5,0xb4654c,0x578b78,0xd69c50,0xb34e3c,0xcad6c8,0x557b9d,
  0x613e3c,0x364c4d,0x32404c,0x95978b,0x66785a,0xc5a995,0x547280,0xc7c1ac]
const factory=new THREE.Color(1.066,1.062,1.041)
const swatch=n=>new THREE.Color((n>>16)/200,((n>>8)&255)/200,(n&255)/200)
const tint=[...paint,...coats.map(entry=>entry[1])].map(swatch)
const paintTints=new Map(schemes.map(p=>[p,swatch(p.body)]))

// Reuse the solid body's vertex and instance buffers. Only draw triangles
// around the windows a second time, after opaque seats and skin.
function glazing(view,mesh,config){
  const source=mesh.geometry,p=source.attributes.position
  const geo=new THREE.BufferGeometry()
  for(const [name,a] of Object.entries(source.attributes))geo.setAttribute(name,a)
  const face=source.index.array,keep=[]
  for(let i=0;i<face.length;i+=3){
    const a=p.getY(face[i]),b=p.getY(face[i+1]),c=p.getY(face[i+2])
    if(Math.max(a,b,c)>config.sill&&Math.min(a,b,c)<config.top)keep.push(face[i],face[i+1],face[i+2])
  }
  geo.setIndex(keep)
  const material=view.material(mesh.material.uniforms)
  material.defines={...mesh.material.defines,GLAZING:1}
  material.transparent=true;material.depthWrite=false;material.forceSinglePass=true
  const glass=new THREE.InstancedMesh(geo,material,1)
  glass.instanceMatrix=mesh.instanceMatrix;glass.instanceColor=mesh.instanceColor
  glass.count=0;glass.frustumCulled=false
  mesh.add(glass)
  mesh.glass=glass
}
async function vehicleType(name,view){
  const data=await compressed(GAME_FILES.cars[name]).arrayBuffer()
  const scene=(await new GLTFLoader().parseAsync(data,'')).scene
  const parts=[]
  scene.traverse(o=>{if(o.isMesh)parts.push(o)})
  parts.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
  const tex=parts[0].material.map
  tex.colorSpace=THREE.NoColorSpace;tex.anisotropy=4;tex.needsUpdate=true
  return parts.map((p,lod)=>{
    const geo=p.geometry,k=names.indexOf(name)
    if(k<4){
      const mask=crushWreck(geo,k)
      if(mask)geo.setAttribute('burn',new THREE.BufferAttribute(mask,2,true))
    }
    if(geo.attributes.color){geo.setAttribute('dyed',geo.attributes.color);geo.deleteAttribute('color')}
    const material=view.material({vehiclePaint:{value:tex},
      paintedSide:{value:new THREE.Vector4(...sidePanels[k])}})
    material.defines.VEHICLE=1
    if(geo.attributes.burn)material.defines.SALVAGE=1
    if(lod)material.defines.DISTANT=1
    const mesh=new THREE.InstancedMesh(geo,material,limit)
    mesh.setColorAt(0,tint[0]);mesh.count=0;mesh.frustumCulled=false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    if(k>=4)installStyle(geo,limit,lod===0)
    if(lod===0){
      mesh.layers.enable(1);mesh.layers.enable(2)
      const config=cabins[k-4]
      if(config){
        material.defines.CABIN=1
        const fit=vehicleFit[k-4]
        installDamage(geo,limit,true)
        Object.assign(material.uniforms,{...springUniforms(),
          axleData:{value:new THREE.Vector4(...fit.axle,fit.hub,fit.z)},
          carDoor:{value:new THREE.Vector4(...carDoors[k-4])},
          glassStops:{value:new THREE.Vector4(...(config.stops??[3,-3,0,0]))},
          faceWindows:{value:new THREE.Vector4(...config.wind)},sideWindows:{value:new THREE.Vector4(...config.sides)},
          posts:{value:new THREE.Vector4(...config.post)},rails:{value:new THREE.Vector2(config.sill,config.top)}
        })
        glazing(view,mesh,config)
      }
    }
    view.scene.add(mesh)
    return mesh
  })
}
export class Fleet{
  shadows=new VehicleShadows()
  async init(view){
    if(this.bands)return
    this.bands=await Promise.all(names.map(n=>vehicleType(n,view)))
    this.m=new THREE.Matrix4()
    this.detail=new Coachwork(view)
    this.trim=new FleetTrim(view)
    this.touring=new TouringFleet(view)
    for(const m of [...this.bands.flat(),...this.detail.batches])m.traverse(o=>o.layers.enable(5))
    this.leaf=new THREE.Matrix4();this.hinge=new THREE.Matrix4()
    this.euler=new THREE.Euler()
    this.candidates=[]
  }
  sync(view,g,peerCar){
    const origin=view.origin,q=view.quality,near=[23,37,58][q]**2,far=[88,126,169][q]**2
    for(const pair of this.bands)for(const m of pair)m.count=0
    this.detail.clear();this.trim.clear()
    const list=this.candidates
    list.length=0
    const addCandidate=(v,drivable)=>{
      const d=dist2(g.p,v.p)
      if(d>far)return
      list.push({v,d,drivable})
    }
    for(const tile of g.space.sectors.values())for(const v of tile.wrecks)addCandidate(v,false)
    // At the shared spawn, avoid drawing a second body over the same car.
    // Local boarding and driving retain their original cabin and doors.
    const parked=peerCar&&g.vehicles[peerCar.source]
    // Peer presentation is interpolated behind physics. At speed those
    // positions can differ by several metres, but represent one car.
    const overlap=parked&&(g.serverReplica||Math.abs(parked.y-peerCar.y)<1&&dist2(parked.p,peerCar.p)<1.5**2)
    const local=overlap&&(parked.id===g.driving||parked.id===g.board?.id)
    if(peerCar&&!local)addCandidate(peerCar,true)
    for(const v of Object.values(g.vehicles))if(!overlap||local||v!==parked)addCandidate(v,true)
    if(g.traffic)for(const v of g.traffic.cars.values())addCandidate(g.traffic.pose(v),true)
    for(const v of Object.values(g.wreckage))addCandidate(v,false)
    list.sort((a,b)=>a.d-b.d)
    let n=0
    const shadows=this.shadows
    shadows.begin(origin,g.p)
    for(const {v,d,drivable} of list){
      const model=(v.model||0)+(drivable?4:0)
      const mesh=this.bands[model][d<near&&n++<[10,22,38][q]?0:1]
      if(mesh.count>=limit)continue
      const m=this.m,i=mesh.count++
      // Tilt the body to the common terrain, including on graded mountain roads.
      if(v.ride===undefined||v.pitch===undefined||v.id===g.driving&&v.springY===undefined){
        suspension(g.space,v,vehicleFit[v.model||0])
      }
      m.makeRotationFromEuler(carRotation(v,this.euler))
      const slide=v.tumble?.offset||0
      m.setPosition(v.p[0]-origin[0]-v.u[1]*slide,v.y+v.ride+(g.arrival?.id===v.id?arrivalHeight(g.time-g.arrival.time):0),v.p[1]-origin[1]+v.u[0]*slide)
      const a=m.elements
      shadows.add(a[12],a[13],a[14],v,vehicleFit[v.model||0])
      // Bottom row is reserved by the vertex shader, outside the affine part.
      const detailed=drivable&&d<[15,26,39][q]**2&&this.detail.parts[v.model||0].count<24
      const shape=drivable&&series(v).shape
      a[15]=shape?2.25:2;a[3]=detailed?2:drivable?1:0;
      const running=v.id===g.driving||v.traffic&&!v.parked
      a[7]=running?(v.headlights?2:1):0
      if(v.traffic&&running)a[7]+=trafficWheels(v,vehicleFit[v.model])
      a[11]=v.brake&&running?1:0
      const variant=hash(v.id)
      const finish=drivable&&coats[v.finish]?v.finish:depotCoats[v.operator]
      const enamel=drivable&&visiblePaint(v)
      const color=enamel?paintTints.get(enamel):drivable&&v.model>=4&&finish==null?factory:tint[finish!=null?paint.length+finish:variant%paint.length]
      if(drivable||finish!=null)a[3]+=paintCode(v)/64
      if(drivable){
        if(v.id===g.driving&&mesh.material.defines.CABIN)springPose(mesh.material,v,vehicleFit[v.model||0])
        setStyle(mesh,i,v)
        setDamage(mesh,i,v)
      }
      let cuts=0
      for(const door of [g.board,g.partner?.board]){
        if(door?.id!==v.id||!door.door||!detailed||mesh.count>=limit)continue
        const [,x,,w]=carDoors[v.model||0],z=w*door.side
        const rot=this.hinge.makeRotationY(door.angle)
        rot.setPosition(x-x*Math.cos(door.angle)-z*Math.sin(door.angle),0,z+x*Math.sin(door.angle)-z*Math.cos(door.angle))
        const leaf=this.leaf.multiplyMatrices(m,rot),c=leaf.elements
        c[3]=a[3];c[7]=a[7];c[11]=3*door.side;c[15]=shape?3.25:3
        setStyle(mesh,mesh.count,v)
        setDamage(mesh,mesh.count,v)
        mesh.setMatrixAt(mesh.count,leaf)
        mesh.setColorAt(mesh.count++,color)
        cuts=cuts&&cuts!==2*door.side?4:2*door.side
      }
      if(cuts)a[11]=cuts
      mesh.setMatrixAt(i,m)
      mesh.setColorAt(i,color)
      a[11]=v.brake&&running?1:0
      if(detailed){
        if(shape&&mesh.material.defines.CABIN)this.trim.add(series(v),v,m,color,enamel)
        this.detail.add(g,v,m)
      }
    }
    this.detail.flush();this.trim.flush()
    this.touring.sync(g,shadows,origin)
    shadows.finish()
    for(const pair of this.bands)for(const b of pair){
      b.visible=b.count>0
      if(b.glass)b.glass.count=b.count
      uploadVehicle(b)
    }
  }
}

