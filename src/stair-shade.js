import {Data3DTexture,LinearFilter,LinearMipmapLinearFilter,RedFormat,Vector4} from 'three'
import {STRIDE,T} from './mesh.js'

// A single reusable field around the occupied stair. A camera-space shadow
// disappears as soon as the support leaves the screen. Here a post, sloping
// soffit or first tread still shades the floor when seen from the far side.
const width=96,height=128
const dims=[width,height,width],stride=[1,width,width*height]
function volume(){
  const data=new Uint8Array(width*height*width)
  const tex=new Data3DTexture(data,width,height,width)
  tex.format=RedFormat
  tex.generateMipmaps=true
  tex.minFilter=LinearMipmapLinearFilter
  tex.magFilter=LinearFilter
  return tex
}

// Project along the dominant axis. A single height map cannot distinguish
// the overlapping surfaces in an open string or a winding flight.
function stamp(field,p,a,b,c,k){
  const i=(k+1)%3,j=(k+2)%3
  const x=p[a+i],y=p[a+j],z=p[a+k]
  const u=p[b+i]-x,v=p[b+j]-y,w=p[b+k]-z
  const r=p[c+i]-x,s=p[c+j]-y,t=p[c+k]-z
  const area=u*s-v*r
  if(Math.abs(area)<.006)return
  const x0=Math.max(0,Math.ceil(x+Math.min(0,u,r)-.5))
  const y0=Math.max(0,Math.ceil(y+Math.min(0,v,s)-.5))
  const x1=Math.min(dims[i]-1,Math.floor(x+Math.max(0,u,r)-.5))
  const y1=Math.min(dims[j]-1,Math.floor(y+Math.max(0,v,s)-.5))
  for(let row=y0;row<=y1;row++){
    const dy=row+.5-y
    for(let col=x0;col<=x1;col++){
      const dx=col+.5-x
      const f=(s*dx-r*dy)/area,g=(u*dy-v*dx)/area
      if(f<-.00001||g<-.00001||f+g>1.00001)continue
      const depth=Math.floor(z+f*w+g*t)
      if(depth>=0&&depth<dims[k])field[col*stride[i]+row*stride[j]+depth*stride[k]]=255
    }
  }
}
function record(field,geometry,range,ox,oy,oz,scale){
  const data=geometry.attributes.position.data.array,index=geometry.index.array
  const {first,last,start,end}=range
  const p=new Float32Array((last-first)*3)
  for(let k=0,i=first*STRIDE;i<last*STRIDE;i+=STRIDE){
    p[k++]=(data[i]+ox)*scale+width/2
    p[k++]=(data[i+1]-oy)*scale+height/2
    p[k++]=(data[i+2]+oz)*scale+width/2
  }
  for(let k=start;k<end;k+=3){
    const i=index[k],m=data[i*STRIDE+8]
    if(m===T.stairGlass||m===T.light)continue
    const a=3*(i-first),b=3*(index[k+1]-first),c=3*(index[k+2]-first)
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2]
    const X=Math.abs(y*w-z*v),Y=Math.abs(z*u-x*w),Z=Math.abs(x*v-y*u)
    stamp(field,p,a,b,c,X>Y&&X>Z?0:Y>Z?1:2)
  }
}

export class StairShade{
  constructor(){
    this.uniforms={wellCenter:{value:new Vector4(0,0,0,0)},wellMap:{value:null}}
  }
  sync(room,interiors,origin,quality){
    const {wellCenter:{value:center},wellMap}=this.uniforms
    center.w=0
    if(!quality||!room?.stairs||!interiors.get(room)?.stairRange)return
    const s=room.stairs,level=room.level||0
    const x=s.p[0]+s.length*.5*s.u[0],z=s.p[1]+s.length*.5*s.u[1]
    // Align successive storeys on the same mip grid. Two flights can be
    // visible from the half landing and both should shade the wall.
    const span=Math.max(...s.u.map((u,i)=>Math.abs(u)*s.length+Math.abs(s.v[i])*2*s.half))
    const scale=4*Math.max(1,Math.min(14,Math.floor(width*s.rise/(4*(span+1.19)))))/s.rise
    center.set(x-origin[0],room.y,z-origin[1],scale)
    if(this.stair===s&&this.level===level)return
    const tex=wellMap.value??=volume()
    const field=tex.image.data
    field.fill(0)
    for(const [floor,{mesh,stairRange}] of interiors){
      if(!stairRange||floor.stairs!==s||Math.abs(floor.y-room.y)>s.rise+.01)continue
      record(field,mesh.geometry,stairRange,floor.center[0]-x,room.y,floor.center[1]-z,scale)
    }
    tex.needsUpdate=true
    this.stair=s
    this.level=level
  }
  reset(){
    this.stair=null
    this.uniforms.wellCenter.value.w=0
    this.uniforms.wellMap.value?.dispose()
    this.uniforms.wellMap.value=null
  }
}

export const stairOcclusion=`
#ifdef STAIR_SHADE
 uniform highp sampler3D wellMap;
 uniform vec4 wellCenter;
 float stairContact(vec3 point,vec3 normal){
   if(wellCenter.w<=0.)return 1.;
   const vec3 size=vec3(${width}.,${height}.,${width}.);
   vec3 v=(point-wellCenter.xyz)*wellCenter.w;
   vec3 bound=.5*size-abs(v);
   float edge=min(min(bound.x,bound.y),bound.z);
   if(edge<=0.)return 1.;
   vec3 p=.5+v/size,dir=normal/size;
   // Sample successively wider cones in front of the surface. Offset each
   // lookup past the face itself so an isolated level board stays bright.
   float nearField=textureLod(wellMap,p+dir*1.46,.48).r;
   float midField=textureLod(wellMap,p+dir*2.87,1.65).r;
   float farField=textureLod(wellMap,p+dir*5.69,2.72).r;
   float cover=nearField*.266+midField*.635+farField*.87;
   return 1.-min(.456,cover)*smoothstep(.6,8.,edge);
 }
#endif
`
