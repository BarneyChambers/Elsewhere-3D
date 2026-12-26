import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {roomFor,slotLimit} from '../src/packing.js'
import {packStamp} from '../src/inventory-art.js'
import {PeerMotion,pose} from '../src/peer-motion.js'
import {byBusiness,byVenue,ranges,uniformStock} from '../src/stock/workwear.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {garments} from '../src/wardrobe/catalogue.js'
import {infectedLocal} from '../src/wardrobe/distributions.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {gearArt} from '../src/wardrobe/kit-art.js'
import {protection,wornSlots} from '../src/wardrobe/loadout.js'
import {recoveredGarments} from '../src/wardrobe/population.js'
import {clothingManifest,inventoryGear,issued,recoverable} from '../src/wardrobe/ratings.js'
import {dress} from '../src/wardrobe/wardrobe.js'

test('every cut has a real source through an encounter or a work or personal wardrobe',()=>{
  const seen=new Set(),sources=new Set(),g={seedInt:790,day:1}
  for(const environment of Object.keys(infectedLocal)){
    // Include the extremely rare military rolls and all four climate bands.
    for(let i=0;i<(environment==='military'?45000:900);i++){
      const id=environment+i,attire=attireCode(g.seedInt,id,{environment,infected:true,degrees:[-9,20,34][i%3],
        rural:i%4===0,coast:true,climate:i%4===1?'desert':undefined})
      const preset=attire&1023
      if(seen.has(preset))continue
      seen.add(preset)
      for(const key in recoveredGarments(g,{id,attire}))sources.add(key)
    }
  }
  for(let preset=1;preset<=120;preset++)assert(seen.has(preset),'no encounter for '+preset)
  for(const workwear of Object.keys(ranges)){
    const business=Object.keys(byBusiness).find(k=>byBusiness[k]===workwear)
    const venue=Object.keys(byVenue).find(k=>byVenue[k]===workwear)
    for(let i=0;i<120;i++){
      const f={id:workwear+'/'+i,room:true,fitting:'wardrobe',workwear,business,venue}
      for(const key in uniformStock(f,g.seedInt))sources.add(key)
    }
  }
  assert.equal(recoverable.size,305)
  for(const cut of Object.values(garments)){
    if(cut.stagewear||cut.slot==='underwear')assert(!recoverable.has(cut.id))
    else assert(sources.has(recoverable.get(cut.id)?.id),'no supply of '+cut.id)
  }
  assert.equal(sources.size,recoverable.size)
  for(const premium of ['flightbag','routezero','skylark'])assert(!sources.has(premium))
})

test('bags, watches, jewellery, armour and specialist clothing have distinct illustrations and physical fits',()=>{
  const seen=new Set()
  for(const cut of Object.keys(gearArt)){
    const {id,slot}=recoverable.get(cut)
    const g=world({testKit:false})
    assert(wornSlots.includes(slot))
    assert.equal(items[id].slot,slot)
    // The existing postal satchel keeps its original weight and pockets.
    if(id==='postbag')assert.equal(items[id].weight,.72)
    else assert.equal(items[id].weight,issued[id].weight)
    const f=g.addDrop(g.p,'dropped',null,{[id]:1})
    assert.equal(g.wearFrom(f,id),1,cut)
    assert.equal(g.equip[slot],id)
    assert(visibleWardrobe(g).items.some(i=>i.id===cut),cut)
    const stamp=packStamp(g,id)
    assert.match(stamp,/svg/)
    assert(!seen.has(stamp),cut)
    seen.add(stamp)
  }
  assert.equal(seen.size,96)
})

function recover(n){
  const g=world({testKit:false}),look=dress(n,875)
  const fabrics=clothingManifest(look)
  // A full plate harness and its shield exceed a new survivor's carrying
  // limit. Count the extra pack in the real load and equipment.
  if(n===86)assert(g.give('pack')&&g.use('pack'))
  const f=g.addDrop(g.p,'infected','example/'+n,null,g.y,null,null,undefined,undefined,structuredClone(fabrics))
  for(const id of Object.keys(fabrics).sort((a,b)=>(items[b].carry||0)-(items[a].carry||0)))
    assert.equal(g.wearFrom(f,id),1,n+' '+id)
  assert.deepEqual(g.fabrics,fabrics)
  assert.equal(Object.keys(g.equip).length,Object.keys(fabrics).length+(n===86?1:0))
  return g
}

test('all 120 regular outfits keep the exact layers and fittings after saving and on both peer transports',()=>{
  for(let preset=1;preset<=120;preset++){
    const g=recover(preset),state=visibleWardrobe(g)
    assert(g.load<=g.capacity)
    for(const id of Object.values(g.equip)){
      const i=state.items.find(i=>i.id===inventoryGear[id])
      assert(i,id)
      if(id!=='pack'||preset!==86)assert.deepEqual({color:i.color,pattern:i.pattern},g.fabrics[id])
    }
    const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    assert.deepEqual(h.equip,g.equip)
    assert.deepEqual(visibleWardrobe(h),state)
    for(const dedicated of [false,true]){
      const peer=new PeerMotion()
      peer.add({...pose(h,false,dedicated),seq:1},0)
      assert.deepEqual(peer.sample(0).wardrobe,state)
    }
  }
})

test('sealed suits reject mismatched gear before transfer, including forged saved combinations',()=>{
  const g=recover(49),id='found_snowPack'
  const f=g.addDrop(g.p,'dropped',null,{[id]:1})
  const next={...g.equip,back:id}
  assert.match(roomFor(g,{[id]:1},next),/Remove Bomb disposal suit/)
  assert.equal(g.wearFrom(f,id),0)
  assert.equal(g.equip.back,'found_eodPack')
  assert.equal(g.cache[f.id][id],1)
  assert(!g.bag[id])
  const s=structuredClone(g.snapshot())
  s.bag[id]=1
  s.equip=next
  assert.throws(()=>validateSurvivor(s),/incompatible equipment/)
})

test('a shoulder guard protects the remaining exposed area, fitted storage adds real space',()=>{
  const g=recover(63),{shoulders,back,...rest}=g.equip
  assert.equal(shoulders,'found_scrapShoulder')
  assert.equal(back,'found_scrapPack')
  const before=protection({...rest,back})
  assert.equal(protection(g.equip),before+issued[shoulders].mitigation*(1-before))
  assert(slotLimit(g.equip)>slotLimit(rest))
  assert.equal(slotLimit(g.equip)-slotLimit(rest),items[back].slots)
  assert.equal(roomFor(g,{[back]:-1}),'')
})

test('heavy plate and helmet reduce real bite damage in successive layers',()=>{
  const heavy='found_heavyPlate',helmet='found_heavyHelmet'
  assert.match(items[heavy].note,/68%/)
  assert.match(items[helmet].note,/12%/)
  for(const id of ['found_combatHelmet','found_tacticalHelmet','found_nvgHelmet'])
    assert.equal(issued[id].mitigation,.08)
  assert.equal(issued.found_plateCarrier.mitigation,.99*.6)
  const damage=(armour,head)=>{
    const g=world({testKit:false})
    for(const id of [armour,head])assert(g.give(id)&&g.use(id))
    const before=g.health
    g.bite({id:'guard',p:[1,1]})
    return before-g.health
  }
  assert.equal(protection({armour:heavy,head:helmet}),.68+.12*(1-.68))
  assert(damage(heavy,helmet)<damage('found_plateCarrier','found_combatHelmet'))
})

test('the old outerwear slot migrates on resume and validation leaves the source alone',()=>{
  for(const [id,slot] of [['found_polo','shirt'],['found_hoodie','mid'],['vest','armour'],['found_plateCarrier','armour']]){
    const g=world({testKit:false})
    assert(g.give(id))
    const old=structuredClone(g.snapshot())
    old.equip={body:id}
    const before=structuredClone(old)
    assert.equal(validateSurvivor(old),old)
    assert.deepEqual(old,before)
    const h=world({saved:old})
    assert.deepEqual(h.equip,{[slot]:id})
    assert.deepEqual(h.bag,before.bag)
    assert.deepEqual(old.equip,before.equip)
    assert.equal(h.bag[id],1)
    assert(h.use(id))
    assert(!h.equip[slot])
    const duplicate=structuredClone(before)
    duplicate.equip[slot]=id
    assert.throws(()=>validateSurvivor(duplicate),/equipped items/)
  }
})

test('a shirt, fleece, jacket and armour fit in any pickup order and expose each piece on removal',()=>{
  const ids=['found_polo','found_fleece','jacket','vest']
  for(const order of [ids,ids.toReversed(),[ids[1],ids[3],ids[0],ids[2]]]){
    const g=world({testKit:false})
    for(const id of order)assert(g.give(id)&&g.use(id))
    const check=()=>{
      const cuts=visibleWardrobe(g).items.map(i=>i.id)
      for(const key of Object.values(g.equip))assert(cuts.includes(inventoryGear[key]),key)
    }
    assert.deepEqual(g.equip,{shirt:ids[0],mid:ids[1],body:ids[2],armour:ids[3]})
    check()
    assert.equal(protection(g.equip),issued.vest.mitigation)
    assert(g.use('vest'))
    check()
    assert.equal(protection(g.equip),0)
    assert(g.use('jacket'))
    check()
    assert(g.use('found_fleece'))
    check()
    assert.deepEqual(g.equip,{shirt:'found_polo'})
  }
})
