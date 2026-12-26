import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {incomingHit,lastImpact,currentHits,impactFrame} from '../src/incoming-hit.js'
import {impactReview,reviewCare,returnToImpact} from '../src/impact-review.js'
import {showImpacts} from '../src/impact-view.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {quickAid} from '../src/action-bar.js'
import {bindings,keyName} from '../src/key-bindings.js'
import {validateSurvivor} from '../src/survivor-save.js'

const bite=(g,p)=>g.bite({id:'anonymous',hp:100,p})
const copy=f=>JSON.parse(JSON.stringify(f))

test('the short Condition review remembers the view at contact and offers genuine care without using it',()=>{
  const g=world()
  g.focus=true;g.melee.guardSince=-.5
  const attacker=[0,1]
  bite(g,attacker)
  const before=structuredClone(g.bag),health=g.health
  assert.equal(lastImpact(g).kind,'biteFlank')
  g.time+=7;g.camYaw=Math.PI;attacker[1]=-3
  assert.equal(currentHits(g),undefined)
  const html=impactReview(g)
  assert.match(html,/Last hit · Infected hit/)
  assert.match(html,/At contact · Behind · Outside guard/)
  assert.match(html,/data-do="impactCare:bandage"/)
  assert.match(html,/If used now/)
  assert.match(impactReview(g,{captionDirection:1}),/At contact · South/)
  const hidden=impactReview(g,{captionDirection:2})
  assert.doesNotMatch(hidden,/At contact|Behind|South|Outside guard|only covers your front/)
  assert.equal(impactReview(g,{impactMode:2}),'')
  assert.equal(g.health,health)
  assert.deepEqual(g.bag,before)
  assert.equal(impactReview(world({saved:validateSurvivor(structuredClone(g.snapshot()))})),'')
  g.time+=39
  assert.equal(impactReview(g),'')
  assert.equal(lastImpact(g),undefined)
})

test('guard lessons respect toggle or hold, remapped shortcuts, no hints and late blocks',t=>{
  const previous=bindings.save()
  t.after(()=>bindings.load(previous))
  assert(bindings.assign('guard',0,'Numpad9').ok)
  const g=world()
  g.focus=true;g.melee.guardSince=-.02
  bite(g,[0,-1])
  const hold=impactReview(g,{guardMode:2})
  assert.match(hold,/Late guard/)
  assert(hold.includes('Hold '+keyName('guard')))
  assert.match(hold,/14 stamina.*4/)
  assert(impactReview(g,{guardMode:1}).includes('Press '+keyName('guard')))
  assert(!impactReview(g,{hints:false}).includes(keyName('guard')))
  g.stagger=0;g.time+=.15
  bite(g,[0,-1])
  assert.match(impactReview(g),/Parried · −4 stamina/)
  assert.doesNotMatch(impactReview(g),/impactCare/)
})

test('an item or recipe preview is rechecked against current stock and panel context, with an explicit return',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document})
  globalThis.document={activeElement:null}
  const game=world(),previous={selected:'torch'},opened=[]
  const app={game,settings:{},panelId:'journal',group:'Condition',packReturn:previous,
    show(id,data){opened.push(id);this.panelId=id;this.data=data;this.packReturn=undefined}}
  const summary={focused:false,focus(){this.focused=true}},review={querySelector:()=>summary}
  const host={querySelector:q=>q==='.impactReview'?review:null}
  assert(!reviewCare(app,'bandage',host))
  bite(game,[1,0])
  const health=game.health
  assert(!reviewCare(app,'kit',host))
  app.group='Finds'
  assert(!reviewCare(app,'bandage',host))
  app.group='Condition';app.data={shift:'ahead'}
  assert(!reviewCare(app,'bandage',host))
  app.data=null
  assert(reviewCare(app,'bandage',host))
  assert.equal(app.panelId,'pack')
  assert.equal(app.data.inspectItem,'bandage')
  assert.equal(game.health,health)
  assert(!reviewCare(app,'bandage',host))
  assert(returnToImpact(app,host))
  assert.equal(app.packReturn,previous)
  assert(summary.focused&&review.open)
  assert(!returnToImpact(app,host))
  game.bag={cloth:2}
  assert(!reviewCare(app,'bandage',host))
  assert.match(impactReview(game),/Review cloth wrap recipe/)
  assert(reviewCare(app,'wrap',host))
  assert.equal(app.data.recipeCount,1)
  assert.equal(game.bag.cloth,2)
  assert(returnToImpact(app,host))
  game.bag={}
  assert(!reviewCare(app,'wrap',host))
  assert.doesNotMatch(impactReview(game),/impactCare/)
  assert.deepEqual(opened,['pack','journal','craft','journal'])
})

test('real dressing use refreshes both the need and the forecast and never offers waste at full health',()=>{
  const g=world()
  g.health=90;g.bleed=2;g.bag={wrap:1,kit:1}
  incomingHit(g,'shot',[1,-1],10)
  assert.match(impactReview(g),/impactCare:wrap.*Bleeding 2 → 1/)
  assert(quickAid(g))
  assert.match(impactReview(g),/impactCare:kit.*Bleeding 1 → 0/)
  assert(quickAid(g))
  assert.equal(g.health,100)
  g.bag={wrap:1,kit:1,cloth:1}
  assert.doesNotMatch(impactReview(g),/impactCare:/)
})

test('a repeated full frame cannot reinterpret a previous bearing or rearm an expired review',()=>{
  const owner=world(),client=world(),tx={},rx={}
  owner.readyAtSpawn();client.readyAtSpawn()
  client.serverReplica=true
  incomingHit(owner,'shot',[1,0],15)
  assert(applyFrame(client,copy(makeFrame(owner,tx)),rx))
  assert.match(impactReview(client),/At contact · Right/)
  client.camYaw=Math.PI
  for(let i=0;i<16;i++){
    owner.time+=.08
    const f=copy(makeFrame(owner,tx))
    if(i===15)assert(f.impacts)
    assert(applyFrame(client,f,rx))
  }
  assert.match(impactReview(client),/At contact · Right/)
  client.clock+=120
  assert.equal(impactReview(client),'')
  assert.equal(lastImpact(client),undefined)
})

test('vehicle damage cannot suggest a dressing, toggle controls on another car or cross a new world',()=>{
  const g=world(),tx={}
  g.driving='one';g.vehicles.one={hp:80}
  incomingHit(g,'carShot',[3,1],20)
  assert(impactFrame(g,tx,false))
  assert.match(impactReview(g),/−20% vehicle/)
  assert.doesNotMatch(impactReview(g),/impactCare/)
  g.driving='two';g.vehicles.two={hp:100}
  assert.equal(currentHits(g),undefined)
  incomingHit(g,'impact',null,6)
  assert(impactFrame(g,tx,false))
  assert.match(impactReview(g),/−6% vehicle/)
  g.space={}
  assert.equal(impactReview(g),'')
})

test('a direct wound leads to one notice, without a brief second bleed flash as it clears',()=>{
  const g=world(),messages=[]
  g.health=86;g.bleed=1
  incomingHit(g,'shot',[0,-1],14)
  const show=()=>showImpacts(g,{},(id,text)=>{if(id==='impactNotice'&&text)messages.push(text)})
  assert(show())
  g.time+=3.5
  assert(!show())
  assert.equal(messages.length,1)
  g.health-=6;g.time+=12
  assert.match(show().html,/Bleeding.*Losing HP/)
  assert.equal(messages.length,2)
  g.bleed=0
  assert(!show())
})
