import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {dyeLots,dyeKey,validDyes,splitDyes,joinDyes,firstDye,selectDye} from '../src/wardrobe/fabric-stack.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {validFabrics} from '../src/wardrobe/recovery.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {packStamp} from '../src/inventory-art.js'

const id='found_chefJacket'
const blue={color:0x195388,pattern:'check'},ivory={color:0xf3e9c8,pattern:'plain'},red={color:0x812532,pattern:'stripe'}
const mixed={...blue,spares:[{...ivory,n:1},{...red,n:2}]}
const colors=(row,n)=>dyeLots(row,n).flatMap(f=>Array(f.n).fill(dyeKey(f)))
const keys=(...dyes)=>dyes.map(dyeKey)
const fitted=g=>firstDye(visibleWardrobe(g).items.find(i=>i.id==='chefJacket'))
const resume=g=>world({saved:validateSurvivor(structuredClone(g.snapshot()))})
function drop(g,dyes,n=1){
  const f=g.addDrop([.4,0],'dropped',null,{[id]:n})
  g.storedFabrics[f.id]={[id]:structuredClone(dyes)}
  return f
}

test('every split both within and across dyes conserves the quantity and the original order',()=>{
  for(let a=1;a<=6;a++)for(let b=1;b<=6;b++)for(let c=1;c<=6;c++){
    const n=a+b+c
    const stack=joinDyes(joinDyes(blue,a,ivory,b),a+b,red,c)
    const all=colors(stack,n)
    assert.equal(all.length,n)
    assert(validDyes(stack,n))
    for(let i=0;i<=n;i++){
      const {taken,left}=splitDyes(stack,n,i)
      if(i)assert(validDyes(taken,i))
      if(n-i)assert(validDyes(left,n-i))
      assert.deepEqual(colors(taken,i),all.slice(0,i))
      assert.deepEqual(colors(left,n-i),all.slice(i))
      assert.deepEqual(joinDyes(taken,i,left,n-i),stack)
    }
  }
  assert.deepEqual(joinDyes(mixed,5,mixed,5),{...blue,spares:[{...ivory,n:2},{...red,n:4}]})
  assert.deepEqual(joinDyes(blue,40,blue,2),blue)
})

test('saved colours cannot exceed the real quantity, smuggle stats, invent an item or repeat a dye',()=>{
  const g=world({testKit:false})
  assert(g.give(id,4))
  const saved=g.snapshot()
  const bad=[null,[],[{}],[{...red,n:0}],[{...red,n:1.3}],[{...red,n:4}],[{...red,n:-1}],
    [{...red,n:2},{...ivory,n:2}],[{...red,n:1},{...red,n:1}],[{...blue,n:1}],[{...red,n:1,condition:{}}],
    [{...red,n:1,color:2**24}],[{...red,n:1,pattern:'fake'}],[{color:0,pattern:'plain',n:1,spares:[]}]]
  for(const spares of bad){
    const dye={...blue,spares}
    assert(!validDyes(dye,4))
    assert.throws(()=>validateSurvivor({...saved,fabrics:{[id]:dye}}),/clothing fabric/)
    assert.throws(()=>validateSurvivor({...saved,cache:{box:{[id]:4}},storedFabrics:{box:{[id]:dye}}}),/stored fabric/)
  }
  assert(!validFabrics({water:mixed},{water:5}))
  assert(!validFabrics({flightbag:mixed},{flightbag:5}))
  assert(validFabrics({[id]:mixed},{[id]:4}))
  assert(validFabrics({[id]:red},{[id]:1}))
})

test('partial takes, bulk drops, occupied storage, selling and refitting keep every remaining copy',()=>{
  let g=world({testKit:false})
  const first=drop(g,mixed,5)
  assert.equal(g.wearFrom(first,id),1)
  assert.equal(g.transfer(first,id,2),2)
  assert.deepEqual(fitted(g),blue)
  assert.deepEqual(colors(g.fabrics[id],3),keys(blue,blue,ivory))
  assert.deepEqual(g.storedFabrics[first.id][id],red)
  g=resume(g)
  const f=g.drops.find(f=>f.id===first.id)
  assert.equal(g.transfer(f,id,2),2)
  assert(!g.storedFabrics[first.id])
  assert.deepEqual(g.fabrics[id],mixed)
  const shelf={id:'camp/22',storage:true}
  g.cache[shelf.id]={[id]:1}
  g.storedFabrics[shelf.id]={[id]:red}
  assert.equal(g.transfer(shelf,id,3,true),3)
  assert.deepEqual(colors(g.storedFabrics[shelf.id][id],4),keys(red,blue,blue,ivory))
  assert.deepEqual(g.fabrics[id],red)
  assert.deepEqual(fitted(g),red)
  assert.equal(g.transfer(shelf,id,2),2)
  assert.deepEqual(colors(g.fabrics[id],4),keys(red,red,red,blue))
  assert.deepEqual(colors(g.storedFabrics[shelf.id][id],2),keys(blue,ivory))
  assert(selectDye(g,id,dyeKey(blue)))
  assert.deepEqual(fitted(g),blue)
  assert(g.drop(id,2))
  assert.deepEqual(colors(g.storedFabrics[g.drops.at(-1).id][id],2),keys(blue,red))
  assert.deepEqual(fitted(g),red)
  assert(g.give(id,-1))
  assert.deepEqual(g.fabrics[id],red)
  assert(g.give(id,-1))
  assert(!g.fabrics)
  assert(!g.equip.body)
  assert.deepEqual(resume(g).storedFabrics,g.storedFabrics)
})

test('ordinary finds, old purchases and stored defaults retain their own colours beside recovered gear',()=>{
  const g=world({testKit:false}),shelf={id:'camp/19',storage:true}
  const art=packStamp(g,id)
  g.cache[shelf.id]={[id]:1}
  assert.equal(g.wearFrom(drop(g,blue),id),1)
  assert.notEqual(art,packStamp(g,id))
  assert(g.give(id))
  const expected=firstDye(g.fabrics[id].spares[0])
  assert.deepEqual(colors(g.fabrics[id],2),keys(blue,expected))
  assert.equal(g.transfer(shelf,id,1,true),1)
  assert.equal(art,packStamp(g,id))
  assert.deepEqual(colors(g.storedFabrics[shelf.id][id],2),keys(expected,blue))
  assert.equal(g.transfer(shelf,id,2),2)
  assert.deepEqual(colors(g.fabrics[id],3),keys(expected,expected,blue))
  assert.equal(g.wearFrom(drop(g,red),id),1)
  assert.deepEqual(fitted(g),red)
  assert.deepEqual(colors(g.fabrics[id],4),keys(red,expected,expected,blue))
})

test('one selected colour crosses a dedicated correction without leaking the rest of the bag to the other seat',()=>{
  const g=world({testKit:false}),guest=world({testKit:false}),client=world({testKit:false})
  const state=new SharedState(g),tx={},rx={}
  state.bind('host',g);state.bind('guest',guest)
  assert(guest.give(id,4))
  guest.fabrics={[id]:structuredClone(mixed)}
  assert(guest.use(id))
  assert(applyFrame(client,makeFrame(guest,tx),rx))
  assert.deepEqual(fitted(client),blue)
  const original=guest.fabrics
  assert(!selectDye(guest,id,'ffffff-digital'))
  assert(!selectDye(guest,'water',dyeKey(red)))
  assert(!selectDye(guest,id,dyeKey(blue)))
  assert.equal(guest.fabrics,original)
  assert(selectDye(guest,id,dyeKey(red)))
  assert.deepEqual(original[id],mixed)
  const packet=makeFrame(guest,tx),bad=structuredClone(packet)
  bad.pack.fabrics[id].spares[0].n=4
  assert.throws(()=>applyFrame(client,bad,rx),/Invalid actor/)
  assert(applyFrame(client,packet,rx))
  assert.deepEqual(fitted(client),red)
  assert(!Object.hasOwn(visibleWardrobe(client).items.find(i=>i.id==='chefJacket'),'spares'))
  assert(guest.drop(id,3))
  assert(applyFrame(client,makeFrame(guest,tx),rx))
  assert.deepEqual(fitted(client),ivory)
  assert.deepEqual(colors(client.storedFabrics[guest.drops.at(-1).id][id],3),keys(red,red,blue))
  const {personal,shared}=state.checkpointGroup()
  validateGroup(g,personal,shared)
  assert(!personal.host.fabrics&&!shared.fabrics)
  assert.deepEqual(restoreState(g,personal.guest,shared).fabrics,guest.fabrics)
})
