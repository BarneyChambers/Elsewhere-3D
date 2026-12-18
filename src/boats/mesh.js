import {BufferAttribute,BufferGeometry,Color,DoubleSide,Group,Mesh,MeshBasicMaterial,
  MeshStandardMaterial,Vector3} from 'three'
import {T} from '../surfaces.js'
import {boatCode} from './catalogue.js'
import {clamp,TAU} from '../../Elsewhere/src/math.js'
import {wheelAngle} from './rig.js'

// Batch rigid parts by finish for the offline yard. In the live scene the
// game's surfaceData channels allow a single opaque batch per moving part.
const surfaces={
  paint:T.glass,metal:T.metal,wood:T.wood,cloth:T.cloth,flat:T.solid,
  pane:T.stairGlass,lamp:T.light,plate:T.enamel
}
const finishes={
  paint:[.32,.105],metal:[.29,.57],wood:[.45,.03],cloth:[.88,0],
  flat:[.66,.01],pane:[.17,.16],plate:[.55,.21]
}

export const plus=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const diff=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const norm=a=>Math.hypot(...a)
const unit=a=>{const k=norm(a)||1;return [a[0]/k,a[1]/k,a[2]/k]}
const axis=d=>unit(cross(Math.abs(d[1])<.86?[0,1,0]:[1,0,0],d))
const zero=[0,0,0]
const state=new WeakMap()

function finishMaterial(kind){
  const options={vertexColors:true,side:DoubleSide}
  if(kind==='lamp')return new MeshBasicMaterial(options)
  const [roughness,metalness]=finishes[kind]
  const m=new MeshStandardMaterial({...options,roughness,metalness})
  if(kind==='pane'){
    m.transparent=true;m.depthWrite=false;m.opacity=.344;m.forceSinglePass=true
  }
  return m
}

class Batch{
  points=[]
  uv=[]
  surface=[]
  colours=[]
  indices=[]
  colour=new Color()
  constructor(key,builder){
    this.key=key
    this.offset=builder.origin
    this.live=!!builder.data.view
  }
  add(p,u,v,t,c){
    const o=this.offset,i=this.points.length/3
    this.points.push(p[0]-o[0],p[1]-o[1],p[2]-o[2])
    this.uv.push(u,v)
    if(this.live)this.surface.push(t,c)
    else{
      const ink=this.colour.setHex(c)
      this.colours.push(ink.r,ink.g,ink.b)
    }
    return i
  }
  build(builder){
    const {view,lod,materials}=builder.data
    const g=new BufferGeometry()
    const field=(key,a,size)=>g.setAttribute(key,new BufferAttribute(new Float32Array(a),size))
    field('position',this.points,3);field('uv',this.uv,2)
    if(view)field('surfaceData',this.surface,2)
    else field('color',this.colours,3)
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingBox()
    g.computeBoundingSphere()
    const pane=this.key==='pane'
    if(!materials.has(this.key)){
      if(view)materials.set(this.key,pane?view.stairMat:view.mat)
      else materials.set(this.key,finishMaterial(this.key))
    }
    const piece=new Mesh(g,materials.get(this.key))
    piece.name=builder.root.name+' · '+this.key
    piece.castShadow=!pane
    piece.receiveShadow=true
    piece.matrixAutoUpdate=false
    if(view){
      piece.layers.enable(5)
      if(lod<2){
        piece.layers.enable(2)
        if(!pane)piece.layers.enable(1)
      }
    }
    builder.root.add(piece)
  }
}

// Locations passed to a child are still in boat coordinates. Subtract the
// pivot only when emitting a vertex, so arms on steering motors can nest.
export class BoatMesh{
  batches=new Map()
  constructor(plan,lod=0,view=null,parent=null,pivot=zero){
    this.p=plan
    this.lod=lod
    this.fine=lod===0
    this.near=lod<2
    this.root=new Group()
    this.origin=pivot
    if(parent){
      this.data=parent.data
      this.root.position.fromArray(diff(pivot,parent.origin))
      parent.root.add(this.root)
    }else{
      this.data={view,lod,parts:[],sources:[],materials:new Map()}
      this.root.name=plan.name
      this.root.userData={boat:boatCode(plan.order),lod}
      state.set(this.root,this.data)
    }
    this.data.sources.push(this)
  }
  part(role,pivot,direction=[0,1,0],gain=1){
    if(!this.near||!this.fine&&!['steer','lamps'].includes(role))return this
    const child=new BoatMesh(this.p,this.lod,null,this,pivot)
    const node=child.root
    node.name=role
    const axis=new Vector3(...direction).normalize()
    this.data.parts.push({node,role,axis,gain})
    return child
  }
  batch(kind){
    const key=this.data.view&&kind!=='pane'?'solid':kind
    let b=this.batches.get(key)
    if(!b){b=new Batch(key,this);this.batches.set(key,b)}
    return b
  }
  tri(a,b,c,ink,kind='paint'){
    const batch=this.batch(kind),tex=surfaces[kind]
    const i=batch.add(a,0,0,tex,ink)
    batch.add(b,1,0,tex,ink);batch.add(c,.5,1,tex,ink)
    batch.indices.push(i,i+1,i+2)
  }
  quad(a,b,c,d,ink,kind='paint',u=1,v=1,s=0,t=0){
    const batch=this.batch(kind),tex=surfaces[kind]
    const i=batch.add(a,s,t,tex,ink)
    batch.add(b,s+u,t,tex,ink);batch.add(c,s+u,t+v,tex,ink);batch.add(d,s,t+v,tex,ink)
    batch.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  // Reuse vertices inside a smooth surface. Use a new grid at a chine
  // or moulding so the ridge keeps a crisp change of normal.
  grid(rows,ink,kind='paint',closed=false,u=1,v=1,loop=false){
    const batch=this.batch(kind),tex=surfaces[kind],count=rows[0].length
    const first=batch.points.length/3
    for(let i=0;i<rows.length;i++)for(let j=0;j<count;j++)
      batch.add(rows[i][j],i*u/(rows.length-1),j*v/(count-1),tex,ink)
    for(let i=0;i<rows.length-(loop?0:1);i++)for(let j=0;j<count-(closed?0:1);j++){
      const a=first+i*count,b=first+(i+1)%rows.length*count,k=(j+1)%count
      batch.indices.push(a+j,b+j,b+k,a+j,b+k,a+k)
    }
  }
  disc(points,centre,ink,kind='metal'){
    const b=this.batch(kind),tex=surfaces[kind]
    const k=b.add(centre,.5,.5,tex,ink)
    for(let j=0;j<points.length;j++){
      const a=TAU*j/points.length
      b.add(points[j],.5+.5*Math.cos(a),.5+.5*Math.sin(a),tex,ink)
      b.indices.push(k,k+1+j,k+1+(j+1)%points.length)
    }
  }
  // Sweep a tube with parallel-transported frames. The radius can vary
  // along the line for tapered masts, tapered legs or inflatable ends.
  tube(points,r,ink,kind='metal',sides=8,caps=true,loop=false){
    const count=points.length
    if(count<2)return
    const n=this.fine?sides:Math.max(4,Math.ceil(sides*(this.near?.68:.42)))
    let normal
    const rings=[]
    for(let i=0;i<count;i++){
      const a=points[loop?(i+count-1)%count:Math.max(i-1,0)]
      const b=points[loop?(i+1)%count:Math.min(i+1,count-1)]
      const tangent=unit(diff(b,a))
      const projected=normal&&plus(normal,tangent,-dot(normal,tangent))
      normal=projected&&norm(projected)>.001?unit(projected):axis(tangent)
      const up=cross(tangent,normal),ring=[],rad=typeof r==='number'?r:r[i]
      for(let j=0;j<n;j++){
        const angle=TAU*j/n
        ring.push(plus(plus(points[i],normal,rad*Math.cos(angle)),up,rad*Math.sin(angle)))
      }
      rings.push(ring)
    }
    this.grid(rings,ink,kind,true,1,1,loop)
    if(caps&&!loop){
      this.disc(rings[0],points[0],ink,kind)
      this.disc(rings.at(-1).reverse(),points.at(-1),ink,kind)
    }
  }
  beam(a,b,r,ink,kind='metal',end=r,n=8){
    this.tube([a,b],[r,end],ink,kind,n)
  }
  ring(c,d,r,t,ink,kind='metal',count=24){
    const n=this.fine?count:Math.max(8,Math.floor(count*.55))
    const u=axis(unit(d)),v=cross(unit(d),u),points=[]
    for(let i=0;i<n;i++){
      const a=TAU*i/n
      points.push(plus(plus(c,u,r*Math.cos(a)),v,r*Math.sin(a)))
    }
    this.tube(points,t,ink,kind,7,false,true)
  }
  // Each course specifies the centre and full width / depth. A tapered
  // stack gives moulded deck lockers, engine cowls and flared coamings.
  loft(rows,ink,kind='paint',round=.06){
    const rings=rows.map(([x,y,z,w,d])=>{
      const a=w*.5,b=d*.5,r=Math.min(round,a*.8,b*.8)
      const ring=r>0&&this.near?
        [[-a+r,-b],[a-r,-b],[a,-b+r],[a,b-r],[a-r,b],[-a+r,b],[-a,b-r],[-a,-b+r]]:
        [[-a,-b],[a,-b],[a,b],[-a,b]]
      return ring.map(([u,v])=>[x+u,y,z+v])
    })
    const n=rings[0].length
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      this.grid(rings.map(r=>[r[i],r[j]]),ink,kind)
    }
    this.disc(rings[0].slice().reverse(),rows[0],ink,kind)
    this.disc(rings.at(-1),rows.at(-1),ink,kind)
  }
  box(c,w,h,d,ink,kind='paint',bevel=0){
    const [x,y,z]=c,a=w*.5,b=h*.5,l=d*.5
    if(bevel&&this.near){
      const r=Math.min(bevel,w*.38,h*.38,d*.38)
      const rows=[[x,y-b,z,w-r,d-r],[x,y-b+r,z,w,d],[x,y+b-r,z,w,d],[x,y+b,z,w-r,d-r]]
      return this.loft(rows,ink,kind,bevel)
    }
    const p=(i,j,k)=>[x+i*a,y+j*b,z+k*l]
    for(const i of [-1,1]){
      this.quad(p(i,-1,-i),p(i,1,-i),p(i,1,i),p(i,-1,i),ink,kind,d,h)
      this.quad(p(-i,i,1),p(i,i,1),p(i,i,-1),p(-i,i,-1),ink,kind,w,d)
      this.quad(p(-i,-1,i),p(i,-1,i),p(i,1,i),p(-i,1,i),ink,kind,w,h)
    }
  }
  finish(){
    for(const b of this.data.sources)for(const batch of b.batches.values())batch.build(b)
    this.data.sources.length=0
    poseBoat(this.root)
    return this.root
  }
}

export function poseBoat(group,{steer=0,throttle=0,phase=0,trim=0,lights=false}={}){
  const data=state.get(group)
  if(!data)return
  const turn=clamp(steer,-1,1),lever=clamp(throttle,-1,1)
  for(const {node,role,axis,gain} of data.parts){
    if(role==='lamps'){node.visible=!!lights;continue}
    const a=role==='wheel'?-wheelAngle(turn):role==='steer'?turn:role==='screw'?phase:
      role==='trim'?clamp(trim,0,1):role==='radar'?phase*.013:role==='reverse'?Math.max(0,-lever):lever
    node.quaternion.setFromAxisAngle(axis,a*gain)
  }
}

export function disposeBoat(group){
  const data=state.get(group)
  if(!data)return
  group.removeFromParent()
  group.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
  if(!data.view)for(const m of data.materials.values())m.dispose()
  state.delete(group)
}
