import {add,dist,dist2,facing,heading,lerp,normal,roll,sub,TAU,turn,unit,width} from '../geo.js'
import {fieldStep} from '../ground-walk.js'
import {walkingRoute,walkingStep} from '../walking-route.js'
import {clearStop,outside} from './sites.js'
import {prints} from './prints.js'

const near=(p,q,r)=>dist2(p,q)<r*r
const probes=[[.23,0],[-.23,0],[0,.23],[0,-.23]]
const rim=Array.from({length:8},(_,i)=>facing(i*TAU/8))
const dry=(s,p,y)=>s.get(p)&&Number.isFinite(y)&&!s.room(p,y)&&!s.water(p,y)&&!s.metro?.(p,y)

// The signs are personal wayfinding props. Keep them off doors, roads,
// growing beds, player builds, traffic lanes and the floodable shore.
function clear(g,p,y,kerb=false){
  const s=g.space
  if(!dry(s,p,y)||s.shallow?.(p)||s.solid(p,y,.53,1.79))return false
  const road=s.road(p)
  if(kerb){
    // The dam has raised walking strips outside the two white lines,
    // between 2.93 m and the guardrail at 4.18 m from the centreline.
    if(road?.feature.hydro?.kind!=='crest'||road.d<3.3||road.d>3.47)return false
  }else if(road&&road.d<width(road.feature.tags)*.5+1.4)return false
  if(g.mission?.tower&&near(p,g.mission.tower,3)||g.structures.some(b=>near(b.p,p,2.8))||
    g.postRun?.posts.some(b=>near(b.p,p,3))||s.nearby(p,'doors',3).length||
    s.nearby(p,'fixtures',2).length||s.nearby(p,'containers',1.35).length)return false
  for(const offset of probes){
    const q=add(p,offset),h=s.ground(q,y)
    if(!dry(s,q,h)||Math.abs(h-y)>.147)return false
  }
  return true
}

function score(s,origin,p,y,ground){
  const gain=y-origin.y
  if(ground==='high')return Math.min(gain,12)
  if(ground==='low')return Math.min(-gain,12)
  if(ground==='bank'&&rim.some(u=>{
    const q=add(p,u,9)
    return s.get(q)&&s.water(q)
  }))return 9
  return -Math.abs(gain)*.35
}

// An open hillside rarely needs a grid search. The same radius and
// rise limits apply to a straight traverse and both halves of a grid step.
function straight(s,from,to){
  const n=Math.ceil(dist(from.p,to.p)/.41)
  let p=from.p,y=from.y
  for(let i=1;i<=n;i++){
    const q=i===n?to.p:lerp(from.p,to.p,i/n)
    y=fieldStep(s,p,q,y)
    if(y===undefined)return false
    p=q
  }
  return Math.abs(y-to.y)<.13
}

function walk(s,from,to,budget){
  if(straight(s,from,to))return {points:[from.p,to.p],visits:0}
  const reach=(p,y)=>near(p,to.p,.7)&&Math.abs(y-to.y)<.16&&straight(s,{p,y},to)
  return walkingRoute(s,from.p,from.y,to.p,reach,budget,fieldStep)
}

// The clue is an actual intersection of two bearings. Exclude nearly
// parallel rays and opposite rays, and keep the case away from either post.
export function triangle(a,b,tin){
  if(near(a.p,b.p,12)||near(a.p,tin.p,12)||near(b.p,tin.p,12))return false
  const angle=Math.abs(turn(heading(sub(a.p,tin.p)),heading(sub(b.p,tin.p))))
  return angle>=Math.PI/7&&angle<=Math.PI*6/7
}

function layout(points,linear=false){
  let best
  for(const tin of points)for(const red of points)for(const blue of points){
    if(red===blue||red===tin||blue===tin||!linear&&!triangle(red,blue,tin))continue
    // A wide base gives legible lines on a small chart. Favour the most
    // characteristic end point for the letterbox itself.
    const weight=dist(red.p,blue.p)+dist(tin.p,red.p)+dist(tin.p,blue.p)+tin.score*4
    if(!best||weight>best.weight)best={red,blue,tin,weight}
  }
  return best
}

const spot=({p,y,kerb})=>kerb?{p,y,kerb:true}:{p,y}
const assign=fit=>({red:spot(fit.red),blue:spot(fit.blue),tin:spot(fit.tin),mask:0})

// A slot canyon can be several hundred metres long but only a few metres
// wide. Follow its surveyed bends. At a dam use the crest's walking strip
// and the intake walk. If there is no good intersection, print a distance
// along the bearing instead. Never promote a ray through the rock to a walk.
function narrowTrail(g,origin,kind){
  const s=g.space,options=[],points=[]
  const wanted=f=>kind==='dam'?['crest','catwalk'].includes(f.hydro?.kind):f.canyon?.part==='trail'
  for(const d of s.sectors.values()){
    if(dist2(d.origin,origin.p)>154**2)continue
    for(const f of d.features){
      if(f.kind!=='line'||!wanted(f))continue
      const kerb=f.hydro?.kind==='crest'
      for(let i=1;i<f.p.length;i++){
        const a=f.p[i-1],b=f.p[i],n=Math.ceil(dist(a,b)/3),v=normal(unit(sub(b,a)))
        for(let j=0;j<n;j++)for(const side of kerb?[-3.39,3.39]:[0]){
          const p=add(lerp(a,b,j/n),v,side),r=dist(p,origin.p)
          if(r<11||r>59)continue
          const y=s.ground(p,origin.y)
          if(Math.abs(y-origin.y)<=90&&clear(g,p,y,kerb))options.push({p,y,kerb,score:kerb?0:8,r})
        }
      }
    }
  }
  options.sort((a,b)=>b.score-a.score||b.r-a.r||a.p[0]-b.p[0]||a.p[1]-b.p[1])
  let left=2150
  for(const q of options){
    if(points.some(t=>near(t.p,q.p,13)))continue
    const path=walk(s,origin,q,Math.min(380,left))
    left-=path.visits
    if(path.points)points.push(q)
    if(points.length>=7||left<=0)break
  }
  return layout(points)||layout(points,true)
}

export function setTrail(g,{origin,key,kind}){
  const s=g.space,p=origin.p,ground=prints[kind].ground
  if(kind==='dam'||kind==='canyon'){
    const fit=narrowTrail(g,origin,kind)
    if(fit)return assign(fit)
  }
  const points=[]
  // Every spoke of the triangle is reachable from the same printed start.
  // Always retain some budget for a shorter route past a cliff or a pier.
  let visits=0
  const offset=roll(key)*TAU
  for(const [length,limit] of [[54,1200],[35,2300],[21,3200],[13,3750]]){
    const ring=[]
    for(let i=0;i<20;i++){
      const radius=length*(.81+.29*roll(key,i+length))
      const u=facing(offset+i*TAU*7/20+length*.31)
      const q=add(p,u.map(n=>Math.round(n*radius/walkingStep)),walkingStep)
      if(!s.get(q)||points.some(t=>near(t.p,q,12)))continue
      const y=s.ground(q,origin.y)
      if(Math.abs(y-origin.y)>90||!clear(g,q,y))continue
      ring.push({p:q,y,score:score(s,origin,q,y,ground)})
    }
    ring.sort((a,b)=>b.score-a.score)
    for(const q of ring){
      if(points.some(t=>near(t.p,q.p,12)))continue
      const path=walk(s,origin,q,Math.max(0,Math.min(limit-visits,80+length*3)))
      visits+=path.visits
      if(!path.points)continue
      points.push(q)
      if(points.length>=6)break
    }
    const fit=layout(points)
    if(fit)return assign(fit)
  }
}

// At a cliff the walking grid based on today's feet can miss a thin shelf
// that was clear on the printed start's grid. Reconstruct those two legs,
// checking each step again in the actual direction of travel. A wet path
// or a new wall still closes the route.
function backtrack(g,to){
  const job=g.trailBoxes?.job||g.trailBoxes?.pages.at(-1),s=g.space
  if(!job||![job.origin,job.red,job.blue,job.tin].includes(to))return
  const from={p:g.p,y:g.y},start=job.origin
  const stops=[from,job.red,job.blue,job.tin].filter(t=>t&&near(t.p,from.p,2.6))
  for(const stop of stops){
    const approach=walk(s,start,stop,540)
    if(!approach.points)continue
    const legs=approach.points.slice().reverse()
    if(to!==start){
      const onward=walk(s,start,to,540)
      if(!onward.points)return
      legs.push(...onward.points.slice(1))
    }
    const points=[from.p]
    let y=g.y
    for(const next of legs){
      const a=points.at(-1),steps=Math.ceil(dist(a,next)/walkingStep)
      for(let i=1;i<=steps;i++){
        const p=i===steps?next:lerp(a,next,i/steps),last=points.at(-1)
        const mid=lerp(last,p,.5),h=fieldStep(s,last,mid,y)
        y=h===undefined?undefined:fieldStep(s,mid,p,h)
        if(y===undefined)break
        points.push(p)
      }
      if(y===undefined)break
    }
    if(y!==undefined&&near(points.at(-1),to.p,1.2)&&Math.abs(y-to.y)<.6)return points
  }
}

// Optional tracing in the open journal only. The solver may retain the
// bearing when today's water or a new barricade breaks an old walk.
export function traceTrail(g,destination,radius=140,budget=1600,precise=false){
  const s=g.space
  if(!outside(g)||dist2(g.p,destination.p)>radius**2||!clearStop(s,destination))return
  const reach=(p,y)=>precise?near(p,destination.p,.7)&&straight(s,{p,y},destination):
    near(p,destination.p,1.58)&&Math.abs(y-destination.y)<.63&&
    s.cast(p,y+1.12,destination.p,destination.y+.3,.04)>.995
  const path=walkingRoute(s,g.p,g.y,destination.p,reach,budget,fieldStep)
  const via=!path.points
  if(via)path.points=backtrack(g,destination)
  if(!path.points)return
  if(precise&&!near(path.points.at(-1),destination.p,.02))path.points.push(destination.p)
  let metres=0,up=0,down=0,y=g.y
  const profile=[[0,y]]
  for(let i=1;i<path.points.length;i++){
    const p=path.points[i],h=s.ground(p,y)
    metres+=dist(path.points[i-1],p)
    up+=Math.max(0,h-y);down+=Math.max(0,y-h)
    y=h;profile.push([metres,y])
  }
  return {points:path.points,metres,up,down,profile,via}
}
