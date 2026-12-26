import {SIZE,add,dist2,facing,right} from './geo.js'
import {coachPlan} from './coach/plan.js'
import {militaryRoof} from './military-roofs.js'
import {coveredWalk,printHeight} from './weather-walks.js'

// Use the actual commissioned body. A sidecar, a soft-top drawn down or
// the cut-out in a targa roof cannot keep the rider's clothes dry.
export function cabinPlan(v){
  if(!v)return
  const plan=coachPlan(v)
  if(!plan.cycle&&!plan.open&&plan.key!=='targa')return plan
}
export function closedRide(g){
  const id=g.driving||g.passenger
  if(!id)return false
  const v=g.vehicles?.[id]
  return !v||!!cabinPlan(v)
}

// Match the measured hem (which can be off-centre) and keep high arcades
// dry all the way down to their sloping apron. Ignore any lower passage.
export function underAwning(door,p,y){
  const {awning:a,out}=door
  if(y>a.y+.13||y<Math.min(a.left,a.right)-.58)return false
  const x=a.p[0]-p[0],z=a.p[1]-p[1],depth=x*out[0]+z*out[1]
  return depth>=0&&depth<=a.depth&&Math.abs(x*out[1]-z*out[0])<=a.span*.5
}

// Ownership can be a sector across the road. As in Space.room, gather
// candidates only on entering a cell or when its sector objects change.
// Keep a few recently occupied cells for alternating feet and co-op.
// A stamp lets the cache detect replacement without retaining the tile's
// mesh and terrain arrays after streaming it out.
const neighbourhoods=new WeakMap(),revisions=new WeakMap(),cell=16,reach=18
function revision(d){
  if(!d||typeof d!=='object')return
  let stamp=revisions.get(d)
  if(!stamp)revisions.set(d,stamp={})
  return stamp
}
export function nearbyCover(space,p){
  if(!space?.get||!p)return
  let cache=neighbourhoods.get(space)
  if(!cache){
    cache={slots:[],probe:[0,0],next:0}
    neighbourhoods.set(space,cache)
  }
  const {slots,probe}=cache
  const x=Math.floor(p[0]/cell)*cell,z=Math.floor(p[1]/cell)*cell
  let row=cache.last
  if(row?.x!==x||row.z!==z){
    row=undefined
    for(const s of slots)if(s.x===x&&s.z===z){row=s;break}
    if(!row)row=slots[cache.next++%8]??={stamps:[],doors:[],rooms:[]}
    cache.last=row
  }
  const {stamps,doors,rooms}=row
  let changed=x!==row.x||z!==row.z,k=0
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    probe[0]=p[0]+SIZE*i;probe[1]=p[1]+SIZE*j
    const stamp=revision(space.get(probe))
    if(stamp!==stamps[k]){stamps[k]=stamp;changed=true}
    k++
  }
  if(!changed)return row
  row.x=x;row.z=z
  doors.length=rooms.length=0
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    probe[0]=p[0]+SIZE*i;probe[1]=p[1]+SIZE*j
    const d=space.get(probe)
    if(!d)continue
    if(d.doors)for(const f of d.doors)if(f.awning){
      const a=f.awning,r=reach+a.span*.5+a.depth
      if(a.p[0]>=x-r&&a.p[0]<=x+cell+r&&a.p[1]>=z-r&&a.p[1]<=z+cell+r)doors.push(f)
    }
    if(d.rooms)for(const f of d.rooms){
      const b=f.box
      if(b&&b[0]<=x+cell+6&&b[1]<=z+cell+6&&b[2]>=x-6&&b[3]>=z-6)rooms.push(f)
    }
  }
  return row
}

// Open shelter stops precipitation. It grants neither room heat nor the
// wind protection of a sealed vehicle. Never follow a trailing camera.
export function streetCover(g,p=g.p,y=g.y,sector=p&&g.space?.get?.(p)){
  if(!p||g.flight||g.pilot||g.helm||g.trainTrip||g.swimming)return
  if(sector?.garrison){
    const roof=militaryRoof(p===g.p&&y===g.y?g:{p,y},sector)
    if(roof)return roof
  }
  if(sector?.isles){
    const roof=coveredWalk(sector,p,y)
    if(roof)return roof
  }
  if(sector?.pass||sector?.underground?.length){
    const floor=g.space.publicFloor?.(p,y)
    if(floor?.kind==='tunnel'||floor?.kind==='metro')return floor
  }
  const row=nearbyCover(g.space,p)
  if(row)for(const f of row.doors)if(underAwning(f,p,y))return f
}

// Keep the same stereo weather channels as outdoors. The open sides of
// a canopy admit more rain noise than a closed cabin.
export function rainGain(g,indoorGain){
  if(g.room)return indoorGain
  if(closedRide(g))return .38
  return streetCover(g)?.62:1
}

// Borrow the last wet contact, never a stored equipment value. Short
// gaps span a threshold. A skip, teleport, pause reversal or a fifth dry
// contact breaks the trail. Use the actual floor, including raised shops.
export function dampPrint(g,p,side){
  const last=g.tracks.at(-1)
  if(!last||last.type!=='snow'&&last.type!=='splash'&&last.type!=='damp')return
  const trail=(last.trail||0)+1
  if(trail>4||g.time<last.t||g.time-last.t>2.1||g.clock<last.clock||g.clock-last.clock>5)return
  const d=dist2(last.p,p)
  if(d>2.45**2||d<.04**2)return
  const angle=g.yaw+side*.075
  const y=printHeight(g,p,!!g.room)
  if(Math.abs(y-g.y)>.46||Math.abs(y-last.y)>.47)return
  const sx=printHeight(g,add(p,right(angle),.079),!!g.room)-y,sz=printHeight(g,add(p,facing(angle),.182),!!g.room)-y
  if(Math.abs(sx)>.065||Math.abs(sz)>.106)return
  return {type:'damp',trail,p,side,y,angle,sx,sz,t:g.time,clock:g.clock}
}
