import earcut from 'earcut'
import {at,add,normal,dist,sub,unit,scale,rect,clamp,TAU} from './geo.js'

export const T = Object.freeze({
  oakTread:122,banister:123,paintedRiser:124,stairGlass:125,dressedStone:126,
  stairCarpet:119,riserTile:120,treadPlate:121,
  partitionGlass:116,display:117,needlework:118,
  // iron is the cut-out fence pattern. Use metal for solid railings and posts.
  rotor:109,photovoltaic:110,quay:111,hull:112,woodwork:113,
  slotWall:107,gorgeWall:108,
  vault:114,calcite:115,
  fall:103,foam:104,spray:105,basin:106,
  signal:90,frond:91,
  parquet:92,ceramic:93,carpet:94,terrazzo:95,fir:96,wallTile:97,porcelain:98,wainscot:99,limewash:100,rug:101,frosted:102,
  brick:0,tarmac:1,concrete:2,paving:3,gravel:4,rust:5,wood:6,roof:7,bark:8,cloth:9,grass:10,road:11,slab:12,plaster:13,
  leaf:14,pane:15,weeds:16,ivy:17,litter:18,paper:19,knit:20,plaid:21,door:22,store:23,grime:24,
  solid:25,glass:26,light:27,metal:28,dark:29,red:30,water:31,mark:32,sign:33,clothDark:34,asphalt:35,homeGlass:38,marketGlass:39,paperwall:40,shadow:41,boards:42,tiles:43,shopShadow:44,ceiling:45,plate:47,tail:48,headlamp:49,stone:50,
  fence:51,hedge:52,bill:53,louver:54,clay:55,siding:56,seam:57,drain:58,hatch:59,patch:60,broken:61,pool:62,iron:63,illustration:71,shutter:72,tarRoof:73,enamel:74,awning:75,quoin:76,truss:77,lace:78,clock:79,
  precast:80,ashlar:81,curtain:82,azulejo:83,arch:84,neon:85,tube:86,screen:87,brass:88,fret:89
})
// Keep the order stable. The blue channel of unpainted canyon rock
// stores this palette index for both the ground and exposed ledges.
export const canyonStone={sandstone:0xc77a50,limestone:0xb7a080,shale:0x927567,granite:0x9d8e7e,basalt:0x79665d}
export const STRIDE=10
const side=[1,0]
const axes=[[0,0],[1,0],[1,1],[0,1]]
export const plus=(p,q,k=1)=>[p[0]+q[0]*k,p[1]+q[1]*k,p[2]+q[2]*k]
export const minus=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export function norm(v){
  const d=Math.sqrt(v[0]*v[0]+v[1]*v[1]+v[2]*v[2])||1
  return [v[0]/d,v[1]/d,v[2]/d]
}
export const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const faceNormal=(a,b,c)=>norm(cross3(minus(b,a),minus(c,a)))
const lengths = [2.6,3,3.4,3,2,2,2.8,3.5,1.5,.5,2,5,3,3]

// Write one interleaved vertex without allocating temporary tuples.
function writeVertex(a,k,x,y,z,nx,ny,nz,u,v,tex,c){
  a[k]=x;a[k+1]=y;a[k+2]=z
  a[k+3]=nx;a[k+4]=ny;a[k+5]=nz
  a[k+6]=u;a[k+7]=v;a[k+8]=tex;a[k+9]=c
}

// Work in world coordinates until each write. Subtracting the origin
// sooner would change rounding on long-distance facades and roofs.
function emitQuad(batch,ax,ay,az,bx,by,bz,cx,cy,cz,dx,dy,dz,color,tex,w,h,n,x=0,y=0){
  let nx,ny,nz
  if(n){
    nx=n[0];ny=n[1];nz=n[2]
  }else{
    const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy-ay,vz=cz-az
    nx=uy*vz-uz*vy;ny=uz*vx-ux*vz;nz=ux*vy-uy*vx
    const length=Math.sqrt(nx*nx+ny*ny+nz*nz)||1
    nx/=length;ny/=length;nz/=length
  }
  const i=batch.n,k=batch.reserve(4),data=batch.page
  const ox=batch.origin[0],oz=batch.origin[1]
  writeVertex(data,k,ax-ox,ay,az-oz,nx,ny,nz,x,y,tex,color)
  writeVertex(data,k+STRIDE,bx-ox,by,bz-oz,nx,ny,nz,x+w,y,tex,color)
  writeVertex(data,k+2*STRIDE,cx-ox,cy,cz-oz,nx,ny,nz,x+w,y+h,tex,color)
  writeVertex(data,k+3*STRIDE,dx-ox,dy,dz-oz,nx,ny,nz,x,y+h,tex,color)
  batch.indices.push(i,i+1,i+2,i,i+2,i+3)
}
function emitWall(batch,a,b,y,top,color,tex,w,h,x=0,v=0){
  emitQuad(batch,a[0],y,a[1],b[0],y,b[1],b[0],top,b[1],a[0],top,a[1],color,tex,w,h,null,x,v)
}
function emitPlane(batch,a,b,c,d,y,color,tex,w,h,n=null,x=0,v=0){
  emitQuad(batch,a[0],y,a[1],b[0],y,b[1],c[0],y,c[1],d[0],y,d[1],color,tex,w,h,n,x,v)
}

// Cache only the unit circle. Radius, taper, end caps and surface UVs
// still belong to each beam and keep the duplicated final seam vertex.
const rings=new Map()
function ring(sides){
  let values=rings.get(sides)
  if(!values){
    values=[]
    for(let i=0;i<=sides;i++){
      const angle=TAU*i/sides
      values.push(Math.cos(angle),Math.sin(angle),i/sides)
    }
    if(Number.isInteger(sides)&&sides>=3&&sides<=32)rings.set(sides,values)
  }
  return values
}

// Match the centre and furthest vertex used by BufferGeometry. The worker
// already has the packed Float32 values, including any rounding at bake time.
// Static sector meshes also need the half-extents from this same scan.
export function batchSphere(data,extents=false){
  if(!data.length)return extents?[0,0,0,0,0,0,0]:[0,0,0,0]
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(let i=0;i<data.length;i+=STRIDE){
    const x=data[i],y=data[i+1],z=data[i+2]
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z)
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z)
  }
  const cx=(x0+x1)*.5,cy=(y0+y1)*.5,cz=(z0+z1)*.5
  let radius2=0
  for(let i=0;i<data.length;i+=STRIDE){
    const x=data[i]-cx,y=data[i+1]-cy,z=data[i+2]-cz
    radius2=Math.max(radius2,x*x+y*y+z*z)
  }
  const r=Math.sqrt(radius2)
  return extents?[cx,cy,cz,r,(x1-x0)*.5,(y1-y0)*.5,(z1-z0)*.5]:[cx,cy,cz,r]
}

// One interleaved batch per detail band. Large sectors can contain
// hundreds of thousands of vertices. Freeze each full page in place,
// then pack once, at bake time, into the exact worker transfer size.
export class Batch {
  constructor(origin=[0,0]) {
    this.origin=origin
    this.page=new Float32Array(256*STRIDE)
    this.pages=null
    this.start=0
    this.indices=[]
    this.n=0
  }
  flatten(data){
    let k=0
    for(const page of this.pages){data.set(page,k);k+=page.length}
    data.set(this.page.subarray(0,data.length-k),k)
    return data
  }
  // A caller inspecting or modifying a live batch needs a writable view.
  compact(){
    this.page=this.flatten(new Float32Array(this.start*STRIDE+this.page.length))
    this.pages=null;this.start=0
  }
  get data(){
    if(this.pages)this.compact()
    return this.page
  }
  grow(size){
    const length=(this.n-this.start)*STRIDE
    if(length)(this.pages??=[]).push(this.page.subarray(0,length))
    this.start=this.n
    this.page=new Float32Array(Math.max(size,Math.min(this.page.length*4,16384*STRIDE)))
  }
  reserve(count){
    let k=(this.n-this.start)*STRIDE
    if(k<0){
      // Resetting n and the index length reuses a batch.
      if(this.n===0){this.pages=null;this.start=0}
      else this.compact()
      k=this.n*STRIDE
    }
    if(k+count*STRIDE>this.page.length){
      this.grow(count*STRIDE)
      k=0
    }
    this.n+=count
    return k
  }
  vertex(p,n,u,v,tex,c){
    const k=this.reserve(1)
    writeVertex(this.page,k,p[0]-this.origin[0],p[1],p[2]-this.origin[1],n[0],n[1],n[2],u,v,tex,c)
    return this.n-1
  }
  quad(a,b,c,d,color,tex=T.solid,w=1,h=1,n=null,x=0,y=0){
    emitQuad(this,a[0],a[1],a[2],b[0],b[1],b[2],c[0],c[1],c[2],d[0],d[1],d[2],color,tex,w,h,n,x,y)
  }
  tri(a,b,c,color,tex=T.solid,w=1,h=1){
    const i=this.n,n=faceNormal(a,b,c)
    this.vertex(a,n,0,0,tex,color);this.vertex(b,n,w,0,tex,color);this.vertex(c,n,w*.5,h,tex,color)
    this.indices.push(i,i+1,i+2)
  }
  wall(a,b,y,h,color,tex=T.solid,w,hv,offset=0,v=0){
    const s=lengths[tex]||1
    emitWall(this,a,b,y,y+h,color,tex,w??dist(a,b)/s,hv??h/s,offset,v)
  }
  panel(p,u,y,w,h,color,tex=T.solid,uw=1,uh=1,ox=0,oy=0){
    this.wall(add(p,u,-w/2),add(p,u,w/2),y,h,color,tex,uw,uh,ox,oy)
  }
  drape(tile,p,u,lift,w,d,color,tex=T.solid,uw=1,uh=1){
    const [a,b,c,e]=rect(p,u,w,d)
    emitQuad(this,a[0],tile.h(a)+lift,a[1],b[0],tile.h(b)+lift,b[1],
      c[0],tile.h(c)+lift,c[1],e[0],tile.h(e)+lift,e[1],color,tex,uw,uh,[0,1,0])
  }
  flat(p,u,y,w,d,color,tex=T.solid,uw=1,uh=1,ox=0,oy=0){
    const [a,b,c,e]=rect(p,u,w,d)
    emitPlane(this,a,b,c,e,y,color,tex,uw,uh,[0,1,0],ox,oy)
  }
  poly(points,y,color,tex=T.solid,holes=[],s=lengths[tex]||2,axis,anchor=points[0]){
    if(points.length<3)return
    const ps=points.slice(),hi=[]
    for(const h of holes){hi.push(ps.length);ps.push(...h)}
    const ids=earcut(ps.flat(),hi,2),base=this.n
    const [a,b]=axis||side
    for(const p of ps){
      const x=(p[0]-anchor[0])/s,z=(p[1]-anchor[1])/s
      this.vertex(at(p,y),[0,1,0],x*a+z*b,z*a-x*b,tex,color)
    }
    for(const i of ids)this.indices.push(base+i)
  }
  box(p,y,w,h,d,color,tex=T.solid,u=side,bottom=false){
    const [a,b,c,e]=rect(p,u,w,d),top=y+h
    const s=lengths[tex]||1,x=w/s,z=d/s,v=h/s
    emitWall(this,a,b,y,top,color,tex,x,v)
    emitWall(this,b,c,y,top,color,tex,z,v)
    emitWall(this,c,e,y,top,color,tex,x,v)
    emitWall(this,e,a,y,top,color,tex,z,v)
    emitPlane(this,e,c,b,a,top,color,tex,x,z)
    if(bottom)emitPlane(this,a,b,c,e,y,scale(color,.75),tex,x,z)
  }
  beam(a,b,r,color,tex=T.solid,sides=5,r2=r,cap=false) {
    const delta=minus(b,a),ax=norm(delta),u=norm(cross3(ax,Math.abs(ax[1])>.99?[1,0,0]:[0,1,0])),v=cross3(ax,u)
    const base=this.n,scaleUV=lengths[tex]||1
    const h=Math.hypot(delta[0],delta[1],delta[2])/scaleUV
    const values=ring(sides),start=this.reserve(values.length/3*2),data=this.page
    const ox=this.origin[0],oz=this.origin[1]
    for(let j=0;j<values.length;j+=3){
      const cos=values[j],sin=values[j+1],uv=values[j+2]
      const nx=u[0]*cos+v[0]*sin,ny=u[1]*cos+v[1]*sin,nz=u[2]*cos+v[2]*sin
      const i=j/3,k=base+2*i,index=start+2*i*STRIDE
      writeVertex(data,index,a[0]+nx*r-ox,a[1]+ny*r,a[2]+nz*r-oz,nx,ny,nz,uv,0,tex,color)
      writeVertex(data,index+STRIDE,b[0]+nx*r2-ox,b[1]+ny*r2,b[2]+nz*r2-oz,nx,ny,nz,uv,h,tex,color)
      if(i>0)this.indices.push(k-2,k,k+1,k-2,k+1,k-1)
      // The last ring vertex repeats the first one with u=1. Include
      // that seam in the wall, never in the cap fan. Boolean true keeps
      // the original index layout of the existing street and rig meshes.
      if(cap&&i>1&&(i<sides||cap===true)){
        this.indices.push(base,k,k-2)
        if(cap!=='base')this.indices.push(base+1,k-1,k+1)
      }
    }
  }
  pole(p,y,h,r,c,t=T.solid,n=7,r2=r,cap=true){this.beam(at(p,y),at(p,y+h),r,c,t,n,r2,cap)}
  bake(){
    const size=this.n*STRIDE
    const data=this.pages&&this.n>=this.start?this.flatten(new Float32Array(size)):this.data.slice(0,size)
    return {data,indices:this.n>65534?new Uint32Array(this.indices):new Uint16Array(this.indices)}
  }
}


// The distant pass still runs all placement decisions. Preserve the
// offsets of destructible fixtures without allocating their vertex pages.
// Irregular polygons use Batch.poly so earcut handles collinear vertices.
export class BatchLayout extends Batch{
  constructor(origin){
    super(origin)
    this.indices={length:0,push(){this.length+=arguments.length}}
  }
  vertex(){return this.n++}
  tri(){this.n+=3;this.indices.length+=3}
  quad(){this.n+=4;this.indices.length+=6}
  wall(){this.quad()}
  panel(){this.quad()}
  drape(){this.quad()}
  flat(){this.quad()}
  box(p,y,w,h,d,color,tex,u,bottom){
    this.n+=bottom?24:20
    this.indices.length+=bottom?36:30
  }
  beam(a,b,r,color,tex,sides=5,r2,cap){
    this.n+=2*(sides+1)
    this.indices.length+=6*sides+(cap==='base'?3*(sides-2):cap?6*(sides-1):0)
  }
  bake(){return null}
}

// All spans are extruded along a measured pair of points, with separate
// soffit, side and wearing faces. Duplicate neither a beam nor its guards
// where a span crosses a streamed sector edge.
export function span(m,a,b,v,y,z,w,h,c,tex=T.metal){
  const p=add(a,v,-w/2),q=add(b,v,-w/2),r=add(b,v,w/2),s=add(a,v,w/2)
  const len=dist(a,b)/3
  m.quad(at(s,y),at(r,z),at(q,z),at(p,y),c,tex,len,w/3)
  if(h<=0)return
  m.quad(at(p,y-h),at(q,z-h),at(r,z-h),at(s,y-h),c,tex,len,w/3)
  m.quad(at(p,y-h),at(p,y),at(q,z),at(q,z-h),c,tex,h/2,len)
  m.quad(at(r,z-h),at(r,z),at(s,y),at(s,y-h),c,tex,h/2,len)
}
