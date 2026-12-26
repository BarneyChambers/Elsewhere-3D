import {add,dist,dist2,facing,heading,sub,width} from '../geo.js'
import {items} from '../items.js'
import {onFlight} from '../stair-frame.js'
import {separation} from '../reunion.js'
import {localName} from './passbook.js'
import {campChoices,meetingRules} from './meet-story.js'
import {campKind,meeting} from './meet-record.js'
import {meetingWalk,walkBudget} from './meet-walk.js'

const {range}=meetingRules
const inRange=(a,b)=>dist2(a.p,b.p)<=range**2
const clear=(s,a,b,id)=>s.cast(a.p,a.y+1.12,b.p,b.y+1.09,.08,id)>.992
const waiting=a=>a.passbook?.watch?.open&&a.passbook.watch

export function meetingReason(g){
  const a=g.partner
  if(!a?.joined||!a.health||a.ride||a.travel||g.benchmark)return
  if(meeting(a))return meeting(a).cause
  const d=dist2(a.p,g.p)
  if(a.immersion>.34)return 'water'
  if(!a.follow&&(d>=5**2||Math.abs(g.y-a.y)>1.26||!clear(g.space,g,a)))
    return waiting(a)?.station?'station':'watch'
  if(!a.follow)return
  const why=separation(g,true,true)||separation(g)
  if(why)return why.kind==='transit'?'distance':why.kind
}

export function meetingProblem(g){
  const a=g.partner
  if(!a?.joined||!(a.health>0)||a.travel||a.ride||g.dead||g.health<=0||g.benchmark||
    !Object.hasOwn(campChoices,a.outfit))return 'Find your companion first.'
  if(g.flight||g.driving||g.board||g.helm||g.pilot||g.trainTrip||g.passenger||a.board||
    a.approach||a.vault||a.descent||a.support||g.air||g.support||g.seat||g.vault||g.descent)
    return 'Make the plan on foot, on solid ground.'
  if(!inRange(g,a)||!g.space.get(g.p)||!g.space.get(a.p))
    return 'Get within '+range+' m and wait for both sides to load.'
  if(g.swimming||g.space.water(g.p,g.y))return 'Call from dry ground on the bank.'
  const stairs=g.space.room(g.p,g.y)?.stairs
  if(stairs?.p&&onFlight(stairs,g.p,g.y))return 'Step onto a clear landing first.'
  if(a.stagger>0||a.attack>0||a.foe)return 'Give them a moment to get clear.'
  return ''
}

export function placeName(g,who){
  const s=g.space,{p,y}=who
  if(!s.get(p))return 'Last position'
  const room=s.room(p,y)
  if(room?.name)return localName(g,room.name)
  const metro=s.metro?.(p,y)
  if(metro){
    const name=s.get(p).underground?.find(f=>f.id===metro.id)?.name
    return localName(g,name||'Underground passage')
  }
  if(s.height(p)-y>2)return 'Lower level'
  const road=s.road?.(p)
  return localName(g,road?.name&&road.d<18?road.name:g.town||'Open ground')
}

export function nearbyThreat(g,site,radius=5){
  const danger=z=>{
    if(!z?.p||z.hp<=0||z.dead||dist2(z.p,site.p)>radius**2)return false
    const y=z.floorY??z.y??g.space.height(z.p)
    return Math.abs(site.y-y)<1.25&&g.space.cast(site.p,site.y+.91,z.p,y+.95,.14)>.99
  }
  if(g.enemies?.some(danger))return true
  if(g.raids?.actors)for(const z of g.raids.actors.values())if(danger(z))return true
  return false
}

function fireRisk(g,site){
  return g.shelter?.some(s=>(s.stage===1||s.stage===2)&&Math.abs(s.y-site.y)<1.5&&
    (dist2(s.p,site.p)<5**2||s.sites.some(f=>dist2(f.p,site.p)<5**2)))
}

function safeStop(g,site){
  const s=g.space,{p,y}=site
  if(!s.get(p)||!(Math.abs(s.ground(p,y)-y)<=.31)||s.water(p,y)||s.solid(p,y,.34,1.74))return false
  const room=s.room(p,y),stairs=room?.stairs
  if(stairs?.p&&onFlight(stairs,p,y,.12))return false
  if(!room&&!s.metro?.(p,y)&&Math.abs(s.height(p)-y)<1.25){
    const road=s.road?.(p)
    if(road?.feature&&road.d<width(road.feature.tags)*.5+.48)return false
  }
  if(g.mission?.tower&&dist2(p,g.mission.tower)<2.2**2)return false
  for(const b of g.structures)if(Math.abs(y-b.y)<.8&&dist2(b.p,p)<1.28**2&&
    (b.type==='bedroll'||b.type==='snare'||b.type==='fire'||b.type==='plot'))return false
  return !fireRisk(g,site)&&!nearbyThreat(g,site)
}

// Keep a meeting next to a specific piece of kit. A moved, packed or
// burning site must not silently turn into an arbitrary map coordinate.
export function siteProblem(g,t){
  const {site,anchor}=t
  if(!g.space.get(site.p))return 'away'
  if(anchor){
    const here=g.structures.find(b=>b.id===anchor.id)
    if(!here||here.type!==anchor.type||dist2(here.p,anchor.p)>.001**2||
      Math.abs(here.y-anchor.y)>.02||!clear(g.space,site,here,here.id))return 'site'
  }
  if(g.space.water(site.p,site.y))return 'flood'
  if(nearbyThreat(g,site))return 'danger'
  if(!safeStop(g,site))return 'site'
}

function routes(g,site,budget,anchor){
  const companion=meetingWalk(g,g.partner,site,budget)
  if(!companion)return
  const player=meetingWalk(g,g,site,budget)
  if(!player)return
  return {site,companion,player,anchor}
}

function halfway(g,budget){
  const a=g.partner,s=g.space
  const path=meetingWalk(g,a,g,budget)
  if(!path)return
  const d=path.at(-1).d
  // Prefer the centre of the walk over the centre of the map. If the
  // middle is a flight, choose a landing, never the space above the well.
  const steps=path.filter(q=>!q.wet&&q.d>1.18&&dist2(q.p,g.p)>.18**2)
  steps.sort((u,v)=>Math.abs(u.d-d*.5)-Math.abs(v.d-d*.5)||v.d-u.d)
  let attempts=0
  for(const q of steps){
    if(!safeStop(g,q))continue
    const room=s.room(q.p,q.y),name=placeName(g,q)
    const title=room?.stairs?'Landing · '+name:name
    const site={p:q.p.slice(),y:q.y,name:localName(g,title)}
    const rest=meetingWalk(g,g,site,budget)
    if(rest)return {site,companion:path.slice(0,path.indexOf(q)+1),player:rest}
    if(++attempts>=4||budget.cells<=0||budget.samples<=0)break
  }
}

function camps(g,budget){
  const a=g.partner,preference=campChoices[a.outfit],candidates=[]
  for(const b of g.structures){
    const rank=preference.indexOf(campKind(b.type))
    if(rank<0||!inRange(a,b)||!inRange(g,b)||!g.space.get(b.p)||
      typeof b.id!=='string'||!/^[A-Za-z0-9_./-]{1,80}$/.test(b.id))continue
    const d=dist(a.p,b.p)+dist(g.p,b.p)
    if(d>Math.max(42,dist(a.p,g.p)+32))continue
    candidates.push({b,cost:d+rank*4})
  }
  candidates.sort((u,v)=>u.cost-v.cost||u.b.id.localeCompare(v.b.id))
  for(const {b} of candidates.slice(0,6)){
    const angle=heading(sub(g.p,b.p))
    let trials=0
    for(let i=0;i<12;i++){
      const p=add(b.p,facing(angle+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/6),1.72)
      if(dist2(p,a.p)<1.2**2||!g.space.get(p))continue
      const y=g.space.ground(p,b.y),spot={p,y}
      if(!Number.isFinite(y)||Math.abs(y-b.y)>.68||!safeStop(g,spot)||!clear(g.space,spot,b,b.id))continue
      const name=localName(g,items[b.type].name+' · '+placeName(g,spot))
      const anchor={id:b.id,type:b.type,p:b.p.slice(),y:b.y}
      const result=routes(g,{p,y,name},budget,anchor)
      if(result)return result
      if(++trials>=2||budget.cells<=0||budget.samples<=0)break
    }
    if(budget.cells<=0||budget.samples<=0)break
  }
}

export function proposeMeeting(g,mode){
  const problem=meetingProblem(g)
  if(problem)return {problem}
  const a=g.partner,old=meeting(a),cause=meetingReason(g)
  if(old&&['walking','ready'].includes(old.phase))return {problem:'Finish or cancel the current meeting first.'}
  if(mode==='retry'&&!old)return {problem:'There is no stopped walk to check.'}
  if(!cause)return {problem:'Already nearby. Talk to them in person.'}
  if(nearbyThreat(g,a,4))return {problem:'Help them clear the danger first.'}
  const budget=walkBudget()
  let plan
  if(mode==='camp')plan=camps(g,budget)
  if(mode==='half')plan=halfway(g,budget)
  if(mode==='retry'&&old&&!siteProblem(g,old))plan=routes(g,old.site,budget,old.anchor)
  if(!plan)return {problem:mode==='camp'?'No camp with a clear walk from both sides. Try a halfway point.':
    mode==='retry'?'The old spot is still cut off. Check the path or choose a different place.':
    cause==='water'?'No clear bank or dry crossing. Try a bridge or come closer to shore.':
    'No clear route for both walkers. Open a path or move to a clear landing.'}
  const watch=waiting(a),origin=old?.origin||(watch&&dist2(a.p,watch.p)<6**2?watch.name:placeName(g,a))
  return {...plan,cause,origin}
}
