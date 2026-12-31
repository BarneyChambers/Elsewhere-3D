import assert from 'node:assert/strict'
import test from 'node:test'
import {items,preparations} from '../src/items.js'
import {rewards} from '../src/professions.js'
import {costumes} from '../src/wardrobe/costume-loot.js'
import {checkedRecipes,encounterExamples,gatherExamples,verifyOffers,checkTransfers} from '../tools/stock-actions.mjs'
import {worldExamples,resolvePaths} from '../tools/stock-paths.mjs'
import {routes,searchTerms,traceView} from '../tools/stock-studio/traces.js'
import {stockStudio} from '../tools/stock-studio.mjs'

const shelf={kind:'search',n:1}
const action=(id,cost)=>({kind:'make',n:1,id,cost})

test('credit the shortest supported recipe chain even in reverse order and reject circular grants',()=>{
  const steps=[action('out',{middle:1,spare:1}),action('middle',{out:1}),action('middle',{raw:1})]
  const ids=['raw','out','middle','spare']
  const observed={raw:shelf,spare:shelf}
  const {paths,counts}=resolvePaths(ids,observed,steps)
  assert.deepEqual(counts,{search:2,make:2})
  assert.deepEqual(paths.middle.cost,{raw:1})
  assert.equal(paths.middle.steps,1)
  assert.equal(paths.out.steps,2)
  assert.throws(()=>resolvePaths(ids,observed,steps.slice(0,2)),/out.*middle.*middle.*out/)
  assert.throws(()=>resolvePaths(ids,{raw:shelf},steps),/out.*spare/)
  assert.throws(()=>resolvePaths(ids,observed,[action('out',{absent:1})]),/Unknown item absent/)
  assert.throws(()=>resolvePaths(ids,observed,[action('out',{})]),/No requirements/)
  assert.throws(()=>resolvePaths(ids,observed,[action('out',{raw:0})]),/Invalid quantity/)
})

test('a selling price requires coins and an earlier shelf beats a purchase',()=>{
  const buy={kind:'buy',id:'thread',n:1,cost:{coins:3}}
  assert.throws(()=>resolvePaths(['coins','thread'],{},[buy]),/thread.*coins/)
  const {paths}=resolvePaths(['coins','thread'],{coins:shelf,thread:shelf},[buy])
  assert.equal(paths.thread.kind,'search')
  verifyOffers({thread:{n:1},sugar:{n:2}})
  assert.throws(()=>verifyOffers({thread:{n:0}}),/thread/)
})

test('the first signed search and first offer keep independent world locations',()=>{
  const records=worldExamples()
  const f={id:'under',p:[-1,2],depth:40,name:'Sealed armoury'}
  records.enter('East','2,3',{fixtures:[{id:'cooker',type:'stove'}]})
  records.observe('search',f,'ammo',75)
  records.enter('West','-1,4',{})
  records.observe('search',{id:'police'},'ammo',8)
  records.observe('buy',{id:'deli'},'apple',2)
  records.observe('search',{id:'desk',displayLine:'sewingRoom'},'thread',1)
  records.observe('search',{id:'bench',fitting:'bench'},'parts',1)
  assert.equal(records.search.ammo.depth,40)
  assert.equal(records.search.ammo.seed,'East')
  assert.equal(records.search.ammo.n,75)
  assert.equal(records.buy.apple.sector,'-1,4')
  assert.equal(records.stations.workbench.container,'bench')
  assert.equal(records.stations.sewing.container,'desk')
  assert.equal(records.stations.heat.container,'cooker')
})

test('trace earned drops through the actual first-day actor including chef layers and rare rewards',()=>{
  const {presets,drops}=encounterExamples()
  assert.equal(presets,140)
  for(const {id} of costumes)assert.equal(drops[id]?.part,'costume',id)
  for(const {id} of Object.values(rewards))assert.equal(drops[id]?.part,'pocket',id)
  for(const id of ['found_toque','found_chefJacket'])assert.equal(drops[id]?.part,'worn')
  for(const id of Object.keys(drops))assert.ok(items[id],id)
})

test('execute each keyed preparation, the four gathering actions and filling a jar',()=>{
  const rows=checkedRecipes()
  assert.equal(rows.length,preparations.length+4)
  assert.deepEqual(rows.find(r=>r.id==='roadTin'),{id:'roadTin',kind:'fill',n:1,cost:{scrap:1},station:'vehicle'})
  assert.deepEqual(rows.find(r=>r.id==='coldFire'),{id:'coldFire',kind:'pack',n:1,cost:{fire:1}})
  assert.deepEqual(rows.find(r=>r.id==='waterjar').cost,{water:2,crock:1})
  assert.deepEqual(rows.find(r=>r.id==='dirty').cost,{empty:1})
  assert.equal(rows.find(r=>r.id==='crock').cost.book,1)
  assert.equal(rows.find(r=>r.id==='found_chefJacket').sewing,true)
  const materials={clay:1,rush:2,sand:3,gravel:4}
  const gathered=gatherExamples({seed:'Wet',sector:'1,33',materials})
  assert.deepEqual(Object.fromEntries(Object.entries(gathered).map(([id,row])=>[id,row.n])),materials)
})

test('every item fits in a bare pack and every wearable can be equipped straight from the source',()=>{
  const result=checkTransfers()
  assert.equal(result.equipped,Object.values(items).filter(item=>item.slot).length)
  assert.deepEqual(result.equipFirst,[])
})

test('show a real shelf alongside an encounter and ingredient links, with untrusted names rendered as text',async()=>{
  const id='found_toque'
  const search={kind:'search',seed:'</script> & town',container:'rack',sector:'1,-3',
    position:[104.42,-390.62],workwear:'kitchen',name:'Drawers',n:1}
  const worn={kind:'infected',part:'worn',actor:'abc',seed:'Unit',outfit:'KIT-01',preset:19,
    context:{environment:'kitchen'},n:1}
  const make={...action(id,{cloth:2,thread:1}),station:'hand',key:id}
  const report={paths:{[id]:search},alternatives:{[id]:[worn,make]}}
  assert.equal(routes(report,id).length,3)
  assert.match(searchTerms(search),/kitchen/)
  assert.match(searchTerms(worn),/Chef/i)
  const card=traceView(report,id)
  assert.ok(card.includes('&lt;/script&gt; &amp; town'))
  assert.ok(card.includes('104.42, -390.62 m'))
  assert.match(card,/Simulated encounter/)
  assert.match(card,/data-trace="cloth"/)
  const html=await stockStudio(report)
  const data=html.match(/<script id="examples" type="application\/json">([\s\S]*?)<\/script>/)
  assert.deepEqual(JSON.parse(data[1]),report)
})
