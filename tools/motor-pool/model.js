import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {orderCode} from '../../src/coach/catalogue.js'
import {motorFragment} from '../../src/coach/shader.js'
import {joint,M} from '../../src/coach/mesh.js'
import {doorRotation} from '../../src/coach/mounts.js'
import {mountPart,bikeClips} from './motion.js'
import {download,fileName} from './gallery.js'

// Bake the real finish into a portable texture. Each triangle gets a padded
// rectangular patch. Extrapolate its rest coordinates over all four corners,
// so linear filtering at a shared edge sees the same paint on either side.
const size=2048,pad=3
const vertex=`
attribute vec2 surfaceData,patchUV;
varying vec3 vp,coachLocal,coachNormal,paint;
varying float coachCrease;
varying vec2 transfer;
flat varying int coachIndex,id;
void main(){
  coachIndex=0;coachCrease=0.;
  vp=coachLocal=position;coachNormal=normal;
  uint v=uint(surfaceData.y);
  paint=vec3(float(v>>16u),float((v>>8u)&255u),float(v&255u))/255.;
  id=int(surfaceData.x+.01);
  transfer=uv;
  gl_Position=vec4(patchUV*2.-1.,0.,1.);
}`
const fragment=`
uniform float time;
varying vec3 vp,paint;
varying vec2 transfer;
flat varying int id;
`+motorFragment+`
void main(){
  vec3 base=paint;
  float gloss=.0,spec=.0,emission=.0,opacity=1.,ao=1.;
  vec3 n=normalize(coachNormal);
  finishCoach(id,transfer,n,-n,base,gloss,spec,emission,opacity,ao);
  gl_FragColor=vec4(base*ao,opacity);
}`

const names={8:'Fork',9:'Front wheel',10:'Rear wheel',11:'Crank',13:'Stand',14:'Sidecar wheel',15:'Bars'}
function charts(studio,opts){
  const out=[],a=new T.Vector3(),b=a.clone(),c=a.clone(),ab=a.clone(),ac=a.clone()
  for(const mesh of studio.loaded){
    const geo=mesh.geometry,{position:pos,jointData:part,surfaceData:surf}=geo.attributes
    const ix=geo.index.array
    for(let i=0;i<ix.length;i+=3){
      let A=ix[i],B=ix[i+1],C=ix[i+2]
      const component=part.getW(A)
      if(component===joint.carrier&&!opts.rack||component===joint.load&&!opts.load)continue
      if(component===joint.stand&&opts.roll)continue
      a.fromBufferAttribute(pos,A);b.fromBufferAttribute(pos,B);c.fromBufferAttribute(pos,C)
      if(ab.subVectors(b,a).cross(ac.subVectors(c,a)).lengthSq()<1e-16)continue
      const u=b.distanceTo(c),v=c.distanceTo(a),w=a.distanceTo(b)
      // Put the longest edge on the diagonal. Cyclic permutations keep the
      // winding and let long, thin trim share a compact shelf.
      let sx=w,sy=u
      if(u>v&&u>=w){[A,B,C]=[C,A,B];sx=v;sy=w}
      else if(w>v){[A,B,C]=[B,C,A];sx=u;sy=v}
      const mat=surf.getX(A)
      const glass=mesh.material===studio.glass
      const layer=glass?'Window':mat===M.letter||mat===M.logo?'Transfer':mat===M.chrome?'Chrome':'Paint'
      const side=part.getZ(A)<0?'left':'right'
      const name=component===joint.pedal?'Pedal '+side:names[component]??(component===joint.wheel?'Wheel '+side+' '+part.getX(A).toFixed(2):
        component===joint.door?'Door '+side:component===joint.rim?'Steering wheel':component===joint.shift?'Gear lever':'Body')
      out.push({geo,A,B,C,sx,sy,layer,name})
    }
  }
  return out
}
function arrange(list){
  list.sort((a,b)=>b.sy-a.sy)
  let density=210
  while(density>2){
    let x=0,y=0,row=0
    for(const t of list){
      const w=t.w=Math.max(4,Math.min(660,Math.ceil(t.sx*density)))+pad*2
      const h=t.h=Math.max(4,Math.min(660,Math.ceil(t.sy*density)))+pad*2
      if(x+w>size){x=0;y+=row;row=0}
      t.x=x;t.y=y
      x+=w;row=Math.max(row,h)
    }
    if(y+row<=size)return
    density*=.869
  }
  throw Error('Too many surfaces for one material atlas.')
}
function artwork(list,studio){
  const positions=[],normals=[],uv=[],target=[],index=[],surfaces=[]
  for(const {geo,A,B,C,x,y,w,h} of list){
    const n=positions.length/3
    index.push(n,n+1,n+2,n,n+2,n+3)
    const {position,normal,uv:st,surfaceData}=geo.attributes
    for(const [i,j] of [[0,0],[1,0],[1,1],[0,1]]){
      const u=(i*w-pad-.5)/(w-2*pad-1),v=(j*h-pad-.5)/(h-2*pad-1)
      const component=(a,k)=>a.array[A*a.itemSize+k]*(1-u)+a.array[B*a.itemSize+k]*(u-v)+a.array[C*a.itemSize+k]*v
      positions.push(component(position,0),component(position,1),component(position,2))
      normals.push(normal.getX(A),normal.getY(A),normal.getZ(A))
      uv.push(component(st,0),component(st,1))
      surfaces.push(surfaceData.getX(A),surfaceData.getY(A))
      target.push((x+i*w)/size,(y+j*h)/size)
    }
  }
  const geo=new T.BufferGeometry()
  for(const [key,array,stride] of [['position',positions,3],['normal',normals,3],['surfaceData',surfaces,2],['uv',uv,2],['patchUV',target,2]]){
    geo.setAttribute(key,new T.Float32BufferAttribute(array,stride))
  }
  geo.setIndex(index)
  const mat=new T.ShaderMaterial({uniforms:studio.ink,vertexShader:vertex,fragmentShader:fragment,defines:{MOTOR:1},
    depthTest:false,depthWrite:false,side:T.DoubleSide})
  const scene=new T.Scene(),camera=new T.Camera(),mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false;scene.add(mesh)
  const buffer=new T.WebGLRenderTarget(size,size,{depthBuffer:false})
  const gl=studio.gl,previous=gl.getRenderTarget(),pixels=new Uint8Array(size*size*4)
  try{
    gl.setRenderTarget(buffer)
    gl.render(scene,camera)
    gl.readRenderTargetPixels(buffer,0,0,size,size,pixels)
  }finally{
    gl.setRenderTarget(previous);buffer.dispose();mat.dispose();geo.dispose()
  }
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),size,size),0,0)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace;map.flipY=false
  return map
}

const up=new T.Vector3(0,1,0),steering=new T.Vector3(Math.cos(.267),-Math.sin(.267),0)
function exportedMesh(list,studio,order,map){
  const root=new T.Group()
  root.name=studio.p.type.name
  root.userData={code:orderCode(order),year:studio.p.era,units:'metres'}
  const materials=new Map(),nodes=new Map(),state=studio.table.image.data
  const point=new T.Vector3()
  for(const {geo,A,B,C,x,y,w,h,layer,name} of list){
    const key=name+' / '+layer
    const part=geo.getAttribute('jointData'),kind=part.getW(A)
    if(!nodes.has(key)){
      const anchor=new T.Vector3().fromBufferAttribute(part,A)
      const rotation=new T.Quaternion()
      if(kind===joint.door){
        const [x,y,z,angle]=doorRotation(studio.p.motion,Math.sign(anchor.z),state[anchor.z<0?32:33])
        rotation.setFromAxisAngle(new T.Vector3(x,y,z),angle)
      }
      if(kind===joint.wheel&&anchor.x>0)rotation.setFromAxisAngle(up,-state[anchor.z<0?20:21])
      if(kind===joint.rim)rotation.setFromAxisAngle(steering,state[22]*.799)
      if(kind===joint.shift)rotation.setFromAxisAngle(new T.Vector3(0,0,1),state[23])
      if(studio.p.cycle){
        const spin=new T.Vector3(0,0,1)
        if(kind===joint.fork||kind===joint.front){
          const [x,y]=studio.p.motion
          rotation.setFromAxisAngle(new T.Vector3(x,y,0),-state[20])
        }
        if(kind===joint.tiller)rotation.setFromAxisAngle(up,-state[20])
        if(kind===joint.front||kind===joint.sidecar||kind===joint.rear||kind===joint.crank){
          const angle=kind===joint.front?state[21]:kind===joint.crank?state[23]:state[22]
          rotation.multiply(new T.Quaternion().setFromAxisAngle(spin,-angle))
        }
      }
      const pivot=anchor.clone()
      if(kind===joint.pedal){
        const d=Math.sign(anchor.z)*studio.p.crankLength
        pivot.x+=d*(Math.cos(state[23])-1)
        pivot.y-=d*Math.sin(state[23])
      }
      nodes.set(key,{kind,name,layer,anchor,pivot,rotation,positions:[],uv:[]})
    }
    const group=nodes.get(key),pos=geo.attributes.position
    for(const id of [A,B,C]){
      point.fromBufferAttribute(pos,id).sub(group.anchor)
      group.positions.push(point.x,point.y,point.z)
    }
    const margin=pad+.5,l=(x+margin)/size,r=(x+w-margin)/size,b=(y+margin)/size,t=(y+h-margin)/size
    group.uv.push(l,b,r,b,r,t)
  }
  const parts=new Map()
  for(const part of nodes.values()){
    const {name,layer,pivot,rotation,positions,uv}=part
    if(!materials.has(layer)){
      const glass=layer==='Window',chrome=layer==='Chrome'
      const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,metalness:chrome?.65:.067,
        roughness:glass?.19:chrome?.29:.667,transparent:glass,opacity:glass?.694:1,alphaTest:layer==='Transfer'?.45:0})
      mat.name=layer
      materials.set(layer,mat)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.computeVertexNormals()
    const mesh=new T.Mesh(geo,materials.get(layer))
    mesh.name=name+' / '+layer
    if(studio.p.cycle)mountPart(parts,root,mesh,part)
    else{
      mesh.position.copy(pivot);mesh.quaternion.copy(rotation)
      root.add(mesh)
    }
  }
  if(studio.p.cycle)root.animations=bikeClips(root,parts,studio.p,state)
  root.updateMatrixWorld(true)
  return root
}
export async function saveModel(studio,order,opts){
  const list=charts(studio,opts)
  arrange(list)
  const map=artwork(list,studio),root=exportedMesh(list,studio,order,map)
  try{
    const bytes=await new GLTFExporter().parseAsync(root,{binary:true,animations:root.animations})
    download(new Blob([bytes],{type:'model/gltf-binary'}),fileName(order)+'.glb')
  }finally{
    root.traverse(node=>{node.geometry?.dispose();node.material?.dispose()})
    map.dispose()
  }
}
