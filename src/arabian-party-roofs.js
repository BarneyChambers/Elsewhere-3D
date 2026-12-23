import {buildingHeight} from '../Elsewhere/src/grade.js'
import {add,at,contains,dot,scale,sub} from './geo.js'
import {facadeSpace,outsideWall} from './facade-space.js'
import {T} from './surfaces.js'

// A party wall ends inside the existing rafter strip. A projection into
// the neighbouring lot would cut its roof, even on two identical houses.
// Use the real run of one planar facet and stop before a change of slope.
const outside=-.019,inside=-.107

function runs(w,part,j,start,end,variant){
  const width=end-start
  const high=Math.min(part.rise,w.roof.rise,3.417)-.068
  const l=Math.max(.339,start+.339),r=Math.min(w.len-.339,end-.339)
  if(r-l<2.11||high<.682)return []
  if(j%2&&!part.inset){
    // Solid gable end. Let the spine pass through the open centre.
    const slope=2*part.rise/part.depth
    const run=Math.min(width*.434,(high-.127)/slope)
    const wing=(a,b,origin,sign)=>{
      if(b-a<.609)return []
      return [{l:a,r:b,h:high,seat:x=>(x-origin)*sign*slope}]
    }
    return [...wing(l,Math.min(r,start+run),start,1),...wing(Math.max(l,end-run),r,end,-1)]
  }
  // Along the long eave the ridge is half a depth away. At the end of a
  // hip its distance is the actual inset. The corner margin excludes the
  // short diagonal seam on either side of this strip.
  const run=j%2?part.inset:part.depth*.5
  const seat=(x,d)=>-d*part.rise/run
  if(run<.298||seat(0,inside)>.41*high)return []
  const mid=l+(r-l)*(variant&1?.653:.337)
  const low=high*(variant<2?.586:.723),tall=high*(variant<2?.89:.959)
  return [{l,r:mid,h:variant&1?tall:low,seat},{l:mid,r,h:variant&1?low:tall,seat}]
}

function fireWall(a,w,steps,tile,far){
  const {q,u,top}=w,body=scale(a.c,a.quarter.district==='coastal'?.863:.919)
  const trim=scale(a.trim,1.044)
  for(let i=0;i<steps.length;i++){
    const {l,r,h,seat}=steps[i],t=top+h
    const front=q(l,outside),end=q(r,outside)
    const yl=top+seat(l,outside),yr=top+seat(r,outside)
    if(far){
      const {origin,vertex,indices}=far
      const point=(p,y,c)=>vertex(p[0]-origin[0],y,p[1]-origin[1],c,78)
      const a0=point(front,yl,body),a1=point(end,yr,body)
      const b1=point(end,t,trim),b0=point(front,t,trim)
      indices.push(a0,a1,b1,b1,b0,a0)
      continue
    }
    const m=tile.base,n=tile.near,span=r-l,x=(l+r)*.5
    const tex=a.quarter.district==='coastal'?T.limewash:T.ashlar
    const eye=(s,d,y)=>at(q(s,d),y)
    const free=t-Math.max(yl,yr),lip=Math.min(.158,free*.726)
    m.quad(at(front,yl),at(end,yr),at(end,t-lip),at(front,t-lip),body,tex,span*.53,h*.53)
    m.wall(front,end,t-lip,lip,trim,T.ashlar)
    m.quad(eye(r,inside,top+seat(r,inside)),eye(l,inside,top+seat(l,inside)),
      eye(l,inside,t),eye(r,inside,t),body,tex,span*.53,h*.53)
    m.flat(q(x,(outside+inside)/2),u,t,span,outside-inside,trim,T.ashlar)
    for(const s of [-1,1]){
      const p=s===1?r:l,adj=steps[i+s]
      const from=adj&&Math.abs((s===1?adj.l:adj.r)-p)<.001?adj.h:0
      if(from>=h)continue
      m.quad(eye(p,outside,top+Math.max(from,seat(p,outside))),eye(p,inside,top+Math.max(from,seat(p,inside))),
        eye(p,inside,t),eye(p,outside,t),trim,T.ashlar)
    }
    if(free>.469){
      m.panel(q(x,-.012),u,t-lip-.193,span,.193,scale(a.ink,1.45),T.ashlar)
      n.panel(q(x,-.005),u,t-lip-.182,span,.171,trim,T.fret,Math.ceil(span/.253),1)
    }
  }
}

export function partyRoof(a,f,w,blocks,tile,far){
  const {index,gap,len,roof,u,out,q}=w
  if(!index||gap>=.873||len<3.83||!roof?.rise||roof.shell||roof.reservation||roof.main||f.holes?.length)return
  if((w.streetGap??outsideWall(f,0,w.levels,blocks)?.gap??0)<.873)return
  const space=facadeSpace(f,w,blocks,.173)
  if(!space.rise||space.rise>buildingHeight(f.tags)+3.55)return
  const origin=q(0)
  for(const part of roof.parts||[roof]){
    if(part.pyramid||part.ps.length!==4)continue
    for(let j=0;j<4;j++){
      const l=sub(part.ps[j],origin),r=sub(part.ps[(j+1)%4],origin)
      if(Math.abs(dot(l,out))>.001||Math.abs(dot(r,out))>.001)continue
      const x=dot(l,u),z=dot(r,u)
      const steps=runs(w,part,j,Math.min(x,z),Math.max(x,z),((a.seed>>>11)+j)%4)
      if(!steps.length)continue
      // Never introduce even a thin coping on an inward notch.
      if(!steps.every(s=>[s.l,s.r].every(x=>contains(add(q(x),out,inside),f.p))))continue
      fireWall(a,w,steps,tile,far)
    }
  }
}
