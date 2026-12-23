import {buildingHeight} from '../Elsewhere/src/grade.js'

// Look across the street in the local wall frame. A thin return across
// one corner must not turn a whole wall into a reflection of the alley.
// Keep the estimate within the normal 48 m sector apron. Never request
// neighbouring tiles just to colour a window.
export function facingBlock(f,a,u,out,len,blocks){
  const depth=40,x=a[0],z=a[1]
  const dx=u[0]*len,dz=u[1]*len,hx=out[0]*depth,hz=out[1]*depth
  const x0=x+Math.min(0,dx)+Math.min(0,hx),x1=x+Math.max(0,dx)+Math.max(0,hx)
  const z0=z+Math.min(0,dz)+Math.min(0,hz),z1=z+Math.max(0,dz)+Math.max(0,hz)
  let code=0,score=0
  for(const g of blocks||[]){
    if(g.kind!=='area'||!g.tags.building||g.id===f.id)continue
    if(g.box[2]<x0||g.box[0]>x1||g.box[3]<z0||g.box[1]>z1)continue
    let near=depth,lo=len,hi=0
    for(let i=0,j=g.p.length-1;i<g.p.length;j=i++){
      const p=g.p[j],q=g.p[i]
      const s=(p[0]-x)*u[0]+(p[1]-z)*u[1],t=(q[0]-x)*u[0]+(q[1]-z)*u[1]
      const l=Math.max(0,Math.min(s,t)),r=Math.min(len,Math.max(s,t))
      if(r<=l)continue
      const m=(p[0]-x)*out[0]+(p[1]-z)*out[1],n=(q[0]-x)*out[0]+(q[1]-z)*out[1]
      const slope=(n-m)/(t-s)
      const gap=m+slope*((slope<0?r:l)-s)
      if(gap>=depth)continue
      lo=Math.min(lo,l);hi=Math.max(hi,r);near=Math.min(near,gap)
    }
    if(hi-lo<len*.2||near<.65)continue
    const height=buildingHeight(g.tags)
    const weight=(hi-lo)*height/(near+height)
    // Fifteen height bands (two storeys each), eight street widths.
    // Break exact ties without depending on which chunk arrived first.
    const band=Math.min(15,Math.max(1,Math.round(height/6.36)))
    const key=band*8+Math.min(7,Math.floor(near/5))
    if(weight>score||weight===score&&key>code){score=weight;code=key}
  }
  return code
}

// The three signed slope bytes are free on vertical glass. Use the
// district's actual coating to within one colour step per channel.
export function officeTone(c,opposite){
  return ((c>>>17)&127)|(((c>>>9)&127)<<8)|(((c>>>1)&127)<<16)|(opposite<<24)
}

export const officeFace=(seed,i,flip)=>((seed+i*31)&127)|(flip<0?128:0)

// Negative two-unit cells use the same convention as residential panes.
// If a bullet changes the material, the splinter pass still sees a unit
// square. Keep each address small enough for sub-pixel interpolation.
export function officeUV(column,level,face,opposite){
  const x=column+32*(face&15)+512*(opposite&15)
  const y=level+64*(face>>>4)+1024*(opposite>>>4)
  return [-2*(x+1),-2*(y+1)]
}
