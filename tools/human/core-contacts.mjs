// Bake conservative rest constraints for HM08's thin folds and opposing
// surfaces. This runs once offline. No neighbourhood searches at play time.
import {surfaceNormals} from '../../src/human/core-surface.js'

export function compileContacts(mesh){
  const {base,vertex,lods}=mesh
  const normals=surfaceNormals(mesh,base),n=new Float32Array(base.length)
  const ids=new Set(vertex),adjacent=new Map()
  for(let i=0;i<vertex.length;i++)n.set(normals.subarray(3*i,3*i+3),3*vertex[i])
  for(const id of ids)adjacent.set(id,new Set())
  const triangles=lods[0].map(i=>vertex[i])
  for(let i=0;i<triangles.length;i+=3)for(let k=0;k<3;k++){
    const a=triangles[i+k],b=triangles[i+(k+1)%3]
    adjacent.get(a).add(b)
    adjacent.get(b).add(a)
  }
  const body=[...ids].sort((a,b)=>a-b)
  const foot=body.filter(i=>base[3*i+1]<-.70)
  const jaw=body.filter(i=>base[3*i+1]>.62&&base[3*i+1]<.70&&base[3*i+2]>.10)
  const lip=jaw.filter(i=>base[3*i+2]>.12)
  const cheek=jaw.filter(i=>base[3*i+2]>.105&&Math.abs(base[3*i])>.009)
  const nostril=jaw.filter(i=>base[3*i+1]>.681&&base[3*i+1]<.697&&
    base[3*i+2]>.148&&Math.abs(base[3*i])<.022)
  const thigh=body.filter(i=>base[3*i+1]>-.30&&base[3*i+1]<(base[3*i+2]<0?.17:.02)&&Math.abs(base[3*i])<.10)

  const planes={}
  function zone(key){
    const rows=[]
    planes[key]=rows
    return (a,b,x,y,z,limit)=>{
      // Unit vector in signed normalized shorts, separation in micrometres.
      rows.push(a,b,Math.round(32767*x),Math.round(32767*y),Math.round(32767*z),Math.round(limit*1e6))
    }
  }
  function opposing(add,region,radius,gap,threshold,alignment,limit,sign=1){
    for(let ai=0;ai<region.length;ai++){
      const a=region[ai],i=3*a,candidates=[]
      for(let bi=0;bi<ai;bi++){
        const b=region[bi],j=3*b
        const dx=base[i]-base[j],dy=base[i+1]-base[j+1],dz=base[i+2]-base[j+2]
        const length2=dx*dx+dy*dy+dz*dz
        if(length2>radius*radius||adjacent.get(a).has(b))continue
        const dot=n[i]*n[j]+n[i+1]*n[j+1]+n[i+2]*n[j+2]
        if(dot>threshold)continue
        const scale=sign/Math.sqrt(2-2*dot)
        const x=(n[j]-n[i])*scale,y=(n[j+1]-n[i+1])*scale,z=(n[j+2]-n[i+2])*scale
        const separation=dx*x+dy*y+dz*z
        if(separation<alignment*Math.sqrt(length2))continue
        candidates.push({b,x,y,z,gap:Math.min(gap,separation*.5),length2})
      }
      candidates.sort((a,b)=>a.length2-b.length2)
      for(const p of candidates.slice(0,limit))add(a,p.b,p.x,p.y,p.z,p.gap)
    }
  }
  // Edges are guarded only against severe local collapse. Let authored
  // length changes and ordinary animation move freely.
  function edges(add,region,radius,fraction){
    const active=new Set(region)
    for(let t=0;t<triangles.length;t+=3)for(let c=0;c<3;c++){
      const a=triangles[t+c],b=triangles[t+(c+1)%3]
      if(a<=b||!active.has(a)||!active.has(b))continue
      const i=3*a,j=3*b
      const x=base[i]-base[j],y=base[i+1]-base[j+1],z=base[i+2]-base[j+2],r=Math.sqrt(x*x+y*y+z*z)
      if(r>.00005&&r<radius)add(a,b,x/r,y/r,z/r,r*fraction)
    }
  }
  const feet=zone('toes')
  opposing(feet,foot,.013,.001,-.25,.1,8)
  edges(feet,foot,.015,.33)
  const mouth=zone('mouth')
  opposing(mouth,lip,.008,.00062,-.31,.16,12)
  // The oral cavity and outer cheek face in opposite directions. Preserve
  // tissue thickness here rather than separating two external surfaces.
  opposing(mouth,cheek,.022,.0017,-.5,.75,5,-1)
  edges(mouth,jaw,.008,.32)
  // The underside of the nose can fold over its own surface. A short
  // same-facing chord across neighbouring quads also constrains shear
  // that would survive individual edge or opposite-normal tests.
  for(const a of nostril)for(const b of nostril){
    if(a<=b||adjacent.get(a).has(b))continue
    const i=3*a,j=3*b
    if(n[i]*n[j]+n[i+1]*n[j+1]+n[i+2]*n[j+2]<.72)continue
    const x=base[i]-base[j],y=base[i+1]-base[j+1],z=base[i+2]-base[j+2]
    const r=Math.sqrt(x*x+y*y+z*z)
    if(r>.00005&&r<.0038)mouth(a,b,x/r,y/r,z/r,.25*r)
  }
  const legs=zone('thighs')
  for(const a of thigh)if(base[3*a]>.0001)for(const b of thigh){
    const i=3*a,j=3*b
    if(Math.abs(base[i]+base[j])<.0001&&Math.abs(base[i+1]-base[j+1])<.0001&&Math.abs(base[i+2]-base[j+2])<.0001)
      legs(a,b,1,0,0,Math.min(.0006,base[i]))
  }
  return Object.entries(planes).map(([name,rows])=>({name,rows:Int16Array.from(rows)}))
}
