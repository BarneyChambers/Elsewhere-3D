import {bankDepth,boatWaterKind} from '../Elsewhere/src/boat-water.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {GRID,HALF,SIZE,add,bounds,clamp,contains,dist2,facing,hits,inShape,intersection,
  lerp,mix,pad,right,segDist2,surface,tile,width} from './geo.js'
import {supportPoint} from './levels.js'
import {riverDepth} from './riverbed.js'
import {marineBed} from './seafloor.js'
import {bankDepthAt,surveyBand,surveyedColumn} from './waterscapes.js'

const pitch=SIZE/GRID
const sea=f=>f.tags.water==='sea'||f.tags.water==='ocean'
const ground=(d,p)=>surface(d.heights,d.origin,...p)

// Legacy canals and lake polygons have water levels but no sampled floor.
// A clipped edge along the sector border is not a bank. Use the original
// shoreline in the narrow halo around the sector whenever available.
function areaDepth(d,f,p){
  let near=100
  if(d.boatBanks){
    for(const [id,a,b] of d.boatBanks)if(id===f.id)near=Math.min(near,segDist2(p,a,b))
  }else{
    for(const ring of [f.p,...(f.holes||[])]){
      let a=ring.at(-1)
      for(const b of ring){
        near=Math.min(near,segDist2(p,a,b))
        a=b
      }
    }
  }
  return bankDepth(Math.sqrt(near))
}

function channelWidth(f,p){
  let gap=0
  for(let i=1;i<f.p.length;i++){
    const a=f.p[i-1],b=f.p[i]
    let span=width(f.tags)
    if(f.widths){
      const dx=b[0]-a[0],dz=b[1]-a[1]
      const t=clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1))
      span=mix(f.widths[i-1],f.widths[i],t)
    }
    gap=Math.max(gap,span*.5-Math.sqrt(segDist2(p,a,b)))
  }
  return gap
}

// Query the column under a bridge independently of Space.water, whose
// pedestrian contract treats the deck as dry. Signed river banks and
// marine bed vertices use the same triangles as locomotion and diving.
export function boatWater(space,p){
  const d=space.get(p)
  if(!d?.shore)return null
  const band=surveyBand(d,p)
  if(band&&(band===1||band>d.wetLimit))return null
  if(band===2){
    const survey=surveyedColumn(d,p)
    if(survey)return {...survey,level:survey.kind==='sea'?0:ground(d,p)}
  }
  if(band>2)return {kind:band>=110?'river':'sea',level:ground(d,p),depth:bankDepthAt(band,space.waterClock),estimated:true}
  const column=riverDepth(d,p)
  if(!band&&column){
    if(column<0)return null
    const kind=d.riverFlow?'river':'lake'
    return {kind,level:ground(d,p)+column,depth:column}
  }
  const area=d.rivers.find(f=>inShape(p,f))
  if(area&&sea(area)&&d.seafloor){
    const bed=marineBed(d,p)
    return bed<0?{kind:'sea',level:0,depth:-bed}:null
  }
  if(area){
    const kind=boatWaterKind(area.tags.water||area.tags.waterway||'lake')
    return {kind,level:ground(d,p),depth:areaDepth(d,area,p),estimated:true}
  }
  let distance=0
  for(const f of d.channels)distance=Math.max(distance,channelWidth(f,p))
  if(distance>0)return {kind:'river',level:ground(d,p),depth:bankDepth(distance),estimated:true}
  return null
}

export function boatFootprint(p,yaw,plan){
  const [x,z]=right(yaw)
  return plan.footprint.map(([a,b])=>[p[0]+x*a-z*b,p[1]+z*a+x*b])
}

// A full chart cell with a deep bed and no structures needs only a centre
// sounding. A hole, shoreline, marginal depth, crossing or terrain cut
// always takes the full footprint path. The cache follows sector lifetime.
const openWater=new WeakMap()
function openSea(d){
  if(openWater.has(d))return openWater.get(d)
  let deep=false
  if(d.waterColumns?.length===1&&!d.quays?.length&&!d.crossings?.length&&!d.surfaces?.length&&
    !d.waterAccess.length&&d.waterColumns[0]>>>14===1&&(d.waterColumns[0]&16383)>160)deep=true
  if(d.seafloor&&!d.riverDepth&&!d.bands&&!d.quays?.length&&!d.crossings?.length&&
    !d.waterAccess.length&&!d.surfaces?.length&&!d.channels.length&&!d.falls.length&&d.rivers.length===1){
    const f=d.rivers[0]
    if(f&&sea(f)&&f.p.length===4&&!f.holes?.length&&
      f.p.every(([x,z])=>Math.abs(x-d.origin[0])===HALF&&Math.abs(z-d.origin[1])===HALF)&&
      inShape(d.origin,f)&&d.seafloor.every(h=>h< -4))deep=true
  }
  openWater.set(d,deep)
  return deep
}

function blocked(ring,a,b,r){
  if(contains(a,ring)||contains(b,ring))return true
  let v=ring.at(-1)
  for(const u of ring){
    if(segDist2(u,a,b)<=r*r||segDist2(a,u,v)<=r*r||segDist2(b,u,v)<=r*r||intersection(u,v,a,b))return true
    v=u
  }
  return false
}

function slabAt(d,p,level,roof){
  for(const list of [d.quays,d.crossings,d.surfaces]){
    if(!list)continue
    for(const s of list){
      const y=supportPoint(s,p)
      if(y==null)continue
      if(!s.overWater&&!s.stacked)return 'obstacle'
      if(y>=level-.2&&y-(s.slab??.48)<roof)return 'bridge'
    }
  }
  for(const f of d.waterAccess){
    if(f.tags.bridge&&(f.polder?.kind==='bridge'||
      d.crossings?.some(s=>s.id===f.id||f.id.startsWith(s.id+'/pavement'))))continue
    for(let i=1;i<f.p.length;i++){
      if(segDist2(p,f.p[i-1],f.p[i])>(width(f.tags)*.5)**2)continue
      if(f.tags.man_made==='pier')return 'obstacle'
      if(!f.structure||structureAt(f.structure,p)-.48<roof)return 'bridge'
    }
  }
}

// On the terrain mesh, each triangle's height and depth are affine.
// Along a convex hull the extrema are at a hull corner, a grid crossing
// (including the diagonals) or a grid vertex entirely inside the hull.
function soundHull(ring,box,check){
  let a=ring.at(-1)
  for(const b of ring){
    if(check(b))return
    for(let i=0;i<3;i++){
      const u=i===2?a[0]+a[1]:a[i],v=i===2?b[0]+b[1]:b[i]
      for(let k=Math.floor(Math.min(u,v)/pitch)+1;k*pitch<Math.max(u,v);k++)
        if(check(lerp(a,b,(k*pitch-u)/(v-u))))return
    }
    a=b
  }
  for(let x=Math.ceil(box[0]/pitch)*pitch;x<=box[2];x+=pitch)
    for(let z=Math.ceil(box[1]/pitch)*pitch;z<=box[3];z+=pitch){
      const q=[x,z]
      if(contains(q,ring)&&check(q))return
    }
}

// Survey ink is defined per square metre. A corner of a drying cell can
// intersect the hull without containing any of the two-metre bed probes.
// Project the unit square against every hull edge to include those slivers.
function touchesCell(p,ring,x,z){
  let a=ring.at(-1)
  for(const b of ring){
    const u=b[0]-a[0],v=b[1]-a[1]
    const side=u*(p[1]-a[1])-v*(p[0]-a[0])
    const gap=u*(z-a[1])-v*(x-a[0])
    if(Math.sign(side)*gap<-.5*(Math.abs(u)+Math.abs(v)))return false
    a=b
  }
  return true
}

function soundBands(space,p,ring,box,draft,level,depth){
  for(let x=Math.floor(box[0])+.5;x<box[2]+.5;x++)
    for(let z=Math.floor(box[1])+.5;z<box[3]+.5;z++){
      const q=[x,z],d=space.get(q)
      if(!surveyBand(d,q)||!touchesCell(p,ring,x,z))continue
      const water=boatWater(space,q)
      if(!water)return 'dry'
      if(water.depth<draft+.085)return 'shallow'
      if(Math.abs(water.level-level)>.48)return 'drop'
      depth=Math.min(depth,water.depth)
    }
  return depth
}

function obstacles(space,p,ring,box,sectors,level,draft,roof,moored){
  const low=level-draft-.08
  const radius=Math.max(p[0]-box[0],p[1]-box[1],box[2]-p[0],box[3]-p[1])+.1
  if(space.insideObstacle(p,low,roof-low)||space.each(p,radius,s=>
    !(moored&&s.hull&&s.entity===moored)&&s.y<roof&&s.y+s.h>low&&blocked(ring,s.a,s.b,s.r+.085),pad(box,.09)))return true
  for(const d of sectors){
    for(const s of d.quays||[]){
      if(s.r||!hits(box,s.box)||s.overWater)continue
      let a=s.p.at(-1)
      for(const b of s.p){
        if(blocked(ring,a,b,.08))return true
        a=b
      }
    }
    for(const f of d.features){
      if(f.kind!=='line'||!['pier','breakwater'].includes(f.tags.man_made))continue
      for(let i=1;i<f.p.length;i++)if(blocked(ring,f.p[i-1],f.p[i],width(f.tags)*.5+.08))return true
    }
  }
  return false
}

const fail=(reason,missing)=>missing?{ok:false,reason,missing}:{ok:false,reason}

// Called at each physics substep. Report streaming gaps before grounding,
// even if an earlier sounding hit dry ground. A bridge is distinct from
// an immersed pile, a static quay and a step in the water surface.
// A dockside inspection sees the parked collider of its own hull.
// Live helm movement never supplies this exemption.
export function boatClearance(space,p,yaw,plan,moored=null){
  const ring=boatFootprint(p,yaw,plan),box=bounds(ring)
  const sectors=[]
  for(let x=tile(box[0]);x<=tile(box[2]);x++)for(let z=tile(box[1]);z<=tile(box[3]);z++){
    const q=[x*SIZE,z*SIZE],d=space.get(q)
    if(!d)return fail('unloaded',q)
    sectors.push(d)
  }
  const water=boatWater(space,p)
  if(!water)return fail('dry')
  const {level,kind}=water
  const roof=level+Math.max(plan.height,(plan.helm?.eye[1]??0)+.18)+.13
  const draft=plan.draft
  let {depth}=water,reason
  if(!sectors.every(openSea)||draft>3.9){
    const check=q=>{
      const d=space.get(q),s=boatWater(space,q)
      if(!s)return reason='dry'
      if(Math.abs(s.level-level)>.48)return reason='drop'
      if(s.depth<draft+.085)return reason='shallow'
      if(space.rockSectors.size&&space.solid(q,level-draft,.08,roof-level+draft,moored))return reason='obstacle'
      depth=Math.min(depth,s.depth)
      return reason=slabAt(d,q,level,roof)
    }
    if(!check(p))soundHull(ring,box,check)
    if(reason)return fail(reason)
    if(sectors.some(d=>d.bands)){
      const sounding=soundBands(space,p,ring,box,draft,level,depth)
      if(typeof sounding==='string')return fail(sounding)
      depth=sounding
    }
  }
  if(obstacles(space,p,ring,box,sectors,level,draft,roof,moored))return fail('obstacle')
  return {ok:true,reason:null,kind,level,depth,...(water.estimated?{estimated:true}:{})}
}

const stance=[[.34,0],[-.34,0],[0,.34],[0,-.34]]
function ashore(space,q,ref){
  if(!space.get(q)||space.water(q,ref)||space.room(q,ref))return
  const y=space.ground(q,ref)
  if(Math.abs(y-ref)>1.25||space.solid(q,y,.35,1.85))return
  for(const offset of stance){
    const edge=add(q,offset)
    if(!space.get(edge)||space.water(edge,y)||Math.abs(space.ground(edge,y)-y)>.24)return
  }
  return y
}

// Re-evaluate both gangways against the current terrain and obstacles.
// Never reuse a stored spawn landing after the boat has moved. Cast at
// leg and chest height so a rail or hedge cannot be stepped through.
export function boatLanding(space,p,yaw,plan,moored=null){
  const water=boatWater(space,p)
  if(!water)return null
  const u=facing(yaw),v=right(yaw)
  for(const [x,h,z] of plan.boarding){
    const side=Math.sign(x),base=add(p,u,-z),foot=add(base,v,x),ref=water.level+h
    for(const along of [0,-.47,.47,-.95,.95]){
      const station=add(base,u,along)
      for(const out of [.5,.72,.94,1.16,1.38,1.62,1.82,1.98]){
        const q=add(station,v,side*(plan.beam*.5+out))
        if(dist2(foot,q)>2.2**2)continue
        const y=ashore(space,q,ref)
        if(y==null)continue
        if(space.cast(foot,ref+.38,q,y+.38,.215,moored)<.999||
          space.cast(foot,ref+1.27,q,y+1.27,.27,moored)<.999)continue
        return {p:q,y,side}
      }
    }
  }
  return null
}
