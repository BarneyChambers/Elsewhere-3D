import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flat,world} from './fixture.mjs'
import {makeAnimal,species} from '../src/habitats.js'
import {careHistory,farmPrompt,finishCare,offer} from '../src/livestock.js'
import {herdAction,herdPanel,validFamilies} from '../src/husbandry.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {animalLimit} from '../src/wildlife.js'

function field(kind='sheep'){
  const g=world({mode:'explore',testKit:false})
  const a=makeAnimal(kind,[0,-2.3],0,1),b=makeAnimal(kind,[2,0],0,2)
  g.equip={}
  g.bag={cloth:2,thread:2,greens:5,empty:4,water:2}
  g.wildlife.animals.push(a,b)
  return {g,a,b}
}
function family(kind){
  const {g,a,b}=field(kind)
  finishCare(g,a);finishCare(g,b);finishCare(g,a)
  const before={...g.bag}
  assert.match(herdPanel(g),/data-do="herd:pair\/1\/2"/)
  assert(herdAction(g,'pair/1/2'))
  assert.deepEqual(g.bag,{...before,cloth:before.cloth-1,thread:before.thread-1})
  const row=g.livestock.families[0]
  assert(validFamilies([row]))
  return {g,a,b,row}
}
const restore=g=>world({saved:validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))})

test('two actual feeds and a watered pasture expose a local pairing without remote or repeat spending',()=>{
  const {g,a,b}=field()
  assert.match(herdPanel(g),/Feed both/)
  g.crouch=true;a.timer=b.timer=20;b.stay=5
  advance(g,.2)
  assert.equal(g.prompt?.item,a)
  g.interact();advance(g,1.7)
  assert(g.livestock.ids[a.id])
  g.p=[0,0]
  finishCare(g,b)
  assert.match(herdPanel(g),/Water this pasture/)
  assert(!herdAction(g,'pair/1/2'))
  finishCare(g,a)
  const before={...g.bag}
  b.alert=1
  assert(!herdAction(g,'pair/1/2'))
  b.alert=0;g.p=[30,30]
  assert(!herdAction(g,'pair/1/2'))
  g.p=[0,0];b.sector='1:0'
  assert(!herdAction(g,'pair/1/2'))
  b.sector='0:0'
  assert.deepEqual(g.bag,before)
  delete g.bag.cloth
  assert(!herdAction(g,'pair/1/2'))
  assert.equal(g.bag.thread,before.thread)
  g.bag.cloth=before.cloth
  assert(herdAction(g,'pair/1/2'))
  assert(!herdAction(g,'pair/1/2'))
  assert.equal(g.livestock.families.length,1)
  assert.equal(g.bag.cloth,before.cloth-1)
  assert.equal(g.bag.thread,before.thread-1)
})

test('a scheduled young animal inherits from both parents and survives time skips, streaming and reload',()=>{
  for(const kind of ['sheep','pig','dairy-cow']){
    const {g,a,b,row}=family(kind)
    assert.deepEqual(row,family(kind).row)
    assert.deepEqual(row.parents,[1,2])
    assert.equal(row.born,g.day+1)
    assert(row.size===a.size||row.size===b.size)
    assert.deepEqual(row.tint,row.size===a.size?b.tint:a.tint)
    assert.equal(row.mature-row.born,row.trait==='Early'?2:3)
    assert.match(herdPanel(g),/Due Day 2/)
    const h=restore(g)
    h.wildlife.stream(h)
    assert.equal(h.wildlife.animals.length,0)
    h.advance(1440)
    h.wildlife.stream(h)
    const child=h.wildlife.animals[0]
    assert.equal(child.id,row.id)
    assert.equal(child.kind,kind)
    assert.deepEqual(child.tint,row.tint)
    assert(child.size<row.size)
    assert.equal(child.radius,species[kind].radius*child.size)
    assert(herdAction(h,'locate/'+row.id))
    assert.deepEqual(h.marker,row.home)
    h.wildlife.stream(h)
    assert.equal(h.wildlife.animals.length,1)
    h.wildlife.reset()
    h.space.remove('0:0')
    h.advance(1440*(row.mature-row.born))
    h.wildlife.stream(h)
    assert.equal(h.wildlife.animals.length,0)
    h.integrate(flat())
    h.wildlife.stream(h)
    assert.equal(h.wildlife.animals[0].size,row.size)
    assert.equal(h.wildlife.animals[0].id,row.id)
    assert.match(herdPanel(h),/Adult/)
  }
})

test('feeding young changes the maturity date once, with no adult produce or stale daily rewards',()=>{
  const {g,row}=family('sheep')
  const h=restore(g)
  h.clock+=1440;h.wildlife.stream(h)
  const child=h.wildlife.animals[0]
  h.p=[child.p[0],child.p[1]+2]
  const thread=h.bag.thread,greens=h.bag.greens
  const care=offer(h,child).care
  child.alert=1
  finishCare(h,child,care)
  assert.equal(h.bag.greens,greens)
  child.alert=0
  finishCare(h,child,care)
  finishCare(h,child,care)
  assert.equal(h.bag.thread,thread)
  assert.equal(h.bag.greens,greens-1)
  assert.equal(h.livestock.families[0].mature,row.mature-1)
  const next=restore(h)
  assert(next.livestock.ids[row.id])
  next.clock+=1440*(row.mature-1-next.day)
  next.wildlife.stream(next)
  const adult=next.wildlife.animals[0]
  next.p=[adult.p[0],adult.p[1]+2]
  // The original harvest has expired by the time this lamb matures.
  assert.equal(offer(next,adult),null)
  assert(next.give('greens'))
  assert.equal(next.bag.spoiled,greens-1)
  finishCare(next,adult)
  assert(next.bag.thread>=thread+2)
  assert.equal(next.livestock.families[0].mature,row.mature-1)
})

test('adults can start another generation but cannot pair with a parent',()=>{
  const {g,a,row}=family('sheep')
  g.clock=(row.mature-1)*1440+600
  g.wildlife.stream(g)
  const child=g.wildlife.animals.find(o=>o.id===row.id)
  const unrelated=makeAnimal('sheep',[1,-1],0,9)
  g.wildlife.animals=[a,child,unrelated]
  g.p=[child.p[0],child.p[1]+2]
  assert(g.give('greens',3))
  assert.equal(g.bag.spoiled,3)
  finishCare(g,child)
  g.p=[0,0]
  finishCare(g,a)
  finishCare(g,unrelated)
  finishCare(g,unrelated)
  assert(g.livestock.ids[a.id])
  assert(!herdPanel(g).includes('herd:pair/1/'+row.id))
  assert(!herdAction(g,'pair/1/'+row.id))
  assert(herdAction(g,'pair/9/'+row.id))
  const next=g.livestock.families[1]
  assert.deepEqual(next.parents,[9,row.id])
  assert(next.size===row.size||next.size===unrelated.size)
  assert.deepEqual(restore(g).livestock.families,g.livestock.families)
})

test('pasture prompts skip expired feed and a change of snack requires a fresh offer',()=>{
  const {g,a}=field()
  g.perishable.greens=g.clock+1
  assert(g.give('apple'))
  const first=offer(g,a).care
  assert.equal(first.snack,'greens')
  g.clock++
  const before=structuredClone(g.bag),prompts=[]
  farmPrompt(g,(animal,action,label)=>{if(animal===a)prompts.push(label)})
  assert.match(prompts[0],/Feed apple/)
  finishCare(g,a,first)
  assert.deepEqual(g.bag,before)
  assert(!g.livestock.ids[a.id])
  const fresh=offer(g,a).care
  assert.equal(fresh.snack,'apple')
  finishCare(g,a,fresh)
  assert.equal(g.bag.apple,undefined)
  assert.equal(g.bag.spoiled,before.greens)
  assert.equal(g.bag.thread,before.thread+2)
  assert(g.livestock.ids[a.id])
})

test('a local birth shares the wildlife cap without displacing nearby or tended animals',()=>{
  const {g,row}=family('pig')
  g.clock+=1440
  g.livestock=careHistory(g)
  const others=Array.from({length:animalLimit},(_,i)=>makeAnimal('sheep',[16+i,0],0,i+10))
  const tended=others.at(-1),distant=others.at(-2)
  g.livestock.ids[tended.id]=true
  g.wildlife.animals=others.slice()
  g.wildlife.stream(g)
  const {animals}=g.wildlife
  assert.equal(animals.length,animalLimit)
  assert(animals.some(a=>a.id===row.id))
  assert(animals.includes(tended))
  assert(!animals.includes(distant))
  g.wildlife.stream(g)
  assert.equal(g.wildlife.animals.length,animalLimit)
  assert.equal(g.wildlife.animals.filter(a=>a.id===row.id).length,1)
})

test('legacy care and malformed family records cannot create new animals',()=>{
  const {g,row}=family('pig')
  assert.deepEqual(careHistory(g,{day:1,ids:{}}).families,[])
  for(const rows of [null,{},[row,row],[row,{...row,id:row.id+1}],...[
    {parents:[1,1]},{size:8},{trait:'bad'},{tint:[1,-1,1]},{kind:'bat'},
    {home:[129,0]},{mature:row.born},{trait:'Early',mature:row.born+3},{parents:[2,row.id]},{id:7}
  ].map(delta=>[{...row,...delta}])]){
    assert(!validFamilies(rows))
    assert.throws(()=>validateSurvivor({...g.snapshot(),livestock:{...g.livestock,families:rows}}),/herd families/)
    assert.deepEqual(careHistory(g,{families:rows}).families,[])
  }
})
