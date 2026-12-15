import {clamp,contains,hits,inside,pad,segDist2} from './geo.js'

// Use the elevation on the mapped aerodrome. Every sector along a long
// runway sees exactly the same datum, including the distant terrain mesh.
// Stay within the Land region's query halo so neighbouring edges agree.
const shoulder=7,blend=168
export function airfields(fs,box){
  const plans=[]
  for(const f of fs){
    if(f.tags.aeroway!=='aerodrome'||!f.aviation?.runways||f.aviation.surface==='water')continue
    const y=Number(f.tags.ele),bounds=pad(f.box,shoulder+blend)
    if(!Number.isFinite(y)||box&&!hits(box,bounds))continue
    plans.push({p:f.p,box:bounds,y,id:f.id,site:f})
  }
  return plans
}

export function fieldHeight(fields,p,ground){
  let distance=Infinity,target
  for(const field of fields){
    if(!inside(p,field.box))continue
    const ring=field.p
    if(contains(p,ring))return field.y
    let ds=Infinity
    for(let i=0,j=ring.length-1;i<ring.length;j=i++)ds=Math.min(ds,segDist2(p,ring[j],ring[i]))
    if(ds<distance){distance=ds;target=field.y}
  }
  if(target===undefined)return ground
  const t=clamp((Math.sqrt(distance)-shoulder)/blend)
  if(t===1)return ground
  // Coastal sites can abut a beach. Keep actual seawater at sea level.
  if(ground<=0&&t>0)return ground
  return target+(ground-target)*t*t*(3-2*t)
}
