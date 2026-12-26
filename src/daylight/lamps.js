import {DataTexture,LinearFilter} from 'three'
import {area,side} from './layout.js'

// One channel per pool slot and one for the shadow camera. All seven
// share the daylight grid. These are visibility factors, independent of
// brightness, weather, camera position and the world origin.
const channels=7,width=side*2
function edge(data,plan,p,a,b,transmission){
  const ax=a[0]-p[0],az=a[1]-p[1],bx=b[0]-p[0],bz=b[1]-p[1]
  const det=ax*bz-az*bx
  if(Math.abs(det)<1e-8)return
  // For a ray q from the light to meet the segment ab, q=u*a+v*b
  // with u,v >= 0 and u+v >= 1. Clip each scan line to those three
  // half planes. The gap in a sliding door can be thinner than one
  // texel and still admit a widening pool on the floor beyond.
  const sign=det>0?1:-1,step=plan.step*.5
  const left=plan.x-p[0]+.5*step,top=plan.z-p[1]+.5*step
  const s=sign*bz,t=-sign*az,w=s+t
  for(let j=0;j<width;j++){
    const z=top+j*step
    const h=sign*bx*z,k=-sign*ax*z,r=sign*det+h+k
    let lo=left,hi=left+(width-1)*step
    if(s>0)lo=Math.max(lo,h/s)
    else if(s<0)hi=Math.min(hi,h/s)
    else if(h>0)continue
    if(t>0)lo=Math.max(lo,k/t)
    else if(t<0)hi=Math.min(hi,k/t)
    else if(k>0)continue
    if(w>0)lo=Math.max(lo,r/w)
    else if(w<0)hi=Math.min(hi,r/w)
    else if(r>0)continue
    if(lo>hi)continue
    const start=j*width+Math.ceil((lo-left)/step)
    const end=j*width+Math.floor((hi-left)/step)
    for(let i=start;i<=end;i++)data[i]=Math.min(data[i],transmission)
  }
}

function illuminate(data,slot,plan,p,mask){
  const channel=(slot&3)+(slot>>2)*area*4
  if(!p){
    for(let i=0;i<area;i++)data[channel+4*i]=255
    return
  }
  mask.fill(255)
  for(const wall of plan.dividers)edge(mask,plan,p,wall.a,wall.b,wall.light)
  for(const {f,closed} of plan.panels){
    const a=f.w*.5,b=a-(closed?0:f.travel)
    edge(mask,plan,p,[f.p[0]-f.u[0]*a,f.p[1]-f.u[1]*a],
      [f.p[0]+f.u[0]*b,f.p[1]+f.u[1]*b],0)
  }
  const leaf=plan.leaf
  if(leaf?.port.source){
    const {u,p:q}=leaf,r=leaf.port.cut.w*.5
    edge(mask,plan,p,[q[0]-u[0]*r,q[1]-u[1]*r],[q[0]+u[0]*r,q[1]+u[1]*r],0)
  }
  // Four subpixels along oblique walls remove stair steps on the
  // ceiling without widening a doorway or increasing the texture size.
  for(let z=0;z<side;z++)for(let x=0;x<side;x++){
    const i=z*side+x,k=2*(z*width+x)
    const average=(mask[k]+mask[k+1]+mask[k+width]+mask[k+width+1]+2)>>2
    data[channel+4*i]=plan.inside[i]*average
  }
}

export class FloorLights{
  constructor(){
    this.uniforms={lampMap:{value:null},lampMask:{value:0}}
    this.centres=new Float64Array(2*channels)
  }
  sync(plan,slots,primary){
    const {lampMap,lampMask}=this.uniforms
    lampMask.value=0
    if(!plan){this.plan=null;return}
    const {room}=plan
    const fresh=plan!==this.plan||this.revision!==plan.revision
    this.plan=plan;this.revision=plan.revision
    let dirty=false
    for(let i=0;i<channels;i++){
      const l=slots?.[i]?.lamp
      // Landing lamps serve two levels of a stairwell. Do not crop
      // their light at the plane of either slab.
      const p=i===6?primary:l&&l.bounds===room.box&&l.floor===room.y&&l.kind!=='stair'?l.p:null
      const x=p?p[0]:Infinity,z=p?p[1]:Infinity
      if(p)lampMask.value=1
      if((!fresh||!p)&&x===this.centres[2*i]&&z===this.centres[2*i+1])continue
      this.centres[2*i]=x;this.centres[2*i+1]=z
      if(!lampMap.value){
        if(!p)continue
        const tex=lampMap.value=new DataTexture(new Uint8Array(area*8).fill(255),side,2*side)
        tex.minFilter=tex.magFilter=LinearFilter
      }
      this.mask??=new Uint8Array(width*width)
      illuminate(lampMap.value.image.data,i,plan,p,this.mask)
      dirty=true
    }
    if(dirty)lampMap.value.needsUpdate=true
  }
  reset(){
    const {lampMap,lampMask}=this.uniforms
    lampMask.value=0
    this.mask=null
    this.plan=null
    lampMap.value?.dispose()
    lampMap.value=null
  }
}
