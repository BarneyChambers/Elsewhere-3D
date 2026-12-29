import {add,dist2,heading,normal,lerp} from './geo.js'
import {sit,stand,seatApproach,seatWeight} from './seating.js'
import {walkStep} from './walking-route.js'
import {withinReach} from './vicinity.js'

// The public court owns one lead gathering. No second table or distant
// copy is reserved. Keep the three most recent arrangements across saves.
const owners=new WeakMap(),occupied=new WeakSet()
export const meetingMode=g=>g.mode==='explore'&&!g.guest&&!g.coopWorld&&!g.coopLive&&!g.replica&&
  !g.serverReplica&&!g.benchmark&&!g.otherSimulation&&!g.metroParty&&g.roadSeat==null&&g.seatId==null
export const gatheringTrigger=n=>'EVP'+String(n+77).padStart(3,'0')
const windowAt=t=>Math.floor((t%1440-480)/45)
const begins=t=>Math.floor(t/1440)*1440+480+45*windowAt(t)
const closed=(t,x)=>t<x.at||t>=x.start+45
const only=(o,keys)=>o&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))

export function validGathering(g){
  const s=g.gathering
  if(s===undefined)return true
  if(!only(s,['seed','site','active','recent'])||s.seed!==g.seed||g.mode!=='explore'||
    typeof s.site!=='string'||s.site.length>512||!s.site.endsWith('/square')||
    !Array.isArray(s.recent)||s.recent.length>3)return false
  const entries=s.active===null?s.recent:[...s.recent,s.active]
  let last=-1
  for(const r of entries){
    if(!only(r,['start','at','time','chair','number','trigger','side','lane','neighbours','choice','outcome'])||
      !Number.isFinite(r.time)||r.time<0||!Array.isArray(r.lane)||r.lane.length!==4||
      ![0,1,2,3].every(i=>Number.isFinite(r.lane[i]))||
      Math.abs(Math.hypot(r.lane[2]-r.lane[0],r.lane[3]-r.lane[1])-1.39)>1e-6||
      !Number.isFinite(r.at)||r.at<0||r.start!==begins(r.at)||r.start<=last||
      r.number!==windowAt(r.at)||r.trigger!==gatheringTrigger(r.number)||
      r.number<0||r.number>=16||![1,-1].includes(r.side)||
      !['join','watch','leave'].includes(r.choice)||!Array.isArray(r.neighbours)||r.neighbours.length!==2||
      typeof r.chair!=='string'||!r.chair.startsWith(s.site+'/cafe/')||
      !/^[0-9]+[/]chair[/][012]$/.test(r.chair.slice(s.site.length+6)))return false
    const table=r.chair.slice(0,-1)
    const expected=[0,1,2].map(i=>table+i).filter(id=>id!==r.chair)
    if(r.neighbours[0]!==expected[0]||r.neighbours[1]!==expected[1])return false
    if(r===s.active){
      if(r.outcome!==null||r.choice==='leave')return false
    }else if(!['declined','expired','released'].includes(r.outcome)||
      (r.choice==='leave')!==(r.outcome==='declined'))return false
    last=r.start
  }
  return true
}

export function attachGathering(g,d){
  if(!meetingMode(g)||d.seed!==g.seedInt)return
  const chairs=d.fixtures.filter(f=>f.meeting&&f.type==='seat')
  if(!chairs.length)return
  const roster=owners.get(g)||new Map()
  for(const seat of chairs){
    const {number,table}=seat.meeting
    if(number<0)continue
    const group=chairs.filter(c=>c.meeting.table===table&&c!==seat).sort((a,b)=>a.id<b.id?-1:1)
    if(group.length===2)roster.set(number,{d,seat,group})
  }
  owners.set(g,roster)
}

export function detachGathering(g,key){
  const roster=owners.get(g)
  if(!roster)return
  for(const [i,entry] of roster)if(entry.d.key===key){
    if(g.gathering?.active?.number===i)finish(g,'released')
    roster.delete(i)
  }
  if(!roster.size)owners.delete(g)
}

export function leaveGathering(g){
  finish(g,'released')
  owners.delete(g)
}

function line(s,from,to,y){
  const h=walkStep(s,from,to,y)
  return Number.isFinite(h)&&Number.isFinite(walkStep(s,to,from,h))
}

// This is also the cold owner witness. Check both access directions, the
// stand-up spot, each neighbour and a clear path back to the public aisle.
export function courtAccess(s,f,group){
  const n=normal(f.front),foot=add(f.p,f.front,f.depth*.5+.438)
  const y=s.ground(foot,f.floor)
  if(!Number.isFinite(y)||Math.abs(y-f.floor)>.24||!line(s,foot,foot,y))return
  const lanes=[]
  for(const sign of [-1,1]){
    const p=add(f.p,n,1.13*sign),exit=add(f.p,n,2.52*sign)
    const floor=s.ground(p,y)
    const {spot}=seatApproach(s,p,floor,null,f)
    if(!spot||!Number.isFinite(floor)||!line(s,p,exit,floor)||!line(s,p,spot,floor))return
    lanes.push({p,y:floor,exit,sign,spot})
  }
  const people=[]
  for(const seat of group){
    const p=add(seat.p,seat.front,seat.depth*.5+.438),h=s.ground(p,seat.floor)
    if(!Number.isFinite(h)||Math.abs(h-seat.floor)>.24||!line(s,p,p,h))return
    people.push({p,y:h,yaw:heading(seat.front),seat,model:people.length*3})
  }
  return {lanes,people,foot}
}

function finish(g,outcome){
  const s=g.gathering
  if(!s?.active)return
  if(occupied.has(g)&&g.seat?.seat?.id===s.active.chair)stand(g,true)
  const recent=[...s.recent.slice(-2),{...s.active,outcome}]
  g.gathering={...s,recent,active:null}
  occupied.delete(g)
}

function repeated(s,n,t){
  return s?.recent.some(x=>x.start>=begins(t)||x.number===n&&t-x.at<1440)
}

export function nextMeeting(g){
  if(!meetingMode(g)||g.dead||!g.ready||g.room||g.driving||g.helm||g.air||g.pilot||g.flight||g.passenger||
    g.trainTrip||g.swimming||g.seat||g.interaction||g.placement)return {reason:'Step outside on foot to look for a gathering.'}
  if(g.gathering?.active)return {reason:'You are at a gathering already.'}
  const number=windowAt(g.clock)
  if(!Number.isInteger(number)||number<0||number>=16)return {reason:'The neighbours meet between 08:00 and 20:00.'}
  if(g.rain>.9||g.snow>.6)return {reason:'The neighbours are waiting for the weather to clear.'}
  if(repeated(g.gathering,number,g.clock))return {reason:'You have already visited this gathering. Try again later.'}
  return {start:begins(g.clock),number}
}

function lookup(g){
  const roster=owners.get(g)
  if(!roster||!meetingMode(g)||g.dead||g.room||g.driving||g.helm||g.air||g.pilot||g.flight||
    g.passenger||g.trainTrip||g.swimming||g.rain>.9||g.snow>.6)return
  const n=windowAt(g.clock),row=roster.get(n)
  if(!row||g.space.sectors.get(row.d.key)!==row.d||dist2(g.p,row.seat.p)>60**2)return
  const {d,seat,group}=row,{site}=seat.meeting
  if(!d.fixtures.includes(seat)||group.some(o=>!d.fixtures.includes(o)))return
  const s=g.gathering,r=s?.active
  if(s&&(s.site!==site||s.seed!==g.seed))return
  if(r){
    const u=normal(seat.front),entry=add(seat.p,u,1.13*r.side),exit=add(seat.p,u,2.52*r.side)
    if([...entry,...exit].some((n,i)=>n!==r.lane[i]))return
    if(closed(g.clock,r)||r.number!==n||r.chair!==seat.id||group.some((o,i)=>r.neighbours[i]!==o.id))return
  }else if(repeated(s,n,g.clock))return
  if(g.seat&&g.seat.seat!==seat)return
  return row
}

export function updateGathering(g){
  const r=g.gathering?.active
  if(!r||!meetingMode(g))return
  if(closed(g.clock,r)){finish(g,'expired');return}
  const row=lookup(g)
  if(!row||dist2(g.p,row.seat.p)>4**2||!courtAccess(g.space,row.seat,row.group)){
    finish(g,'released')
  }else if(occupied.has(g)&&!g.seat)finish(g,'released')
}

export function gatheringActors(g){
  const row=lookup(g)
  if(!row)return []
  const access=courtAccess(g.space,row.seat,row.group)
  if(!access)return []
  if(!g.gathering?.active)return access.people
  const time=Math.max(0,g.time-g.gathering.active.time),weight=seatWeight('enter',time)
  return access.people.map(({p,y,seat,yaw,model})=>({
    p:lerp(p,add(seat.p,seat.front,seat.depth*.5-.13),weight),y:y+(seat.y-.46-y)*weight,
    yaw,model,arrival:Math.min(1,time)
  }))
}

// The two neighbours own their chairs. Until the player accepts, the
// third remains an ordinary seat, including from the front of the table.
export function gatheringSeat(g,f){
  const row=lookup(g)
  if(!row||row.seat!==f&&!row.group.includes(f))return f.name
  const access=courtAccess(g.space,row.seat,row.group)
  if(!access)return f.name
  if(row.seat!==f||g.gathering?.active)return
  if(!seatApproach(g.space,g.p,g.y,g.room,f).spot)return
  return access.lanes.some(l=>dist2(g.p,l.p)<.59**2)?
    'Sit alone · Cycle choices to join':'Sit alone · Step to either side of the chair to join'
}

export function welcomeMeeting(g,id){
  const row=lookup(g)
  if(row?.seat.id===id&&courtAccess(g.space,row.seat,row.group))
    return g.message('Walk to the side of the spare chair under the parasol. Look down to join.',7)
  g.message('The meeting is unavailable. Check for an open aisle or come back later.',6)
}

function offer(g){
  const row=lookup(g)
  if(!row||g.seat||dist2(g.p,row.seat.p)>2.4**2||!withinReach(g,row.seat))return
  const {seat,group}=row,access=courtAccess(g.space,seat,group)
  if(!access)return
  const active=g.gathering?.active
  const nearby=access.lanes.find(l=>dist2(g.p,l.p)<.59**2)
  if(!nearby&&(!active||dist2(g.p,access.foot)>.45**2))return
  const side=active?.side??nearby.sign,phase=active?.choice??'new'
  const id=JSON.stringify([g.seed,gatheringTrigger(seat.meeting.number),seat.id,begins(g.clock),side,phase])
  const lane=access.lanes.find(l=>l.sign===side)
  return {item:{id,p:seat.p,y:seat.y},seat,group,side,phase,lane}
}

export function gatheringChoices(g,push){
  const o=offer(g)
  if(!o)return
  const {item,phase}=o
  if(phase==='new'){
    push(item,'courtJoin','Join the neighbours')
    push(item,'courtWatch','Watch them set out chairs')
  }
  if(phase==='join')push(item,'courtSit','Take your folding chair')
  push(item,'courtLeave',phase==='new'?'No thanks':'Leave the gathering')
}

export function answerGathering(g,item,action){
  const o=offer(g)
  if(!o||o.item.id!==item?.id)return false
  const {seat,group,phase,side}=o
  if(phase!=='new'){
    if(action==='courtSit'&&phase==='join'&&sit(g,seat)){occupied.add(g);return true}
    if(action!=='courtLeave')return false
    finish(g,'released')
    g.message('All three seats are free again.')
    return true
  }
  const choice={courtJoin:'join',courtWatch:'watch',courtLeave:'leave'}[action]
  if(!choice)return false
  const {site,number}=seat.meeting
  const active={chair:seat.id,neighbours:group.map(c=>c.id),number,trigger:gatheringTrigger(number),side,choice,
    at:g.clock,time:g.time,lane:[...o.lane.p,...o.lane.exit],start:begins(g.clock),outcome:null}
  g.gathering={seed:g.seed,site,active,recent:g.gathering?.recent||[]}
  if(choice==='leave')finish(g,'declined')
  g.message(choice==='leave'?'The neighbours fold up and move on.':choice==='watch'?
    'They saved one spare seat. Walk away whenever you like.':
    'They put out a folding chair for you. Sit down or leave when you like.',6)
  return true
}
