import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {studyFabric} from '../src/item-preview.js'
import {packStamp} from '../src/inventory-art.js'
import {editList,listOutfit} from '../src/shopping.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {changeOutfit} from '../src/wardrobe/closet.js'
import {costumes} from '../src/wardrobe/costume-loot.js'
import {outfitPlan,putOnSet} from '../src/wardrobe/dressing.js'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {canTry,fitStats,matchingSets,tryOn} from '../src/wardrobe/try-on.js'
import {comparison,fittingButtons,mirrorPose} from '../src/wardrobe/try-on-panel.js'

const jacket='found_chefJacket',hat='found_toque',suit='found_eodSuit'
const cream={color:0xeddab6,pattern:'plain'},red={color:0x912c2a,pattern:'floral'}
const start=()=>Object.assign(world({testKit:false}),{bag:{},equip:{},fabrics:{}})
const snapshot=({bag,equip,fabrics,wardrobe,garments,cache,storedFabrics,shopping})=>
  structuredClone({bag,equip,fabrics,wardrobe,garments,cache,storedFabrics,shopping})

test('trying each physical item matches wearing the same drop, down to the visible dye and weight',()=>{
  assert.equal(Object.keys(inventoryGear).length,308)
  for(const id of Object.keys(inventoryGear)){
    const g=start(),f=g.addDrop(g.p,'dropped',null,{[id]:1})
    const state=snapshot(g),original=visibleWardrobe(g)
    const plan=tryOn(g,id,studyFabric(g,id,f),f)
    assert.equal(plan.hidden,'',id)
    assert.equal(plan.reason,'',id)
    assert.deepEqual(snapshot(g),state,id)
    assert.equal(visibleWardrobe(g),original,id)
    assert.equal(g.wearFrom(f,id),1,id)
    assert.deepEqual(visibleWardrobe(plan.look),visibleWardrobe(g),id)
    assert.deepEqual(plan.after,fitStats(g),id)
  }
  for(const id of [...Object.keys(items),'constructor','__proto__'])
    assert.equal(canTry(id),Object.hasOwn(inventoryGear,id)||costumes.some(c=>c.id===id),id)
  assert(!tryOn(start(),'camera'))
})

test('each public outfit can be previewed and tracked without consulting an unopened container',()=>{
  const g=start(),state=snapshot(g),seen=new Set()
  g.peekLoot=()=>assert.fail('a guide preview must never generate stock')
  for(const id of Object.keys(inventoryGear)){
    for(const set of matchingSets(g,id)){
      assert(set.ids.includes(id))
      if(seen.has(set.name))continue
      const plan=tryOn(g,id,null,null,set)
      const list=listOutfit(set.name)
      assert.deepEqual(new Set(plan.ids),new Set(list.ids),set.name)
      assert.equal(set.preset,list.index)
      assert(!plan.remove.length&&!plan.stow.length)
      const visible=visibleWardrobe(plan.look).items
      for(const key of set.ids)assert(visible.some(i=>i.id===inventoryGear[key]),key)
      assert(comparison(g,plan,[set],set).includes('shopping:set~'+list.index),set.name)
      seen.add(set.name)
    }
  }
  assert.equal(seen.size,119)
  assert.deepEqual(snapshot(g),state)
  const sets=matchingSets(g,'boots'),last=sets.at(-1)
  assert(sets.length>1)
  const plan=tryOn(g,'boots',null,null,last)
  assert(comparison(g,plan,sets,last).includes('value="'+(sets.length-1)+'" selected'))
  assert(editList(g,'set~'+last.preset))
  assert.match(comparison(g,plan,sets,last),/Outfit on your list/)
  assert.deepEqual(g.equip,{})
  assert.deepEqual(g.bag,{})
})

test('a real kitchen locker shows only its remaining set, preserving the actual print on every piece',()=>{
  const g=start(),f={id:'kitchen',name:'<A & B>'}
  g.bag[jacket]=1
  g.fabrics[jacket]=cream
  g.cache[f.id]={[hat]:1,[jacket]:1,cell:1}
  g.storedFabrics[f.id]={[hat]:cream,[jacket]:red,found_clogs:cream}
  const state=snapshot(g)
  const sets=matchingSets(g,jacket,f),set=sets[0]
  assert(set.found)
  assert.deepEqual(set.ids,[hat,jacket])
  assert(!matchingSets(g,'found_clogs',f).some(s=>s.found))
  const plan=tryOn(g,jacket,studyFabric(g,jacket,f),f,set)
  assert.equal(plan.look.bag[jacket],2)
  const html=comparison(g,plan,sets,set)
  assert(html.includes(packStamp(plan.look,jacket)))
  assert(!html.includes(packStamp(g,jacket)))
  assert(!html.includes('shopping:set')&&!html.includes(f.name))
  assert.deepEqual(snapshot(g),state)
  const actual=outfitPlan(g,f,g.cache[f.id])
  assert.deepEqual(plan.look.equip,actual.equip)
  assert.equal(plan.reason,actual.reason)
  assert.equal(putOnSet(g,f,actual.key),2)
  assert.deepEqual(fitStats(g),plan.after)
  assert.deepEqual(visibleWardrobe(g),visibleWardrobe(plan.look))
})

test('a spare print replaces the displayed jacket without changing the active colour or consuming stock',()=>{
  const g=start()
  g.equip.body=jacket
  g.bag[jacket]=2
  g.fabrics[jacket]={...cream,spares:[{...red,n:1}]}
  const state=snapshot(g),worn=visibleWardrobe(g)
  const sets=matchingSets(g,jacket)
  const spare=tryOn(g,jacket,red)
  assert.deepEqual(spare.before,spare.after)
  assert.notDeepEqual(visibleWardrobe(spare.look),worn)
  const full=tryOn(g,jacket,red,null,sets[0])
  assert.deepEqual(full.look.fabrics[jacket],red)
  assert(comparison(g,full,sets,sets[0]).includes('In pack'))
  assert.equal(visibleWardrobe(g),worn)
  assert.deepEqual(snapshot(g),state)
})

test('a suit displaces incompatible gear and a complete suit replaces its own pack only once',()=>{
  const g=start()
  g.bag={ruck:1,coat:1,found_spaceSuit:18}
  g.equip={body:'coat',back:'ruck'}
  const state=snapshot(g),solo=tryOn(g,suit)
  assert.deepEqual(solo.remove,['coat','ruck'])
  assert.equal(solo.look.bag.coat,1)
  assert.equal(solo.look.equip.body,undefined)
  assert.equal(solo.after.guard,.43)
  assert.equal(solo.before.rain,1)
  assert.equal(solo.after.rain,0)
  assert.match(solo.reason,/Weight limit/)
  assert.match(comparison(g,solo,[]),/Remove first/)
  const [set]=matchingSets(g,suit),complete=tryOn(g,suit,null,null,set)
  assert.deepEqual(complete.remove,['coat'])
  assert.deepEqual(complete.stow,['ruck'])
  assert.equal(complete.look.equip.back,'found_eodPack')
  assert(complete.after.guard>solo.after.guard&&complete.after.limit>solo.after.limit)
  assert.deepEqual(snapshot(g),state)
})

test('comparisons include garment condition and the pockets actually freed by a packed coat',()=>{
  const id='found_raincoat',g=start()
  g.bag[id]=1
  const fresh=tryOn(g,id)
  assert.equal(fresh.after.rain,.94)
  assert.equal(fresh.after.used,0)
  assert.equal(fresh.before.used,1)
  assert.equal(fresh.before.load,fresh.after.load)
  g.garments[id]={wear:50,dirt:50,wet:100}
  const worn=tryOn(g,id)
  assert(worn.after.rain<fresh.after.rain&&worn.after.heat<fresh.after.heat)
  const html=comparison(g,worn,[])
  assert.match(html,/Rain protection/)
  assert.match(html,/Bite damage blocked/)
  assert(!html.includes('undefined')&&!html.includes('NaN'))
})

test('every folded costume uses the same appearance as the closet with physical gear still fitted',()=>{
  assert.equal(costumes.length,20)
  for(const {id,preset} of costumes){
    const g=start()
    g.bag={boots:1,[id]:1}
    g.equip={feet:'boots'}
    g.garments[id]={wet:30,dirt:55,wear:60}
    const state=snapshot(g),plan=tryOn(g,id)
    assert.deepEqual(plan.before,plan.after)
    assert.deepEqual(snapshot(g),state)
    assert.match(comparison(g,plan,[]),/Costumes/)
    assert(changeOutfit(g,'preset',{preset,seed:0}))
    assert.deepEqual(visibleWardrobe(plan.look),visibleWardrobe(g),id)
  }
})

test('mirror defaults face the relevant side and zoom towards the chosen piece',()=>{
  assert(mirrorPose('ruck').yaw>Math.PI/2)
  assert(mirrorPose(hat).height>mirrorPose(jacket).height)
  assert(mirrorPose('boots').height<.25)
  assert.match(fittingButtons('single',true),/data-look="single" aria-pressed="true"/)
  assert(!fittingButtons('item',false).includes('data-look="set"'))
})
