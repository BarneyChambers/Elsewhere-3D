import {earthworkSampler} from '../Elsewhere/src/road-verge.js'
import {add,clamp,centerBox,HALF,GRID,SIZE,segments,width,street,lane} from './geo.js'

const stride=SIZE/GRID
const spacing=4

// At a side road the nearest carriageway changes abruptly under the
// pavement. Keep its surveyed ground continuous through both cuts. Cover
// the vertices of every triangle under the path and ease into the normal
// crown outside it. Leave bridges, cuttings and major fills on their beds.
function pavementGrade(origin,heights,features,targets,protection){
  let reserve
  const x0=origin[0]-HALF,z0=origin[1]-HALF,box=centerBox(origin,HALF+8)
  for(const f of features){
    if(!f.pavement||f.tags.bridge||f.tags.tunnel)continue
    const span=width(f.tags)/2+stride*Math.SQRT2,fade=2.2,r=span+fade
    segments(f,box,(a,b,u,v,start,end,length)=>{
      reserve??=new Float32Array(heights.length)
      const lo=add(a,u,start),hi=add(a,u,end)
      const left=Math.max(0,Math.ceil((Math.min(lo[0],hi[0])-r-x0)/stride))
      const right=Math.min(GRID,Math.floor((Math.max(lo[0],hi[0])+r-x0)/stride))
      const top=Math.max(0,Math.ceil((Math.min(lo[1],hi[1])-r-z0)/stride))
      const bottom=Math.min(GRID,Math.floor((Math.max(lo[1],hi[1])+r-z0)/stride))
      for(let j=top;j<=bottom;j++)for(let i=left;i<=right;i++){
        const x=x0+i*stride-a[0],z=z0+j*stride-a[1]
        const along=clamp(x*u[0]+z*u[1],0,length)
        const d=Math.hypot(x-u[0]*along,z-u[1]*along)
        if(d>=r)continue
        const k=j*(GRID+1)+i,t=clamp((r-d)/fade)
        reserve[k]=Math.max(reserve[k],t*t*(3-2*t))
      }
    })
  }
  if(!reserve)return
  for(let k=0;k<heights.length;k++)if(reserve[k]){
    const delta=heights[k]-targets[k]
    const blend=reserve[k]*clamp((1.05-Math.abs(delta))/.55)
    targets[k]+=delta*blend
    protection[k]=Math.max(protection[k],blend)
    reserve[k]=blend
  }
  return reserve
}

// Unsurveyed streets still use a narrow bench and the existing local
// profile. Sample stations relative to the original segment so adjacent
// sectors agree. Surveyed roads use the atlas cross-section below.
export function cutRoadbeds(relief,origin,heights,features,plans,tile){
  const x0=origin[0]-HALF,z0=origin[1]-HALF
  const box=centerBox(origin,HALF+23)
  let distance,targets,protection
  for(const f of features){
    const t=f.tags
    if(f.pass||f.kind!=='line'||!(lane(t)||f.ruralLink||f.detour)||!street(t)||t.tunnel||t.bridge)continue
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
          profile.set(i,relief.height(q[0],q[1],plans))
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
        distance[k]=d2
      }
    })
  }
  // The same nearest centreline controls grade, exposure, planting and
  // crop limits. The existing 48 m feature margin includes the entire cut.
  const section=earthworkSampler(tile?.seed??relief.w?.s??0,features,centerBox(origin,HALF+12))
  if(tile)tile.bankSample=section
  if(section)for(let j=0,k=0;j<=GRID;j++)for(let i=0;i<=GRID;i++,k++){
    const q=section(x0+i*stride,z0+j*stride,heights[k])
    if(!q)continue
    protection??=new Float32Array(heights.length)
    const hold=clamp((q.edge+2.6-q.distance)/4)
    protection[k]=Math.max(protection[k],hold*hold*(3-2*hold))
    if(distance&&q.distance*q.distance>distance[k])continue
    targets??=heights.slice()
    targets[k]=q.height
    if(!tile)continue
    if(q.exposure>.012){
      tile.earthwork??=new Int8Array(heights.length)
      tile.earthwork[k]=Math.round(127*q.exposure*Math.sign(q.depth))
    }
    tile.batter??=new Uint8Array(heights.length)
    tile.batter[k]=Math.round(255*(q.distance<q.edge+1.86?1:q.disturbance))
  }
  const pavement=targets&&pavementGrade(origin,heights,features,targets,protection)
  if(targets)heights.set(targets)
  return {roadway:protection,pavement}
}

// Props owned by one sector may drape across the next one. Evaluate
// the three vertices of the actual neighbouring triangle there. Calling
// the ungraded relief directly can stretch a twig up an entire cutting.
export function outsideBank(tile,p){
  const raw=(x,z)=>tile.relief.height(x,z,tile.profiles,tile.airfields)
  const section=tile.bankSample
  if(!section||Math.max(Math.abs(tile.origin[0]-p[0]),Math.abs(tile.origin[1]-p[1]))>HALF+10)return raw(...p)
  const i=Math.floor(p[0]/stride),j=Math.floor(p[1]/stride)
  let bank=false
  function vertex(a,b){
    const x=(i+a)*stride,z=(j+b)*stride
    const h=raw(x,z),q=section(x,z,h)
    if(q)bank=true
    return q?.height??h
  }
  const dx=p[0]/stride-i,dz=p[1]/stride-j
  const right=vertex(1,0),down=vertex(0,1)
  const high=dx+dz>1,t=high?vertex(1,1):vertex(0,0)
  if(!bank)return raw(...p)
  return t+(right-t)*(high?1-dz:dx)+(down-t)*(high?1-dx:dz)
}
