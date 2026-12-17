import {BufferGeometry,BufferAttribute} from 'three'
import {Batch,T,STRIDE,plus,minus,norm,cross3} from '../mesh.js'
import {scale,TAU,mix,clamp} from '../geo.js'
import {wreckHeight} from '../wreck-body.js'

// Channels above the terrain atlas are private to the vehicle shader. A
// whole assembled car takes one indexed solid mesh and one pane mesh.
export const M=Object.freeze({
  paint:120,secondary:121,chrome:122,glass:123,rubber:124,grille:125,
  reflector:126,steel:127,fabric:128,wood:129,letter:130,screen:131,blue:132,
  beacon:133,amber:134,matte:135,tread:136,diamond:137,slat:138,logo:139,edge:140,speedo:141,lcd:142,revCounter:143,
  plate:T.plate,tail:T.tail,head:T.headlamp,left:68,right:69,reverse:70
})
export const joint={fixed:0,wheel:1,door:2,rim:3,shift:4,load:5,carrier:6,trim:7,
  fork:8,front:9,rear:10,crank:11,pedal:12,stand:13,sidecar:14,tiller:15}
export const rubber=0x1d2023,black=0x131719,iron=0x484c4c,chrome=0xc8cac6,
  steel=0x898f91,ivory=0xf0e6cb,brass=0xd49c4e,white=0xffffff
export const signs=[-1,1]
export const lerp3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
export const delta=(a,x=0,y=0,z=0)=>[a[0]+x,a[1]+y,a[2]+z]
export const rgb=(a,f)=>scale(a,clamp(f,0,2))
export const between=(n,a,b)=>clamp((n-a)/(b-a))
export function sweep(m,rows,c,tex,closed=false){
  for(let j=1;j<rows.length;j++){
    const a=rows[j-1],b=rows[j]
    for(let i=closed?0:1;i<a.length;i++){
      const u=i||a.length
      m.quad(a[u-1],b[u-1],b[i],a[i],c,tex)
    }
  }
}
// Chamfer a rectangular panel, including its top and bottom corners.
export function clipped(x,y,w,h,r){
  const a=w/2,b=h/2,t=Math.min(r,a*.95,b*.95)
  return [[x-a+t,y-b],[x+a-t,y-b],[x+a,y-b+t],[x+a,y+b-t],
    [x+a-t,y+b],[x-a+t,y+b],[x-a,y+b-t],[x-a,y-b+t]]
}

class Sheet{
  constructor(p,lod){
    this.p=p;this.lod=lod
    this.fine=lod===0;this.near=lod<2
    this.solid=new Batch()
    this.glass=new Batch()
    this.pivots=[]
    this.m=this.solid
  }
  move(kind,x,y,z,fn){
    const a=this.solid.n,b=this.glass.n
    fn()
    this.pivots.push([a,this.solid.n,b,this.glass.n,x,y,z,kind])
  }
  door(s,fn){
    const {doorA,w,hingeY,hingeZ}=this.p
    this.move(joint.door,doorA,hingeY??0,(hingeZ??w)*s,fn)
  }
  pane(fn){
    const prev=this.m
    if(this.near)this.m=this.glass
    fn()
    this.m=prev
  }
  quad(a,b,c,d,col,tex=M.matte,...uv){this.m.quad(a,b,c,d,col,tex,...uv)}
  tri(a,b,c,col,tex=M.matte){this.m.tri(a,b,c,col,tex)}
  // A box is specified by its centre, with length along X and width along Z.
  box(x,y,z,l,h,w,col,tex=M.matte){
    this.m.box([x,z],y-h*.5,l,h,w,col,tex,[1,0],true)
  }
  // Four clipped vertical edges, a second bevel round the top rim.
  block(x,y,z,l,h,w,r,col,tex=M.matte,bevel=.015){
    if(!this.near||r<.003){this.box(x,y,z,l,h,w,col,tex);return}
    const edge=Math.min(bevel,h*.326,l*.17,w*.17)
    const rows=[[-h*.5,0],[h*.5-edge,0]]
    if(edge>.001)rows.push([h*.5,edge])
    const rings=rows.map(([v,t])=>clipped(x,z,l-t*2,w-t*2,r-t*.5).map(([a,b])=>[a,y+v,b]))
    sweep(this,rings,col,tex,true)
    this.fan(rings[0],rgb(col,.68),tex)
    this.fan(rings.at(-1).slice().reverse(),col,tex)
  }
  beam(a,b,r,col,tex=M.matte,sides=6,r2=r,cap=true){
    this.m.beam(a,b,r,col,tex,sides,r2,cap)
  }
  // A square member through arbitrary endpoints (roll cages, ladders,
  // suspended bumpers and pressed door handles).
  bar(a,b,h,w,col,tex=M.matte){
    const axis=norm(minus(b,a)),u=norm(cross3(axis,Math.abs(axis[1])<.98?[0,1,0]:[1,0,0])),v=cross3(u,axis)
    const ring=p=>[[-1,-1],[-1,1],[1,1],[1,-1]].map(([i,j])=>plus(plus(p,u,i*w/2),v,j*h/2))
    const p=ring(a),q=ring(b)
    sweep(this,[p,q],col,tex,true)
    this.quad(...p,col,tex);this.quad(...q.reverse(),col,tex)
  }
  fan(v,c,t=M.matte){
    for(let i=2;i<v.length;i++)this.tri(v[0],v[i-1],v[i],c,t)
  }
  disk(p,r,col,tex=M.matte,n=12,axis=0,ratio=1){
    const at=i=>{
      const a=i*TAU/n,x=Math.cos(a)*r,y=Math.sin(a)*r*ratio
      return axis===0?delta(p,0,y,x):axis===1?delta(p,x,0,y):delta(p,x,y,0)
    }
    this.fan(Array.from({length:n},(_,i)=>at(i)),col,tex)
  }
  // Thin flange between two concentric profiles.
  ring(a,b,col,tex=M.matte){sweep(this,[a,b],col,tex,true)}
  // Origin lower left, then lower right, upper right and upper left. Atlas
  // pages remain legible on both sides and each end of a car.
  label(a,b,c,d,index,tint=white,tex=M.letter){
    this.quad(a,b,c,d,tint,tex,1,1,null,0,index*2)
  }
  sideText(x,y,z,w,h,index,tint,tex){
    const dx=Math.sign(z)*w*.5,dy=h*.5
    this.label([x-dx,y-dy,z],[x+dx,y-dy,z],[x+dx,y+dy,z],[x-dx,y+dy,z],index,tint,tex)
  }
  endText(x,y,z,w,h,index,tint,tex){
    const dz=-Math.sign(x)*w*.5,dy=h*.5
    this.label([x,y-dy,z-dz],[x,y-dy,z+dz],[x,y+dy,z+dz],[x,y+dy,z-dz],index,tint,tex)
  }
  finish(glass=false){
    const batch=glass?this.glass:this.solid
    if(!batch.n)return null
    const {data,indices}=batch.bake(),n=batch.n
    const pos=new Float32Array(n*3),normal=new Int16Array(n*3),surface=new Float32Array(n*2),
      uv=new Float32Array(n*2),links=new Float32Array(n*4)
    const wreck=this.p.wreck,model=this.p.model
    const crush=model===3?2:model===2?3:model===6||model===7?1:0
    for(let i=0,j=0;i<n;i++,j+=STRIDE){
      const x=data[j],y=data[j+1],z=data[j+2],material=data[j+8]
      const bend=wreck&&y>.13&&material!==M.rubber&&material!==M.tread
      pos[i*3]=bend?x-.17*clamp((x-1.35)*1.33):x
      pos[i*3+1]=bend?Math.max(.015,wreckHeight(crush,x,y,z)):y
      pos[i*3+2]=z
      for(let q=0;q<3;q++)normal[i*3+q]=Math.round(data[j+3+q]*32767)
      uv[i*2]=data[j+6];uv[i*2+1]=data[j+7]
      surface[i*2]=material;surface[i*2+1]=data[j+9]
    }
    for(const [a,b,c,d,x,y,z,k] of this.pivots){
      for(let i=glass?c:a;i<(glass?d:b);i++){
        links[i*4]=x;links[i*4+1]=y;links[i*4+2]=z;links[i*4+3]=k
      }
    }
    // Stamps can meet exactly at a hinge or a sill, and crushing can
    // collapse a whole triangle. Cull those after the final displacement.
    let end=0
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3
      const u=pos[b]-pos[a],v=pos[b+1]-pos[a+1],w=pos[b+2]-pos[a+2]
      const x=pos[c]-pos[a],y=pos[c+1]-pos[a+1],z=pos[c+2]-pos[a+2]
      const X=v*z-w*y,Y=w*x-u*z,Z=u*y-v*x,sq=X*X+Y*Y+Z*Z
      if(sq<1e-18)continue
      if(!(normal[a]||normal[a+1]||normal[a+2])){
        const k=32767/Math.sqrt(sq)
        for(const f of [a,b,c]){normal[f]=X*k;normal[f+1]=Y*k;normal[f+2]=Z*k}
      }
      indices[end++]=a/3;indices[end++]=b/3;indices[end++]=c/3
    }
    const g=new BufferGeometry()
    g.setIndex(new BufferAttribute(indices.subarray(0,end),1))
    for(const [name,arr,size] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['surfaceData',surface,2],['jointData',links,4]]){
      g.setAttribute(name,new BufferAttribute(arr,size,name==='normal'))
    }
    g.computeBoundingBox();g.computeBoundingSphere()
    return g
  }
}
export {Sheet}
