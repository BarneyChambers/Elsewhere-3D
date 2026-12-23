import test from 'node:test'
import assert from 'node:assert/strict'
import {salvage,materials} from '../src/salvage.js'
import {salvageArt} from '../src/item-art/salvage.js'
import {items,weight} from '../src/items.js'
import {usedSlots,pockets} from '../src/packing.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {trades,homes} from '../src/stock/fixtures.js'
import {venueLines,businessLines} from '../src/stock/specialties.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {matchingGoods,carriedSalvage} from '../src/stock/guide.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'
import {world} from './fixture.mjs'

const objects=new Set(salvage.map(([id])=>id))
test('every intact object breaks down once for exactly the materials advertised',()=>{
  assert.equal(objects.size,48)
  assert.deepEqual(new Set(Object.keys(salvageArt)),objects)
  const used=new Set(),g=world({testKit:false})
  g.equip={}
  for(const id of objects){
    g.bag={[id]:1}
    const parts=items[id].salvage
    assert.equal(items[id].action,'Dismantle')
    assert.ok(weight(parts)<=items[id].weight+1e-6)
    assert.ok(g.use(id),id)
    assert.deepEqual(g.bag,parts)
    assert.equal(g.use(id),false)
    assert.deepEqual(g.bag,parts)
    for(const key of Object.keys(parts)){
      used.add(key)
      assert.ok(!restricted(key)&&!items[key].salvage)
      assert.ok(sourceIndex().get(key).get('Salvage').has(items[id].name))
    }
  }
  assert.deepEqual(used,new Set(materials))
})

test('accept the complete exchange or leave the original and all existing stacks alone',()=>{
  const g=world({testKit:false})
  g.equip={}
  g.bag={coilPhone:2,seed:16*(pockets-1)}
  assert.equal(usedSlots(g.bag,g.equip),pockets)
  const before={...g.bag}
  assert.equal(g.use('coilPhone'),false)
  assert.deepEqual(g.bag,before)
  g.bag.seed-=32
  assert.ok(g.use('coilPhone'))
  assert.deepEqual(g.bag,{coilPhone:1,seed:16*(pockets-3),wire:2,parts:1})
  assert.equal(usedSlots(g.bag,g.equip),pockets)
  assert.ok(g.use('coilPhone'))
  assert.equal(g.bag.parts,2)
  assert.equal(g.bag.wire,4)
})

test('the pack and guide can find objects by the materials inside',()=>{
  const bag={coilPhone:2,wireCoil:1,shortAerial:2,apple:1,stageMic:0}
  assert.deepEqual(carriedSalvage(bag,'wire'),['wireCoil','coilPhone','shortAerial'])
  assert.deepEqual(carriedSalvage(bag,'parts'),['coilPhone','wireCoil'])
  assert.deepEqual(carriedSalvage(bag,'cloth'),[])
  for(const key of materials){
    const found=new Set(matchingGoods({query:items[key].name,group:'Salvage'}).map(r=>r.id))
    for(const id of objects)if(items[id].salvage[key])assert.ok(found.has(id),key+' in '+id)
  }
})

test('each object occurs in the public stock of a suitable room or workshop',()=>{
  const sources=[],found=new Set()
  for(const place of [...Object.keys(trades),...Object.keys(homes),'workshop']){
    for(const fitting of ['bench','shelf','cabinet'])sources.push({place,fitting})
  }
  for(const venue of Object.keys(venueLines))sources.push({venue,fitting:'shelf',business:'store'})
  for(const business of Object.keys(businessLines))sources.push({business,fitting:'shelf'})
  for(const [index,source] of sources.entries()){
    const f={id:'room/'+index,kind:'parts',...source}
    const allowed=new Set(surfaceGoods(f))
    for(let seed=1;seed<=96;seed++){
      for(const id of Object.keys(stockFor(f,seed,seed%11)))if(objects.has(id)){
        assert.ok(allowed.has(id)&&sourceIndex().has(id),id)
        found.add(id)
      }
    }
  }
  assert.deepEqual(found,objects)
})

test('drafts cannot hide an extra dismantling action, invent mass or turn scrap into equipment',()=>{
  assert.match(checkContent(contentCatalogue()),/48 salvageable items/)
  for(const parts of [{},{wire:-1},{wire:1.5},{wire:24},{ammo:1},{bandage:1},{tapeDeck:1},{constructor:1}]){
    const data=contentCatalogue()
    data.items.coilPhone.salvage=parts
    assert.throws(()=>checkContent(data),/coilPhone.salvage/)
  }
  const data=contentCatalogue()
  data.items.apple.salvage={wire:1}
  assert.throws(()=>checkContent(data),/apple.salvage/)
  delete data.items.apple.salvage
  delete data.items.tapeDeck.salvage
  assert.throws(()=>checkContent(data),/tapeDeck.salvage/)
})
