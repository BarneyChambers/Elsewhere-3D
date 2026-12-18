import {add,dist2,facing} from './geo.js'
import {withinReach} from './vicinity.js'
import {walkingRoute} from './walking-route.js'

// Only a new survival mission is eligible. A saved or retuned objective
// represents player progress, even if today's route to it is obstructed.
export function connectRelay(g){
  const m=g.mission,s=g.space
  if(!m||g.swimming||!s.get(g.p)||s.solid(g.p,g.y,.33,1.74))return false
  let stance={p:g.p,y:g.y}
  if(m.cachePos){
    const f=g.drops.find(f=>f.id===m.cache)||s.nearby(m.cachePos,'containers',.4).find(f=>f.id===m.cache)
    const access=f&&walkingRoute(s,g.p,g.y,m.cachePos,(p,y)=>withinReach({space:s,p,y},f),1300)
    if(access?.p)stance=access
    else{
      // A point can be in a clear courtyard whose only gate is shut.
      // Move the reserved parts, never an existing container or its stock.
      if(Object.hasOwn(g.cache,m.cache)||Object.hasOwn(g.cache,'signal/box'))return false
      let drop
      for(let i=0;i<16;i++){
        const p=add(g.p,facing(g.camYaw+i*Math.PI/8),2)
        if(!s.get(p)||s.water(p)||s.room(p))continue
        const h=s.ground(p,g.y)
        const candidate={id:'signal/box',kind:'crate',name:'Relay supplies',p,y:h+.4}
        if(s.solid(p,h,.45,.8)||!withinReach(g,candidate))continue
        drop=candidate;break
      }
      if(!drop)return false
      if(m.cache==='signal/box')g.drops=g.drops.filter(f=>f.id!==m.cache)
      g.drops.push(drop)
      m.cache=drop.id;m.cachePos=drop.p;m.cacheName=drop.name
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
    const q=add(g.p,facing(g.camYaw+2.399963*i),[92,77,60,45][i%4])
    const p=s.safeSpot(q,2.31,true,11)
    if(!p||s.road(p)?.d<=5.4||m.cachePos&&dist2(m.cachePos,p)<10**2||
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
    g.reindex()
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
