import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {items} from '../src/items.js'
import {exposureRates} from '../src/climate.js'
import {textiles} from '../src/wardrobe/textiles.js'
import {issued,inventoryGear} from '../src/wardrobe/ratings.js'
import {visibleWardrobe} from '../src/wardrobe/gameplay.js'
import {garmentAction,garmentFit,garmentPanel,garmentNote,advanceGarments,validGarments} from '../src/garment-care.js'
import {validateSurvivor} from '../src/survivor-save.js'

const jacket='found_chefJacket'
function dressed(id=jacket){
  const site=flat()
  site.env={biome:'ice',temperature:.11,moisture:.75}
  const g=world({testKit:false},site)
  g.bag={[id]:1,soap:1,water:1,thread:1,cloth:1}
  g.equip={[items[id].slot]:id}
  g.rain=1
  g.speed=2
  return g
}

test('clothing cut, not equip slot or dye, determines care and the physical response to rain',()=>{
  assert(Object.keys(textiles).length>=170)
  for(const id of ['found_warCrown','found_hardHat','found_spectacles','found_riotShield','ammo','__proto__'])
    assert(!textiles[id])
  const g=dressed()
  for(const [id,entry] of Object.entries(textiles)){
    assert.equal(entry.cut,inventoryGear[id])
    assert.equal(entry.slot,items[id].slot)
    assert(entry.soak>0&&entry.wear>0)
    g.bag={[id]:1}
    g.equip={}
    g.garments={}
    advanceGarments(g,g.clock-60,'awake')
    assert.deepEqual(g.garments,{})
    g.equip[entry.slot]=id
    advanceGarments(g,g.clock-60,'awake')
    const row=g.garments[id]
    assert(row.wet>0&&row.dirt>0&&row.wear>0,id)
    assert(validGarments(g.garments))
    assert.match(garmentNote(g,id),/intact/)
    assert(!garmentPanel(g).includes('undefined'))
  }
})

test('a recovered chef uniform becomes visibly soiled, survives a save and can be washed and mended',()=>{
  const g=dressed()
  g.fabrics={[jacket]:{color:0x175a80,pattern:'check'}}
  const initial=visibleWardrobe(g)
  advanceGarments(g,g.clock-440,'awake')
  assert(garmentFit(g,jacket)<.7)
  const work=visibleWardrobe(g).items.find(i=>i.id==='chefJacket')
  assert(work.condition.wet>.5&&work.condition.dirty>.5&&work.condition.worn>0)
  assert.equal(work.pattern,'check')
  assert.notEqual(initial,visibleWardrobe(g))
  const restored=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(restored.garments,g.garments)
  assert(garmentAction(restored,'wash/'+jacket))
  assert(!garmentAction(restored,'wash/'+jacket))
  assert(garmentAction(restored,'cloth/'+jacket))
  assert(!garmentAction(restored,'cloth/'+jacket))
  restored.room={y:0}
  advanceGarments(restored,restored.clock-81,'sleep')
  assert.deepEqual(restored.garments[jacket],{wet:0,wear:0,dirt:0})
  assert.equal(garmentFit(restored,jacket),1)
  assert.deepEqual(restored.bag,{[jacket]:1,empty:1})
  assert.deepEqual(restored.fabrics,g.fabrics)
})

test('wool and ski jackets offer more warmth, a raincoat resists a downpour',()=>{
  const wool=dressed('found_greatcoat'),oilskin=dressed('found_raincoat'),cook=dressed()
  for(const id of ['found_greatcoat','found_skiJacket'])
    assert(issued[id].insulation>issued[jacket].insulation)
  assert(exposureRates(oilskin).warmth>exposureRates(cook).warmth)
  for(const g of [wool,oilskin,cook])advanceGarments(g,g.clock-40,'awake')
  assert(oilskin.garments.found_raincoat.wet<wool.garments.found_greatcoat.wet)
  assert(wool.garments.found_greatcoat.wet<cook.garments[jacket].wet)
  assert.match(items.found_raincoat.note,/rain/)
})
