import {dist,dist2} from '../geo.js'
import {keyName} from '../key-bindings.js'
import {floorCue} from '../map-bearing.js'
import {bookOf,clearMemory,endWatch,localName,noteWatch} from './passbook.js'
import {callIndex,localEcho,meeting,stopMeeting} from './meet-record.js'
import {meetingRules} from './meet-story.js'
import {nearbyThreat,placeName,proposeMeeting,siteProblem} from './meet-sites.js'
import {footProblem,meetingWalk,riskAhead} from './meet-walk.js'

const paths=new WeakMap()
const explanations={
  closed:'Path blocked. Check doors and stairs.',
  danger:'Danger nearby. Clear the way.',
  flood:'Water in the way. Try a dry crossing.',
  site:'Meeting spot changed. Pick another.',
  away:'Return to the area to check the walk.',
  hurt:'Hurt on the way. Check on them.'
}
export const paused=t=>Object.hasOwn(explanations,t.phase)
export const delayReason=t=>explanations[t.phase]
const pair=p=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])
const close=(p,q,r)=>pair(p)&&dist2(p,q)<=r*r
const near=(who,p,y)=>close(p,who.p,.66)&&Number.isFinite(y)&&Math.abs(y-who.y)<.62
export const sameStart=(g,r)=>r.following===g.partner.follow&&near(g,r.caller,r.callerY)&&
  near(g.partner,r.start,r.startY)
const cache=(agreement,path)=>paths.set(agreement,{path,i:1,next:0})

// The preview is disposable. Only the exact actor and the iteration of
// this agreement may confirm. The host calculates both walks itself.
export function previewMeeting(g,mode){
  const plan=proposeMeeting(g,mode)
  if(plan.problem)return plan
  const {site,anchor}=plan,a=g.partner
  const request={cmd:'crewMeet',k:mode,source:a.id,sequence:callIndex(a),following:a.follow,
    caller:g.p.slice(),callerY:g.y,start:a.p.slice(),startY:a.y,
    point:site.p.slice(),height:site.y,anchor:anchor?.id??null}
  return {...plan,request}
}
export const stopRequest=a=>({cmd:'crewMeet',k:'stop',source:a.id,sequence:callIndex(a)})

export function leaveOnWatch(g,a){
  stopMeeting(a)
  a.follow=false
  noteWatch(g,a,placeName(g,a))
}
export function crewMeet(g,request){
  const a=g.partner
  if(g.serverReplica||g.dead||g.health<=0||!a?.joined||a.health<=0||request?.cmd!=='crewMeet'||
    request.source!==a.id||request.sequence!==callIndex(a)||g.trainTrip)return false
  if(request.k==='stop'){
    if(!meeting(a))return false
    leaveOnWatch(g,a)
    g.log(a.name+' is holding position. Find them in Crew.')
    g.message(a.name+' will stay where they are.')
    return true
  }
  if(!['camp','half','retry'].includes(request.k)||!sameStart(g,request)||!pair(request.point)||
    !Number.isFinite(request.height)||request.sequence>=Number.MAX_SAFE_INTEGER||
    request.anchor!==null&&(typeof request.anchor!=='string'||request.anchor.length>80))return false
  const plan=proposeMeeting(g,request.k)
  if(plan.problem||!close(request.point,plan.site.p,.34)||Math.abs(request.height-plan.site.y)>.18||
    (plan.anchor?.id??null)!==request.anchor){
    g.message(plan.problem||'The meeting place changed. Check both walks again.',5,'crewAction')
    return false
  }
  const {site,anchor,cause,origin,companion}=plan
  clearMemory(a)
  a.follow=false;a.trail=[];a.stuck=0
  endWatch(g,a)
  const log=bookOf(a).meetings??={sequence:0,history:[]}
  log.sequence++
  log.active={day:g.day,site,cause,origin,phase:'walking',...(anchor&&{anchor})}
  cache(log.active,companion)
  g.log(a.name+' will meet you at '+site.name+'.')
  g.message('Meeting agreed · '+site.name,4,'crewAction')
  return true
}

export function pauseMeeting(g,a,phase){
  const t=meeting(a)
  if(!t||g.serverReplica||paused(t))return
  t.phase=phase
  paths.delete(t)
  a.speed=0;a.velocity=[0,0]
  if(phase!=='hurt')g.message(a.name+' stopped · '+delayReason(t),4,'crewAction')
}

// A path exists only in the owner's runtime. A reload must earn it again.
// Only one search is allowed on restoration. A changed route then waits
// for the player to check the walk or agree a new place.
export function meetingStep(g,a,t,guard){
  if(g.serverReplica||paused(t))return
  if(guard)return pauseMeeting(g,a,'danger')
  let route=paths.get(t)
  if(!route||g.time>=route.next){
    const problem=siteProblem(g,t)||(nearbyThreat(g,a,3.5)?'danger':'')
    if(problem)return pauseMeeting(g,a,problem)
    if(!route){
      const path=t.phase==='ready'?[]:meetingWalk(g,a,t.site)
      if(!path)return pauseMeeting(g,a,'closed')
      cache(t,path);route=paths.get(t)
    }
    if(t.phase==='walking'&&riskAhead(g,a,route))return pauseMeeting(g,a,'danger')
    route.next=g.time+.38
  }
  if(t.phase==='ready'){
    if(dist2(a.p,t.site.p)>.5**2||Math.abs(a.y-t.site.y)>.65)pauseMeeting(g,a,'site')
    return
  }
  const {path}=route
  while(route.i<path.length&&dist2(a.p,path[route.i].p)<.026**2)route.i++
  if(route.i>=path.length){
    if(dist2(a.p,t.site.p)>.15**2||Math.abs(a.y-t.site.y)>.54)return pauseMeeting(g,a,'closed')
    t.phase='ready'
    route.path=[]
    g.message(a.name+' is waiting at '+t.site.name,4,'crewAction')
    return
  }
  const q=path[route.i],problem=footProblem(g,a,q)
  if(problem)return pauseMeeting(g,a,problem)
  return {p:q.p,stop:0}
}

export function atMeeting(g,a,t){
  return t.phase==='ready'&&dist2(g.p,t.site.p)<=meetingRules.reach**2&&Math.abs(g.y-t.site.y)<.87&&
    dist2(a.p,t.site.p)<.6**2&&Math.abs(a.y-t.site.y)<.7&&!g.swimming&&!g.air&&!g.vault&&!a.foe&&
    !siteProblem(g,t)&&g.space.cast(g.p,g.y+1.21,t.site.p,t.site.y+1.18,.063)>.992
}

export const meetingReply=(a,choice)=>'meet'+choice+'/'+callIndex(a)
export function answerMeeting(g,a,option){
  const t=meeting(a)
  const choice=['walk','hold','early'].find(k=>meetingReply(a,k)===option)
  if(!t||!choice||a.health<=0)return false
  const here=atMeeting(g,a,t)
  if(choice==='early'?here:!here)return false
  if(g.serverReplica)return true
  const {history}=a.passbook.meetings
  const echo=choice!=='early'&&localEcho(g,a,t.site)
  stopMeeting(a)
  clearMemory(a)
  if(choice==='hold')leaveOnWatch(g,a)
  else a.follow=true
  if(choice!=='early'){
    const record={day:g.day,cause:t.cause,origin:t.origin,site:t.site,decision:choice}
    if(echo)record.echo={kind:echo.kind,name:localName(g,echo.name)}
    if(!a.settled)record.early=true
    history.unshift(record)
    if(history.length>meetingRules.history)history.pop()
    a.passbook.event='meeting'
    g.log('Met '+a.name+' at '+t.site.name+(a.follow?' and left together.':'. They took the watch.'))
  }else g.log('Caught up with '+a.name+' before the meeting.')
  g.message(a.name+(a.follow?' is following.':' will keep watch here.'),3,'crewAction')
  g.updateContext()
  return true
}

export function meetingGoal(g,t){
  const a=g.partner,key=keyName('journal')+' · Crew'
  const {p,y,name}=paused(t)?a:t.site
  const level=floorCue(g,{y}),floor=level?' · '+level:''
  const goal={p,y,journal:'Crew',kind:'reunion'}
  if(!paused(t)&&g.directions?.meeting===callIndex(a))goal.metres=g.directions.remaining
  else if(level)goal.metres=Math.hypot(dist(g.p,p),g.y-y)
  if(paused(t))return {...goal,title:a.name+' stopped',hint:delayReason(t)+' '+key+floor}
  const here=t.phase==='ready'
  const action=here?keyName('use')+' · Talk nearby':key
  return {...goal,title:(here?'Find ':'Meet ')+a.name,hint:name+floor+' · '+action}
}
