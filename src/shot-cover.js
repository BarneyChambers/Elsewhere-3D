import {dist,dist2,facing,heading,lerp,middle,mix,rect,sub,turn} from './geo.js'
import {doorPhase} from './interaction.js'

// Space replaces the four corner arrays on every reposition, including
// changes to a bicycle's lean and a rolling car's width. Keep those values
// independently of the mutable wall records and reuse stationary boxes.
const boxes=new WeakMap(),shells=new WeakMap()
function box(first,opposite,moving){
  let saved=boxes.get(first.a)
  if(!saved){
    const {entity:id,y,h,r}=first
    saved={id,y,h,r,moving,corners:[first.a,first.b,opposite.a,opposite.b]}
    boxes.set(first.a,saved)
  }
  return saved
}

// Generated wrecks start in the fixed grid. Detaching one replaces the
// wreck list and removes its old faces from every observer's grid.
function parked(d){
  let saved=shells.get(d.wrecks)
  if(!saved){
    saved=[]
    const ids=new Set(d.wrecks.map(v=>v.id))
    for(let i=0;i<d.solids.length;i++){
      const s=d.solids[i]
      if(ids.has(s.entity)&&d.solids[i+2]?.entity===s.entity){
        ids.delete(s.entity)
        saved.push(box(s,d.solids[i+2],true))
      }
    }
    shells.set(d.wrecks,saved)
  }
  return saved
}

function openings(g,batch){
  const space=g.space
  // All seats bound to a room share these collections. The grid lives
  // for one synchronous send pass, including when game time is paused.
  const cache=batch&&(batch.openings??=new WeakMap())
  let sample=cache?.get(space.open)
  if(!sample){
    const timers=Object.create(null)
    for(const [id,timer] of Object.entries(g.doorTimers))if(timer.until>g.time)timers[id]={...timer}
    sample={open:new Set(space.open),blocked:new Set(space.blocked),doorTimers:timers,
      patches:new Set(space.patches.keys()),broken:new Set(Object.keys(g.brokenPanes))}
    cache?.set(space.open,sample)
  }
  return sample
}

export function captureCover(g,batch){
  const {space}=g,shapes=[],wrecks=[]
  for(let i=0;i<space.dynamic.length;i+=4){
    const s=space.dynamic[i]
    shapes.push(box(s,space.dynamic[i+2],!!s.coach||space.decks.has(s.entity)||space.hulls?.has(s.entity)))
  }
  for(const d of space.sectors.values())if(d.wrecks.length)wrecks.push(parked(d))
  return {shapes,wrecks,openings:openings(g,batch)}
}

// Interpolate the frame of the rectangle. Blending the corners directly
// would collapse a turning vehicle. A relocation is a discrete change.
function between(a,b,t,dt){
  const [p,q,r]=a.corners,[u,v,w]=b.corners
  const from=middle(p,r),to=middle(u,w)
  if(dist2(from,to)>(.5+100*dt)**2)return a
  const yaw=heading(sub(q,p)),angle=yaw+turn(yaw,heading(sub(v,u)))*t
  const corners=rect(lerp(from,to,t),facing(angle),mix(dist(p,q),dist(u,v),t),mix(dist(q,r),dist(v,w),t))
  return {corners,y:mix(a.y,b.y,t),h:mix(a.h,b.h,t),r:a.r}
}

// Only a hitscan needs the expanded geometry. Construction and latch
// changes take effect on their sampled frame. A panel already in motion
// continues to use the same eased travel as ordinary collision.
export function sampledCover(space,a,b,t){
  const next=new Map(),dynamic=[]
  if(t)for(const shape of b.cover.shapes)if(shape.moving)next.set(shape.id,shape)
  const add=shape=>{
    const to=shape.moving&&next.get(shape.id)
    const {corners,y,h,r}=to&&to!==shape?between(shape,to,t,b.time-a.time):shape
    for(let i=0;i<4;i++){
      const p=corners[i],q=corners[(i+1)%4]
      dynamic.push({entity:shape.id,a:p,b:q,y,h,r,x0:Math.min(p[0],q[0])-r,x1:Math.max(p[0],q[0])+r,
        z0:Math.min(p[1],q[1])-r,z1:Math.max(p[1],q[1])+r})
    }
  }
  for(const shape of a.cover.shapes)add(shape)
  for(const list of a.cover.wrecks)for(const shape of list){
    const current=space.decks.get(shape.id)
    if(!current||current.start!==undefined)add(shape)
  }
  const state={time:mix(a.time,b.time,t),...a.cover.openings}
  return {...state,dynamic,panelPhase:(id,open)=>doorPhase(state,id,open)}
}
