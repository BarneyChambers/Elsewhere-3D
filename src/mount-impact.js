import {dist2,lerp,mix} from './geo.js'
import {pointOnRay} from './actor-ray.js'
import {infectedInView} from './infected-hit.js'
import {handling,shotPower} from './fire-control.js'
import {militaryCeiling} from './military-roofs.js'
import {roofHeight} from './roof-height.js'
import {incoming} from './raider-cover.js'
import {breakWindow} from './windows.js'
import {shotImpact} from './impact-noise.js'

const rounds={
  cannon:{id:'fw187',limit:4,fan:.003,boost:1.25,retain:.83},
  rotary:{id:'fw100',limit:3,fan:.004,boost:1.75,retain:.81},
  rocket:{id:'fw180',limit:1,explosive:true},
  grenade:{id:'fw182',limit:1,explosive:true}
}
const length=(a,b)=>Math.sqrt(dist2(a.p,b.p)+(a.y-b.y)**2)
const along=(a,b,t)=>({p:lerp(a.p,b.p,t),y:mix(a.y,b.y,t)})

// Space.cast handles walls, doors, bridges and floor slabs. The additional
// sweep catches terrain and broad overhead surfaces from a steep dive.
// Test crossing the roof itself so firing through an open bay stays legal.
function sweep(space,a,b,ignore,limit=1){
  const p=[0,0],steps=Math.max(1,Math.ceil(length(a,b)*limit/.52))
  let previous,side
  const sample=t=>{
    p[0]=mix(a.p[0],b.p[0],t);p[1]=mix(a.p[1],b.p[1],t)
    const y=mix(a.y,b.y,t),sector=space.get(p)
    if(!sector)return 'air' // Never detonate at a streaming boundary.
    const floor=space.metro(p,y,true)?.y??space.height(p,y)
    if(y<=floor)return space.water(p,y)?'water':'ground'
    if(space.insideObstacle(p,y-.03,.06,ignore))return 'wall'
    const room=sector.rooms.length&&space.room(p)
    const roof=militaryCeiling(sector,p)??(room?roofHeight(room,p):undefined)
    side=roof==null?undefined:y-roof
    if(previous*side<=0)return 'wall'
  }
  for(let i=0;i<=steps;i++){
    let hi=i*limit/steps
    const surface=sample(hi)
    if(surface){
      let lo=Math.max(0,(i-1)*limit/steps)
      for(let n=0;n<7;n++){
        const mid=(lo+hi)*.5
        if(sample(mid))hi=mid
        else lo=mid
      }
      // Keep the blast on the incident side of the face.
      return {t:lo,surface}
    }
    previous=side
  }
}

function trace(space,a,b,ignore,panes){
  const t=space.cast(a.p,a.y,b.p,b.y,.031,ignore,false,panes)
  return sweep(space,a,b,ignore,t)??{t,surface:t<1?'wall':'air'}
}

function path(g,v,shot,round,fire){
  const {p,y,dir,pitch,pivot,range}=shot,c=Math.cos(pitch)
  const aim={p,y,axis:[dir[0]*c,-Math.sin(pitch),dir[1]*c]}
  const point=(at,surface)=>({...at,surface,id:round.id,distance:length(shot,at)})
  const panes=fire?[]:true
  const shatter=t=>{
    if(fire)for(const pane of panes)if(pane.t<=t+1e-6)breakWindow(g,pane)
  }
  // Even when the tip protrudes through a wall, the round cannot pass it.
  if(pivot){
    const {t,surface}=trace(g.space,pivot,shot,v.id,panes)
    shatter(t)
    if(t<1)return {end:point(along(pivot,shot,t),surface),hits:[]}
    if(fire)panes.length=0
  }
  const candidates=[],hits=[]
  infectedInView(g,aim,round,range,candidates)
  candidates.sort((a,b)=>a.d-b.d)
  for(const hit of candidates){
    if(hit.d>range)break
    if(!g.space.get(hit.z.p))continue
    if(hit.outer){
      // Screen-space assistance widens at grazing angles. Bound it in
      // three dimensions and independently check the corrected line.
      const error=length(pointOnRay(aim,hit.d),hit.contact)
      if(error>.52+Math.min(.37,hit.d*.004))continue
      if(trace(g.space,aim,hit.contact,v.id,true).t<1)continue
    }
    hits.push(hit)
    if(!fire||hits.length===round.limit)break
  }
  // One common world ray up to the last possible penetration. A preview
  // only needs the first body, and no hit needs terrain beyond its exit.
  const span=hits.at(-1)?.d??range
  const stop=trace(g.space,aim,pointOnRay(aim,span),v.id,panes)
  const depth=span*stop.t
  while(hits.length&&hits.at(-1).d>depth)hits.pop()
  shatter(hits.length?hits.at(-1).d/span:stop.t)
  const end=hits.length?point(hits[0].contact,'actor'):point(pointOnRay(aim,depth),stop.surface)
  if(hits.length)end.target=hits[0].z.id
  return {end,hits}
}

// A camera preview must not spend rounds, shatter glass or alert the horde.
export function mountedSight(g,v,shot){
  return path(g,v,shot,rounds[shot.kind],false).end
}

export function mountedImpact(g,v,shot){
  const round=rounds[shot.kind],{id}=round
  const {end,hits}=path(g,v,shot,round,true)
  // Keep the actual muzzle height for hearing, but search the deck
  // underneath a turret or aircraft rather than a point in mid-air.
  g.horde.report(shot.p,handling[id].noise+12,1.35,{vehicle:v.id,y:shot.y,height:shot.y,
    ground:g.space.height(shot.p,v.airborne?undefined:v.y)})
  if(round.explosive&&end.surface!=='air'){
    const covered=(p,y,ignore)=>sweep(g.space,end,{p,y},ignore)
    const tally=g.effects.detonate(g,{p:end.p,y:end.y,source:id,fast:true,mounted:true},covered)
    return {...end,...tally}
  }
  const before=g.stats.kills
  for(const [index,hit] of hits.entries()){
    const {z,contact,part,d,outer}=hit
    const power=shotPower(id,d,part,outer)*round.boost*round.retain**index
    g.horde.hurt(z,power,1.15,null,false,false,{id,contact,part,from:shot.p,mounted:true})
  }
  incoming(g,shot,hits.at(-1)?.contact??end)
  shotImpact(g,{point:end,surface:end.surface,id},shot)
  if(end.surface==='wall')g.sound('clang',end.p,.39,end.y)
  if(end.surface==='water')g.sound('splash',end.p,.51,end.y)
  return {...end,hits:hits.length,kills:g.stats.kills-before}
}
