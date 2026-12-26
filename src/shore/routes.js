// A local sounding from the swimmer's height, in loaded sectors only. This
// never installs a world route, advances time or moves an actor. A swimmer
// still needs a forward input, and the host integrates the ordinary stroke.
import {add,dist,dist2,dot,facing,heading,lerp,normal,segDist2,sub,TAU,turn,unit} from '../geo.js'
import {depthAt} from '../swim.js'
import {currentAt} from '../water-current.js'
import {boatWater} from '../boat-water.js'
import {mobility,swimSpeed} from '../pace.js'
import {ladderLanding,nearbyLadders} from './ladders.js'

export const bankRange=120
const apron=1.18,height=1.74,radius=.375
const bearings=Array.from({length:32},(_,i)=>facing(i*TAU/32))

export function swimmingFree(g){
  return !!(g?.swimming&&!g.air&&!g.vault&&!g.descent&&!g.evading&&!g.focus&&!g.seat&&!g.support&&
    !g.driving&&!g.passenger&&!g.helm&&!g.pilot&&!g.flight&&!g.trainTrip&&!g.board&&!g.placement&&
    !g.interaction&&!g.attack&&!g.reload&&!g.dead&&!g.glasses&&!g.benchmark&&!(g.stagger>.18)&&g.space?.get?.(g.p))
}

// Solve speed * stroke + current = rate * course. Reject a crossing
// that would use nearly all propulsion to cancel drift, or push us back.
function stroke(course,speed,current){
  if(!current)return {yaw:heading(course),rate:speed}
  const side=normal(course),cross=dot(current,side)
  if(Math.abs(cross)>speed*.965)return
  const forward=Math.sqrt(speed*speed-cross*cross)
  const rate=forward+dot(current,course)
  if(rate<Math.max(.21,speed*.18))return
  return {yaw:heading(add(course.map(n=>n*forward),side,-cross)),rate}
}
const pace=g=>mobility(g)*(1-(g.horde?.tangle||0))
const speed=g=>swimSpeed(g.immersion)*pace(g)

// Surveyed water uses metre cells. The continuous marine triangles can
// sit a few centimetres above the corresponding immersed feet. Clip the
// static body check at that bed, keeping the real head height and the
// full movement sweep at the unmodified foot level.
export function clearBody(s,p,y,wet=false,r=radius){
  const bed=wet&&y<0?s.bedHeight(p):undefined
  const base=Math.max(y,bed??y)
  return !s.solid(p,base,r,height-(base-y))&&s.ceiling(p,y,r)>=y+height
}
function landing(s,p,y){
  return s.get(p)&&!s.water(p,y)&&!s.room(p,y)&&clearBody(s,p,y)
}
function pass(s,a,b,y,r=radius){
  return dist2(s.move(a,sub(b,a),y,r,height),b)<1e-6
}

// Find the waterline first, then ask whether a complete capsule could
// get there and stand a stride inland. A dry pixel on the next sector
// or above this level is never a shortcut to land.
function bank(s,p,y,u,limit){
  let last=0
  for(let m=.35;m<=limit;m+=m<4?.7:m<20?1.3:m<48?1.8:2.6){
    const q=add(p,u,m)
    if(!s.get(q))return
    if(s.water(q,y)){last=m;continue}
    let a=last,b=m
    for(let i=0;i<5;i++){
      const mid=(a+b)*.5,x=add(p,u,mid)
      if(!s.get(x))return
      if(s.water(x,y))a=mid
      else b=mid
    }
    const end=add(p,u,b+apron)
    if(!s.get(end)||s.water(end,y))return
    return {p:end,metres:b}
  }
}

function origin(g){
  const level=g.space.ground(g.p,g.y)
  return {p:g.p.slice(),y:g.y,level,depth:g.immersion,flow:currentAt(g.space,g.p)}
}

// Test the same support levels, body clearance and swept walls as on
// foot. Grade refers to the water surface or dry ground, never the
// height difference caused by lifting the swimmer out of the water.
function trace(job,start,to,end,r=radius){
  const {space:s,scale}=job
  const length=dist(start.p,to),n=Math.ceil(length/.54)
  const course=unit(sub(to,start.p)),step=length/n
  let from=start,seconds=0,grade=0,wet=0,peak=0,dry=false,deepest=0
  const samples=[]
  for(let i=1;i<=n;i++){
    if(--job.budget<0)return
    const p=i===n?to:lerp(start.p,to,i/n)
    if(!s.get(p))return
    const level=s.ground(p,from.y),depth=depthAt(s,p,from.y)
    const y=level-depth*.89,rise=(level-from.level)/step
    if(!Number.isFinite(y)||Math.abs(rise)>1.6||s.room(p,y)||!clearBody(s,p,y,depth,r)||!pass(s,from.p,p,from.y,r))return
    if(depth&&dry||!depth&&!end)return
    if(!depth){
      // In particular a high bridge deck must not look like an exit
      // from the water below it.
      if(s.water(p,y)||Math.abs(level-from.level)>.44&&s.publicFloor(p,y))return
      dry=true
    }
    grade=Math.max(grade,Math.abs(rise))
    const flow=depth?currentAt(s,p):null
    if(from.depth){
      const result=stroke(course,swimSpeed(from.depth)*scale,from.flow)
      if(!result)return
      let leg=step
      if(!depth){
        let low=0,high=step
        for(let k=0;k<4;k++){
          const mid=(low+high)*.5
          if(s.water(add(from.p,course,mid),from.y))low=mid
          else high=mid
        }
        leg=high
      }
      wet+=leg
      seconds+=leg/result.rate
      peak=Math.max(peak,from.flow?Math.hypot(...from.flow):0)
      deepest=Math.max(deepest,from.depth)
    }
    from={p,y,level,depth,flow}
    samples.push({p,m:step*i,level,depth})
  }
  if(end&&(!dry||length-wet<.8))return
  return {p:to,at:from,length,metres:wet,seconds,grade,peak,deepest,samples}
}

function plan(g,start,leg,first){
  const metres=(first?.metres||0)+leg.metres
  const seconds=(first?.seconds||0)+leg.seconds+.12+(first?.34:0)
  const grade=Math.max(first?.grade||0,leg.grade)
  const points=first?[start.p,first.p,leg.p]:[start.p,leg.p]
  const aim=heading(sub(points[1],start.p))
  const bearing=heading(sub(leg.p,start.p))
  const score=seconds+grade*1.65+(first?1:0)+Math.abs(turn(g.camYaw,aim))*.16
  const samples=[{p:start.p,m:0,level:start.level,depth:start.depth},...first?.samples||[]]
  for(const q of leg.samples)samples.push({...q,m:q.m+(first?.length||0)})
  return {p:leg.p,y:leg.at.y,points,bearing,metres,seconds,score,samples,
    length:(first?.length||0)+leg.length,grade:Math.atan(grade)*180/Math.PI,
    rise:leg.at.level-start.level,peak:Math.max(first?.peak||0,leg.peak),
    deepest:Math.max(first?.deepest||0,leg.deepest)}
}

function distinct(plans){
  const chosen=[]
  for(const p of plans.sort((a,b)=>a.score-b.score)){
    if(chosen.some(q=>Math.abs(turn(p.bearing,q.bearing))<TAU/7||dist(p.p,q.p)<2))continue
    chosen.push(p)
    if(chosen.length===3)break
  }
  return chosen
}

export function bankPlans(g,firstOnly=false){
  if(!swimmingFree(g)||!g.space.water(g.p,g.y))return []
  const start=origin(g),space=g.space,scale=pace(g),options=[],candidates=[]
  if(!(scale>.1))return []
  const job={space,scale,budget:1750}
  // For the quick key, a confirmed exit caps the distance worth
  // surveying in still water. Keep every direction for the journal or
  // in moving water, where a longer crossing can be the faster one.
  const ladders=nearbyLadders(space,start.p,bankRange)
  const bounded=firstOnly&&ladders.length&&
    !Array.from(space.sectors.values()).some(d=>d.waterCurrent||d.riverFlow)
  let reach=bankRange
  // The last stroke stops beside the rungs. A direct line along a quay
  // may already touch masonry, so use the real moving radius throughout.
  for(const fixture of ladders){
    if(job.budget<420||dist(start.p,fixture.p)>reach+.4)break
    const exit=ladderLanding(space,fixture,start.y)
    if(!exit||dist2(start.p,exit.here)<.12**2)continue
    const leg=trace(job,start,exit.here,false,.33)
    if(!leg)continue
    const route=plan(g,start,leg)
    route.score+=1.14+.62*(fixture.top-exit.y)
    route.ladder=fixture
    options.push(route)
    if(bounded)reach=Math.min(reach,route.score*swimSpeed(0)*scale)
  }
  // The outer probe can pass the shoreline by at most one 2.6 m step.
  const limit=Math.min(bankRange,reach+2.6)
  for(const u of bearings){
    const goal=bank(space,start.p,start.y,u,limit)
    if(!goal)continue
    const trial=stroke(u,swimSpeed(start.depth)*scale,start.flow)
    candidates.push({...goal,cost:goal.metres/(trial?.rate||.1),possible:!!trial})
  }
  candidates.sort((a,b)=>a.cost-b.cost)
  job.budget=1750
  for(const goal of candidates){
    if(!goal.possible)continue
    const leg=trace(job,start,goal.p,true)
    if(leg)options.push(plan(g,start,leg))
    if(job.budget<=0)break
  }
  // A dock or wall can hide a perfectly good bank. Try rounding its
  // end while still immersed. Keep turns gentle and search bounded.
  if(!options.length&&candidates.length){
    job.budget=820
    for(const metres of [2.8,5.8,11]){
      for(let i=0;i<bearings.length;i+=2){
        const u=bearings[i],elbow=add(start.p,u,metres)
        const first=trace(job,start,elbow,false)
        if(!first)continue
        const seen=[]
        for(const goal of candidates){
          const v=unit(sub(goal.p,elbow))
          if(dot(u,v)<-.16||seen.some(d=>dot(d,v)>.95))continue
          seen.push(v)
          const leg=trace(job,first.at,goal.p,true)
          if(leg)options.push(plan(g,start,leg,first))
          if(seen.length===4||job.budget<=0)break
        }
        if(job.budget<=0)break
      }
      if(options.length||job.budget<=0)break
    }
  }
  return distinct(options)
}
export const bankPlan=g=>bankPlans(g,true)[0]

// No dry ground in sight. A sloping seabed can offer a useful lead.
// Require several real soundings along a swimmable leg. A chart inferred
// from polygon edges, a single shoal or an unloaded sector is no evidence.
export function shoalPlan(g){
  if(!swimmingFree(g)||!g.space.water(g.p,g.y))return
  const space=g.space,start=origin(g),scale=pace(g),here=boatWater(space,start.p)
  if(!(scale>.1)||!here||here.estimated||here.depth<1.4)return
  const leads=[]
  for(const u of bearings){
    const aim=stroke(u,swimSpeed(start.depth)*scale,start.flow)
    if(!aim)continue
    let last=here.depth
    for(let m=12;m<=48;m+=12){
      const p=add(start.p,u,m),water=boatWater(space,p)
      if(!water||water.estimated||water.kind!==here.kind||water.depth>last+.08||!space.water(p,start.y))break
      last=water.depth
      const gain=here.depth-last
      if(m>=24&&gain>Math.max(.6,m*.018))leads.push({p,depth:last,score:gain*Math.sqrt(aim.rate)})
    }
  }
  const job={space,scale,budget:630}
  for(const lead of leads.sort((a,b)=>b.score-a.score)){
    const leg=trace(job,start,lead.p,false)
    if(leg)return {...plan(g,start,leg),wetEnd:true,shoal:{from:here.depth,to:lead.depth}}
    if(job.budget<=0)break
  }
}

// A flat, deep shelf may offer no depth gradient at all. If the player
// walked in, check one local swim toward the remembered entry. Never
// claim its distant end is still dry or trace across an unloaded gap.
export function towardEntry(g,entry){
  if(!entry||!swimmingFree(g))return
  const space=g.space,metres=dist(g.p,entry.p),scale=pace(g)
  if(metres<=bankRange||!(scale>.1)||!space.water(g.p,g.y))return
  if(space.get(entry.p)&&space.water(entry.p,entry.y))return
  const start=origin(g),to=add(start.p,unit(sub(entry.p,start.p)),48)
  const leg=trace({space,scale,budget:96},start,to,false)
  if(leg)return {...plan(g,start,leg),wetEnd:true,entry:metres}
}

// Resolve the next live stroke. Recheck the dry end, loaded corridor,
// drift and present mobility. A changed tide, a moved vehicle or a
// correction to another stretch of river can invalidate the suggestion.
export function bankStroke(g,route,steering=false){
  if(!route||!swimmingFree(g))return
  const {p,space:s,y}=g,{points}=route
  if(!s.water(p,y))return
  if(route.ladder){
    const ladder=route.ladder
    if(!s.sectors.get(ladder.sector)?.quayLadders?.includes(ladder)||
      !s.water(route.p,route.y)||!s.get(route.p))return
    if(dist2(p,route.p)<4&&!ladderLanding(s,ladder,y))return
  }else if(route.wetEnd){
    if(!s.get(route.p)||!s.water(route.p,route.y)||!clearBody(s,route.p,route.y,true)||dist(p,route.p)<.48)return
  }else if(!landing(s,route.p,route.y)||Math.abs(s.ground(route.p,route.y)-route.y)>.24)return
  const corner=points.length===3&&points[1]
  // Clearing the bend matters more than cutting a few centimetres.
  // Stop using it only after a real stroke reaches or passes its plane.
  const before=corner&&dist(p,corner)>.055&&dot(sub(corner,p),sub(corner,points[0]))>0
  const from=before||!corner?points[0]:corner,target=before?corner:route.p
  if(segDist2(p,from,target)>1.1**2)return
  const course=unit(sub(target,p)),range=dist(p,target)
  const look=add(p,course,Math.min(range,.74))
  if(!s.get(look)||!pass(s,p,look,y,route.ladder?.33:radius))return
  // With a bounded camera turn the swimmer traces a short arc. Start it
  // a fraction of a second before the elbow so the outside wall is clear.
  const velocity=speed(g)
  const aim=steering&&before&&range<velocity*.15?unit(sub(route.p,corner)):course
  const result=stroke(aim,velocity,currentAt(s,p))
  if(!result)return
  const remaining=range+(before?dist(corner,route.p):0)-(route.length-route.metres)
  return {...result,target,remaining:Math.max(0,remaining),course:heading(course)}
}
