import {householdBrief,recordDwelling} from '../Elsewhere/src/dwellings.js'
import {add,area,basis,dist,dot,hash,normal,roll,sub,unit} from './geo.js'
import {insideFloor,needsApproach} from './floor-space.js'
import {inBay} from './garage-space.js'
import {reserved} from './stair-frame.js'
import {usableIsland} from './fitted-seats.js'
import {pocketGuide} from './pocket-doors.js'

// Retain only the fields needed to reconstruct a tenant upstairs.
// A landing can face a different way from the original street door.
export function floorBrief(room,f){
  if(!room.level||!room.installation){
    const t=f.tags||{}
    const {building=room.business,'building:material':material,'elsewhere:fabric':fabric,'elsewhere:dwelling':wire}=t
    const tags={building,'building:material':material,'elsewhere:fabric':fabric,'elsewhere:dwelling':wire,
      'roof:shape':t['roof:shape'],'roof:material':t['roof:material']}
    if(!wire){
      // Hand-authored landmarks and outlying cottages have no block record.
      const s=hash(room.id,room.salt)
      tags.building=room.store?'commercial':'house'
      recordDwelling({heat:.5,wet:.5,year:1870+roll(s,1)*117,wealth:.47+.29*(room.tier||0),
        density:.36,lang:'en'},s,tags)
    }
    room.installation=tags
    room.street={p:room.door,u:room.u}
  }
  return householdBrief(room.installation,room.level||0)
}

// Separating axes in metres. The diagonal faces of bays, angled stairs and
// freestanding tables need the two axes of *each* rectangle.
export function overlap(a,b,margin=0){
  const x=a.p[0]-b.p[0],z=a.p[1]-b.p[1]
  const [ax,az]=a.u,[bx,bz]=b.u
  const c=Math.abs(ax*bx+az*bz),s=Math.abs(ax*bz-az*bx)
  return Math.abs(x*ax+z*az)<(a.w+b.w*c+b.d*s)*.5+margin&&
    Math.abs(z*ax-x*az)<(a.d+b.d*c+b.w*s)*.5+margin&&
    Math.abs(x*bx+z*bz)<(b.w+a.w*c+a.d*s)*.5+margin&&
    Math.abs(z*bx-x*bz)<(b.d+a.d*c+a.w*s)*.5+margin
}

export const item=(type,p,u,w,d,h,details)=>({type,p,u,w,d,h,...details})

// Map the parked stile to the same crossing line used by an actor. A
// neighbouring bathroom wall can be close enough to touch the capsule
// even when a nearby raster cell is free. Reject the precise contact.
function clearLanding(p,f){
  const x=p[0]-f.p[0],y=p[1]-f.p[1],[a,b]=f.u
  const dx=Math.max(0,Math.abs(x*a+y*b)-f.w/2),dy=Math.max(0,Math.abs(y*a-x*b)-f.d/2)
  return dx*dx+dy*dy>.396**2
}

// Reserve a whole room during search, test just the solid edges and fixtures
// for walking. Only accepted objects are serialized. The grid is reused.
export function floorSpace(room,e,grid,entryWidth=room.store?1.92:1.58){
  const pieces=room.fittings,blocks=[],gates=[]
  const zones=room.zones=[],ceiling=room.stairs?.ceiling||2.92
  const {p:origin,u:front}=room.street,into=normal(front),local=basis(origin,front)
  const xs=room.p.map(p=>dot(sub(p,origin),front)),zs=room.p.map(p=>dot(sub(p,origin),into))
  const left=Math.min(...xs),right=Math.max(...xs),near=Math.min(...zs),far=Math.max(...zs)
  const width=right-left,depth=far-near
  const point=(x,z)=>local(left+x*width,near+z*depth)
  const ground=Math.abs(area(room.p))-(room.holes||[]).reduce((n,h)=>n+Math.abs(area(h)),0)
    -(room.garage?room.garage.width*room.garage.d:0)
  const available=ground-(room.stairs?(room.stairs.length+1.82)*room.stairs.half*2:0)
  const entrance=room.level?e.p:add(e.p,e.out,-.87)
  const clear=[{p:entrance,u:e.u,w:entryWidth,d:1.96}]
  // Each half of a split house is a separate room. Preserve the continuous
  // route between the two outside doors and the short internal flight.
  if(room.propertyId)clear.push({p:add(e.p,e.out,-depth*.5),u:e.u,w:1.43,d:depth+.11})
  if(room.garage){
    const g=room.garage
    clear.push({p:add(add(g.door,g.out,-1.52),g.u,-Math.sign(g.offset)*(g.width*.5+.41)),u:g.u,w:1.34,d:1.82})
  }
  const walls=room.walls.map(({a,inward,len,holes,u},wall)=>{
    // Always put the room at positive local z, even on reversed rings.
    const axis=[inward[1],-inward[0]],flip=dot(u,axis)<0
    return {a:flip?add(a,u,len):a,u:axis,len,wall,
      cuts:flip?holes.map(c=>({...c,x:len-c.x})):holes}
  })
  // A guardrail around a void cannot support a wall cabinet or a bathroom.
  for(const ring of room.gallery?.deck?room.holes.slice(0,-1):room.holes||[]){
    const sign=area(ring)>0?-1:1
    for(const [i,a] of ring.entries()){
      const b=ring[(i+1)%ring.length],u=unit(sub(b,a)).map(x=>x*sign)
      walls.push({a:sign>0?a:b,u,len:dist(a,b),court:true,cuts:[]})
    }
  }
  const safe=({p,u,w,d})=>!reserved(room.stairs,p,u,w,d)&&!inBay(room.garage,p,u,w,d)
    &&insideFloor(room,p,u,w+.024,d+.024)
  const free=(f,gap=.066)=>!blocks.some(b=>overlap(f,b,gap))&&!clear.some(b=>overlap(f,b,.035))
  const fits=(f,gap)=>free(f,gap)&&safe(f)
  const pockets=[]
  function usable(f){
    if(f.stools)return usableIsland(f,grid)
    if(!needsApproach(f))return true
    if(!grid.approach(f))return false
    if(f.hob!=null)return grid.approach(f,f.sink)&&grid.approach(f,f.hob)
    // The washstand pickup and the two banks of drawers are off-centre.
    // Keep the routes to them even after adding a desk or plant.
    if(f.basin&&f.group==='bathroom')return grid.approach(f,f.w*.25)
    if(f.drawers)return grid.approach(f,-f.w*.25)&&grid.approach(f,f.w*.25)
    return true
  }
  const walk=()=>grid.walk(pieces,pockets)&&pieces.every(usable)&&gates.every(f=>grid.approach(f))
  const thresholds=()=>pockets.every(door=>{
    const mid=add(door.p,door.u,(door.w-door.travel)/2)
    return [-1,1].every(side=>{
      const entrance=add(mid,normal(door.u),.68*side)
      return grid.approach({...door,entrance})&&pieces.every(f=>clearLanding(entrance,f))
    })
  })
  function commit(foot,parts=[foot],zone,passage){
    // A reachable prompt is not sufficient for sitting. seating.sit()
    // moves the capsule onto a precise spot before animating the pelvis.
    // Reserve it for the whole transaction, including private suites.
    const landings=[]
    if(room.workplace)for(const f of parts){
      // Leave a full capsule at the foot of a hotel bed, including the
      // thickness of the wardrobe collider across the aisle.
      const guestBed=f.type==='bed'&&room.workplace.kind==='hotel'
      if(!f.seat&&!guestBed)continue
      const p=add(f.p,normal(f.u),f.d/2+(guestBed?.6:.438))
      const pad={p,u:f.u,w:.808,d:.808}
      if(!safe(pad)||blocks.some(b=>overlap(b,pad))||parts.some(b=>b!==f&&overlap(b,pad)))return null
      landings.push(pad)
    }
    const n=pieces.length,prior=pockets.length
    for(const f of parts){
      pieces.push(f)
      if(f.frame){
        const door=pocketGuide(room.brief,f)
        if(door)pockets.push(door)
      }
    }
    if(passage)gates.push(passage)
    if(!walk()||foot.type==='flat'&&!thresholds()){
      pieces.length=n
      pockets.length=prior
      if(passage)gates.pop()
      return null
    }
    if(zone)zones.push(zone)
    if(passage)clear.push(passage)
    for(const pad of landings)clear.push(pad)
    blocks.push(foot)
    return parts[0]
  }
  function accept(f,zone,gap){
    return fits(f,gap)?commit(f,[f],zone):null
  }
  return {room,e,grid,pieces,blocks,zones,ceiling,walls,front,into,origin,point,available,ground,
    width,depth,entrance,safe,free,fits,commit,accept,walk,thresholds,reserve:f=>clear.push(f)}
}
