import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {validExpiry,splitExpiry,mixExpiry,coolExpiry,spoil} from '../src/food/freshness.js'
import {looseId} from '../src/stock/loose.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {checkpoint,applyShared} from '../src/coop-save.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {settleFridge,freshnessHours} from '../src/household.js'

const wire=v=>JSON.parse(JSON.stringify(v))
function survivor(){
  const g=world({mode:'explore',testKit:false})
  g.readyAtSpawn()
  g.bag={};g.equip={};g.perishable={}
  return g
}
const give=(g,id,n,left)=>assert(g.give(id,n,g.clock+left-items[id].perish))

test('a shared clock jump cannot serve expired food or give a younger portion the wrong date',()=>{
  for(const action of ['eat','drop','store','unpack']){
    const g=survivor(),t=g.clock,id=action==='unpack'?'citrus':'milk'
    give(g,id,2,40);give(g,id,2,160)
    // A shared clock arrives between active ticks, including after rejoin.
    g.clock=t+40
    const h=world({saved:validateSurvivor(wire(g.snapshot()))})
    h.food=h.water=20
    if(action==='store'){
      h.cache.box={}
      assert.equal(h.transfer({id:'box',storage:true},id,1,true),1)
      assert.equal(h.storedExpiry.box[id],t+160)
    }else if(action==='drop'){
      assert(h.drop(id))
      assert.equal(h.storedExpiry[h.drops.at(-1).id][id],t+160)
    }else{
      assert(h.use(id))
      if(action==='unpack')assert.equal(h.perishable.orange,t+160)
      else assert.equal(h.bag.empty,1)
    }
    assert.equal(h.bag.spoiled,2)
    assert.equal(h.bag[id],1)
    assert.equal(h.perishable[id],t+160)
    h.clock=t+160
    const before=h.water
    assert(!h.use(id))
    assert.equal(h.water,before)
    assert(!h.bag[id])
    assert.match(h.messages.at(-1).text,/spoiled/)
  }
})

test('only the oldest portions go bad when an older find joins a fresh shop purchase',()=>{
  const g=survivor(),t=g.clock
  give(g,'milk',2,600)
  give(g,'milk',3,90)
  give(g,'milk',1,600)
  give(g,'milk',1,190)
  assert.deepEqual(g.perishable.milk,[[t+90,3],[t+190,1],[t+600,3]])
  assert(g.give('milk',-1))
  assert.deepEqual(g.perishable.milk,[[t+90,2],[t+190,1],[t+600,3]])
  const saved=validateSurvivor(wire(g.snapshot()))
  const h=world({saved})
  h.advance(200)
  assert.equal(h.bag.spoiled,3)
  assert.equal(h.bag.milk,3)
  assert.equal(h.perishable.milk,t+600)
  h.advance(400)
  assert.deepEqual(h.bag,{spoiled:6})
  assert.equal(h.perishable.milk,undefined)
})

test('a partial deposit, a ground split and a pickup keep their exact original dates',()=>{
  const g=survivor(),box={id:'box',storage:true},t=g.clock
  g.cache.box={berries:2}
  g.storedExpiry.box={berries:t+170}
  give(g,'berries',2,300)
  give(g,'berries',2,50)
  assert.equal(g.transfer(box,'berries',3,true),3)
  assert.deepEqual(g.storedExpiry.box.berries,[[t+50,2],[t+170,2],[t+300,1]])
  assert.equal(g.perishable.berries,t+300)
  assert.equal(g.transfer(box,'berries',3),3)
  assert.deepEqual(g.storedExpiry.box.berries,[[t+170,1],[t+300,1]])
  assert.deepEqual(g.perishable.berries,[[t+50,2],[t+170,1],[t+300,1]])
  assert(g.drop('berries',3))
  const f=g.drops.at(-1)
  assert.deepEqual(g.storedExpiry[f.id].berries,[[t+50,2],[t+170,1]])
  g.advance(60)
  assert.equal(looseId(g,f),undefined)
  assert.equal(g.cache[f.id].berries,3)
  g.checkStorage(f.id)
  assert.deepEqual(g.cache[f.id],{berries:1,spoiled:2})
  assert.equal(g.transfer(f,'berries'),1)
  assert.deepEqual(g.perishable.berries,[[t+170,1],[t+300,1]])
  const snap=wire(g.snapshot())
  assert(!g.give('berries',-4))
  assert.deepEqual(g.perishable,snap.perishable)
  g.advance(120)
  g.checkStorage('box')
  assert.deepEqual(g.cache.box,{berries:1,spoiled:1})
  assert.deepEqual(g.bag,{berries:1,spoiled:1})
})

test('fridge cooling shifts every date and cannot age a previous checkpoint',()=>{
  const g=survivor(),t=g.clock
  g.cache.cold={freshfish:4}
  const dates=[[t+50,1],[t+150,3]]
  g.storedExpiry.cold={freshfish:dates}
  g.fridges.cold={checked:t,backup:t+100}
  g.clock+=80
  settleFridge(g,'cold')
  assert.deepEqual(dates,[[t+50,1],[t+150,3]])
  assert.deepEqual(g.storedExpiry.cold.freshfish,[[t+110,1],[t+210,3]])
  assert.ok(freshnessHours(g,'cold',g.storedExpiry.cold.freshfish)>=1)
  g.checkStorage('cold')
  assert.equal(g.cache.cold.freshfish,4)
  g.clock+=128
  g.checkStorage('cold')
  assert.deepEqual(g.cache.cold,{freshfish:3,spoiled:1})
})

test('opening the earlier citrus crate preserves other oranges and the later crate',()=>{
  const g=survivor(),t=g.clock
  give(g,'orange',1,400)
  give(g,'citrus',1,80)
  give(g,'citrus',1,240)
  assert(g.use('citrus'))
  assert.deepEqual(g.perishable.orange,[[t+80,5],[t+400,1]])
  assert.equal(g.perishable.citrus,t+240)
})

test('a shared checkpoint and dedicated pack and stock channels preserve mixed dates',()=>{
  const a=survivor(),b=survivor()
  give(a,'apple',1,100)
  give(a,'apple',2,300)
  const f={id:'drop/73',p:a.p.slice(),y:a.y,kind:'dropped'}
  const dates=wire(a.perishable)
  a.cache[f.id]={apple:3}
  a.storedExpiry[f.id]=dates
  a.drops.push(f)
  a.cache.grocer={apple:3}
  a.storedExpiry.grocer=dates
  applyShared(b,wire(checkpoint(a,true).shared))
  assert.deepEqual(b.storedExpiry.grocer,dates)
  const frame=wire(makeFrame(a))
  assert.ok(applyFrame(b,frame,{}))
  assert.deepEqual(b.perishable,dates)
  assert.deepEqual(b.storedExpiry[f.id],dates)
  for(const bad of [[],[[1,1]],[[2,1],[1,2]],[[2,1],[2,2]],[[1,0],[2,3]],[[1,1],[2,3]],[[1,.5],[2,2.5]]]){
    const saved=wire(a.snapshot())
    saved.perishable.apple=bad
    assert.throws(()=>validateSurvivor(saved),/expiry dates/)
    const malformed=wire(frame)
    malformed.seq++
    malformed.stock.find(r=>r[0]===f.id)[2].apple=bad
    assert.throws(()=>applyFrame(b,malformed,{}))
    assert.deepEqual(b.storedExpiry[f.id],dates)
  }
})

test('every split recombines, dates stay ordered and only due portions spoil',()=>{
  for(let n=2;n<=40;n++){
    const dates=Array.from({length:n},(_,i)=>[i+1,i%3+1])
    const total=dates.reduce((s,[,v])=>s+v,0)
    assert(validExpiry(dates,total))
    for(let i=1;i<total;i++){
      const {taken,left}=splitExpiry(dates,total,i)
      assert(validExpiry(taken,i)&&validExpiry(left,total-i))
      assert.deepEqual(mixExpiry(left,total-i,taken,i),dates)
    }
    const bag={fish:total},times={fish:coolExpiry(dates,1.5)}
    for(let k=1;k<=n;k++){
      assert.equal(spoil(bag,times,'fish',k+1.5),dates[k-1][1])
      assert.equal((bag.fish||0)+bag.spoiled,total)
    }
    assert.deepEqual(times,{})
  }
})
