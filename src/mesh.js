import earcut from 'earcut'
import {at,add,normal,dist,sub,unit,scale,rect,clamp,TAU} from './geo.js'

export const T = Object.freeze({
  signal:90,frond:91,
  parquet:92,ceramic:93,carpet:94,terrazzo:95,fir:96,wallTile:97,porcelain:98,wainscot:99,limewash:100,rug:101,frosted:102,
  brick:0,tarmac:1,concrete:2,paving:3,gravel:4,rust:5,wood:6,roof:7,bark:8,cloth:9,grass:10,road:11,slab:12,plaster:13,
  leaf:14,pane:15,weeds:16,ivy:17,litter:18,paper:19,knit:20,plaid:21,door:22,store:23,grime:24,
  solid:25,glass:26,light:27,metal:28,dark:29,red:30,water:31,mark:32,sign:33,clothDark:34,asphalt:35,homeGlass:38,marketGlass:39,paperwall:40,shadow:41,boards:42,tiles:43,shopShadow:44,ceiling:45,plate:47,tail:48,headlamp:49,stone:50,
  fence:51,hedge:52,bill:53,louver:54,clay:55,siding:56,seam:57,drain:58,hatch:59,patch:60,broken:61,pool:62,iron:63,illustration:71,shutter:72,tarRoof:73,enamel:74,awning:75,quoin:76,truss:77,lace:78,clock:79,
  precast:80,ashlar:81,curtain:82,azulejo:83,arch:84,neon:85,tube:86,screen:87,brass:88,fret:89
})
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
// One interleaved batch per detail band. No per-window meshes, draw calls or materials.
export class Batch {
  constructor(origin=[0,0]) {
    this.origin=origin
    this.data=new Float32Array(2048*STRIDE)
    this.indices=[]
    this.n=0
  }
  vertex(p,n,u,v,tex,c){
    const k=this.n++*STRIDE
    if(k>=this.data.length){
      const larger=new Float32Array(this.data.length*2)
      larger.set(this.data);this.data=larger
    }
    const a=this.data
    a[k]=p[0]-this.origin[0];a[k+1]=p[1];a[k+2]=p[2]-this.origin[1]
    a[k+3]=n[0];a[k+4]=n[1];a[k+5]=n[2]
    a[k+6]=u;a[k+7]=v;a[k+8]=tex;a[k+9]=c
    return this.n-1
  }
  quad(a,b,c,d,color,tex=T.solid,w=1,h=1,n=null,x=0,y=0){
    const i=this.n
    n=n||faceNormal(a,b,c)
    this.vertex(a,n,x,y,tex,color)
    this.vertex(b,n,x+w,y,tex,color)
    this.vertex(c,n,x+w,y+h,tex,color)
    this.vertex(d,n,x,y+h,tex,color)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  tri(a,b,c,color,tex=T.solid,w=1,h=1){
    const i=this.n,n=faceNormal(a,b,c)
    this.vertex(a,n,0,0,tex,color);this.vertex(b,n,w,0,tex,color);this.vertex(c,n,w*.5,h,tex,color)
    this.indices.push(i,i+1,i+2)
  }
  wall(a,b,y,h,color,tex=T.solid,w,hv,offset=0,v=0){
    const s=lengths[tex]||1
    this.quad(at(a,y),at(b,y),at(b,y+h),at(a,y+h),color,tex,w??dist(a,b)/s,hv??h/s,null,offset,v)
  }
  panel(p,u,y,w,h,color,tex=T.solid,uw=1,uh=1,ox=0,oy=0){
    this.wall(add(p,u,-w/2),add(p,u,w/2),y,h,color,tex,uw,uh,ox,oy)
  }
  drape(tile,p,u,lift,w,d,color,tex,uw=1,uh=1){
    const corners=rect(p,u,w,d).map(q=>at(q,tile.h(q)+lift))
    this.quad(...corners,color,tex,uw,uh,[0,1,0])
  }
  flat(p,u,y,w,d,color,tex=T.solid,uw=1,uh=1,ox=0,oy=0){
    const [a,b,c,e]=rect(p,u,w,d)
    this.quad(at(a,y),at(b,y),at(c,y),at(e,y),color,tex,uw,uh,[0,1,0],ox,oy)
  }
  poly(points,y,color,tex=T.solid,holes=[],s=lengths[tex]||2,axis){
    if(points.length<3)return
    const ps=points.slice(),hi=[]
    for(const h of holes){hi.push(ps.length);ps.push(...h)}
    const ids=earcut(ps.flat(),hi,2),base=this.n
    const [a,b]=axis||side
    for(const p of ps){
      const x=(p[0]-points[0][0])/s,z=(p[1]-points[0][1])/s
      this.vertex(at(p,y),[0,1,0],x*a+z*b,z*a-x*b,tex,color)
    }
    for(const i of ids)this.indices.push(base+i)
  }
  box(p,y,w,h,d,color,tex=T.solid,u=side,bottom=false){
    const ps=rect(p,u,w,d),top=y+h
    const s=lengths[tex]||1
    for(let i=0;i<4;i++)this.wall(ps[i],ps[(i+1)&3],y,h,color,tex,(i%2?d:w)/s,h/s)
    this.quad(at(ps[3],top),at(ps[2],top),at(ps[1],top),at(ps[0],top),color,tex,w/s,d/s)
    if(bottom)this.quad(at(ps[0],y),at(ps[1],y),at(ps[2],y),at(ps[3],y),scale(color,.75),tex,w/s,d/s)
  }
  beam(a,b,r,color,tex=T.solid,sides=5,r2=r,cap=false) {
    const ax=norm(minus(b,a)),u=norm(cross3(ax,Math.abs(ax[1])>.99?[1,0,0]:[0,1,0])),v=cross3(ax,u)
    const base=this.n,scaleUV=lengths[tex]||1
    const h=Math.hypot(...minus(b,a))/scaleUV
    for(let i=0;i<=sides;i++){
      const angle=TAU*i/sides
      const n=plus([u[0]*Math.cos(angle),u[1]*Math.cos(angle),u[2]*Math.cos(angle)],v,Math.sin(angle))
      const k=this.vertex(plus(a,n,r),n,i/sides,0,tex,color)
      this.vertex(plus(b,n,r2),n,i/sides,h,tex,color)
      if(i>0)this.indices.push(k-2,k,k+1,k-2,k+1,k-1)
      if(cap==='base'){
        if(i>1&&i<sides)this.indices.push(base,k,k-2)
      }else if(cap&&i>1)this.indices.push(base,k,k-2,base+1,k-1,k+1)
    }
  }
  pole(p,y,h,r,c,t=T.solid,n=7,r2=r,cap=true){this.beam(at(p,y),at(p,y+h),r,c,t,n,r2,cap)}
  bake(){
    return {data:this.data.slice(0,this.n*STRIDE),indices:this.n>65534?new Uint32Array(this.indices):new Uint16Array(this.indices)}
  }
}

