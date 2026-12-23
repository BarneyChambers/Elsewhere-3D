import {add,dist,dot,intersection,inShape,normal,sub,unit} from './geo.js'

// The survey locates both ramp ends at the edges of the straight side
// street. A rounded return cuts that pavement back. Extend the crossing
// along the same path to the first kerb on each side of the road.
function landing(j,p,travel){
  const target=add(p,travel,10)
  let first
  for(const c of j.corners){
    if(!c.walkA&&!c.walkB)continue
    for(let i=1;i<c.p.length;i++){
      const cut=intersection(p,target,c.p[i-1],c.p[i])
      if(!cut||first&&cut.t>=first.t)continue
      const out=unit(sub(c.centre,cut.p))
      if(dot(travel,out)>.21)first={c,t:cut.t,edge:cut.p,out}
    }
  }
  if(!first)return
  const {c,edge,out}=first,u=normal(out)
  // Fit the outer corners of a rectangular tactile strip behind the
  // circular kerb. Narrow the strip on the tips of short traffic islands.
  const r=dist(c.centre,edge)
  if(r<.78)return
  const half=Math.min(.88,r*.39)
  const depth=r-Math.sqrt(r*r-half*half)
  const centre=add(edge,out,.433+depth)
  if(!c.ramp)c.ramp={p:edge,u}
  return {centre,u,half}
}

export function fitRamps(fs,junctions){
  if(!junctions.length)return
  const ramps=new Map()
  for(const f of fs)if(f.ramp)ramps.set(f.id,f)
  for(const f of ramps.values()){
    const p=f.p[0]
    const j=junctions.find(j=>inShape(p,j))
    if(!j)continue
    const pair=ramps.get(f.id.replace(/kerb-?1$/,'kerb'+(-f.ramp.side)))
    if(!pair||pair===f||pair.ramp.host!==f.ramp.host)continue
    const end=landing(j,p,unit(sub(p,pair.p[0])))
    // An unadjusted straight ramp may only touch the outline. A tactile
    // pad in the carriageway with no return to land on must stay out.
    if(!end&&!inShape(add(p,normal(f.ramp.u),.36*f.ramp.side),j))continue
    j.landings??=new Map()
    j.landings.set(f.id,end)
  }
}
