import assert from 'node:assert/strict'
import test from 'node:test'
import {canTalk,companionGoal,speak,together} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {crewMeet,previewMeeting,meetingReply,stopRequest} from '../src/crew/meet-order.js'
import {meeting,localEcho} from '../src/crew/meet-record.js'
import {meetingArchive} from '../src/crew/meet-panel.js'
import {reunionStory,reunionReply} from '../src/crew/reactions.js'
import {order,tickTicket} from '../src/crew/ticket.js'
import {esc} from '../src/icons.js'
import {wound} from '../src/partner.js'
import {departureProblem,stationWait} from '../src/reunion.js'
import {canTravel} from '../src/transit.js'
import {beside,breakfast,dawn,party,platform,reopen,roles,service,travel,tune} from './crew-party.mjs'
import {agree,arrive,discuss,split,steps} from './crew-meeting.mjs'

for(const [i,role] of roles.entries())test(role+' · a real walk, a choice at the ring and two durable memories',async()=>{
  let g=split(dawn(party(i))),a=g.partner
  const bag=structuredClone(g.cache[a.id]),health=a.health,shared=a.shared,round=structuredClone(a.round)
  g.marker=[45,32]
  const q=agree(g)
  assert.equal(q.cause,'watch')
  assert.equal(a.outfit,role)
  assert(!a.follow&&!together(g))
  assert.match(departureProblem(g),/meeting/)
  assert(!a.passbook.watch.open)
  assert.match(companionGoal(g).title,/Meet /)
  assert.match(crewTab(g),/Trace my walk/)
  assert(!speak(g,meetingReply(a,'walk')))
  assert(!crewMeet(g,q.request))
  const hz=[30,60,120][i]
  steps(g,hz,hz)
  assert.equal(meeting(a).phase,'walking')
  assert(a.p[0]>3.3&&a.p[0]<4)
  assert.deepEqual(g.marker,[45,32])
  const stopped=a.p
  g=await reopen(g);a=g.partner
  assert.deepEqual(a.p,stopped)
  const site=arrive(g,hz)
  assert.deepEqual(site,q.site)
  assert(!canTalk(g,a))
  assert.match(companionGoal(g).title,/Find /)
  assert(!speak(g,meetingReply(a,'walk')))
  g.p=site.p.slice();g.y=site.y+3
  assert(!speak(g,meetingReply(a,'hold')))
  g.y=site.y
  assert(!speak(g,'follow')&&!speak(g,'wait')&&!speak(g,'lightLamp0'))
  const words=conversation(g)
  assert.match(words,/Walk on together/)
  assert.match(words,/Keep watch here/)
  assert.doesNotMatch(words,/contactAction:follow|contactAction:lightLamp|<Field>|undefined/)
  const first=discuss(g,'hold')
  assert(words.includes(esc(reunionStory(a,first))))
  assert(conversation(g).includes(esc(reunionReply(a,first))))
  assert(!a.follow&&a.passbook.watch.open)
  assert.deepEqual(a.passbook.watch.p,a.p)
  assert.deepEqual(g.cache[a.id],bag)
  assert.deepEqual(a.round,round)
  assert.equal(a.shared,shared)
  assert.equal(a.health,health)
  split(g);agree(g);arrive(g)
  const next=discuss(g)
  assert.equal(next.echo.kind,'again')
  assert(a.follow&&!a.passbook.watch.open)
  assert(conversation(g).includes(esc(reunionReply(a,next))))
  beside(g,{p:[40,39]})
  assert(!conversation(g).includes(esc(reunionReply(a,next))))
  split(g,[41,40],false);agree(g);arrive(g)
  const third=discuss(g)
  assert.equal(third.cause,'distance')
  assert.equal(third.echo,undefined)
  assert.deepEqual(a.passbook.meetings.history,[third,next])
  assert.match(meetingArchive(await reopen(g)),/Recent reunions · 2/)
})

test('shared places, including a lamp and a signed crossing, need a real sight line and the same level',async()=>{
  const g=dawn(party()),a=g.partner
  assert(speak(g,'lightLamp0'))
  const job=a.firstLight.job
  beside(g,job);g.tick=6;g.crouch=true
  steps(g,9)
  const lamp=a.firstLight.stops[0]
  assert.equal(lamp.route,'lamp')
  split(g,lamp.p);agree(g);arrive(g)
  const record=discuss(g)
  assert.deepEqual(record.echo,{kind:'lamp',name:lamp.name})
  assert.match(reunionStory(a,record),/yellow dot/)
  assert.equal(localEcho(g,a,{p:lamp.p,y:lamp.y+3}),undefined)
  const cast=g.space.cast
  g.space.cast=()=>.32
  assert.equal(localEcho(g,a,lamp),undefined)
  g.space.cast=cast
  assert.equal(localEcho(g,a,a.post)?.kind,'post')
  assert.equal(localEcho(g,a,a.home)?.kind,'pack')
  assert.equal(localEcho(g,a,a.round.sites[0])?.kind,'round')
  const h=breakfast(party(1)),b=h.partner
  split(h,b.firstLight.stops[0].p);agree(h);arrive(h)
  const atRadio=discuss(h)
  assert.equal(atRadio.echo.kind,'radio')
  assert.match(reunionStory(b,atRadio),/driver to answer/)
  assert(speak(h,'returnOpen0'))
  const ticket=b.passbook.ticket
  assert(speak(h,order(ticket,'Walk')))
  beside(h,ticket.stop);tickTicket(h,20)
  assert(!localEcho(h,b,ticket.stop)||localEcho(h,b,ticket.stop).kind!=='ticket')
  assert(speak(h,order(ticket,'Sign')))
  split(h,ticket.stop.p);agree(h);arrive(h)
  const signed=discuss(h)
  assert.equal(signed.echo.kind,'ticket')
  assert.match(meetingArchive(await reopen(h)),/kept the slip/)
})

test('the active chapter stays frozen. An early lift of a watch is not a completed reunion',async()=>{
  let g=dawn(party(2))
  tune(g,0)
  const job=structuredClone(g.partner.firstLight.job)
  split(g);agree(g);steps(g,60)
  const a=g.partner
  assert.deepEqual(a.firstLight.job,job)
  g.p=a.p.slice()
  assert.match(conversation(g),/Call off the meeting/)
  assert(!speak(g,meetingReply(a,'walk')))
  assert(!speak(g,'lightHelp0'))
  assert(speak(g,meetingReply(a,'early')))
  assert(a.follow)
  assert.deepEqual(a.passbook.meetings.history,[])
  assert(!meetingArchive(g))
  assert.deepEqual(a.firstLight.job,job)
  g=await reopen(g)
  assert.deepEqual(g.partner.firstLight.job,job)
  const h=breakfast(party())
  assert(speak(h,'returnOpen0'))
  const ticket=h.partner.passbook.ticket
  assert(speak(h,order(ticket,'Walk')))
  split(h,ticket.stop.p);agree(h);arrive(h)
  h.p=meeting(h.partner).site.p.slice()
  steps(h,320)
  assert.equal(ticket.elapsed,0)
  assert(!speak(h,order(ticket,'Sign')))
  discuss(h)
  steps(h,70)
  assert(ticket.elapsed>0)
})

test('an injury takes precedence over a promise. A rescue cannot collect an abandoned agreement',async()=>{
  const g=split(),a=g.partner
  const before=structuredClone(g.cache[a.id])
  agree(g);steps(g,30)
  wound(g,a)
  const phase=meeting(a).phase
  assert.equal(phase,'hurt')
  assert.match(companionGoal(g).hint,/Hurt/)
  const stopped=a.p.slice()
  steps(g,180)
  assert.deepEqual(a.p,stopped)
  assert.equal(meeting((await reopen(g)).partner).phase,phase)
  const late=meetingReply(a,'early')
  agree(g,'retry')
  g.p=a.p.slice()
  assert(!speak(g,late))
  a.health=12
  wound(g,a)
  assert.equal(a.health,0)
  assert(!meeting(a))
  assert.match(companionGoal(g).title,/Help /)
  assert.doesNotMatch(crewTab(g),/Plan a meeting|Trace my walk/)
  assert(!speak(g,late))
  g.give('bandage',1)
  assert(speak(g,'aid'))
  assert.deepEqual(a.passbook.meetings.history,[])
  assert.deepEqual(g.cache[a.id],before)
  assert(!meeting((await reopen(g)).partner))
})

test('keeping a station watch supersedes the walk and preserves the actor at the last real step',async()=>{
  const g=split(breakfast(party(2)),[4,12]),a=g.partner
  agree(g);steps(g,25)
  const spot=a.p.slice(),old=stopRequest(a)
  assert.deepEqual(g.p,platform.p)
  assert.match(canTravel(g,service),/meeting/)
  assert(!stationWait(g,a.id,platform.id))
  assert(stationWait(g,a.id,platform.id,old.sequence))
  assert(!crewMeet(g,old))
  assert.equal(departureProblem(g),'')
  assert(!meeting(a))
  assert(a.passbook.watch.station&&a.passbook.watch.open)
  assert.equal(previewMeeting(g,'half').cause,'station')
  assert(travel(g))
  assert.deepEqual(a.p,spot)
  assert(!a.passbook.rides)
  const replay=await reopen(g)
  assert.deepEqual(replay.partner.p,spot)
  assert.match(previewMeeting(replay,'half').problem,/88 m/)
})

test('unsettled guides never claim they already recovered the missing item',()=>{
  const g=party(2)
  g.mission.phase=3
  beside(g,{p:[g.mission.tower[0]+2,g.mission.tower[1]]});g.activateRelay()
  const a=g.partner
  beside(g,a.post)
  assert(speak(g,'join'))
  split(g,a.home.p)
  agree(g);arrive(g)
  g.p=meeting(a).site.p.slice()
  steps(g,30)
  assert(!a.settled)
  assert.match(conversation(g),/still look for the roll/)
  const record=discuss(g)
  assert(record.early&&!record.echo)
  steps(g,14)
  assert(a.settled)
  assert.match(reunionStory(a,record),/still look for the roll/)
})
