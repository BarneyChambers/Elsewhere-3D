import {add,dist,dist2,facing,heading,lerp,segDist2,sub} from '../geo.js'
import {onFlight,route as stairLane} from '../stair-frame.js'
import {walkingRoute,walkStep} from '../walking-route.js'

// Count both search cells and detailed capsule samples across all
// alternatives on a single request. No search survives a failed order.
export const walkBudget=()=>({cells:2140,samples:4300})
const radius=.334,stride=.27
const mark=(p,y,d=0)=>({p:p.slice(),y,d})
const first=(s,start)=>mark(start.p,s.ground(start.p,start.y))
const close=(point,h)=>Math.abs(point.y-h)<.44
const last=path=>path.at(-1)

// A walkable floor can still be a poor place to walk. Check dry fire
// rings and triggered mats again if they are serviced after confirmation.
function hazards(g){
  const list=[]
  for(const b of g.structures)if((b.type==='snare'||b.type==='fire'&&b.until>g.clock)&&
    dist2(b.p,g.p)<=240**2)list.push({p:b.p,y:b.y,r:1.22**2})
  for(const s of g.shelter||[])if(s.stage===1||s.stage===2)
    for(const {p} of [s,...s.sites])list.push({p,y:s.y,r:5**2})
  return list
}
function exposed(list,from,p,y){
  for(const b of list){
    if(Math.abs(b.y-y)>1.45)continue
    const d=dist2(b.p,p)
    if(d<b.r&&d<=dist2(b.p,from))return true
  }
  return false
}
export function riskAhead(g,a,{path,i}){
  const list=hazards(g)
  if(!list.length)return false
  let from=a.p
  for(let n=i;n<path.length&&path[n].d-path[i].d<1.56;n++){
    const {p,y}=path[n]
    if(exposed(list,from,p,y))return true
    from=p
  }
  return false
}

function leg(s,path,p,budget,step=stride){
  const a=last(path),distance=dist(a.p,p),n=Math.ceil(distance/step)
  if(budget.samples<n||a.d+distance>148)return false
  for(let i=1;i<=n;i++){
    budget.samples--
    const q=i===n?p:lerp(a.p,p,i/n),previous=last(path)
    const h=walkStep(s,previous.p,q,previous.y,radius)
    if(!Number.isFinite(h)||exposed(budget.hazards,previous.p,q,h))return false
    path.push(mark(q,h,a.d+i*distance/n))
  }
  return true
}

function across(s,start,end,budget,limit=940){
  const branch=[start]
  if(leg(s,branch,end.p,budget)&&close(last(branch),end.y))return branch
  if(!budget.cells||!budget.samples)return
  const near=(p,h)=>dist2(p,end.p)<1.17**2&&close(end,h)&&
    leg(s,[mark(p,h)],end.p,budget)
  const cross=budget.hazards.length?(s,from,p,y)=>{
    const h=walkStep(s,from,p,y)
    if(h!==undefined&&!exposed(budget.hazards,from,p,h))return h
  }:walkStep
  const result=walkingRoute(s,start.p,start.y,end.p,near,Math.min(limit,budget.cells),cross)
  budget.cells-=result.visits
  if(!result.points)return
  const path=[start]
  for(let i=1;i<result.points.length;i++)if(!leg(s,path,result.points[i],budget))return
  if(leg(s,path,end.p,budget)&&close(last(path),end.y))return path
}

// The two ends of a return stair can occupy one map square. Follow the
// actual centreline and verify every riser instead of using a 2D shortcut.
// A restored walker may already be halfway round a spiral.
function flight(s,stairs,start,sign,height,budget){
  for(const side of stairs.kind==='fork'?[-1,1]:[-1]){
    const points=stairLane(stairs,sign,side)
    let index=1,path
    if(onFlight(stairs,start.p,start.y)){
      let best=Infinity
      for(let i=1;i<points.length;i++){
        const d=segDist2(start.p,points[i-1],points[i])
        if(d<best){best=d;index=i}
      }
      path=[start]
    }else{
      const approach=mark(points[0],s.ground(points[0],start.y))
      path=across(s,start,approach,budget,310)
      if(!path)continue
    }
    while(index<points.length&&leg(s,path,points[index],budget,.104))index++
    if(index===points.length&&close(last(path),height))return path
  }
}

function byStairs(s,stairs,start,end,budget){
  const sign=Math.sign(end.y-start.y),from=(start.y-stairs.y)/stairs.rise
  const level=sign>0?Math.floor(from+.00001):Math.ceil(from-.00001)
  const to=Math.round((end.y-stairs.y)/stairs.rise),count=(to-level)*sign
  if(!Number.isInteger(count)||count<1||count>8||to<0||to>=stairs.levels)return
  const path=[start]
  for(let i=1;i<=count;i++){
    const height=stairs.y+(level+i*sign)*stairs.rise
    const run=flight(s,stairs,last(path),sign,height,budget)
    if(!run)return
    path.push(...run.slice(1))
  }
  const exit=across(s,last(path),end,budget,320)
  if(exit)return path.concat(exit.slice(1))
}

// A stranded swimmer may climb out at the nearest clear bank. Search in
// expanding rings, breaking ties towards the caller. No new swim can begin
// on this order and the route can never leave dry land a second time.
function shore(s,start,end,budget){
  const angle=heading(sub(end.p,start.p)),rays=[]
  for(let i=0;i<16;i++){
    const offset=(i%2?1:-1)*Math.ceil(i/2)*Math.PI/8
    rays.push({u:facing(angle+offset),path:[start]})
  }
  for(let n=1;n<=20;n++)for(const ray of rays){
    if(!ray.path||budget.samples<=0)continue
    budget.samples--
    const prev=last(ray.path),p=add(start.p,ray.u,n*stride)
    const y=s.get(p)&&s.ground(p,prev.y)
    if(!Number.isFinite(y)||!close(prev,y)||s.solid(p,y,radius,1.74)||exposed(budget.hazards,prev.p,p,y)||
      dist2(s.move(prev.p,sub(p,prev.p),prev.y,radius,1.74),p)>.001**2){
      ray.path=null
      continue
    }
    const q=mark(p,y,n*stride)
    ray.path.push(q)
    if(!s.water(p,y))return ray.path
    q.wet=true
  }
}

export function meetingWalk(g,start,end,budget=walkBudget()){
  const s=g.space
  if(!s.get(start.p)||!s.get(end.p)||s.water(end.p,end.y)||dist2(start.p,end.p)>100**2)return
  const origin=first(s,start)
  if(!Number.isFinite(origin.y))return
  budget.hazards??=hazards(g)
  const wet=s.water(start.p,origin.y)
  if(!wet&&!close(start,origin.y))return
  if(wet)origin.wet=true
  const bank=wet&&shore(s,origin,end,budget)
  if(wet&&!bank)return
  const from=bank?last(bank):origin
  const room=s.room(from.p,from.y),stairs=room?.stairs
  const runs=stairs?.p&&Math.abs(from.y-end.y)>.41&&s.room(end.p,end.y)?.stairs?.id===stairs.id
  const path=runs?byStairs(s,stairs,from,end,budget):across(s,from,end,budget)
  if(path)return bank?bank.concat(path.slice(1)):path
}

// At most one small step on the cached route per simulation update. A
// door, vehicle, moving waterline or changed support invalidates the way.
export function footProblem(g,a,next){
  const s=g.space
  if(!s.get(a.p)||!s.get(next.p))return 'away'
  const h=s.ground(a.p,a.y),y=s.ground(next.p,h)
  if(!Number.isFinite(h)||!Number.isFinite(y)||!close(next,y)||Math.abs(h-y)>.43||
    dist2(a.p,next.p)>.42**2)return 'closed'
  if(s.water(next.p,y)&&!(next.wet&&s.water(a.p,h)))return 'flood'
  if(s.solid(next.p,y,.297,1.65)||dist2(s.move(a.p,sub(next.p,a.p),a.y,.29,1.65),next.p)>.003**2)
    return 'closed'
}
