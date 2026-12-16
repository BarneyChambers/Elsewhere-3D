import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {checkTrail,trailGoods,trailLimit} from '../Elsewhere/app/trail-pack.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {items,recipeFor} from '../src/items.js'
import {recipeList,renderCraft} from '../src/recipe-panel.js'
import {packAction,localTrail,readPackFile,previewPack,trailPanel} from '../src/trail-library.js'
import {validateSurvivor} from '../src/survivor-save.js'

test('portable add-ons stay local to a survivor and travel through the atlas format',async()=>{
  const g=world({testKit:false}),other=world()
  g.fieldNotes=[{kind:'Trail',text:'My <stop>',p:[100,0]}]
  const pack=checkTrail(localTrail(g),g.seed,GENERATOR_ID)
  assert(trailGoods.every(k=>Object.hasOwn(items,k)))
  pack.recipes[0].title='<my & thread>'
  await readPackFile(g,new Blob([JSON.stringify(pack)]))
  assert.match(trailPanel(g),/&lt;my &amp; thread&gt;/)
  assert.match(trailPanel(g),/1 stop · 1 recipe</)
  assert(!g.trailPack)
  assert(packAction(g,'install'))
  assert(!trailPanel(g).includes('My <stop>'))
  assert(!packAction(g,'stamp'))
  assert(packAction(g,'mark'))
  assert.deepEqual(g.marker,[100,0])
  g.marker[0]=110
  assert.equal(g.trailPack.data.stops[0].p[0],100)
  g.p=[91,0]
  assert(packAction(g,'stamp'))
  assert(!packAction(g,'stamp'))
  assert(!recipeFor('pack-0',other))
  g.bag={rush:4}
  assert.equal(recipeList(g,'Ingredient','rush','my & thread').length,1)
  assert.match(renderCraft({group:'Add-ons'},g),/batch:pack-0/)
  assert(g.craft('pack-0',2))
  assert.deepEqual(g.bag,{thread:2})
  const saved=validateSurvivor(structuredClone(g.snapshot())),h=world({saved})
  assert.equal(h.trailPack.next,1)
  assert.deepEqual(h.trailPack.data,pack)
  assert(packAction(h,'toggle'))
  h.bag={rush:4}
  assert(!h.craft('pack-0'))
  assert.deepEqual(h.bag,{rush:4})
  assert(packAction(h,'remove'))
  assert(!h.trailPack)
})
test('illegal files and mismatched worlds cannot replace an installed pack or enter a save',async()=>{
  const g=world(),pack=localTrail(g)
  packAction(g,'sample');assert(packAction(g,'install'))
  const installed=g.trailPack
  for(const bad of [{...pack,generator:'other'},{...pack,seed:'other'},{...pack,stops:[{}]},
    {...pack,recipes:[{...pack.recipes[0],product:'constructor'}]},{...pack,stops:[{title:'x',p:[0,NaN]}]}]){
    assert(!previewPack(g,JSON.stringify(bad)))
    assert(!packAction(g,'install'))
    assert.equal(g.trailPack,installed)
    assert.throws(()=>validateSurvivor({...g.snapshot(),trailPack:{...installed,data:bad}}))
  }
  await readPackFile(g,new Blob(['a'.repeat(trailLimit+1)]))
  assert.match(trailPanel(g),/32 KiB/)
  assert.throws(()=>validateSurvivor({...g.snapshot(),trailPack:{...installed,next:10}}),/trail pack/)
})
test('field notes pasted from a table remain valid trail names',()=>{
  const g=world()
  g.fieldNotes=[{kind:'Water',text:'Canal\tgate',p:[-200,90]}]
  assert.equal(localTrail(g).stops[0].title,'Canal gate')
  packAction(g,'sample')
  assert(packAction(g,'install'))
  assert.match(trailPanel(g),/data-do="trail:open"/)
})
