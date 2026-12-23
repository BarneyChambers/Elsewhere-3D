import {selectedQuality} from './display-options.js'
import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {compressed} from './files.js'
import {uploadInstances} from './instance-upload.js'
import {dist2,HALF,mix,clamp,turn} from './geo.js'

const limit=256
// Rotate around the centre of mass and lift by the box support height.
// The last pose is identical on the landing frame and on a later visit.
export function tipMatrix(m,e,piece,prop,time,origin){
  const f=prop.fall,t=clamp((time-f.at)/f.life)
  const tumble=1-(1-t)**2,roll=f.from?1:tumble,tilt=-f.down*roll
  const heading=f.from?f.from.yaw+turn(f.from.yaw,f.yaw)*tumble:f.yaw
  const yaw=prop.theta+f.spin*roll-heading
  const half=f.h*.5
  const projected=.5*(f.w*Math.abs(Math.cos(yaw))+f.d*Math.abs(Math.sin(yaw)))
  const radius=Math.abs(Math.cos(tilt))*half+Math.abs(Math.sin(tilt))*projected
  const land=clamp((t-.72)/.28)
  const bounce=(t<.72?Math.sin(t*Math.PI/.72):.21*Math.sin(land*Math.PI))*f.hop
  m.makeRotationFromEuler(e.set(0,heading,tilt,'YXZ'))
  m.multiply(piece.makeRotationY(yaw))
  const a=m.elements
  const start=f.from||prop
  m.setPosition(mix(start.p[0],f.end[0],tumble)-origin[0]-a[4]*half,
    mix(start.y,f.y,tumble)+radius+bounce-a[5]*half,
    mix(start.p[1],f.end[1],tumble)-origin[1]-a[6]*half)
}
// The same static prop in the same slot already has the correct transform
// and tint. A falling prop needs a fresh pose on every frame of its tumble.
function reserve(mesh,prop,time){
  if(!mesh||mesh.count>=limit)return -1
  const index=mesh.count++,fall=prop.fall
  const key=fall?(time<fall.at+fall.life?null:fall):prop
  if(key&&mesh.placed[index]===key)return -1
  mesh.placed[index]=key
  mesh.changed=true
  return index
}
// The last matrix row carries shader data, so Three's homogeneous
// transform would halve the centre coordinates. Keep affine centres and
// conservative radii alongside the unfiltered CPU instances instead.
function bounds(group){
  const a=group.instanceMatrix.array,b=group.spheres
  const {center:{x,y,z},radius}=group.geometry.boundingSphere
  for(let i=0;i<group.count;i++){
    const k=i*16,t=i*4
    b[t]=a[k]*x+a[k+4]*y+a[k+8]*z+a[k+12]
    b[t+1]=a[k+1]*x+a[k+5]*y+a[k+9]*z+a[k+13]
    b[t+2]=a[k+2]*x+a[k+6]*y+a[k+10]*z+a[k+14]
    // Prop transforms are rigid with uniform scale, including falls.
    b[t+3]=radius*Math.sqrt(a[k]**2+a[k+1]**2+a[k+2]**2)+.03
  }
}
function select(group,mesh,frustum,sphere){
  const a=group.spheres,ids=mesh.slots,version=group.instanceMatrix.version
  let count=0,dirty=mesh.sourceVersion!==version
  for(let i=0;i<group.count;i++){
    sphere.center.fromArray(a,4*i)
    sphere.radius=a[4*i+3]
    if(!frustum.intersectsSphere(sphere))continue
    if(ids[count]!==i)dirty=true
    ids[count++]=i
  }
  mesh.visible=count>0
  if(count&&(dirty||count>mesh.count)){
    const from=group.instanceMatrix.array,to=mesh.instanceMatrix.array
    const rgb=group.instanceColor.array,tint=mesh.instanceColor.array
    for(let i=0;i<count;i++){
      const old=ids[i]
      for(let j=0;j<16;j++)to[i*16+j]=from[old*16+j]
      for(let j=0;j<3;j++)tint[i*3+j]=rgb[old*3+j]
    }
    mesh.sourceVersion=version
    uploadInstances(mesh.instanceMatrix,count)
    uploadInstances(mesh.instanceColor,count)
  }
  mesh.count=count
}
// Keep the fast path in submission order, so still props do not require
// another upload when the observer moves. Sort only saturated models,
// considering outdoor and indoor instances together at the same origin.
function orderProps(a,b){
  return a.distance-b.distance||a.x-b.x||a.z-b.z||a.y-b.y||
    (a.prop.theta||0)-(b.prop.theta||0)||(a.prop.tone||0)-(b.prop.tone||0)
}
function candidate(mesh,prop,room,game){
  const index=mesh.pending++,p=prop.fall?.end||prop.p
  const item=mesh.queue[index]??={}
  item.prop=prop
  item.room=room
  item.x=p[0];item.z=p[1];item.y=room?.y??prop.fall?.y??prop.y
  item.distance=dist2(game.p,p)+(item.y-(game.y??item.y))**2
  if(prop.fall&&game.time<prop.fall.at+prop.fall.life)
    item.distance=Math.min(item.distance,dist2(game.p,prop.fall.from?.p||prop.p))
}

// Keep one ordered list of nearby props per model. Each pass draws only
// its visible subset. Street and room materials share one texture atlas.
export class Scenery{
  async init(view){
    if(this.groups)return
    const bytes=await compressed(GAME_FILES.scenery).arrayBuffer()
    const {scene}=await new GLTFLoader().parseAsync(bytes,'')
    const source=scene.children[0].material
    const map=source.map
    map.colorSpace=THREE.NoColorSpace;map.anisotropy=4;map.needsUpdate=true
    const mat=view.material({gearTex:{value:map},gearKind:{value:4}})
    mat.defines.GEAR=1;mat.defines.STREET=1
    this.groups=new Map()
    this.instance=new THREE.Matrix4()
    this.rotation=new THREE.Euler()
    this.spin=new THREE.Matrix4()
    this.color=new THREE.Color()
    for(const prop of scene.children){
      const obj=new THREE.InstancedMesh(prop.geometry,mat,limit)
      obj.count=0;obj.placed=[]
      obj.setColorAt(0,this.color)
      this.groups.set(prop.name,obj)
    }
    this.preparePasses(view.scene)
    source.dispose()
  }
  // Reuse geometry, material and atlas. Separate live prefixes prevent
  // the shadow and reflection draws from invalidating the main view.
  preparePasses(scene){
    this.sphere=new THREE.Sphere()
    this.roots=[0,1,2].map(()=>{
      const root=new THREE.Group()
      root.matrixAutoUpdate=false
      scene.add(root)
      return root
    })
    for(const group of this.groups.values()){
      if(!group.geometry.boundingSphere)group.geometry.computeBoundingSphere()
      group.spheres=new Float32Array(limit*4)
      group.passes=this.roots.map((root,i)=>{
        const mesh=new THREE.InstancedMesh(group.geometry,group.material,limit)
        mesh.setColorAt(0,this.color)
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        mesh.frustumCulled=mesh.matrixAutoUpdate=mesh.visible=false
        mesh.count=0
        mesh.slots=new Uint16Array(limit)
        mesh.layers.set(i)
        root.add(mesh)
        return mesh
      })
    }
  }
  clip(frustum,mask){
    if(!this.roots)return
    const layer=mask&1?0:mask&2?1:2
    for(let i=0;i<3;i++)this.roots[i].visible=i===layer
    for(const group of this.groups.values()){
      const mesh=group.passes[layer]
      if(!group.count)mesh.visible=false
      else select(group,mesh,frustum,this.sphere)
    }
  }
  sync(view,g){
    const max=[42,63,86][selectedQuality(view)],threshold=(max+HALF*1.42)**2
    const m=this.instance,e=this.rotation
    const shifted=this.x!==view.origin[0]||this.z!==view.origin[1]
    this.x=view.origin[0];this.z=view.origin[1]
    this.omitted=this.nearOmitted=this.unknownModels=0
    for(const b of this.groups.values()){
      b.count=0;b.changed=false;b.pending=0
      b.queue??=[]
      if(shifted)b.placed.length=0
    }
    for(const d of g.space.sectors.values()){
      if(!d.scenery||dist2(g.p,d.origin)>threshold)continue
      for(const prop of d.scenery){
        if(prop.baked)continue
        const {p,key}=prop
        if(dist2(prop.fall?.end||p,g.p)>max*max*(key==='sack'||key==='cone'?.46:1))continue
        const mesh=this.groups.get(key)
        if(mesh)candidate(mesh,prop,null,g)
        else this.unknownModels++
      }
    }
    for(const [room,t] of view.interiors){
      if(!t.mesh.visible)continue
      for(const prop of room.fittings){
        if(!prop.model)continue
        const mesh=this.groups.get(prop.model)
        if(mesh)candidate(mesh,prop,room,g)
        else this.unknownModels++
      }
    }
    for(const mesh of this.groups.values()){
      const queue=mesh.queue
      queue.length=mesh.pending
      if(queue.length>limit){
        queue.sort(orderProps)
        this.omitted+=queue.length-limit
        for(let j=limit;j<queue.length&&queue[j].distance<100;j++)this.nearOmitted++
      }
      for(let j=0;j<Math.min(queue.length,limit);j++){
        const {prop,room}=queue[j]
        const i=reserve(mesh,prop,g.time)
        if(i<0)continue
        const {p,y,theta,tilt,scale,tone}=prop
        if(room){
          m.makeRotationY(theta)
          m.setPosition(p[0]-view.origin[0],room.y+.013,p[1]-view.origin[1])
        }else if(prop.fall)tipMatrix(m,e,this.spin,prop,g.time,view.origin)
        else{
          m.makeRotationFromEuler(e.set(0,theta,tilt,'YXZ'))
          if(scale!==1)m.multiplyScalar(scale)
          m.setPosition(p[0]-view.origin[0],y,p[1]-view.origin[1])
        }
        m.elements[15]=2
        mesh.setColorAt(i,this.color.setRGB((tone>>16)/255,((tone>>8)&255)/255,(tone&255)/255))
        mesh.setMatrixAt(i,m)
      }
      // The pool reuses lightweight candidates, never the old sector.
      for(const item of queue)item.prop=item.room=null
    }
    for(const group of this.groups.values()){
      group.visible=group.count>0
      group.placed.length=group.count
      if(group.changed){
        group.instanceMatrix.needsUpdate=true
        group.instanceColor.needsUpdate=true
        if(group.spheres)bounds(group)
      }
    }
  }
}
