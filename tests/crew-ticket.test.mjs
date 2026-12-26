import assert from 'node:assert/strict'
import test from 'node:test'
import {arriveTogether,profile,speak} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {canSign,order,tickTicket} from '../src/crew/ticket.js'
import {ticketPreview} from '../src/crew/ticket-panel.js'
import {requests,ticketRules,ticketEndings,ticketVoices} from '../src/crew/ticket-story.js'
import {lightStop} from '../src/first-light.js'
import {firstLightEnding} from '../src/first-light-story.js'
import {infected} from '../src/horde.js'
import {esc} from '../src/icons.js'
import {items} from '../src/items.js'
import {formatMessage} from '../src/message-format.js'
import {missionRules} from '../src/mission-rules.js'
import {finishTrip} from '../src/transit.js'
import {commitTravel} from '../src/travel-load.js'
import {beside,breakfast,dawn,party,reopen,roles,service,town,travel} from './crew-party.mjs'

const ticket=g=>g.partner.passbook.ticket
const choose=(g,key)=>{
  assert(conversation(g).includes('data-do="contactAction:'+key+'"'),key)
  assert(speak(g,key),key+' · '+g.messages.at(-1)?.text)
}
const step=(g,action)=>choose(g,order(ticket(g),action))
const says=(g,template,values)=>assert(conversation(g).includes('“'+esc(formatMessage(template,values))+'”'),template)
const journey=(id,to,point)=>({...service,id,ref:id,name:to,p:point})

for(const [i,role] of roles.entries()){
  const request=requests[i],voice=ticketVoices[role],driver=request.driver
  test(role+' · signing the local answer for '+driver+' once after a move and a partial export',async()=>{
    let g=breakfast(party(i))
    assert.equal(g.partner.outfit,role)
    const supply=g.cache[g.partner.id]={water:24}
    const rewards=firstLightEnding(g.partner)
    assert.equal(g.objective().title,rewards.title)
    const original=structuredClone(g.partner)
    const journal=crewTab(g)
    assert.deepEqual(g.partner,original)
    assert.doesNotMatch(journal,/<Field>/)
    for(const r of requests)assert(journal.includes(esc(r.request)))
    choose(g,'returnOpen'+i)
    assert.equal(g.objective().journal,'Crew')
    for(let j=0;j<3;j++)assert(!speak(g,'returnOpen'+j))
    says(g,voice.issue,{driver})
    assert(crewTab(g).includes(esc(formatMessage(request.radio,{place:g.partner.firstLight.stops[i].name}))))
    assert(!speak(g,order(ticket(g),'Sign')))
    g.marker=[9.125,-171]
    step(g,'Walk')
    assert.equal(ticket(g).route,'local')
    says(g,voice.listening,{place:ticket(g).stop.name})
    assert.match(crewTab(g),/<progress aria-label="Local call" value="0" max="8"/)
    assert.equal(lightStop(g.partner,'ticket'),ticket(g).stop)
    assert.match(crewTab(g),/crewMap:ticket/)
    assert(!speak(g,order(ticket(g),'Sign')))
    const previous=order(ticket(g),'Move')
    step(g,'Board')
    assert.equal(ticket(g).stop,undefined)
    assert.equal(ticket(g).elapsed,undefined)
    assert(!speak(g,previous))
    step(g,'Walk')
    const pulses=[]
    const listen=()=>g.horde.hear=(_p,r)=>pulses.push(r)
    listen()
    const rate=[30,60,120][i],run=n=>{for(let j=0;j<n*rate;j++)tickTicket(g,1/rate)}
    run(2)
    assert.equal(ticket(g).elapsed,0)
    beside(g,ticket(g).stop)
    g.speed=1;run(1);g.speed=0
    g.partner.speed=1;run(1);g.partner.speed=0
    g.placement={};run(1);g.placement=null
    g.partner.y+=3;run(1);g.partner.y-=3
    assert.equal(ticket(g).elapsed,0)
    run(2)
    assert.deepEqual(pulses,[ticketRules.noise])
    const held=ticket(g).elapsed,old=order(ticket(g),'Sign')
    assert(!speak(g,order(ticket(g),'Board')))
    choose(g,'wait');run(1)
    says(g,voice.waiting,{driver})
    assert.equal(ticket(g).elapsed,held)
    assert(!speak(g,order(ticket(g),'Move')))
    choose(g,'follow')
    says(g,voice.back,{place:g.partner.passbook.watch.name})
    step(g,'Move')
    assert(!speak(g,previous))
    assert.equal(ticket(g).elapsed,held)
    assert.deepEqual(g.marker,[9.125,-171])
    g=await reopen(g);listen()
    beside(g,ticket(g).stop)
    run(6)
    assert.equal(ticket(g).elapsed,ticketRules.seconds)
    assert.deepEqual(pulses,[ticketRules.noise])
    assert(!speak(g,old))
    assert(canSign(g,ticket(g)))
    says(g,voice.ready,{driver})
    g.partner.health=0
    assert(!speak(g,order(ticket(g),'Sign')))
    g.partner.health=100
    const score=g.skills.care||0
    step(g,'Sign')
    assert(g.skills.care>score)
    assert.equal(g.objective().title,ticketEndings.local.title)
    assert.equal(g.objective().journal,undefined)
    assert.deepEqual(g.marker,[9.125,-171])
    assert.deepEqual(g.cache[g.partner.id],supply)
    assert.equal(g.partner.shared,undefined)
    const signed=structuredClone(g.skills)
    g.records=[]
    g=await reopen(g)
    says(g,voice.localEnd,{place:ticket(g).stop.name})
    assert(crewTab(g).includes(esc(request.reply)))
    assert(crewTab(g).includes(esc(formatMessage(request.local,{place:ticket(g).stop.name}))))
    assert.equal(firstLightEnding(g.partner).title,rewards.title)
    for(const id of ['Walk','Board','Move','Desk','Sign'])assert(!speak(g,order(ticket(g),id)))
    assert.deepEqual(g.skills,signed)
    g.clock+=1440
    says(g,voice.tomorrow)
  })

  test(role+' · first service, changes, return, watch, aid and daily deliveries remember the actual places and supplies',async()=>{
    let g=breakfast(party(i))
    const base=missionRules.lastRound.voices[role]
    assert(travel(g))
    says(g,voice.ride,{service:service.ref,stop:service.name})
    assert(!crewTab(g).includes('<Pier>'))
    assert.match(crewTab(g),/4\.25 min/)
    assert(travel(g,journey('W1',town,[0,0])))
    says(g,voice.familiar,{stop:town})
    assert(travel(g,journey('M2','Next stop',[180,60])))
    says(g,voice.change,{service:'M2',stop:'Next stop'})
    g.partner.health=43
    says(g,base.hurt)
    g.partner.health=100
    choose(g,'wait')
    says(g,voice.watch,{place:g.partner.passbook.watch.name})
    g=await reopen(g)
    choose(g,'follow')
    says(g,voice.back,{place:g.partner.passbook.watch.name})
    assert.equal(lightStop(g.partner,'watch'),g.partner.passbook.watch)
    assert.match(crewTab(g),/crewMap:watch/)
    assert(g.give('bandage',2))
    for(const line of [base.recovered,voice.rescued]){
      g.partner.health=0
      says(g,base.down)
      choose(g,'aid')
      says(g,line)
    }
    g.partner.health=100
    const key=['share','reserve','lightShare'][i]
    const item=[profile(g.partner).supply,missionRules.lastRound.reserve.radio,firstLightEnding(g.partner).supply][i]
    speak(g,key)
    const label=items[item].name.toLowerCase()
    says(g,voice.gift,{item:label})
    g=await reopen(g)
    says(g,voice.gift,{item:label})
    assert.match(crewTab(g),/Stood watch at/)
    assert(crewTab(g).includes(esc(label)))
    assert.equal(g.partner.passbook.rides.length,2)
    g.clock+=1440
    says(g,firstLightEnding(g.partner).words)
    assert.match(conversation(g),/Choose one delivery today/)
  })

  test(role+' · '+driver+' gets the first joint service stamp even after two transfers, a same-town journey and a reload',async()=>{
    let g=breakfast(party(i,{mode:'explore'}))
    assert.equal(g.objective().title,'Explore the world')
    choose(g,'returnOpen'+i)
    assert(!ticketPreview(g,service).includes('<Pier>'))
    assert(ticketPreview(g,service).includes('stamp '+driver+'’s'))
    assert(!speak(g,order(ticket(g),'Desk')))
    const pulse=()=>assert.fail('the handover is quiet')
    g.horde.hear=pulse
    const same=journey('Harbour',town,service.p)
    assert(travel(g,same))
    const proof=structuredClone(ticket(g).ride)
    assert.equal(proof.to,proof.from)
    assert.equal(proof.minutes,4.25)
    assert.equal(ticketPreview(g,service),'')
    assert(!speak(g,order(ticket(g),'Walk')))
    assert(travel(g,journey('W3','Bay',[880,40])))
    assert(travel(g,journey('R5','Old Mill',[1400,0])))
    assert.deepEqual(g.partner.passbook.rides.map(s=>s.to),['Bay','Old Mill'])
    g=await reopen(g)
    g.horde.hear=pulse
    assert.deepEqual(ticket(g).ride,proof)
    assert.match(crewTab(g),/Two passengers · Rail/)
    says(g,voice.arrive,{stop:town})
    step(g,'Desk')
    assert(!speak(g,order(ticket(g),'Sign')))
    const pin=ticket(g).stop.p
    g.marker=pin.slice()
    beside(g,ticket(g).stop)
    const before=g.skills.drive||0
    step(g,'Sign')
    assert.equal(g.marker,null)
    assert(g.skills.drive>before)
    assert.equal(g.objective().title,'Explore the world')
    assert.equal(g.stats.journeys,3)
    assert(crewTab(g).includes(esc(formatMessage(request.ride,{place:ticket(g).stop.name}))))
    assert(crewTab(g).includes(esc(request.reply)))
    assert.equal(ticket(g).signed,g.day)
    assert(!speak(g,order(ticket(g),'Sign')))
    g=await reopen(g)
    says(g,voice.rideEnd,{place:ticket(g).stop.name})
  })
}

test('old chapters, a blocked exit and stale map actions cannot manufacture a crossing',()=>{
  const g=dawn(party())
  assert(!speak(g,'returnOpen0'))
  assert(!g.partner.passbook)
  const h=breakfast(party())
  assert(!speak(h,'returnOpen3'))
  assert(!speak(h,'returnOpen0/anything'))
  choose(h,'returnOpen0')
  const solid=h.space.solid.bind(h.space)
  h.space.solid=()=>true
  assert(!speak(h,order(ticket(h),'Walk')))
  assert.match(conversation(h),/No clear crossing/)
  assert(!ticket(h).stop)
  h.space.solid=solid
  step(h,'Walk')
  const target=structuredClone(ticket(h))
  h.space.solid=()=>true
  assert(!speak(h,order(ticket(h),'Move')))
  assert.deepEqual(ticket(h),target)
})

test('atlas, an abandoned ride, a solo journey and a failed charge cannot stamp an open ticket',()=>{
  const g=breakfast(party(0,{mode:'explore'}))
  choose(g,'returnOpen0')
  assert(travel(g,service,false))
  assert(!ticket(g).ride)
  const checkpoint=structuredClone(g.snapshot())
  g.trainTrip={ticket:service,checkpoint,boardingY:g.y}
  const start={p:g.p.slice(),town:g.town,centre:g.centre}
  assert(commitTravel({game:g,view:{reset(){}}},{platform:true},{start}))
  // An abandoned ride reloads the departure platform without spending time.
  g.readyAtSpawn(false,true)
  assert(!g.partner.passbook.rides)
  const h=breakfast(party())
  choose(h,'returnOpen1')
  assert(!travel(h,{...service,minutes:0}))
  assert(!ticket(h).ride)
  choose(h,'wait')
  assert.match(ticketPreview(h,service),/unstamped/)
  assert(travel(h))
  assert(!ticket(h).ride&&!h.partner.passbook.rides)
  assert.equal(h.stats.journeys,1)
  const k=breakfast(party())
  choose(k,'returnOpen2')
  assert(finishTrip(k,service))
  k.partner.travel=true
  arriveTogether(k)
  assert(!ticket(k).ride)
  k.p=service.p.slice();k.partner.travel=true
  arriveTogether(k)
  assert(!ticket(k).ride)
})

test('the local call reaches a real listener only on its opening pulse',()=>{
  const g=breakfast(party(1))
  choose(g,'returnOpen1')
  step(g,'Walk')
  beside(g,ticket(g).stop)
  g.clock=720;g.volume=0;g.horde.noise=null
  const listener=()=>Object.assign(infected('street',[g.p[0],g.p[1]-20],7),{dormant:true,sight:0,yaw:0,wander:8})
  const z=listener()
  g.enemies=[z]
  tickTicket(g,.1)
  for(let i=0;i<12;i++){g.time+=1/60;g.horde.update(1/60)}
  assert(z.alert>0)
  assert.deepEqual(z.memory,g.p)
})
