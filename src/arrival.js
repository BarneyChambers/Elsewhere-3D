import {add,dist2,facing} from './geo.js'
import {withinReach} from './vicinity.js'
import {walkingRoute,walkStep} from './walking-route.js'
import {relayShipment} from './mission-rules.js'

// A hangar has floor space but no roof opening for a radio mast.
// Keep the gantries and both vehicle lanes clear on a fallback too.
export function clearOfStation(space,p){
  const d=space.get(p)
  if(!d?.garrison)return true
  const x=Math.abs(p[0]-d.origin[0]),z=Math.abs(p[1]-d.origin[1])
  return Math.max(x,z)>55&&Math.min(x,z)>6
}

// The approach check and in-game loot prompt need the same physical
// container, including its height above the street.
export function relayCache(space,{mission:m,drops}){
  return drops.find(f=>f.id===m.cache)||space.nearby(m.cachePos,'containers',.4).find(f=>f.id===m.cache)
}

// Check a new start or an explicit proposal to retune. The latter has
// no dynamic mast in the space index yet. Keep the walk to the cache
// clear of its footprint, including the survivor's own radius.
export function connectRelay(g,plan=g,origin=g){
  const m=plan.mission,s=g.space
  if(!m||g.swimming||!s.get(origin.p)||s.water(origin.p,origin.y)||s.solid(origin.p,origin.y,.33,1.74))return false
  let stance={p:origin.p,y:origin.y}
  if(m.cachePos){
    const f=relayCache(s,plan)
    const clear=plan===g?walkStep:(space,from,p,y)=>{
      if(dist2(p,m.tower)>1.84**2)return walkStep(space,from,p,y)
    }
    const access=f&&walkingRoute(s,stance.p,stance.y,m.cachePos,(p,y)=>withinReach({space:s,p,y},f),1300,clear)
    if(access?.p)stance=access
    else{
      // A point can be in a clear courtyard whose only gate is shut.
      // Move the reserved parts, never an existing container or its stock.
      if(Object.hasOwn(g.cache,m.cache)||Object.hasOwn(g.cache,'signal/box'))return false
      let drop
      for(let i=0;i<16;i++){
        const p=add(stance.p,facing(g.camYaw+i*Math.PI/8),2)
        if(!s.get(p)||s.water(p)||s.room(p))continue
        const h=s.ground(p,stance.y)
        const candidate={id:'signal/box',kind:'crate',name:'Relay supplies',p,y:h+.4}
        if(s.solid(p,h,.45,.8)||!withinReach({space:s,...stance},candidate))continue
        drop=candidate;break
      }
      if(!drop)return false
      if(m.cache==='signal/box')plan.drops=plan.drops.filter(f=>f.id!==m.cache)
      plan.drops.push(drop)
      m.cache=drop.id;m.cachePos=drop.p;m.cacheName=drop.name
      m.shipment=relayShipment(drop)
    }
  }
  function path(target,h,limit){
    return walkingRoute(s,stance.p,stance.y,target,(p,y)=>dist2(p,target)<3.38**2&&
      dist2(p,target)>1.72**2&&Math.abs(y-h)<1.22&&!s.room(p,y)&&
      s.cast(p,y+1.2,target,h+1.41,.03,'relay')>.99,limit)
  }
  if(path(m.tower,m.y,2400).p)return true
  // Limit total work, even for fully enclosed starts. A verified shorter
  // approach is preferable to a dry but isolated point across the block.
  let budget=5500
  for(let i=0;i<36&&budget>0;i++){
    const q=add(origin.p,facing(g.camYaw+2.399963*i),[92,77,60,45][i%4])
    const p=s.safeSpot(q,2.31,true,11)
    if(!p||!clearOfStation(s,p)||s.road(p)?.d<=5.4||m.cachePos&&dist2(m.cachePos,p)<10**2||
      stance.points?.some(q=>dist2(p,q)<3.5**2))continue
    const y=s.height(p)
    if([[1,0],[-1,0],[0,1],[0,-1]].some(axis=>{
      const side=add(p,axis,1.26)
      return !s.get(side)||s.water(side)||Math.abs(s.height(side)-y)>.42
    }))continue
    const result=path(p,y,Math.min(budget,1100))
    budget-=result.visits
    if(!result.p)continue
    m.tower=p;m.y=y
    if(plan===g)g.reindex()
    return true
  }
  return false
}

export function landingIssue(g,start){
  const s=g.space
  if(!s.get(g.p)||!Number.isFinite(g.y)||s.solid(g.p,g.y,.33,1.74))return 'There is no clear standing space at the requested position.'
  if(g.swimming||s.water(g.p,g.y))return 'This location starts in water. You can swim here or begin on a dry street in the same world.'
  if(g.mode==='survival'&&(!g.mission||g.relayConnected===false))
    return 'A walking route to the relay could not be confirmed. Try another street or use the journal to tune a local relay.'
  const moved=Math.sqrt(dist2(g.p,start.p))
  return moved>2?'The nearest clear ground is '+moved.toFixed(1)+' m from the requested point.':''
}
