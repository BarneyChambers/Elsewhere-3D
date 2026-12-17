import {T,STRIDE} from '../src/mesh.js'
import {clamp,dist2} from '../src/geo.js'

export function viewAngle(aspect,ref){
  if(ref.fov)return ref.fov
  const wide=clamp(71.8/Math.sqrt(aspect),49,84)
  if(!ref.extent)return wide
  const range=Math.hypot(Math.sqrt(dist2(ref.eye,ref.target)),ref.height-ref.focus)
  return clamp(134*ref.extent/range,ref.minimumAngle??25,wide)
}

// A small depth buffer for the inspection cameras. Reject an image of a
// blank wall even when the hidden object's indexed geometry is correct.
// The headless check uses the same lens and storey offsets as the viewer.
export function visiblePixels(study,width=160,height=102){
  const {room,batches,selected:ref}=study
  const {eye,target,focus,outline}=ref
  const dx=target[0]-eye[0],dz=target[1]-eye[1],dy=focus-ref.height
  const flat=Math.hypot(dx,dz)||1,range=Math.hypot(flat,dy)
  const X=dx/flat,Z=dz/flat,up=flat/range,rise=dy/range
  const lens=height*.5/Math.tan(viewAngle(width/height,ref)*Math.PI/360)
  const depth=new Float32Array(width*height),mask=new Uint8Array(width*height)
  const selected=new Uint8Array(batches[0].data.length/STRIDE)
  for(const i of outline)selected[i]=1
  const near=.037
  function triangle(ax,ay,az,bx,by,bz,cx,cy,cz,hit){
    if(az<near&&bz<near&&cz<near)return
    if(az<near||bz<near||cz<near){
      // Clip in homogeneous coordinates. Clamping z would cover objects
      // in front of a wall that passes through the eye plane.
      const poly=[]
      const cut=(x,y,z,X,Y,Z)=>{
        if(z>=near)poly.push([x,y,z])
        if((z>=near)!==(Z>=near)){
          const t=(near-z)/(Z-z)
          poly.push([x+(X-x)*t,y+(Y-y)*t,near])
        }
      }
      cut(ax,ay,az,bx,by,bz);cut(bx,by,bz,cx,cy,cz);cut(cx,cy,cz,ax,ay,az)
      for(let i=2;i<poly.length;i++)triangle(...poly[0],...poly[i-1],...poly[i],hit)
      return
    }
    ax=ax/az+width/2;ay=ay/az+height/2
    bx=bx/bz+width/2;by=by/bz+height/2
    cx=cx/cz+width/2;cy=cy/cz+height/2
    const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)),right=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)-.5))
    if(left>right)return
    const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)),bottom=Math.min(height-1,Math.floor(Math.max(ay,by,cy)-.5))
    if(top>bottom)return
    const u=bx-ax,v=by-ay,s=cx-ax,t=cy-ay,D=u*t-v*s
    if(Math.abs(D)<1e-8)return
    for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
      const x=i+.5-ax,y=j+.5-ay,b=(x*t-y*s)/D,c=(u*y-v*x)/D,a=1-b-c
      if(a<0||b<0||c<0)continue
      const z=a/az+b/bz+c/cz,k=j*width+i
      if(z>depth[k]){depth[k]=z;mask[k]=hit}
    }
  }
  function project({data,indices},center=room.center,mark=false){
    const a=new Float32Array(data.length/STRIDE*3),ox=center[0]-eye[0],oz=center[1]-eye[1]
    for(let i=0,j=0;i<data.length;i+=STRIDE,j+=3){
      const x=data[i]+ox,y=data[i+1]-room.y-ref.height,z=data[i+2]+oz
      const forward=X*x+Z*z
      a[j]=(X*z-Z*x)*lens
      a[j+1]=(rise*forward-up*y)*lens
      a[j+2]=up*forward+rise*y
    }
    for(let i=0;i<indices.length;i+=3){
      const p=indices[i],s=p*3,t=indices[i+1]*3,h=indices[i+2]*3
      const mat=data[p*STRIDE+8]
      if(mat===T.partitionGlass||mat===T.stairGlass)continue
      if(a[s+2]<near&&a[t+2]<near&&a[h+2]<near)continue
      triangle(a[s],a[s+1],a[s+2],a[t],a[t+1],a[t+2],a[h],a[h+1],a[h+2],mark?selected[p]:0)
    }
  }
  for(const batch of batches)project(batch,room.center,batch===batches[0])
  if(study.court)project(study.court)
  if(study.adjacent)project(study.adjacent.mesh,study.adjacent.room.center)
  return mask.reduce((n,v)=>n+v,0)
}
