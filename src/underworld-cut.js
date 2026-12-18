import {normal,sub} from './geo.js'
import {STRIDE} from './mesh.js'

// Subtract one convex aperture at a time. Split only the triangles at its
// rim, committing each outside portion before clipping the next edge.
// Coordinates stay sector-local to retain precision in distant cities.
export function openStreet(mesh,origin,holes){
  if(!holes?.length)return mesh
  const data=Array.from(mesh.data)
  let indices=mesh.indices
  for(const {p,u,w,d} of holes){
    const [x,z]=sub(p,origin),v=normal(u),radius=Math.hypot(w,d)/2
    const planes=[[u,1,w],[u,-1,w],[v,1,d],[v,-1,d]]
    const outside=[]
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2]
      if(Math.abs(data[a*STRIDE]-x)>radius+3||Math.abs(data[a*STRIDE+2]-z)>radius+3){
        outside.push(a,b,c)
        continue
      }
      let poly=[a,b,c]
      for(const [axis,sign,size] of planes){
        const distance=k=>sign*((data[k*STRIDE]-x)*axis[0]+(data[k*STRIDE+2]-z)*axis[1])-size*.5
        const keep=[],cut=[]
        let last=poly.at(-1),prev=distance(last)
        for(const j of poly){
          const next=distance(j)
          if((prev>0)!==(next>0)){
            const f=prev/(prev-next),idx=data.length/STRIDE
            for(let n=0;n<STRIDE;n++){
              const s=data[last*STRIDE+n],t=data[j*STRIDE+n]
              // The last two attributes are packed discrete material IDs.
              data.push(n>=8?(f<.5?s:t):s+(t-s)*f)
            }
            keep.push(idx);cut.push(idx)
          }
          if(next>0)keep.push(j)
          else cut.push(j)
          prev=next;last=j
        }
        for(let k=2;k<keep.length;k++)outside.push(keep[0],keep[k-1],keep[k])
        if(cut.length<3)break
        poly=cut
      }
    }
    indices=outside
  }
  const Index=data.length/STRIDE>65534?Uint32Array:Uint16Array
  return {...mesh,data:Float32Array.from(data),indices:Index.from(indices)}
}
