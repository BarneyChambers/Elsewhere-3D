import {dist,dist2,readableDistance} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {keyName} from '../key-bindings.js'
import {floorCue} from '../map-bearing.js'
import {applyRoute} from '../itinerary.js'
import {departure,rememberTrip} from '../map-return.js'
import {stairTrace} from './meet-guide.js'
import {carts,lockSeconds} from '../first-light-story.js'
import {formatMessage,phrase} from '../message-format.js'
import {meetingPoint} from '../reunion.js'
import {meeting,callIndex,campKind} from './meet-record.js'
import {meetingReason,meetingProblem,siteProblem} from './meet-sites.js'
import {meetingWalk} from './meet-walk.js'
import {meetVoices,meetingRules} from './meet-story.js'
import {ticketRules} from './ticket-story.js'
import {previewMeeting,stopRequest,crewMeet,meetingReply,atMeeting,paused,delayReason,sameStart} from './meet-order.js'
import {reunionStory,reunionReply} from './reactions.js'

const sheets=new WeakMap()
let serial=0
const command=(k,label,icon='compass',primary=false)=>button('crewMeet:'+k,label,icon,primary?'primary':'')
const text=line=>'<p>'+esc(line)+'</p>'
const note=line=>'<p class="note">'+esc(line)+'</p>'
const controls=html=>'<div class="meetControls">'+html+'</div>'
const height=(g,site)=>{
  const level=floorCue(g,site)
  return level?' · '+level:''
}
const position=(g,site)=>readableDistance(Math.hypot(dist(g.p,site.p),g.y-site.y))+height(g,site)
const article=(heading,content)=>'<section class="lastRound crewMeeting"><h3 id="meetHeading" tabindex="-1" aria-live="polite">'+
  esc(heading)+'</h3>'+content+'</section>'

// Return flights overlap in plan. Unroll both walks along the horizontal
// axis and use the height of each tread, including the flat landings.
function profile(plan,stairs){
  const {player,companion,site}=plan
  const left=player.at(-1).d,right=companion.at(-1).d
  const scale=222/Math.max(.1,left+right)
  const from=y=>(y-stairs.y)/stairs.rise
  const levels=[player[0],companion[0],site].map(q=>Math.round(from(q.y)))
  const lo=Math.min(...levels),hi=Math.max(...levels)
  if(lo===hi)return
  const top=level=>+(136-(level-lo)*112/(hi-lo)).toFixed(1)
  const project=({d,y},path)=>[(52+scale*(path===player?d:path===companion?left+right-d:left)).toFixed(1),top(from(y))]
  let grid=''
  for(let i=lo;i<=hi;i++){
    const y=top(i),meeting=i===levels[2]
    grid+='<path d="M40 '+y+'H288" stroke="currentColor" opacity="'+(meeting?.58:.2)+'"/>'
    if(meeting||i===lo||i===hi||hi-lo<=4)grid+='<text x="9" y="'+(y+5)+
      '" font-size="15" font-weight="bold" fill="currentColor">F'+(i+1)+'</text>'
  }
  const title=phrase('crew.meet.profile','Side view of both walks to {place}, meeting on floor {floor}',{
    place:site.name,floor:levels[2]+1})
  return {project,grid,title}
}

function northUp(plan){
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const path of [plan.player,plan.companion])for(const {p:[x,z]} of path){
    x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z)
  }
  const scale=Math.min(236/Math.max(1,x1-x0),119/Math.max(1,z1-z0))
  const project=({p})=>[149+(p[0]-(x0+x1)/2)*scale,80+(p[1]-(z0+z1)/2)*scale].map(n=>n.toFixed(1))
  const grid='<path d="M277 28V9M271 17L277 9 283 17" fill="none" stroke="currentColor" stroke-width="2"/>'+
    '<text x="277" y="43" text-anchor="middle" font-size="14" fill="currentColor">N</text>'
  const title=phrase('crew.meet.sketch','Two checked walks to {place}, north at the top',{place:plan.site.name})
  return {project,grid,title}
}

function sketch(g,plan,name){
  const stairs=g.space.room(plan.site.p,plan.site.y)?.stairs
  const {project,grid,title}=stairs?.rise&&profile(plan,stairs)||northUp(plan)
  const line=path=>{
    const skip=Math.ceil(path.length/164)
    return path.filter((q,i)=>i===path.length-1||i%skip===0).map(q=>project(q,path)).join(' ')
  }
  const [x,z]=project(plan.site),[ax,az]=project(plan.companion[0],plan.companion),[px,pz]=project(plan.player[0],plan.player)
  const length=path=>{
    const from=path[0],to=path.at(-1),room=g.space.room(to.p,to.y)
    const distance=readableDistance(to.d)
    if(!room?.stairs||Math.abs(from.y-to.y)<.88)return distance
    const floor=(room.level||0)+1
    return distance+' · '+(from.y<to.y?phrase('crew.meet.up','Up to floor {floor}',{floor}):
      phrase('crew.meet.down','Down to floor {floor}',{floor}))
  }
  return '<figure class="meetSketch"><svg role="img" aria-label="'+esc(title)+'" viewBox="0 0 300 160">'+grid+
    '<polyline class="meetYou" points="'+line(plan.player)+'"/><polyline class="meetThem" points="'+line(plan.companion)+'"/>'+
    '<circle cx="'+px+'" cy="'+pz+'" r="5" class="meetStart"/>'+
    '<path class="meetOther" d="M'+ax+' '+az+'m0 -7 7 7 -7 7 -7 -7Z"/>'+
    '<circle cx="'+x+'" cy="'+z+'" r="9" class="meetRing"/><circle cx="'+x+'" cy="'+z+'" r="3" fill="currentColor"/></svg>'+
    '<figcaption><span>● You · '+esc(length(plan.player))+'</span><span>◆ '+identifier(name)+' · '+
    esc(length(plan.companion))+'</span></figcaption></figure>'
}

function preview(g,plan){
  const a=g.partner,voice=meetVoices[a.outfit],line=formatMessage(plan.anchor?voice.camp:voice.half,{place:plan.site.name})
  const rescue=plan.companion.some(q=>q.wet)?note('The first stretch is a swim to the nearest clear bank.'):''
  return article(plan.site.name+height(g,plan.site),'<div class="meetPreview">'+sketch(g,plan,a.name)+
    '<div><p class="meetVoice">“'+esc(line)+'”</p>'+rescue+
    note('Both paths are walkable now. They’ll stop for danger or a blocked path. Meet in person to walk on or set a new watch.')+
    controls(command('confirm/'+plan.stamp,'Agree to meet','check',true)+command('dismiss','Keep looking','back'))+'</div></div>')
}

function current(g){
  const draft=sheets.get(g),a=g.partner
  if(!draft||draft.id!==a?.id||draft.sequence!==callIndex(a)||draft.phase!==meeting(a)?.phase||
    !sameStart(g,draft.start))return
  return draft
}

export function meetingCard(g){
  const a=g.partner,t=meeting(a),draft=current(g)
  if(!a.joined||a.health<=0)return ''
  if(draft?.plan)return preview(g,draft.plan)
  if(!t&&!meetingReason(g)&&!draft?.problem)return ''
  const problem=meetingProblem(g),stopped=t&&paused(t),n=callIndex(a)
  const nearby=!problem&&g.structures.some(b=>campKind(b.type)&&dist2(g.p,b.p)<=meetingRules.range**2)
  let title='Plan a meeting',summary='',buttons=''
  if(t){
    title=t.phase==='ready'?a.name+' is waiting':stopped?a.name+' stopped':'Walking to meet you'
    summary='<p><b>'+identifier(t.site.name)+'</b> · '+esc(position(g,t.site))+'</p>'
    if(stopped)summary+=text(delayReason(t))
    else{
      const use=phrase('crew.meet.talk','Talk with {key} at the meeting point. Decide who keeps watch or walk on together.',{key:keyName('use')})
      summary+=note(t.phase==='ready'?use:'Meet on foot. This walk pauses your other crew tasks.')
      if(!problem)buttons+=command('route/'+n,'Trace my walk','pin')
    }
    if(!problem&&stopped)buttons+=command('retry','Check the path again','compass',true)
  }else if(!problem)summary=note('Choose a place you can both reach. Check the two walks before calling them over.')
  if(!problem&&(!t||stopped)){
    buttons+=command('half','Find a meeting point · Halfway','compass')
    if(nearby)buttons+=command('camp','Meet at camp','camp')
    buttons+=command('approach','Find a dry approach','map')
  }
  if(t)buttons+=command('stop/'+n,'Cancel and hold position','back')
  const why=draft?.problem||problem
  return article(title,summary+(why?'<p class="crewWarning" role="status">'+esc(why)+'</p>':'')+
    (buttons?controls(buttons):''))
}

// Never ask for a fresh posting or a signature while the contact panel
// is offering the reunion decision. Show the exact work held in reserve.
export function meetingProgress(a){
  const t=a.passbook.ticket,j=a.firstLight?.job,r=a.round
  if(t?.signed)return text('Return ticket signed · '+t.stop.name)
  let work
  if(t)work='Return ticket · '+(t.route==='local'?Math.ceil(ticketRules.seconds-t.elapsed)+' s left at '+t.stop.name:
    t.ride?'Stamped at '+t.ride.to:'Journey still to make')
  else if(j)work='First light · '+carts[j.cart].name+' · '+(j.route==='lamp'?
    (j.remaining?Math.ceil(j.remaining)+' s before the call':'Driver called'):
    Math.ceil(lockSeconds(a)-j.lock)+' s of radio contact left')
  else if(r&&!r.ending)work='Last round · '+r.read.length+' / 2 stops'+(r.call?' · Radio call on hold':'')
  else if(!a.settled)work='Lost pack · '+a.home.name
  return work?note('Paused · '+work):''
}

export function meetingArchive(g){
  const a=g.partner,records=a.passbook?.meetings?.history
  if(!records?.length)return ''
  const rows=records.map((r,i)=>{
    const label=phrase('crew.meet.record','Day {day} · {choice}',{
      day:r.day,choice:r.decision==='walk'?'Left together':'Took the watch'})
    return '<li><b>'+esc(label)+'</b><p>'+identifier(r.origin)+' → '+identifier(r.site.name)+'</p>'+
      '<p class="meetVoice">“'+esc(reunionStory(a,r))+'”</p><p>'+esc(reunionReply(a,r))+'</p>'+
      command('visit/'+i+'/'+callIndex(a),'Mark the meeting · '+position(g,r.site),'pin')+'</li>'
  })
  return '<details class="lastRound crewMeetings"><summary>Recent reunions · '+records.length+'</summary><ol>'+rows.join('')+'</ol></details>'
}

export function meetingOptions(g,reply,duty){
  const a=g.partner,t=meeting(a)
  if(atMeeting(g,a,t)){
    reply.push(duty(meetingReply(a,'walk'),'Walk on together','check',true))
    reply.push(duty(meetingReply(a,'hold'),'Keep watch here','pin'))
    return t.site.name+' · Staying here replaces the old watch.'
  }
  reply.push(duty(meetingReply(a,'early'),'Call off the meeting and follow me','compass'))
  return paused(t)?delayReason(t):'Meet at '+t.site.name+' to decide who keeps watch.'
}

function pin(app,p,points,plan){
  const g=app.game
  rememberTrip(g)
  g.marker=p.slice()
  applyRoute(g,plan)
  if(!plan&&points?.length>1)g.route=points.map(q=>q.slice())
  rememberTrip(g,plan?'Meet '+g.partner.name:undefined,departure(g))
  sheets.delete(g)
  app.show('map')
}

export function crewMeetCommand(app,draw,k){
  const g=app.game,a=g?.partner
  if(!a?.joined||!a.health||app.panelId!=='journal'||app.group!=='Crew'||typeof k!=='string')return
  const draft=current(g),t=meeting(a),sequence=callIndex(a)
  const [command,index,revision]=k.split('/')
  const start={caller:g.p.slice(),callerY:g.y,start:a.p.slice(),startY:a.y,following:a.follow}
  const page={id:a.id,sequence,phase:t?.phase,start}
  let request
  if(command==='visit'){
    const record=a.passbook?.meetings?.history[index]
    if(!['0','1'].includes(index)||!record||revision!==String(sequence)||k!=='visit/'+index+'/'+sequence)return
    return pin(app,record.site.p)
  }
  if(command==='route'&&t&&!paused(t)&&k==='route/'+sequence){
    const walk=!meetingProblem(g)&&!siteProblem(g,t)&&meetingWalk(g,g,t.site)
    if(walk){
      const stairs=walk.some(q=>Math.abs(q.y-t.site.y)>.87)&&stairTrace(g,sequence,t.site.p,walk)
      return pin(app,t.site.p,walk.map(q=>q.p),stairs)
    }
    page.problem='That walk is no longer clear. Check the area before setting a pin.'
  }else if(k==='approach'&&(!t||paused(t))&&meetingReason(g)){
    const plan=!meetingProblem(g)&&meetingPoint(g,true)
    if(plan)return pin(app,plan.p,plan.points)
    page.problem='No dry approach from here. Look for a gate, bridge or landing.'
  }else if(['half','camp','retry'].includes(k)){
    const plan=previewMeeting(g,k)
    if(plan.problem)page.problem=plan.problem
    else page.plan={...plan,stamp:++serial}
  }else if(t&&k==='stop/'+sequence)request=stopRequest(a)
  else if(draft?.plan&&k==='confirm/'+draft.plan.stamp)request=draft.plan.request
  else if(!draft&&sheets.get(g)?.plan&&k==='confirm/'+sheets.get(g).plan.stamp)
    page.problem='Someone moved. Check the walks again.'
  else if(k!=='dismiss')return
  if(request){
    const remote=app.online?.dedicated
    if(remote?app.online.command(request):crewMeet(g,request)){
      sheets.delete(g)
      if(!remote)app.save()
      app.resume()
      return
    }
    page.problem=remote?'Wait for the host to reconnect.':'The walk changed. Check both paths again.'
  }
  sheets.set(g,page)
  draw(app)
  const focus=document.getElementById('meetHeading')
  focus?.focus({preventScroll:true})
  focus?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
}
