import {walkingRoute} from './walking-route.js'
import {noteWatch} from './crew/passbook.js'
import {callIndex,meeting,stopMeeting} from './crew/meet-record.js'
import {meetingRules} from './crew/meet-story.js'

// This information is derived from current positions and loaded collision
// data. Never write a route, role, inventory or healing change to the actor.
const guidance={
  distance:'Return to their last position on the map.',
  gate:'Find the gate or door, open a path and wait on the same side.',
  stairs:'Meet on the same stair landing.',
  water:'Meet at the bank. Look for a bridge or a shallower crossing.',
  blocked:'Go back along your route and lead them around the obstacle.',
  transit:'Wait nearby before boarding.'
}
const gap=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1])

function barrier(g,a,trip,thorough){
  const s=g.space,d=gap(g.p,a.p),rise=Math.abs(a.y-g.y)
  if(d>100||s?.get&&!s.get(a.p))return 'distance'
  if(g.swimming||a.immersion>.34)return 'water'
  if(rise>1.26&&(s?.room?.(a.p,a.y)?.stairs||s?.room?.(g.p,g.y)?.stairs))return 'stairs'
  if(d>24&&!thorough)return 'distance'
  if(s?.cast){
    const hit={}
    if(s.cast(g.p,g.y+1,a.p,a.y+1,.24,undefined,false,false,undefined,undefined,hit)<.991){
      if(hit.wall?.door||hit.wall?.fence||hit.wall?.step?.gate)return 'gate'
      return rise>1.26?'stairs':'blocked'
    }
  }
  if(s?.water){
    const segments=Math.ceil(d/.65)
    for(let i=1;i<segments;i++){
      const t=i/segments,p=g.p.map((x,j)=>x+(a.p[j]-x)*t)
      if(s.water(p,g.y+(a.y-g.y)*t))return 'water'
    }
  }
  if(rise>1.26)return 'blocked'
  if(d>24)return 'distance'
  if(d>=15)return 'transit'
  if(!trip&&a.stuck>1.5&&d>3.27)return 'blocked'
  return null
}

// The short status path runs on the HUD. Probe gates and shorelines only
// when someone has stopped, or when a new travel request must be checked.
export function separation(g,trip=false,thorough=false){
  const a=g.partner
  if(trip&&meeting(a))return {kind:'meeting',hint:'Finish the meeting or choose Travel alone to cancel it and leave them on watch.'}
  if(!a?.joined||!a.follow||a.ride||a.health<=0)return null
  if(!trip&&!(a.stuck>1.5)){
    const d=gap(g.p,a.p)
    if(d<15)return null
    const kind=d>24?'distance':'transit'
    return {kind,hint:guidance[kind]}
  }
  const kind=barrier(g,a,trip,thorough)
  return kind?{kind,hint:guidance[kind]}:null
}

export function departureProblem(g){
  const split=separation(g,true)
  if(!split)return ''
  return g.partner.name+' cannot board with you. '+split.hint
}

// Run this only on a direct request, never during a simulation tick. First
// look for a dry position in speaking range on the right level. If a locked
// gate or channel makes that impossible, stop at the last clear approach.
export function meetingPoint(g,requested=false){
  const {space:s,partner:a}=g
  const why=separation(g,true,requested)||separation(g)||
    requested&&a?.joined&&!a.ride&&{kind:'distance',hint:guidance.distance}
  if(!why||!requested&&why.kind==='distance'||gap(g.p,a.p)>meetingRules.range||
    !s?.get?.(g.p)||!s.get(a.p)||s.water(g.p,g.y))return null
  const near=(p,y)=>gap(p,a.p)<2.2&&Math.abs(y-a.y)<.8&&s.cast(p,y+1.2,a.p,a.y+1.2,.1)>.991
  const path=walkingRoute(s,g.p,g.y,a.p,near,540)
  if(path.p)return {...path,...why,near:true}
  const d=gap(g.p,a.p),steps=Math.ceil(d/.36)
  let last=g.p,h=g.y
  const points=[last.slice()]
  for(let i=1;i<=steps;i++){
    const p=g.p.map((x,j)=>x+(a.p[j]-x)*i/steps)
    if(!s.get(p))break
    const level=s.ground(p,h)
    if(!Number.isFinite(level)||Math.abs(level-h)>.4||s.water(p,level)||s.solid(p,level,.34,1.74))break
    const moved=s.move(last,p.map((v,j)=>v-last[j]),h,.34,1.74)
    if(gap(moved,p)>.001)break
    points.push(p)
    last=p
    h=level
  }
  if(points.length===1)return null
  return {...why,near:false,points,p:last,y:h,visits:path.visits}
}

export function pinMeeting(g){
  const plan=meetingPoint(g,true)
  if(!plan)return false
  g.marker=plan.p.slice()
  g.route=plan.points.length>1?plan.points.map(p=>p.slice()):null
  g.directions=g.routePlan=null
  return true
}

export const stationRevision=a=>meeting(a)?callIndex(a):undefined
export function waitAtStop(g,confirmed,revision){
  if(confirmed!==true||!departureProblem(g)||stationRevision(g.partner)!==revision)return false
  const a=g.partner
  stopMeeting(a)
  a.follow=false
  noteWatch(g,a,g.space?.road?.(a.p)?.name||g.space?.room?.(a.p,a.y)?.name||g.town,true)
  a.trail=[]
  a.stuck=0
  g.log?.(a.name+' is waiting where you left them. Open Crew to find them.')
  return true
}

// A UI confirmation is for this companion at this particular station.
// The owner repeats the proximity and separation checks on live terrain.
export function stationWait(g,id,source,revision){
  if(!source||!id||g.partner?.id!==id||g.serverReplica||g.dead||g.health<=0||g.helm||g.swimming||
    g.driving||g.passenger||g.pilot||g.trainTrip||g.flight||g.board)return false
  const fixture=g.space.nearby(g.p,'fixtures',3.75,g.room).find(f=>f.id===source&&f.type==='transit')
  if(!fixture||fixture.viewing||fixture.metro||fixture.levels&&fixture.level!==1||
    !Number.isFinite(fixture.y)||!(gap(g.p,fixture.p)<=3.75)||!(Math.abs(g.y+1.29-fixture.y)<=2.5))return false
  return waitAtStop(g,true,revision)
}

// Input and action acknowledgements are separate. A successful order can
// be acknowledged one frame before the slower companion channel arrives.
export function confirmedWait(replica,frame){
  const seq=replica.crewWait
  if(!seq||!(frame.actionAck>=seq))return false
  const denied=frame.decisions?.some(([order,ok])=>order===seq&&!ok)
  if(!denied&&!Object.hasOwn(frame.data,'partner'))return false
  delete replica.crewWait
  return true
}
