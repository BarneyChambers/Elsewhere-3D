import {structureAt} from '../Elsewhere/src/grade.js'
import {add,clamp,centerBox,HALF,GRID,SIZE,segments,width,street,lane} from './geo.js'

const stride=SIZE/GRID
const spacing=4

// Cut across the slope, never along it. Follow Elsewhere's centreline with
// a narrow bench of earth. A falloff outside the shoulders returns the cut
// and the fill to the hillside. Sample stations relative to the original
// segment, including negative coordinates, so adjacent sectors always agree.
export function cutRoadbeds(relief,origin,heights,features,plans,tile){
  const x0=origin[0]-HALF,z0=origin[1]-HALF
  const box=centerBox(origin,HALF+23)
  let distance,targets,protection
  for(const f of features){
    const t=f.tags
    if(f.kind!=='line'||!(lane(t)||f.ruralLink||f.detour)||!street(t)||t.tunnel||t.bridge)continue
    const edge=Math.min(9,width(t)*.5)+.73,blend=8.5,r=edge+blend
    segments(f,box,(a,b,u,v,start,end,length)=>{
      distance??=new Float32Array(heights.length).fill(Infinity)
      targets??=heights.slice()
      protection??=new Float32Array(heights.length)
      const lo=add(a,u,start),hi=add(a,u,end)
      const left=Math.max(0,Math.ceil((Math.min(lo[0],hi[0])-r-x0)/stride))
      const right=Math.min(GRID,Math.floor((Math.max(lo[0],hi[0])+r-x0)/stride))
      const top=Math.max(0,Math.ceil((Math.min(lo[1],hi[1])-r-z0)/stride))
      const bottom=Math.min(GRID,Math.floor((Math.max(lo[1],hi[1])+r-z0)/stride))
      const profile=new Map()
      function sample(i){
        if(!profile.has(i)){
          const q=add(a,u,Math.min(length,i*spacing))
          profile.set(i,f.pass?structureAt(f.structure,q):relief.height(q[0],q[1],plans))
        }
        return profile.get(i)
      }
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const x=x0+i*stride-a[0],z=z0+j*stride-a[1]
        const along=clamp(x*u[0]+z*u[1],0,length)
        const d2=(x-u[0]*along)**2+(z-u[1]*along)**2
        const k=j*(GRID+1)+i
        if(d2>=r*r)continue
        // Use the union of the lanes at a junction. A smaller cross street
        // must not let a foundation pull down the main road at its edges.
        const d=Math.sqrt(d2)
        const hold=clamp((edge+2.6-d)/4)
        protection[k]=Math.max(protection[k],hold*hold*(3-2*hold))
        if(d2>=distance[k])continue
        const s=Math.floor(along/spacing)
        const t=(along-s*spacing)/Math.max(.0001,Math.min(spacing,length-s*spacing))
        const mid=sample(s)*(1-t)+sample(s+1)*t
        const fade=clamp((r-d)/blend)
        targets[k]=heights[k]+(mid-heights[k]-.013*Math.min(d,edge))*fade*fade*(3-2*fade)
        // Signed exposure follows the same nearest lane as the bed.
        // A cutting can uncover rock. An embankment has loose earth.
        if(tile){
          if(tile.earthwork)tile.earthwork[k]=0
          if(f.pass&&d>edge-.65){
            const delta=heights[k]-mid
            const amount=clamp((Math.abs(delta)-.39)/2.6)*clamp((d-edge+.65)/2.45)*clamp(fade*1.85)
            if(amount>.012){
              tile.earthwork??=new Int8Array(heights.length)
              tile.earthwork[k]=Math.round(127*amount*Math.sign(delta))
            }
          }
        }
        distance[k]=d2
      }
    })
  }
  if(targets)heights.set(targets)
  return protection
}
