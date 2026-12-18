import {fallExtent,fallSection,fallGrade} from '../Elsewhere/src/falls.js'
import {clamp,centroid,pad,hits,mix,GRID,SIZE} from './geo.js'

// Elsewhere supplies every shoreline. Its rural pond polygons are a separate
// layer from the height field. A single surface must serve the whole ring,
// including every tile, island, reflection, swimming sample and distant view.
export const bankReach=208
const bankWidth=2*Math.SQRT2+.15
const smooth=t=>t*t*(3-2*t)
const still=t=>t.natural==='water'&&['sea','lake','pond','reservoir'].includes(t.water)
const minRadius=2.24

function profile(relief,f){
  const ocean=f.tags.water==='sea'||f.coastalLake||f.surface==='sea'||f.surface==='basin'&&!f.centre
  let level=0,reach=39
  const length=Math.max(f.box[2]-f.box[0],f.box[3]-f.box[1])
  if(!ocean){
    const centre=f.centre||centroid(f.p)
    const channel=f.centre&&relief.w?.watercourseAt?.(...centre)
    if(channel?.id===f.id&&Number.isFinite(channel.elevation)){
      level=channel.elevation
      reach=85
    }else{
      // Fit an outlet on the low side of the unmodified rim. A minimum can
      // belong to one spur of the ring, so use the lower fifth instead.
      const rim=[]
      const n=Math.min(f.p.length,24)
      for(let k=0;k<n;k++)rim.push(relief.height(...f.p[Math.floor(k*f.p.length/n)]))
      rim.sort((a,b)=>a-b)
      const range=rim.at(-1)-rim[0]
      const lower=rim[Math.floor(n*.2)]
      level=Math.max(0,lower-.34)
      reach=clamp(10+length*.114+range*.87,15,bankReach)
    }
  }
  const edges=[]
  for(const ring of [f.p,...(f.holes||[])]){
    let a=ring.at(-1)
    for(const b of ring){
      const dx=b[0]-a[0],dz=b[1]-a[1]
      if(dx||dz)edges.push({x:a[0],z:a[1],end:b[1],dx,dz,k:1/(dx*dx+dz*dz)})
      a=b
    }
  }
  return {id:f.id,box:f.box,area:pad(f.box,reach+bankWidth),level,edges,reach,holes:f.holes||[],overflow:!!f.spill}
}

export function waterProfiles(relief,fs){
  const plans=[]
  for(const f of fs){
    // The brook is present even in tiles where only the outer pool bank
    // is visible. One profile grades both the rock step and the pool.
    if(f.cataract){
      const fall=f.cataract,reach=14,box=fallExtent(fall)
      const length=fall.steps.at(-1)[0]
      const x=fall.foot[0]-fall.lip[0],z=fall.foot[1]-fall.lip[1]
      // The six grid neighbours project onto the stream axis at
      // ±x, ±z and ±(x-z) times one grid interval.
      const span=SIZE/GRID*Math.max(Math.abs(x),Math.abs(z),Math.abs(x-z))/length
      plans.push({id:f.id,fall,span,box,area:pad(box,reach),reach,level:fall.tail})
      continue
    }
    if(f.hydro||f.waterscape||f.formation||f.kind!=='area'||!still(f.tags)||f.p.length<3||!f.box)continue
    const cache=relief.waterLevels??=new Map()
    let plan=cache.get(f.id)
    if(!plan){
      plan=profile(relief,f)
      if(cache.size>=100)cache.delete(cache.keys().next().value)
      cache.set(f.id,plan)
    }
    plans.push(plan)
  }
  return plans.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
}

// Reduce long coastlines before rasterising. Edges off to the right still
// count in even/odd crossings. Edges to the left cannot affect containment.
export function localProfiles(plans,box){
  const result=[]
  for(const plan of plans){
    if(!hits(box,plan.area))continue
    if(plan.fall||plan.edges.length<90){result.push(plan);continue}
    const [l,t,,b]=pad(box,plan.reach+bankWidth)
    const edges=plan.edges.filter(e=>Math.max(e.x,e.x+e.dx)>=l&&Math.max(e.z,e.end)>=t&&Math.min(e.z,e.end)<=b)
    result.push({...plan,edges})
  }
  return result
}
function shore(plan,x,z){
  let nearest=Infinity,inside=false
  for(const e of plan.edges){
    const u=x-e.x,v=z-e.z
    if((e.z>z)!==(e.end>z)&&u<v*e.dx/e.dz)inside=!inside
    const t=clamp((u*e.dx+v*e.dz)*e.k)
    const a=u-e.dx*t,b=v-e.dz*t,d=a*a+b*b
    if(d<nearest)nearest=d
  }
  return inside?0:Math.sqrt(nearest)
}

// A mapped channel runs across its lake centre so both charts can trace
// it. Its raised banks and gravel bed must stop at the shoreline.
export function onPool(plans,x,z){
  return plans.some(plan=>plan.overflow&&shore(plan,x,z)<=bankWidth)
}

function fallBed({fall,span},{along,level}){
  const steps=fall.steps
  // Every triangle touching the pool must be level, including those
  // reaching into the flared apron to either side of the outlet.
  if(along+span>=steps.at(-1)[0])return fall.tail
  let bed=level
  for(let i=1;i<steps.length-1;i++){
    const a=steps[i-1],b=steps[i],c=steps[i+1],d=along-b[0]
    if(Math.abs(d)>span)continue
    // A triangle bridging the end of a drop can bury the next ledge.
    // Limit both sides to one plane passing beneath the water at the bend.
    const before=(b[1]-a[1])/(b[0]-a[0]),after=(c[1]-b[1])/(c[0]-b[0])
    if(before<after)bed=Math.min(bed,b[1]+d*(before+after)/2)
  }
  return Math.max(fall.tail,bed-clamp(along)*.22)
}

export function waterHeight(plans,x,z,h,radius=bankWidth,graded=false){
  let best=0,target=h
  for(const plan of plans){
    const {box,level,reach}=plan
    const margin=radius+reach
    if(x<box[0]-margin||x>box[2]+margin||z<box[1]-margin||z>box[3]+margin)continue
    if(plan.fall){
      const s=fallSection(plan.fall,x,z)
      if(!s)continue
      // BuiltGround already grades direct samples. Sector and horizon
      // grids interpolate the raw spline and need the same atlas cut.
      const ground=graded?h:fallGrade(s,h)
      // Soften the bare ledge on each side, keeping a full diagonal
      // around the pool so no triangle breaks its surface.
      const dry=Math.min(s.bankDistance-1.6,s.poolDistance-bankWidth)
      const blend=smooth(clamp(dry/5))
      if(blend===1)return ground
      return mix(fallBed(plan,s),ground,blend)
    }
    const d=shore(plan,x,z)
    // A triangle can cross the shoreline with all three vertices on land.
    // Flatten a diagonal's width, not just vertices inside the polygon.
    const dry=d-Math.max(radius,minRadius)
    if(dry<=0)return level
    if(dry>=reach)continue
    const t=dry/reach
    const weight=1-smooth(t)
    if(weight<=best)continue
    // Keep a low rim above the water even where the original relief ran
    // downhill. The rest of the bank blends back into the natural slope.
    const rise=Math.min(2.18,dry*.115)
    const mound=rise+Math.min(9,dry*.073)*smooth(clamp((level-h)/24))
    const cut=Math.max(0,h-level-mound)
    const fill=Math.min(0,h-level-mound)
    const ramp=smooth(t)
    target=level+mound+cut*ramp+fill*ramp*ramp
    best=weight
  }
  return target
}
