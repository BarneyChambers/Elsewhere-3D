import {BufferGeometry,BufferAttribute} from 'three'
import earcut from 'earcut'

// Packed single-draw construction. The moving pieces share a vertex stream
// and retain their original local coordinates for surface mapping.
export const finish={steel:0,wood:1,polymer:2,grip:3,brass:4,canvas:5,paint:6,tritium:7,rubber:8}
export const bone={body:0,slide:1,mag:2,bolt:3,pump:4,cylinder:5,lever:6,hinge:7,cover:8,hammer:9}
const axisPoint=(axis,x,y,z)=>axis===0?[z,x,y]:axis===1?[y,z,x]:[x,y,z]
const subtract=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const unit=([x,y,z])=>{
  const scale=1/(Math.hypot(x,y,z)||1)
  return [x*scale,y*scale,z*scale]
}
function normal(a,b,c){
  const [x,y,z]=subtract(b,a),[i,j,k]=subtract(c,a)
  return unit([y*k-z*j,z*i-x*k,x*j-y*i])
}
const circles=new Map()
function circle(n){
  if(!circles.has(n))circles.set(n,Array.from({length:n},(_,i)=>[Math.cos(i*2*Math.PI/n),Math.sin(i*2*Math.PI/n)]))
  return circles.get(n)
}
export class Forge{
  constructor(){
    this.xyz=[];this.normals=[];this.details=[];this.tones=[];this.index=[]
    this.part=bone.body
  }
  vertex(p,n,material,edge=0,shade=1){
    const [color,type]=material
    this.xyz.push(p[0]*.001,p[1]*.001,p[2]*.001)
    this.normals.push(Math.round(n[0]*127),Math.round(n[1]*127),Math.round(n[2]*127))
    this.details.push(type,this.part,Math.round(255*edge),Math.round(255*shade))
    this.tones.push(color>>16,color>>8&255,color&255)
    return this.xyz.length/3-1
  }
  quad(a,b,c,d,m,edge=0,shade=1){
    const no=normal(a,b,c),start=this.vertex(a,no,m,edge,shade)
    this.vertex(b,no,m,edge,shade);this.vertex(c,no,m,edge,shade);this.vertex(d,no,m,edge,shade)
    this.index.push(start,start+1,start+2,start,start+2,start+3)
  }
  bridge(a,b,m,edge=0){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      this.quad(a[i],a[j],b[j],b[i],m,edge)
    }
  }
  cap(points,material,flip=false,indices){
    const n=flip?normal(points[2],points[1],points[0]):normal(points[0],points[1],points[2])
    const start=this.xyz.length/3
    for(const p of points)this.vertex(p,n,material)
    const tri=(a,b,c)=>this.index.push(start+a,start+(flip?c:b),start+(flip?b:c))
    if(indices)for(let i=0;i<indices.length;i+=3)tri(indices[i],indices[i+1],indices[i+2])
    else for(let i=1;i<points.length-1;i++)tri(0,i,i+1)
  }
  // Eight-sided tapered sections with independently cut corners.
  loft(m,rows,x=0){
    let prev
    for(const [z,lo,hi,r,cut=Math.min(4,r*.35,(hi-lo)*.22),shade=0] of rows){
      const ring=[[r,lo+cut],[r,hi-cut],[r-cut,hi],[-r+cut,hi],[-r,hi-cut],[-r,lo+cut],[-r+cut,lo],[r-cut,lo]].map(([a,b])=>[x+a,b,z])
      if(!prev)this.cap(ring,m,true)
      else for(let i=0;i<8;i++){
        const j=(i+1)%8
        this.quad(prev[i],prev[j],ring[j],ring[i],m,i%2?.64:shade)
      }
      prev=ring
    }
    this.cap(prev,m)
  }
  block(m,x,y,z,w,h,d,c=Math.min(1.3,w*.17,h*.17,d*.17)){
    const row=(a,t,e)=>[a,y-h/2+t,y+h/2-t,w/2-t,c,e]
    if(c>.45)this.loft(m,[row(z-d/2,c*.62,0),row(z-d/2+c,0,.7),row(z+d/2-c,0,0),row(z+d/2,c*.62,.7)],x)
    else this.loft(m,[row(z-d/2,0,0),row(z+d/2,0,0)],x)
  }
  // A relieved silhouette in the side plane. Coordinates are [forward,height].
  plate(m,x,w,outline,bevel=1.1){
    const pts=outline.map(([z,y])=>[y,z])
    const area=pts.reduce((s,[a,b],i)=>{const [c,d]=pts[(i+1)%pts.length];return s+a*d-b*c},0)
    if(area<0)pts.reverse()
    const indices=earcut(pts.flat())
    const inset=pts.map(([y,z],i)=>{
      const [a,b]=pts[(i+pts.length-1)%pts.length],[c,d]=pts[(i+1)%pts.length]
      const n=unit([b-z,y-a,0]),t=unit([z-d,c-y,0])
      const f=bevel/Math.max(.53,1+n[0]*t[0]+n[1]*t[1])
      return [y+(n[0]+t[0])*f,z+(n[1]+t[1])*f]
    })
    const side=(s,b)=>(b?inset:pts).map(([y,z])=>[x+s*(w/2-(b?0:bevel)),y,z])
    const back=side(-1,true),front=side(1,true),a=side(-1,false),b=side(1,false)
    this.bridge(a,b,m)
    if(bevel){this.bridge(back,a,m,.8);this.bridge(b,front,m,.8)}
    const caps=(ring,flip)=>{
      const start=this.xyz.length/3
      for(const p of ring)this.vertex(p,[flip?-1:1,0,0],m)
      for(let i=0;i<indices.length;i+=3){
        this.index.push(start+indices[i],start+indices[i+(flip?2:1)],start+indices[i+(flip?1:2)])
      }
    }
    caps(back,true);caps(front,false)
  }
  // Smooth normals around the circumference, sharp changes across shoulders.
  turn(m,x,y,rows,n=18,axis=2,capped=true){
    const points=circle(n)
    const ring=(z,r)=>points.map(([a,b])=>axisPoint(axis,x+a*r,y+b*r,z))
    let prev=ring(...rows[0])
    if(capped)this.cap(prev,m,true)
    for(let l=1;l<rows.length;l++){
      const [z,r,e=0]=rows[l],[z0,r0]=rows[l-1],next=ring(z,r)
      const [side,end]=unit([z-z0,r0-r,0])
      const start=this.xyz.length/3
      for(let i=0;i<n;i++){
        const [a,b]=points[i],no=axisPoint(axis,a*side,b*side,end)
        this.vertex(prev[i],no,m,e);this.vertex(next[i],no,m,e)
        const j=start+2*i,k=start+2*((i+1)%n)
        this.index.push(j,k,k+1,j,k+1,j+1)
      }
      prev=next
    }
    if(capped)this.cap(prev,m)
  }
  tube(m,x,y,a,b,r,n=18,axis=2){this.turn(m,x,y,[[a,r],[b,r]],n,axis)}
  ring(m,x,y,a,b,r,t,n=24,axis=2){
    this.turn(m,x,y,[[a,r-t],[a,r-.55,.5],[a+.55,r,.98],[b-.55,r],[b,r-.55,.98],[b,r-t,.55],[a,r-t]],n,axis,false)
  }
  geometry(){
    const g=new BufferGeometry()
    g.setAttribute('position',new BufferAttribute(new Float32Array(this.xyz),3))
    g.setAttribute('normal',new BufferAttribute(new Int8Array(this.normals),3,true))
    g.setAttribute('partData',new BufferAttribute(new Uint8Array(this.details),4))
    g.setAttribute('alloy',new BufferAttribute(new Uint8Array(this.tones),3,true))
    g.setIndex(this.index)
    g.computeBoundingBox()
    g.computeBoundingSphere()
    return g
  }
}
