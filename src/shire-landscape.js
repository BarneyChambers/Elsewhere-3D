import {add,centerBox,hash,scale,segments} from './geo.js'

// The turf material keeps its native grip, footfall, shadows and snowfall.
// On unmarked grass the spare blue channel describes four grades each of
// close-cut lawn and longer hay meadow. Use the same grade in the air.
const turf=['#6d813d','#657d3d','#758545','#768848','#667d3c','#819646','#869448','#9b994e']
export function turfGrade(f){
  const t=f.tags
  if(t['elsewhere:village']!=='english')return -1
  return (hash(f.id)&3)+(t.landuse==='meadow'?4:0)
}
export const distantTurf=f=>turf[turfGrade(f)]

// A pitched ribbon with no flat vertical cards. Sample the horizon's
// actual relief so hedges follow its ridges even beyond the player mesh.
// Crop to the survey halo before looking up any elevations.
export function fieldSkyline(fs,origin,elevation,vertex,indices){
  const box=centerBox(origin,1520)
  for(const f of fs){
    if(f.shire?.kind!=='boundary'||!f.shire.field)continue
    const live=f.tags.barrier==='hedge',h=Number(f.tags.height)
    const cc=live?[0x3b5024,0x405627,0x4b602c,0x50622b][hash(f.id)&3]:0x8e7f66
    const w=live?.594:.247
    segments(f,box,(a,b,u,v,lo,hi)=>{
      if(hi-lo<.5)return
      const n=Math.ceil((hi-lo)/10)
      for(let j=0;j<=n;j++){
        const x=lo+(hi-lo)*j/n,p=add(a,u,x),y=elevation(p)
        const top=h+(live?.102*Math.sin(x*1.43):0)
        const base=scale(cc,.59),crest=scale(cc,live?1.19:1.08)
        const edge=s=>vertex(p[0]+v[0]*w*s-origin[0],y-.66,p[1]+v[1]*w*s-origin[1],base,4)
        const k=edge(-1)
        vertex(p[0]-origin[0],y+top,p[1]-origin[1],crest,4)
        edge(1)
        if(j)indices.push(k-3,k,k-2,k-2,k,k+1,k-2,k+1,k-1,k-1,k+1,k+2)
      }
    })
  }
}
