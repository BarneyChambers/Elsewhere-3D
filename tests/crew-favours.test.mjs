import assert from 'node:assert/strict'
import test from 'node:test'
import {speak} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {lightRules,lockSeconds} from '../src/first-light-story.js'
import {lightStop,tickFirstLight} from '../src/first-light.js'
import {ticketRules,ticketVoices} from '../src/crew/ticket-story.js'
import {dist} from '../src/geo.js'
import {bindings} from '../src/key-bindings.js'
import {wound} from '../src/partner.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {beside,dawn,party,reopen,tune} from './crew-party.mjs'

const pick=g=>conversation(g).match(/contactAction:(lightShort\d+\/\d+)/)?.[1]

test('a guide previews a shorter walk without spending it, checks the ground twice and keeps the driver’s clock',async()=>{
  let g=dawn(party()),a=g.partner
  assert.equal(a.outfit,'hiker')
  assert.match(crewTab(g),/save at least 10 m/)
  assert(speak(g,'lightLamp0'))
  const original=structuredClone(a.firstLight.job)
  tickFirstLight(g,7)
  g.marker=[34,-10]
  assert(speak(g,'lightHelp0'))
  const shorter=lightStop(a,'scout'),key=pick(g)
  assert(shorter&&key)
  assert.equal(a.passbook.favour,undefined)
  assert.equal(a.firstLight.job.remaining,original.remaining-7)
  assert(dist(g.p,shorter.p)<=dist(g.p,original.p)-ticketRules.saving)
  assert.deepEqual(g.marker,[34,-10])
  assert.match(crewTab(g),/crewMap:scout/)
  assert.match(g.objective().hint,/Shortcut ready/)
  assert(!speak(g,'lightHelp0')&&!speak(g,key+'0'))
  const bad=structuredClone(g.snapshot())
  bad.partner.passbook.scout.y='high'
  assert.throws(()=>validateSurvivor(bad),/companion/)
  g=await reopen(g)
  a=g.partner
  assert.equal(pick(g),key)
  // Previously clear ground can be obstructed while the preview is open.
  const water=g.space.water.bind(g.space)
  g.space.water=(p,...args)=>dist(p,shorter.p)<1||water(p,...args)
  g.marker=shorter.p.slice()
  assert(speak(g,key))
  assert.equal(g.marker,null)
  assert(!a.passbook.scout&&a.passbook.favour==null)
  assert.deepEqual(a.firstLight.job.p,original.p)
  assert.match(g.messages.at(-1).text,/Keep your favour/)
  g.space.water=water
  assert(speak(g,'lightHelp0'))
  g.marker=original.p.slice()
  assert(speak(g,pick(g)))
  assert.equal(g.marker,null)
  assert.deepEqual(a.firstLight.job.p,shorter.p)
  assert.equal(a.firstLight.job.remaining,original.remaining-7)
  assert.equal(a.passbook.favour,0)
  assert(!speak(g,key)&&!speak(g,'lightHelp0'))
  beside(g,shorter)
  g.tick=6;g.crouch=true
  tickFirstLight(g,.1)
  assert.equal(g.structures.at(-1)?.type,'markerLamp')
  assert.equal(a.firstLight.stops[0].name,shorter.name)
  assert(speak(g,'lightLamp1'))
  assert(!speak(g,'lightHelp1'))
  assert.match(crewTab(await reopen(g)),/Nell · A shorter walk/)
})

test('a blocked scout or a switch preserves the favour and an unrelated waypoint',()=>{
  const g=dawn(party())
  assert(speak(g,'lightLamp0'))
  const solid=g.space.solid.bind(g.space)
  g.space.solid=(p,...args)=>dist(p,g.p)>6||solid(p,...args)
  assert(!speak(g,'lightHelp0'))
  assert.match(conversation(g),/role="status">No shorter safe route/)
  assert(!g.partner.passbook?.scout)
  g.space.solid=solid
  assert(speak(g,'lightHelp0'))
  const key=pick(g)
  g.marker=[52.5,8]
  assert(speak(g,'lightRadio0'))
  assert(!speak(g,key))
  assert(!g.partner.passbook.scout)
  assert(!speak(g,'lightHelp0'))
  assert.deepEqual(g.marker,[52.5,8])
  assert.equal(g.partner.passbook.favour,undefined)
})

for(const rate of [30,60,120]){
  test('the harbour hand covers only the second pulse on one named cart at '+rate+' Hz',async()=>{
    let g=dawn(party(1))
    assert.equal(g.partner.outfit,'fisherman')
    const j=tune(g,0),noise=[]
    const listen=()=>g.horde.hear=(_p,r)=>noise.push(r)
    const run=n=>{for(let i=0;i<n;i++)tickFirstLight(g,1/rate)}
    listen()
    const half=lockSeconds(g.partner)*rate/2
    run(half-1)
    assert.deepEqual(noise,[28])
    assert.match(conversation(g),/contactAction:lightHelp0/)
    assert(speak(g,'lightHelp0'))
    assert(!speak(g,'lightHelp0'))
    assert(speak(g,'lightLamp0')&&speak(g,'lightRadio0'))
    assert.equal(g.partner.firstLight.job.lock,j.lock)
    g=await reopen(g);listen()
    run(2)
    assert.deepEqual(noise,[28])
    g=await reopen(g);listen()
    run(half-1)
    assert.equal(g.partner.firstLight.stops.length,1)
    assert.deepEqual(noise,[28])
    tune(g,1)
    assert(!speak(g,'lightHelp1'))
    run(half*2)
    assert.deepEqual(noise,[28,28,28])
  })
  test('the mechanic’s brace needs one steady knee, keeps the ordinary speed benefit and survives a rescue at '+rate+' Hz',async()=>{
    let g=dawn(party(2))
    const j=tune(g,0)
    const offset=j.bearing*Math.PI/4+.61
    g.camYaw=offset
    g.crouch=true
    assert.equal(g.objective().dial.angle,lightRules.angle)
    assert(!g.objective().dial.held)
    assert(speak(g,'lightHelp0'))
    assert.equal(g.objective().dial.angle,ticketRules.angle)
    assert(g.objective().dial.held)
    g.speed=.7
    tickFirstLight(g,1)
    g.speed=0;g.crouch=false
    tickFirstLight(g,1)
    assert.equal(j.lock,0)
    g.crouch=true
    const duration=lockSeconds(g.partner)
    assert.equal(duration,5)
    for(let i=0;i<rate;i++)tickFirstLight(g,1/rate)
    const before=j.lock
    g.partner.health=9
    wound(g,g.partner)
    tickFirstLight(g,10)
    assert.equal(j.lock,before)
    delete g.bag.bandage
    assert(speak(g,'shelterAid'))
    assert(speak(g,'follow'))
    g=await reopen(g)
    g.crouch=true;g.camYaw=offset
    assert.equal(g.objective().dial.angle,ticketRules.angle)
    for(let i=0;i<(duration-1)*rate;i++)tickFirstLight(g,1/rate)
    assert.equal(g.partner.firstLight.stops.length,1)
    tune(g,1)
    assert.equal(g.objective().dial.angle,lightRules.angle)
    assert(!speak(g,'lightHelp1'))
  })
}

test('a late signal can’t be taken back and the next driver still has a favour',()=>{
  const g=dawn(party(1)),a=g.partner
  tune(g,0)
  tickFirstLight(g,lockSeconds(a)/2)
  assert(!speak(g,'lightHelp0'))
  assert.doesNotMatch(conversation(g),/contactAction:lightHelp0/)
  assert(speak(g,'lightLamp0'))
  const j=a.firstLight.job
  tickFirstLight(g,j.remaining)
  beside(g,j)
  g.tick=12;g.crouch=true
  tickFirstLight(g,.1)
  assert(a.firstLight.stops[0].late)
  assert(conversation(g).includes(ticketVoices[a.outfit].late.replace('{driver}','Nell')))
  tune(g,1)
  assert(speak(g,'lightHelp1'))
})

test('support follows remapped controls and offers a text cue for both states of the compass',t=>{
  const saved=bindings.save()
  t.after(()=>bindings.load(saved))
  assert(bindings.assign('crouch',0,'F9',true).ok)
  const g=dawn(party(2))
  assert.match(conversation(g),/brace the aerial/)
  tune(g,0)
  assert.match(conversation(g),/crouch with F9/)
  assert(speak(g,'lightHelp0'))
  assert.equal(g.objective().journal,'Crew')
  assert.match(g.objective().hint,/F9 Crouch/)
  g.crouch=true
  assert.match(g.objective().hint,/Braced ±40°/)
})
