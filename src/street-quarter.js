import {districtFor} from '../Elsewhere/src/districts.js'
import {segDist2} from './geo.js'

// Use the closest mapped frontage in the sector's survey margin. At a
// corner the same address wins even if the two lots load in reverse order.
export function nearestQuarter(tile,p,region,fallback){
  let best=36**2,kind=fallback,id
  for(const f of tile.blocks||[]){
    const [x,z,r,b]=f.box
    if(Math.max(x-p[0],0,p[0]-r)**2+Math.max(z-p[1],0,p[1]-b)**2>best)continue
    const local=districtFor(f.tags)
    if(local?.region!==region)continue
    for(let i=0,j=f.p.length-1;i<f.p.length;j=i++){
      const d=segDist2(p,f.p[j],f.p[i])
      if(d<best||d===best&&f.id<id){
        id=f.id
        best=d
        kind=local.district
      }
    }
  }
  return kind
}
