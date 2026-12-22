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
  const f=g.addDrop(g.p,'infected','example/'+n,null,g.y,null,null,undefined,undefined,structuredClone(fabrics))
  for(const id of Object.keys(fabrics).sort((a,b)=>(items[b].carry||0)-(items[a].carry||0)))
    assert.equal(g.wearFrom(f,id),1,n+' '+id)
  assert.deepEqual(g.fabrics,fabrics)
  assert.equal(Object.keys(g.equip).length,Object.keys(fabrics).length)
  return g
}

test('specialist crews keep the exact pack, layers and fittings after saving and on both peer transports',()=>{
  for(const preset of [27,36,44,49,58,60,63,82,85]){
    const g=recover(preset),state=visibleWardrobe(g)
    assert(g.load<=g.capacity)
    for(const id of Object.values(g.equip)){
      const i=state.items.find(i=>i.id===inventoryGear[id])
      assert(i,id)
      assert.deepEqual({color:i.color,pattern:i.pattern},g.fabrics[id])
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
