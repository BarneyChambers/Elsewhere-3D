import test from 'node:test'
import assert from 'node:assert/strict'
import {fillPockets,flat,world} from './fixture.mjs'
import {garmentAction,garmentFit,garmentNote,garmentPanel,validGarments} from '../src/garment-care.js'
import {exposureRates} from '../src/climate.js'
import {exert} from '../src/pace.js'
import {validateSurvivor} from '../src/survivor-save.js'

function dressed(){
  const t=flat()
  t.env={biome:'ice',temperature:.16,moisture:.6}
  const g=world({testKit:false},t)
  g.bag={boots:1,jacket:1,scarf:1,coat:1,thread:2,cloth:1,soap:2,water:2}
  g.equip={feet:'boots',body:'coat',neck:'scarf'}
  return g
}

test('only worn garments get dirty or soaked, with minute updates and sheltered drying',()=>{
  const g=dressed()
  g.speed=4;g.rain=1
  g.advance(.5)
  assert.deepEqual(g.garments,{})
  g.advance(.5)
  const {coat,boots,scarf,jacket}=g.garments
  assert(coat.wet>0&&coat.wet<scarf.wet)
  assert(boots.dirt>coat.dirt&&coat.wear>0)
  assert.equal(jacket,undefined)
  assert.equal(garmentFit(g,'boots'),1)
  assert.match(garmentPanel(g),/data-do="garment:wash\/boots"/)
  assert.match(garmentPanel(g),/data-do="garment:linen\/coat"/)
  assert.match(garmentNote(g,'scarf'),/% wet/)
  g.swimming=true;g.advance(1)
  assert.equal(coat.wet,100)
  const dirt=boots.dirt
  g.swimming=false;g.room={y:0}
  g.advance(69,'sleep')
  assert.equal(coat.wet,0)
  assert.equal(boots.dirt,dirt)
  assert.equal(g.garments.jacket,undefined)
})

test('washing needs clean water, soap and bottle space in one exchange, with stale actions rejected',()=>{
  const g=dressed()
  g.equip={feet:'boots'}
  const row=g.garments.boots={dirt:100,wet:0,wear:70}
  g.bag={boots:1,dirty:2,soap:2}
  assert(!garmentAction(g,'wash/boots'))
  g.bag={boots:1,water:2,soap:2}
  fillPockets(g)
  const before={...g.bag}
  assert(!garmentAction(g,'wash/boots'))
  assert.deepEqual(g.bag,before)
  assert.equal(row.dirt,100)
  delete g.bag.radio
  g.swimming=true
  assert(!garmentAction(g,'wash/boots'))
  g.swimming=false
  assert(garmentAction(g,'wash/boots'))
  assert(!garmentAction(g,'wash/boots'))
  assert.deepEqual(g.bag,{boots:1,water:1,soap:1,empty:1})
  assert.deepEqual(row,{dirt:0,wet:100,wear:70})
  g.structures=[{type:'fire',p:[1,0],until:g.clock+60}]
  g.room={y:0}
  g.advance(25)
  assert.equal(row.wet,0)
})

test('a cloth or linen repair restores insulation and running savings, preserving pockets',()=>{
  const g=dressed()
  g.bag.linen=1
  g.rain=1
  const warmth=()=>exposureRates(g,false).warmth
  const run=()=>{g.stamina=100;exert(g,1);return g.stamina}
  const warm=warmth(),initial=run()
  g.garments.boots={wear:100,wet:0,dirt:0}
  g.garments.coat={wear:100,wet:0,dirt:0}
  assert(warmth()<warm)
  assert(run()<initial)
  assert(!garmentAction(g,'rag/boots'))
  assert(garmentAction(g,'cloth/boots'))
  assert(!garmentAction(g,'cloth/boots'))
  assert.equal(g.bag.thread,1)
  assert(!g.bag.cloth)
  assert(!garmentAction(g,'cloth/coat'))
  assert(garmentAction(g,'linen/coat'))
  assert(!g.bag.linen&&!g.bag.thread)
  assert.equal(warmth(),warm)
  assert.equal(run(),initial)
  assert.deepEqual(g.equip,{feet:'boots',body:'coat',neck:'scarf'})
})

test('legacy clothing starts fresh, wear survives changing coats and malformed data cannot load',()=>{
  const g=dressed()
  const old=g.snapshot()
  delete old.garments
  const prior=world({saved:validateSurvivor(old)})
  assert.deepEqual(prior.garments,{})
  assert.equal(garmentFit(prior,'coat'),1)
  const coat={wet:50,wear:65,dirt:40}
  g.garments.coat=coat
  assert(g.use('jacket'))
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const h=world({saved:validateSurvivor(saved)})
  assert.deepEqual(h.garments.coat,coat)
  assert.equal(h.equip.body,'jacket')
  assert(h.use('coat'))
  assert(garmentFit(h,'coat')<1)
  for(const garments of [null,[],{boots:null},{soap:coat},{coat:{...coat,dirt:200}},
    {coat:{...coat,wet:-1}},{coat:{wear:3}},{coat:{...coat,wet:'5'}}]){
    assert(!validGarments(garments))
    assert.throws(()=>validateSurvivor({...saved,garments}),/clothing care/)
  }
})
