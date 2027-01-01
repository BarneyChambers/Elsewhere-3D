import {generateDNA} from '../src/wardrobe/dna.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {conditions,garments,materials,paired,presets,slots} from '../src/wardrobe/catalogue.js'
import {conflicts,damage,deserialize,dress,edit,equip,infect,properties,remove,serialize,stats,
  transfer,validate,validateCatalogue} from '../src/wardrobe/wardrobe.js'
import {hasPattern} from '../src/wardrobe/outfit-mesh.js'
import {appearanceCode,peerAppearance,readAppearance,visibleWardrobe,wearOutfit} from '../src/wardrobe/gameplay.js'
import {issued} from '../src/wardrobe/ratings.js'
import {items} from '../src/items.js'
import {slotLimit} from '../src/packing.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {PeerMotion,pose} from '../src/coop-session.js'
import {action} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'

const get=(state,id)=>state.items.find(i=>i.id===id)

test('all catalogued styles have render recipes and structurally valid, complete presets',()=>{
  assert(validateCatalogue(hasPattern))
  assert(presets.length>=140)
  assert(Object.keys(garments).length>=369)
  assert.equal(new Set(slots).size,slots.length)
  assert.equal(new Set(Object.values(garments).map(g=>g.slot)).size,slots.length)
  const bad=change=>({...garments,tee:{...garments.tee,...change}})
  assert.throws(()=>validateCatalogue(hasPattern,bad({slot:'unknown'})),/slot/)
  assert.throws(()=>validateCatalogue(hasPattern,bad({style:'unknown'})),/missing asset/)
  assert.throws(()=>validateCatalogue(hasPattern,bad({material:'invalid'})),/material/)
  assert.throws(()=>validateCatalogue(hasPattern,bad({coverage:2})),/coverage/)
  assert.throws(()=>validateCatalogue(hasPattern,bad({stagewear:true})),/costume access/)
  assert.throws(()=>validateCatalogue(hasPattern,garments,[{...presets[0],items:['tee']}]),/incomplete/)
  assert.throws(()=>validateCatalogue(hasPattern,garments,[{...presets[0],items:['tee','jeans','chinos','trainers']}]),/incompatible/)
})

test('performance sets keep older save IDs and allow separate accessories, stockings and two-piece swaps',()=>{
  assert.equal(presets[100].name,'Nurse')
  assert.equal(presets[119].name,'Graduate')
  assert(presets.slice(0,120).every(p=>!p.stagewear))
  const sets=presets.slice(120,140)
  assert(sets.every(p=>p.stagewear))
  const pieces=new Set(sets.flatMap(p=>p.items).filter(id=>garments[id].stagewear))
  assert.equal(pieces.size,62)
  for(const id of pieces)assert(!presets.slice(0,120).some(p=>p.items.includes(id)))
  const mixed=equip(equip(dress(139),'furBikiniTop'),'fishnets',{side:'left'})
  assert(get(mixed,'scaleBikiniBottom')&&get(mixed,'furBikiniTop'))
  assert.equal(get(mixed,'fishnets').side,'left')
  assert.deepEqual(readAppearance(appearanceCode(mixed)),mixed)
  assert(!get(remove(dress(123),'eyewear'),'shades'))
  for(const [outfit,id] of [[139,'shades'],[135,'kneePads'],[127,'watch'],[130,'ropeCoil'],[123,'jeans']]){
    assert.throws(()=>equip(dress(outfit),id),/incompatible/)
  }
})

test('costume fittings have no armour or luggage bonuses and metallic fabric can tear',()=>{
  for(const id of [121,123,129,130,131,133,136,137,138,139]){
    const row=stats(dress(id))
    assert.equal(row.storage,0)
    assert.equal(row.attachments,0)
    assert.equal(row.ballistic,0)
  }
  assert(stats(dress(123)).weight<1)
  assert(stats(dress(136)).restriction<stats(dress(41)).restriction)
  assert(stats(dress(126)).fireResistance<stats(dress(36)).fireResistance*.5)
  assert(stats(dress(137)).waterproofing<stats(dress(53)).waterproofing)
  const suit=get(dress(138,340,5),'orbitSuit')
  assert(suit.condition.torn>0)
  assert.equal(suit.condition.cracked,undefined)
  assert.equal(suit.zone,'torso')
})

test('a cross-compatible civilian subset alone permits millions of distinct item selections',t=>{
  // Compatibility is pairwise. Check every cross-slot pair before taking
  // the Cartesian product. Null means an empty optional accessory slot.
  const groups=[
    'tee graphicTee polo flannel hawaiian satinShirt rolledShirt workShirt dressShirt blouse',
    'jeans skinnyJeans rippedJeans chinos slacks cargos cords workPants tightPants',
    'trainers highTops loafers runners designerShoes dressShoes workBoots combatBoots cowboyBoots',
    'snapback beanie sunHat strawHat baseballCap fedora bandanna contractorCap bushHat',
    'shades aviators spectacles readers','daypack fieldPack expeditionPack rucksack',
    'watch','leatherGloves workGloves mittens','silverChain cross pearls'
  ].map((list,i)=>[...list.split(' '),...(i>=3?[null]:[])])
  const ids=groups.flat().filter(Boolean)
  assert.equal(new Set(ids).size,ids.length)
  let count=1
  for(const [index,group] of groups.entries()){
    count*=group.length
    for(const left of group.filter(Boolean)){
      const state=equip({...dress(1),items:[]},left)
      for(const right of groups.slice(index+1).flat().filter(Boolean)){
        assert.deepEqual(conflicts(state,right),[],left+' / '+right)
      }
    }
  }
  assert(count>=1e6)
  t.diagnostic(count+' valid item selections before colours, fit, wear or body changes')
})

test('seeded items, stages, persistent and compact saves round-trip without modifying originals',()=>{
  const before=JSON.stringify(garments)
  for(const {id} of presets){
    const base=dress(id,10897)
    assert.deepEqual(base,dress(id,10897))
    assert.notDeepEqual(base.items,dress(id,10900).items)
    for(let stage=-1;stage<=5;stage++){
      const state=infect(base,stage)
      assert.deepEqual(state,dress(id,10897,stage))
      assert.deepEqual(infect(state,-1),base)
      assert.deepEqual(deserialize(serialize(state)),state)
      assert.deepEqual(readAppearance(appearanceCode(state)),state)
      assert(appearanceCode(state).length<80)
      if(stage>=0)assert(state.items.every(i=>i.condition.blood>0))
    }
  }
  assert.equal(JSON.stringify(garments),before)
})

test('layer order is independent of edit order and seals block incompatible headgear and armour',()=>{
  const base=dress(1)
  const layers=['hoodie','fieldJacket','plateCarrier','rucksack']
  const all=layers.reduce((s,id)=>equip(s,id),base)
  assert(all.items.some(i=>i.id==='tee'))
  assert.equal(all.items.length,base.items.length+layers.length)
  assert.equal(base.items.length,3)
  assert.deepEqual(conflicts(all,'jeans'),['jeans'])
  assert.equal(equip(all,'jeans').items.length,all.items.length)
  for(const [preset,ids] of [[85,['beanie','gasMask','vest','workPants','daypack','hardHat']],[49,['tee','scarf','bowTie','kneePads']],
    [93,['cowl','balaclava','plateCarrier','daypack']],[86,['spectacles','beret']]]){
    const state=dress(preset)
    for(const id of ids){
      assert(conflicts(state,id).length)
      assert.throws(()=>equip(state,id),/incompatible/)
    }
  }
  assert.doesNotThrow(()=>equip(remove(dress(1),'trousers'),'gymShorts'))
  assert.throws(()=>equip(dress(1),'skirt'),/incompatible/)
})

test('paired pieces split, transfer, swap and preserve side-specific condition on both characters',()=>{
  const a=dress(1)
  const split=damage(a,'footwear','torn',.97,'leftFoot')
  assert.equal(split.items.find(i=>i.side==='right').condition.torn,undefined)
  assert.equal(split.items.find(i=>i.side==='left').condition.torn,.97)
  const dyed=edit(a,'footwear',{color:123},'right')
  assert.notEqual(dyed.items.find(i=>i.side==='left').color,123)
  assert.equal(dyed.items.find(i=>i.side==='right').color,123)
  const b=remove(dress(2),'footwear','left')
  const [donor,receiver]=transfer(a,b,'footwear','left')
  assert.equal(get(donor,'trainers').side,'right')
  assert.equal(get(receiver,'trainers').side,'left')
  assert.equal(get(receiver,'highTops').side,'right')
  assert.throws(()=>transfer(donor,receiver,'footwear','right'),/incompatible/)
  const swapped=equip(receiver,'slippers',{side:'right'})
  const worn=damage(swapped,'footwear','torn',.81,'rightFoot')
  assert.equal(get(worn,'slippers').condition.torn,.81)
  assert.equal(get(worn,'trainers').condition.torn,undefined)
  assert.equal(get(swapped,'slippers').condition.torn,undefined)
  assert.deepEqual(readAppearance(appearanceCode(worn)),worn)
  for(const slot of paired){
    const garment=Object.values(garments).find(i=>i.slot===slot)
    const bare={...a,items:[]}
    const single=equip(bare,garment.id,{side:'left'})
    assert.equal(single.items[0].side,'left')
    assert.equal(remove(single,slot,'left').items.length,0)
  }
  assert.throws(()=>edit(a,'shirt',{side:'left'}),/invalid garment/)
})

test('material, damage channel and gear ratings are bounded and informative',()=>{
  const base=dress(1)
  const ratings=Object.values(garments).map(g=>properties(equip({...base,items:[]},g.id).items[0]))
  for(const s of [...ratings,...presets.map(p=>stats(dress(p.id,1001,4)))]){
    assert.equal(Object.keys(s).length,17)
    for(const [key,value] of Object.entries(s)){
      assert(Number.isFinite(value)&&value>=0,key)
      if(!['weight','storage','attachments'].includes(key))assert(value<=1,key)
    }
  }
  for(const material of Object.keys(materials))assert(validate(edit(base,'shirt',{material})))
  for(const key of conditions){
    const stained=damage(base,'shirt',key,1.4,'leftSleeve')
    assert.equal(get(stained,'tee').condition[key],1)
    assert.equal(get(damage(stained,'shirt',key,-.7),'tee').condition[key],1-.7)
  }
  const eod=stats(dress(49)),suit=stats(dress(3)),fire=stats(dress(36)),toy=stats(dress(93))
  assert(eod.weight>suit.weight*8&&eod.restriction>suit.restriction*4)
  assert(eod.ballistic>toy.ballistic+.4&&fire.fireResistance>.65)
  assert(stats(dress(39)).chemical>.72)
  assert(stats(dress(49,50,5)).impact<eod.impact)
  assert(stats(dress(1)).breathability>stats(dress(39)).breathability)
})

test('bad or stale inputs cannot turn into outfits',()=>{
  for(const change of [{preset:0},{items:[{id:'constructor'}]},{stage:6},{seed:Infinity},{weight:1}]){
    assert.throws(()=>validate({...dress(1),...change}))
  }
  for(const patch of [{material:'constructor'},{color:-1},{color:1.2},{condition:{rusted:2}},{condition:{extra:1}},
    {zone:'hat'},{pattern:'none'},{sleeve:1.1},{side:'front'},{quality:NaN},{length:5},{fit:100}]){
    assert.throws(()=>edit(dress(1),'shirt',patch))
  }
  assert.throws(()=>deserialize('[2,{}]'),/version/)
  assert.throws(()=>deserialize('x'.repeat(65537)),/length/)
  for(const code of ['[1,0,-1,9999]','[1,0,-1,0,0]','[1,0,-1,[0,{"weight":-1}]]','x'.repeat(8193)]){
    assert.throws(()=>readAppearance(code))
  }
})

test('survivor DNA persists without adding equipment or changing older saves',()=>{
  const g=world({mode:'survival',testKit:false})
  const saved=structuredClone(g.snapshot())
  assert.equal(world({saved:validateSurvivor(saved)}).dna,undefined)
  g.dna=generateDNA(21)
  const restored=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.equal(restored.dna,g.dna)
  assert.deepEqual(restored.bag,g.bag)
  saved.dna='B'+g.dna.slice(1)
  assert.throws(()=>validateSurvivor(saved),/DNA/)
})

test('worn gear combines the expanded storage of standard, recovered and rare equipment',()=>{
  assert.equal(slotLimit({body:'jacket',legs:'cargo',back:'ruck'}),540)
  assert.equal(slotLimit({back:'postbag'}),240)
  assert.equal(slotLimit({back:'flightbag'}),300)
  assert.equal(slotLimit({back:'routezero',neck:'skylark'}),480)
  assert.equal(slotLimit({back:'found_fieldPack'}),320)
  assert.equal(items.found_fieldPack.carry,100)
})

test('cosmetic issue grants no supplies, equipped kit and wear take effect and saves are backward compatible',()=>{
  const g=world({mode:'survival',testKit:false})
  const original=structuredClone(g.bag)
  const limit=slotLimit(g.equip)
  assert.equal(visibleWardrobe(g).stage,-1)
  assert(wearOutfit(g,dress(49)))
  assert.equal(slotLimit(g.equip),limit)
  assert.deepEqual(g.bag,original)
  for(const id of ['satchel','pack','ruck','cargo','jacket','vest','coat','gloves','trainers','boots']){
    assert.equal(issued[id].storage,items[id].slots,id)
    assert.equal(issued[id].weight,items[id].weight,id)
  }
  assert(wearOutfit(g,dress(1)))
  g.bag.boots=1;g.bag.pack=1
  assert(g.use('boots')&&g.use('pack'))
  const before=visibleWardrobe(g)
  assert.equal(visibleWardrobe(g),before)
  assert(get(before,'workBoots')&&get(before,'daypack'))
  assert.equal(slotLimit(g.equip),limit+180)
  g.speed=3;g.rain=.7
  g.advance(15)
  assert(get(visibleWardrobe(g),'workBoots').condition.wet>0)
  assert(get(g.wardrobe,'tee').condition.wet>0)
  g.bite({id:'yard',p:[0,0]})
  assert(get(g.wardrobe,'tee').condition.blood>0)
  const saved=structuredClone(g.snapshot())
  assert.deepEqual(world({saved:validateSurvivor(saved)}).wardrobe,g.wardrobe)
  saved.wardrobe.items[0].color=-1
  assert.throws(()=>validateSurvivor(saved),/Wardrobe/)
  delete saved.wardrobe
  assert.equal(world({saved:validateSurvivor(saved)}).wardrobe,undefined)
  assert(wearOutfit(g,null))
  assert.equal(visibleWardrobe(g).stage,-1)
})

test('recovered dungarees keep starter layers and a worn hoodie through saving and peer updates',()=>{
  const g=world({outfit:'fisherman',testKit:false})
  g.readyAtSpawn()
  assert(g.give('found_dungarees',1)&&g.use('found_dungarees'))
  const starter=visibleWardrobe(g)
  assert(get(starter,'jumper')&&get(starter,'raincoat')&&get(starter,'dungarees'))
  assert(g.give('found_hoodie',1)&&g.use('found_hoodie'))
  const layered=visibleWardrobe(g)
  assert(get(layered,'hoodie')&&get(layered,'dungarees'))
  assert(!get(layered,'workPants')&&!get(layered,'raincoat'))
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  h.readyAtSpawn(true)
  assert.deepEqual(visibleWardrobe(h),layered)
  const peer=new PeerMotion()
  peer.add({...pose(h,false),seq:1},0)
  assert.deepEqual(peer.sample(0).wardrobe,layered)
  assert(wearOutfit(h,dress(49)))
  assert.deepEqual(visibleWardrobe(h),dress(49))
  assert.deepEqual(h.equip,g.equip)
  assert.deepEqual(h.bag,g.bag)
  assert(wearOutfit(h,null)&&h.use('found_hoodie'))
  assert.deepEqual(visibleWardrobe(h),starter)
})

test('dedicated frames, commands and room interpolation synchronise validated appearances',()=>{
  const g=world({mode:'survival',testKit:false}),client=world({mode:'survival',testKit:false})
  g.readyAtSpawn();client.readyAtSpawn()
  const base=edit(dress(7,66),'midlayer',{color:0x728943})
  const appearance=appearanceCode(base)
  const bag={...g.bag}
  assert(action(g,{cmd:'wardrobe',appearance}))
  assert.deepEqual(g.wardrobe,base)
  assert(!action(g,{cmd:'wardrobe',appearance:'[7,66,-1,[1,{"storage":999}]]'}))
  assert.deepEqual(g.bag,bag)
  const sender={},receiver={}
  applyFrame(client,makeFrame(g,sender),receiver)
  assert.deepEqual(client.wardrobe,base)
  const peer=new PeerMotion()
  peer.add({...pose(g,false),seq:1},0)
  const sample=peer.sample(0)
  peer.add({...pose(g,false),seq:2,appearance:'[1,0,-1,300]'},5)
  peer.add({...pose(g,false),seq:2,wardrobe:{items:[{}]}},6)
  assert.equal(peer.frames.length,1)
  assert.equal(sample.appearance,peerAppearance(g))
  assert.deepEqual(sample.wardrobe,visibleWardrobe(g))
  peer.add({...pose(g,false),seq:2},50)
  assert.equal(peer.sample(155).wardrobe,sample.wardrobe)
  assert(action(g,{cmd:'wardrobe',appearance:''}))
  applyFrame(client,makeFrame(g,sender),receiver)
  assert.equal(client.wardrobe,undefined)
})
