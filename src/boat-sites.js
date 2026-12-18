import {boatSites} from '../Elsewhere/src/boat-sites.js'
import {boatOrder,boatTiers,boatIndex} from './boats/catalogue.js'
import {boatPlan} from './boats/plan.js'
import {boatClearance,boatLanding,boatWater} from './boat-water.js'
import {depthAt} from './swim.js'
import {SIZE,add,dist,heading,hits,lerp,normal,pad,sub,tile,tileAt,water} from './geo.js'

// Workers prepare compact chart entries. Sites belong to one sector even
// when its berth gate, landing step and boat all occupy different sectors.
const chart=new WeakMap()
function chartFor(tile){
  let rows=chart.get(tile)
  if(!rows){
    rows=boatSites(tile.world,pad(tile.box,6),tile.fs)
    // A wide hull can put the actual centre over a seam. Decide ownership
    // from that centre before either sector emits its rail or spawn data.
    for(const s of rows)if(s.gate){
      const model=boatIndex.get(berthOrder(s)?.key)
      if(model)s.p=add(s.edge,normal(s.u),s.side*(model.beam*.5+.41))
    }
    chart.set(tile,rows)
  }
  return rows
}

// The rail owner may be on the other side of the sector seam. Identify the
// opening by the source path, segment, measured station and side.
export function pierGate(tile,f,k,x,side){
  if(f.kind!=='line'||!tile.world||!tile.fs)return false
  return chartFor(tile).some(({gate:g})=>g&&g.id===f.id&&g.k===k&&g.x===x&&g.side===side)
}

function bankEdges(tile,out){
  const box=pad(tile.box,10)
  for(const f of tile.fs){
    if(f.kind!=='area'||!water(f.tags)||f.tags.water==='sea'||!hits(f.box,box))continue
    const list=out.boatBanks??=[]
    for(const ring of [f.p,...(f.holes||[])]){
      let a=ring.at(-1)
      for(const b of ring){
        if(Math.max(a[0],b[0])>=box[0]&&Math.min(a[0],b[0])<=box[2]&&
          Math.max(a[1],b[1])>=box[1]&&Math.min(a[1],b[1])<=box[3])list.push([f.id,a,b])
        a=b
      }
    }
  }
}

export function attachBoatSites(tile,out){
  if(!out.shore||out.isles)return
  bankEdges(tile,out)
  const owners=chartFor(tile).filter(s=>tile.owns(s.p))
  if(owners.length)out.boatSites=owners
}

// The class is drawn once by the atlas. If that class has no compatible
// design on this water, try a smaller class. A restricted bank cannot
// promote a common find to a higher class.
export function berthOrder(s){
  const limits=s.gate||s.offshore?{maxLength:12.5,maxBeam:4.2,maxDraft:s.depth-.19}:
    {maxLength:6,maxBeam:2.15,maxDraft:.42}
  for(let i=boatTiers.indexOf(s.tier);i>=0;i--){
    const order=boatOrder(s.seed,{tier:boatTiers[i],site:s.site,water:s.water,offshore:s.offshore,...limits})
    if(order)return order
  }
}

// Wait for the complete hull, a short departure, and the owner of nearby
// rail sections. Otherwise an empty neighbour can admit a blocked berth.
function available(space,p){
  for(let i=tile(p[0]-16);i<=tile(p[0]+16);i++)for(let j=tile(p[1]-16);j<=tile(p[1]+16);j++)
    if(!space.get([i*SIZE,j*SIZE]))return false
  return true
}

// At an inland mooring there must be a continuous walk, wade and swim
// from the actual dry bank to the ladder. Reject cliffs, obstructed shallows
// and disconnected coves. A drifting offshore find starts in open water.
export function boatSwimStart(space,s,plan){
  if(!s.offshore&&!s.swim)return null
  const {p,u}=s,v=normal(u),[x,h,z]=plan.ladder
  const to=add(add(p,u,-z),v,x)
  const swimmer=add(add(p,u,-z),v,-plan.beam*.5-.74)
  const q=boatWater(space,swimmer)
  if(!q||q.depth<.45||dist(swimmer,to)>2.12||!space.water(swimmer,q.level))return null
  const floor=q.level-depthAt(space,swimmer,q.level)*.89
  if(space.solid(swimmer,floor,.35,1.85)||
    space.cast(swimmer,Math.max(q.level+.29,floor+1.19),to,q.level+h+.38,.18)<.999)return null
  if(s.offshore)return {p:swimmer,y:floor,swimmer,yaw:heading(v)}
  const axis=add(s.edge,u,-z)
  for(const out of [.76,1.14,1.54]){
    const start=add(axis,v,-out)
    if(!space.get(start)||space.water(start,q.level)||space.room(start,q.level))continue
    const y=space.ground(start,q.level)
    if(Math.abs(y-q.level)>1.1||space.solid(start,y,.35,1.85))continue
    const count=Math.ceil(dist(start,swimmer)/.23)
    let old=y,wet=false,clear=true
    for(let j=1;j<=count;j++){
      const point=lerp(start,swimmer,j/count)
      if(!space.get(point)){clear=false;break}
      const depth=depthAt(space,point,q.level)
      const h=space.ground(point,q.level)-depth*.89
      if(wet&&!depth||Math.abs(h-old)>.38||space.solid(point,h,.36,1.85)){clear=false;break}
      old=h;wet=!!depth
    }
    if(clear&&wet)return {p:start,y,swimmer,yaw:heading(v)}
  }
  return null
}

function moor(space,s,d){
  if(!available(space,s.p))return
  const order=berthOrder(s)
  if(!order)return
  const plan=boatPlan(order),{id,site,water,u}=s,yaw=heading(u),v=normal(u)
  // The bank in a carved river can meander either way relative to the
  // surveyed centreline. Keep even the alternate stations within 1.7 m
  // of the chart point. Reservations are separated by at least 20 m.
  for(const gap of s.gate||s.offshore||s.swim?[0]:[1.1,1.35,.94,1.6,.72,.48,.24]){
    const p=gap?add(s.edge,v,s.side*(plan.beam*.5+gap)):s.p.slice()
    if(tileAt(p)!==d.key)continue
    const berth=boatClearance(space,p,yaw,plan)
    if(!berth.ok||berth.kind!==water)continue
    if([1,2,3.25].some(m=>!boatClearance(space,add(p,u,m),yaw,plan).ok))continue
    let boarding=null
    if(s.offshore||s.swim){
      if(!boatSwimStart(space,s,plan))continue
    }else{
      boarding=boatLanding(space,p,yaw,plan)
      if(!boarding||boarding.side!==-s.side)continue
    }
    return {id,p,y:berth.level,depth:berth.depth,yaw,u:u.slice(),order,site,water,boarding}
  }
}

// Integration retries nearby owners when a sector arrives. The caller
// reconciles stable IDs against moved, saved and already spawned craft.
export function boatSpawns(space,d){
  if(!d.boatSites)return []
  const result=[]
  for(const s of d.boatSites){
    const boat=moor(space,s,d)
    if(boat)result.push(boat)
  }
  return result
}
