import assert from 'node:assert/strict'
import test from 'node:test'
import {world} from './fixture.mjs'
import {validList,editList,shoppingPlan,listMatch,targetCount,listOutfit,listLimit} from '../src/shopping.js'
import {shoppingPage,trackControls} from '../src/shopping-panel.js'
import {renderCraft} from '../src/recipe-panel.js'
import {appraise,priceContext} from '../src/appraisal.js'
import {presets} from '../src/wardrobe/catalogue.js'
import {reclaimPlans,confirmReclaim} from '../src/reclaim.js'
import {items,preparations,recipeFor} from '../src/items.js'
import {checkpoint,applyShared,restoreCheckpoint} from '../src/coop-save.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'

const wire=data=>JSON.parse(JSON.stringify(data))
const start=()=>{
  const g=world({testKit:false,mode:'survival',nonce:42})
  g.readyAtSpawn()
  return g
}
const snapshot=g=>validateSurvivor(wire(g.snapshot()))
const add=(g,kind,id,n=1)=>editList(g,[kind,id,0,n].join('~'))
const page=g=>shoppingPage(g,new Map(),new Map())

test('the compact list retains the chosen pane when reviewing supplies',()=>{
  const g=start()
  assert(add(g,'recipe','thread'))
  const before=wire(g.shopping)
  for(const side of ['targets','materials']){
    const html=shoppingPage(g,new Map(),new Map(),[],{listSide:side})
    assert(html.includes('shoppingBody" data-side="'+side+'"'))
    assert(html.includes('data-side="'+side+'" aria-pressed="true"'))
    for(const view of ['listTargets','listMaterials']){
      assert(html.includes('aria-controls="'+view+'"'))
      assert(html.includes('id="'+view+'"'))
    }
  }
  assert.deepEqual(g.shopping,before)
})

test('item targets and recipe batches combine demands without allocating the same wire twice',()=>{
  const g=start(),before={...g.bag}
  assert.ok(add(g,'recipe','lantern',2))
  assert.ok(add(g,'item','wire',2))
  assert.ok(add(g,'recipe','fuse'))
  assert.deepEqual(g.bag,before)
  assert.ok(g.give('wire',3))
  const plan=shoppingPlan(g)
  assert.deepEqual(plan.need.get('wire'),{id:'wire',held:3,wanted:5,left:2})
  assert.equal(plan.missing,4)
  assert.deepEqual(listMatch(plan,'wire'),{id:'wire',n:2,direct:true})
  assert.deepEqual(listMatch(plan,'mainsCord'),{id:'wire',n:3,direct:false})
  assert.equal(listMatch(plan,'apple'),undefined)
  const context=priceContext(g)
  assert.match(appraise(g,'wire',context).tracking,/need 2/)
  assert.match(appraise(g,'mainsCord',context).tracking,/Wire × 3/)
  assert.match(page(g),/3 \/ 5/)
  assert.match(renderCraft({selected:'fuse'},g),/Shopping list/)
  assert.ok(g.give('wire',2))
  assert.equal(listMatch(shoppingPlan(g),'wire'),undefined)
  assert.equal(targetCount(g,'item','wire'),2)
})

test('built-in items and recipe keys are distinct permanent addresses and a learnt recipe respects the mode',()=>{
  for(const id of Object.keys(items))assert.ok(validList([{kind:'item',id,n:1}]))
  for(const r of preparations){
    const row={kind:'recipe',id:r.key??r.id,n:1}
    assert.ok(validList([row],'survival'))
    assert.equal(validList([row],'horde'),!r.trade)
  }
  assert.equal(validList([{kind:'recipe',id:'pack-0',n:1}]),false)
  const g=start()
  assert.ok(add(g,'recipe','orchard-pear',2))
  assert.ok(add(g,'recipe','orchard-apple'))
  assert.ok(add(g,'item','orchard'))
  assert.match(page(g),/supplyRecipe:orchard-pear/)
  assert.match(page(g),/data-look="orchard"/)
  assert.match(trackControls(g,'recipe','orchard-pear'),/2 batches/)
  assert.equal(shoppingPlan(g).need.get('pear').wanted,4)
  g.structures.push({type:'fire',p:[0,0],until:g.clock+90})
  g.bag={pear:4}
  assert.ok(g.craft('orchard-pear',2))
  assert.equal(targetCount(g,'recipe','orchard-pear'),0)
  assert.equal(targetCount(g,'recipe','orchard-apple'),1)
  assert.equal(targetCount(g,'item','orchard'),1)
  assert.equal(shoppingPlan(g).need.get('orchard').left,0)
})

test('only completed batches reduce a recipe goal, including deliberate salvage',()=>{
  const g=start()
  g.bag={dentedFlash:1}
  assert.ok(add(g,'recipe','lantern',2))
  assert.match(page(g),/Ready with salvage/)
  const [plan]=reclaimPlans(g,recipeFor('lantern'))
  assert.equal(g.craft('lantern'),false)
  assert.equal(targetCount(g,'recipe','lantern'),2)
  assert.ok(confirmReclaim(g,plan.token))
  assert.equal(targetCount(g,'recipe','lantern'),1)
  assert.equal(confirmReclaim(g,plan.token),false)
  assert.equal(targetCount(g,'recipe','lantern'),1)
  g.bag={cell:2,wire:2,scrap:2}
  assert.ok(g.craft('lantern',2))
  assert.equal(g.shopping,undefined)
  assert.equal(shoppingPlan(g).need.size,0)
})

test('a chef set adds each wearable piece once and an overflowing set changes nothing',()=>{
  const g=start()
  const chef=listOutfit('Chef')
  assert.deepEqual(chef.ids,['found_toque','found_chefJacket','found_workPants','found_clogs'])
  assert.ok(add(g,'item','found_toque',2))
  assert.ok(editList(g,'set~'+chef.index))
  assert.equal(g.shopping.length,4)
  assert.equal(targetCount(g,'item','found_toque'),2)
  assert.equal(editList(g,'set~'+chef.index),false)
  assert.equal(editList(g,'set~99999'),false)
  assert.equal(editList(g,'set~'+presets.find(p=>p.stagewear).id),false)
  assert.match(page(g),/Chef’s toque/)
  for(const id of ['apple','water','wire','cloth','bandage','lure','parts','bread']){
    assert.ok(add(g,'item',id))
  }
  assert.equal(g.shopping.length,listLimit)
  const before=wire(g.shopping)
  assert.equal(editList(g,'set~0'),false)
  assert.deepEqual(g.shopping,before)
  assert.equal(add(g,'item','apple',2),false)
  assert.ok(editList(g,'item~found_toque~2~0'))
  assert.equal(g.shopping.length,listLimit-1)
})

test('every displayed outfit fits a clean list, and planning leaves the wardrobe alone',()=>{
  for(const preset of presets){
    const set=listOutfit(preset.name)
    if(preset.stagewear||preset.name==='Underwear and slippers'){assert.equal(set,undefined);continue}
    const g=start(),original={...g.equip}
    assert.ok(editList(g,'set~'+set.index),preset.name)
    assert.deepEqual(g.shopping.map(row=>row.id),set.ids)
    assert.deepEqual(g.equip,original)
  }
})

test('targets survive a personal checkpoint and never travel to a second survivor',()=>{
  const a=start(),b=start()
  assert.ok(!snapshot(a).shopping)
  assert.ok(add(a,'recipe','fuse',3))
  assert.ok(add(b,'item','cell'))
  const {personal,shared}=wire(checkpoint(a,true))
  assert.equal(shared.shopping,undefined)
  assert.deepEqual(personal.shopping,a.shopping)
  applyShared(b,shared)
  assert.equal(targetCount(b,'recipe','fuse'),0)
  assert.equal(targetCount(b,'item','cell'),1)
  assert.deepEqual(restoreCheckpoint(a,personal,shared).shopping,a.shopping)
  const saved=snapshot(a)
  assert.ok(editList(a,'recipe~fuse~3~0'))
  assert.equal(saved.shopping[0].n,3)
})

test('a stale list edit is refused and the room immediately reconciles the private target counts',()=>{
  const g=start(),client=start(),tx={},rx={}
  const change=wire(menuAction('shopping','recipe~wrap~0~2'))
  assert.ok(action(g,change))
  assert.equal(action(g,change),false)
  assert.ok(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(g.shopping,client.shopping)
  assert.equal(makeFrame(g,tx).shopping,undefined)
  assert.ok(editList(client,'recipe~wrap~2~3'))
  refreshAfterAction(tx,change)
  assert.ok(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.shopping,g.shopping)
  assert.ok(g.craft('wrap',2))
  const frame=wire(makeFrame(g,tx))
  assert.equal(frame.shopping,null)
  assert.ok(applyFrame(client,frame,rx))
  assert.equal(client.shopping,undefined)
})

test('old and malformed inputs cannot create unknown shopping targets or mutate the pack',()=>{
  const g=start(),client=start(),saved=snapshot(g),frame=wire(makeFrame(g)),rx={}
  const item={kind:'item',id:'wire',n:1}
  for(const bad of [{},[null],[item,item],[{...item,amount:1}],[{...item,id:'constructor'}],
    [{...item,id:[]}],[{...item,kind:'drop'}],[{...item,n:0}],[{...item,n:100}],[{...item,n:.7}],
    [{...item,id:'fuse',kind:'recipe',n:13}],Object.keys(items).slice(0,13).map(id=>({...item,id}))]){
    assert.equal(validList(bad),false)
    assert.throws(()=>validateSurvivor({...saved,shopping:bad}),/shopping|record names/i)
    assert.throws(()=>applyFrame(client,{...frame,shopping:bad},rx))
    assert.equal(client.shopping,undefined)
  }
  for(const cmd of ['','item~wire~0~-1','item~wire~1~2','item~wire~0~00','recipe~apple~0~1','set~0~1','item~wire~0~1~1']){
    assert.equal(action(g,{cmd:'shopping',k:cmd}),false,cmd)
  }
  assert.deepEqual(g.bag,saved.bag)
  assert.ok(applyFrame(client,frame,rx))
})
