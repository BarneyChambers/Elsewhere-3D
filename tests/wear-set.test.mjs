import test from 'node:test'
import assert from 'node:assert/strict'
import {heavyCargo,world} from './fixture.mjs'
import {items} from '../src/items.js'
import {dressButton} from '../src/inventory.js'
import {packing} from '../src/packing.js'
import {action,menuAction,packAction} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {takeNearby,wearSet} from '../src/vicinity.js'
import {outfitPlan} from '../src/wardrobe/dressing.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {clothingManifest,inventoryGear} from '../src/wardrobe/ratings.js'
import {dress} from '../src/wardrobe/wardrobe.js'

function set(n=19){
  const g=world({testKit:false}),clothes=clothingManifest(dress(n,359))
  g.ready=true
  const f=g.addDrop(g.p,'infected','chef/52',null,g.y,null,null,undefined,undefined,structuredClone(clothes))
  const bag=g.cache[f.id],plan=()=>outfitPlan(g,f,bag)
  return {g,f,bag,clothes,plan}
}
const snapshot=g=>structuredClone([g.bag,g.equip,g.fabrics,g.cache,g.storedFabrics])

test('one click equips the chef, keeps the checks on the trousers and leaves the contents of their pockets',()=>{
  const {g,f,bag,clothes,plan}=set()
  const initial=snapshot(g)
  const {key,ids,mass,reason}=plan()
  assert.deepEqual(snapshot(g),initial)
  assert.equal(reason,'')
  assert.equal(mass,ids.reduce((s,id)=>s+items[id].weight,0))
  assert.equal(ids.length,4)
  assert.equal(wearSet(g,f.id,key),4)
  assert(!plan())
  assert.deepEqual(g.fabrics,clothes)
  assert.equal(g.fabrics.found_workPants.pattern,'check')
  assert(Object.keys(bag).length>0)
  for(const id of ids)assert.equal(g.equip[items[id].slot],id)
  assert(!g.storedFabrics[f.id])
  const after=snapshot(g)
  assert.equal(wearSet(g,f.id,key),0)
  assert.deepEqual(snapshot(g),after)
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(visibleWardrobe(g),visibleWardrobe(h))
})

test('the dedicated game derives the exact pieces afresh and refuses remote, stale and repeated clicks',()=>{
  const {g,f,bag,plan}=set()
  const cmd=packAction('outfit',plan().key,f)
  g.p=[0,16]
  assert(!action(g,cmd))
  g.p=[0,0]
  assert(!action(g,{...cmd,k:'water'}))
  assert(!action(g,{...cmd,count:4}))
  assert(!action(g,{...cmd,one:true}))
  assert(takeNearby(g,f.id,'found_clogs'))
  const before=snapshot(g)
  assert(!action(g,cmd))
  assert.deepEqual(snapshot(g),before)
  const next=packAction('outfit',plan().key,f)
  assert(action(g,next))
  assert(!action(g,next))
  assert.equal(g.equip.feet,'found_clogs')
  assert(!bag.found_toque)
})

test('a set fits together even when the first individual piece exceeds the weight limit',()=>{
  const {g,f,plan}=set(49)
  g.bag={...heavyCargo}
  const before=plan()
  assert.equal(before.reason,'')
  assert.equal(g.wearFrom(f,'found_tacticalGloves'),1)
  assert.equal(g.wearFrom(f,'found_eodHelmet'),0)
  assert.equal(wearSet(g,f.id,before.key),0)
  const remaining=plan()
  assert.equal(remaining.reason,'')
  assert.equal(wearSet(g,f.id,remaining.key),4)
  assert.equal(g.capacity,370)
  assert(g.load<=g.capacity)
  assert.equal(g.equip.back,'found_eodPack')
})

test('a blocked helmet, filled pack or worn replacement leaves everything in place until it fits',()=>{
  const {g,f,plan}=set(49)
  const key=plan().key
  assert(g.give('found_shades')&&g.use('found_shades'))
  assert.match(plan().reason,/Remove/)
  let before=snapshot(g)
  assert.equal(wearSet(g,f.id,key),0)
  assert.deepEqual(snapshot(g),before)
  assert(g.use('found_shades'))
  // The bomb suit now increases carrying capacity by more than its own
  // weight. Try the chef uniform to exercise a genuinely blocked set.
  const full=set(19)
  full.g.bag={...heavyCargo}
  assert.match(full.plan().reason,/Weight/)
  before=snapshot(full.g)
  assert.equal(wearSet(full.g,full.f.id,full.plan().key),0)
  assert.deepEqual(snapshot(full.g),before)
  assert(g.give('found_toque')&&g.use('found_toque'))
  const next=plan()
  assert.equal(next.replacements,1)
  assert.equal(wearSet(g,f.id,key),0)
  assert.equal(wearSet(g,f.id,next.key),5)
  assert(packing(g).order.includes('found_toque'))
})

test('every full regular uniform can be put on together without overwriting existing stack colours',()=>{
  for(let n=1;n<=120;n++){
    const {g,f,plan,clothes}=set(n)
    if(n===86)assert(g.give('pack')&&g.use('pack'))
    if(Object.keys(clothes).length<2){assert(!plan());continue}
    const fit=plan(),id=fit.ids[0]
    assert.equal(fit.ids.length,Object.keys(clothes).length,'complete preset '+n)
    assert.equal(fit.reason,'','capacity for '+n)
    if(n===19){
      assert(g.give(id))
      g.fabrics={[id]:{color:0xfa7321,pattern:'plain'}}
    }
    assert.equal(wearSet(g,f.id,fit.key),fit.ids.length,n)
    if(n===19){
      assert.equal(g.bag[id],2)
      assert.deepEqual(g.fabrics[id],{...clothes[id],spares:[{color:0xfa7321,pattern:'plain',n:1}]})
    }
    const state=visibleWardrobe(g)
    for(const id of fit.ids)assert(state.items.some(i=>i.id===inventoryGear[id]),n+' '+id)
  }
})

test('Search offers the same kit, checked against the active container on the dedicated host',()=>{
  const {g,f,bag,plan}=set()
  const {key}=plan(),command=menuAction('dress',key,f)
  assert(dressButton(g,f,bag).includes('data-do="dress:'+key+'"'))
  assert(!action(g,command))
  g.onPanel('loot',f)
  assert(!action(g,{...command,source:'drop/other'}))
  g.p=[-50,0]
  assert(!action(g,command))
  g.p=[0,0]
  assert(action(g,command))
  assert.equal(g.equip.body,'found_chefJacket')
  assert(!action(g,command))
  assert.equal(dressButton(g,f,bag),'')
})
