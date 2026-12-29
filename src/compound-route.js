import {SIZE,add,dist,dist2,lerp,nearest,normal,segDist2,sub,unit} from './geo.js'
import {walkingRoute,walkStep} from './walking-route.js'
import {fieldStep} from './ground-walk.js'
import {roadTitle} from './road-trail.js'
import {parked} from './vehicle-surface.js'
import {keyName} from './key-bindings.js'

function restingVehicle(s,p,y,r){
  if(!s.solid(p,y,r,1.74))return
  for(const [id,deck] of s.decks||[]){
    if(dist2(deck.v.p,p)<8**2&&parked(deck)&&!s.solid(p,y,r,1.74,id))return id
  }
}

export function sameCompound(g,p,mode){
  if(!g.space?.get||!g.p||!p||mode!=='walk'&&mode!=='wheelchair')return false
  const id=g.space.get(g.p)?.garrison?.id
  return !!id&&g.space.get(p)?.garrison?.id===id
}

// Use the atlas's 90 cm clear width and 5% grade limits. Measure the
// physical floor every 15 cm or less so a lip can't hide in a long step.
function laneStep(s,from,p,y,free){
  if(!free)return walkStep(s,from,p,y,.39,.24)
  const length=dist(from,p)
  const h=walkStep(s,from,p,y,.46,length*.0501)
  if(h===undefined)return
  const n=Math.ceil(length/.15)
  let last=y
  for(let i=1;i<=n;i++){
    const v=i===n?h:s.ground(lerp(from,p,i/n),last)
    if(!Number.isFinite(v)||Math.abs(v-last)>length*.0501/n)return
    last=v
  }
  return h
}

// Inside the installation the game lays out two perpendicular service
// lanes through each hardstand. They aren't streets in the world router.
// Only follow built stations on the same site, never the atlas perimeter.
export function compoundRoute(g,target,mode){
  const s=g.space,free=mode==='wheelchair'
  if(!sameCompound(g,target,mode)||g.driving||g.passenger||g.flight||g.pilot||
    g.board||g.helm||g.trainTrip||g.swimming||g.air||g.support||g.vault||g.descent)return
  const start=g.p,end=target.slice()
  const a=s.get(start),b=s.get(end),id=a?.garrison?.id
  if(dist2(start,end)<.01||dist2(start,end)>(SIZE*4.5)**2||
    !Number.isFinite(g.y)||s.room(start,g.y)||s.room(end,s.height(end)))return
  // Both the main aisle and any diversion have to pass the same tests.
  // Leave extra elbow room on a step-free route and reject sharp rises.
  const radius=free?.468:.398
  const cross=(space,from,p,y)=>{
    if(space.get(p)?.garrison?.id!==id)return
    return laneStep(space,from,p,y,free)
  }
  // Rebuilding uses a separate budget once on request or load. Never
  // run the search from a player tick or for an unreachable solid pin.
  let samples=4800,visits=2800
  function straight(from,y,to){
    // Use pairs of half-steps, matching the walking grid at diagonals
    // as well as along the axes when revalidating a one-cell diversion.
    const n=2*Math.ceil(dist(from,to)/1.16)
    let p=from
    for(let i=1;i<=n;i++){
      if(--samples<0)return
      const q=i===n?to:lerp(from,to,i/n)
      y=cross(s,p,q,y)
      if(y===undefined)return
      p=q
    }
    return y
  }
  function pass(from,y,to){
    const length=dist(from,to)
    if(length<9)return
    // A 45° turn across a cambered lane can exceed the grade limit
    // even when a longer, shallower approach fits alongside a vehicle.
    const side=normal(unit(sub(to,from)))
    const t=Math.min(.3,14/length),inlet=lerp(from,to,t),outlet=lerp(from,to,1-t)
    for(const w of [1.8,-1.8,3.1,-3.1]){
      if(samples<length*2+350)return
      const u=add(inlet,side,w),v=add(outlet,side,w)
      const h=straight(from,y,u)
      if(h===undefined)continue
      const k=straight(u,h,v)
      if(k===undefined)continue
      const z=straight(v,k,to)
      if(z!==undefined)return {u,v,z}
    }
  }
  function follow(stops){
    const p=[start.slice()]
    let y=g.y
    for(let i=0;i<stops.length;i++){
      const to=stops[i]
      const prev=p.at(-1)
      if(dist2(prev,to)<1e-8)continue
      const h=straight(prev,y,to)
      if(h!==undefined){
        p.push(to.slice())
        y=h
        continue
      }
      // A vehicle or barricade can block the geometric centre. Find a
      // real way around it, then remove only turns we checked again.
      if(visits<=0||samples<=0)return
      if(dist(prev,to)>SIZE*1.4){
        stops.splice(i--,0,lerp(prev,to,.5))
        continue
      }
      // A through lane can detour on either side of its centre. A
      // vehicle covering the final pin permits an arrival alongside it,
      // within the same 3 m threshold as the walking HUD. Walls do not.
      const final=i===stops.length-1,level=s.height(to)
      const vehicle=final&&restingVehicle(s,to,level,radius)
      const occupied=s.solid(to,level,radius,1.74)
      if(final&&occupied&&!vehicle)return
      const bypass=!occupied&&pass(prev,y,to)
      if(bypass){
        p.push(bypass.u,bypass.v,to.slice());y=bypass.z
        continue
      }
      const close=(q,h)=>occupied?!final||dist2(q,to)<2.78**2&&Math.abs(h-level)<.45&&
        s.cast(q,h+1.2,to,level+1.2,.02,vehicle)>.985:
        dist2(q,to)<1.3**2&&straight(q,h,to)!==undefined
      // Stay on the hardstand. A shallow zigzag up a distant hillside
      // would pass individual slope checks but isn't a lane diversion.
      const divert=(s,a,b,h)=>segDist2(b,prev,to)>7**2?undefined:cross(s,a,b,h)
      const search=walkingRoute(s,prev,y,to,close,visits,divert)
      visits-=search.visits
      if(!search.points||samples<=0)return
      const path=search.points
      if(!occupied&&dist2(path.at(-1),to)>1e-8)path.push(to)
      for(let i=0;i<path.length-1;){
        let j=path.length-1,height
        while(j>i){
          height=straight(path[i],y,path[j])
          if(height!==undefined)break
          if(samples<=0)return
          j=i+Math.floor((j-i)/2)
        }
        if(j===i)return
        p.push(path[j].slice())
        i=j;y=height
      }
    }
    if(p.length<2||Math.abs(y-s.height(end))>.6)return
    const metres=p.reduce((d,q,i)=>i?d+dist(p[i-1],q):d,0)
    return {p,metres,seconds:metres/(free?1:4/3),mode,compound:true,alongside:dist2(p.at(-1),end)>.01}
  }

  // Keep turns on the drill square. Don't send a player back to the
  // middle of the station if they are already headed down its lane.
  const [x,z]=a.origin,[u,v]=b.origin
  if(x===u&&z===v)return follow([end])
  const via=x===u||z===v?[]:[[x,v],[u,z]].filter(q=>s.get(q)?.garrison?.id===id)
  if(x!==u&&z!==v&&!via.length)return
  for(const corner of via.length?via:[null]){
    const stops=corner?[corner]:[]
    const joins=(p,hub,next)=>{
      const axis=hub[0]===next[0]?0:1
      return Math.abs(p[axis]-hub[axis])<5&&dist(p,next)<dist(hub,next)+.01
    }
    if(!joins(start,a.origin,corner||b.origin))stops.unshift(a.origin)
    if(!joins(end,b.origin,corner||a.origin))stops.push(b.origin)
    const plan=follow([...stops,end])
    if(plan)return plan
  }
}

// Guidance may inspect the next few metres, never run another route
// search. Rechecking after a short interval catches a parked car or a new
// barricade without scanning the whole journey on every HUD update.
function obstruction(g,from,to){
  const length=dist(from,to)
  if(length<.05)return
  const count=Math.ceil(Math.min(length,9)/.56)
  const end=Math.min(1,9/length)
  let last=from,y=g.space.ground(last,g.y)
  for(let i=1;i<=count;i++){
    const p=lerp(from,to,end*i/count)
    const h=g.routePlan?.ground?fieldStep(g.space,last,p,y):walkStep(g.space,last,p,y,.33,.28)
    if(h===undefined)return p
    last=p;y=h
  }
}

export function laneGuide(g,cue){
  const n=g.navigator,p=g.route
  if(!n||n.path!==p||n.index<1)return cue
  const trail=g.routePlan?.ground
  if(g.driving||g.passenger)return {...cue,text:trail?'Trail · Continue on foot':'Base walk · Continue on foot',arrow:'◆',preview:false}
  let i=n.index
  if(i<p.length-1&&n.at[i]-n.along<.24)i++
  const from=nearest(g.p,p[i-1],p[i])
  if(n.lastDistance>4)return {...cue,arrow:'↥',next:from,preview:false,text:trail?
    'Rejoin trail · '+Math.ceil(n.lastDistance)+' m':'Off lane · '+keyName('map')+' to replan'}
  if(n.probeIndex!==i||!(n.probeUntil>g.time)||Math.abs(n.probeAt-n.along)>1.6){
    n.probeIndex=i;n.probeUntil=g.time+.45;n.probeAt=n.along
    n.obstacle=obstruction(g,from,p[i])
  }
  if(n.obstacle)return {...cue,arrow:'!',next:n.obstacle,preview:false,blocked:true,
    text:trail==='district'?'Walk blocked · '+keyName('map')+' to recheck':
      trail==='road'?'Walk blocked · '+keyName('journal')+' → Cars':
      trail==='gather'?'Trail blocked · '+keyName('journal')+' → Trades':trail?'Trail blocked · '+keyName('journal')+' to recheck':
      'Lane blocked · '+keyName('map')+' to replan'}
  if(trail&&i===p.length-1){
    const title=trail==='district'?'Visited district':trail==='road'?roadTitle(g.routePlan.road.job):trail==='gather'?g.routePlan.pick.label:
      trail==='camp'?'Camp site':'Pennant site'
    const metres=dist(g.p,p[i])
    return {...cue,arrow:'◆',next:p[i],preview:false,title,metres,text:title+' · '+Math.ceil(metres)+' m'}
  }
  // Guide through a short diversion even when the final pin is closer
  // than the normal street look-ahead. Keep an occupied pin alongside.
  if(i===p.length-1&&g.routePlan.alongside)return {...cue,arrow:'◆',next:p[i],preview:false,
    text:'Beside vehicle · '+Math.ceil(cue.remaining)+' m'}
  if(n.at[i]-n.along<15)return {...cue,next:p[i],preview:cue.preview&&i<p.length-1}
  return cue
}
