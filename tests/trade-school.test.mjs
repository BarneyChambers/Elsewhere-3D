import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fieldSurvey} from '../Elsewhere/app/field-survey.js'
import {flat,world} from './fixture.mjs'
import {tradeAction,tradePanel} from '../src/trade-school.js'
import {trades} from '../src/trade-goods.js'
import {preparations} from '../src/items.js'
import {recipeList,renderCraft} from '../src/recipe-panel.js'
import {patchWindow} from '../src/window-repair.js'
import {syncGlass} from '../src/glazing.js'
import {T} from '../src/mesh.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {journeys} from '../src/world-rules.js'
const save=g=>validateSurvivor(structuredClone(g.snapshot()))

test('each dry 128 m square delivers its atlas yield once a day even after loading',()=>{
  const w=new World('Unit'),t=flat(),adjacent=flat(-1,0)
  for(const tile of [t,adjacent])tile.fieldwork=fieldSurvey(w,tile.origin)
  const g=world({testKit:false},t)
  g.bag={radio:120}
  assert.match(tradePanel(g),/trade:clay/)
  assert(!tradeAction(g,'clay'))
  assert(!g.tradeskills)
  g.bag={}
  const start=g.clock
  assert(tradeAction(g,'clay'))
  assert.equal(g.bag.clay,t.fieldwork.materials.clay)
  assert.equal(g.clock,start+10)
  assert(!tradeAction(g,'gravel'))
  const h=world({saved:save(g)},t)
  assert(!tradeAction(h,'clay'))
  h.integrate(adjacent)
  h.p=[-65,0]
  assert(tradeAction(h,'rush'))
  assert.equal(h.bag.rush,adjacent.fieldwork.materials.rush)
  h.clock+=1440
  assert(tradeAction(h,'sand'))
  assert(!tradeAction(h,'__proto__'))
  assert.deepEqual(h.tradeskills.squares,['-1:0'])
  h.tradeskills.squares=Array.from({length:144},(_,i)=>i+':4')
  assert(!tradeAction(h,'rush'))
  assert.equal(save(h).tradeskills.squares.length,144)
  h.p=[0,0];h.swimming=true
  assert(!tradeAction(h,'clay'))
  const bad=save(h)
  bad.tradeskills.known=['fake']
  assert.throws(()=>validateSurvivor(bad),/trades/)
})
test('pottery is learned once and a fired jar stores, decants and returns two bottles without loss',()=>{
  const g=world({testKit:false})
  g.bag={book:2,clay:2,wood:1,water:2}
  assert(g.craft('unfired'))
  g.structures.push({type:'fire',p:[0,0],until:g.clock+90})
  assert(!g.craft('crock'))
  assert.match(renderCraft({group:'Trades',selected:'crock'},g),/Study Pottery/)
  assert(tradeAction(g,'read/pottery'))
  assert(!tradeAction(g,'read/pottery'))
  assert.equal(g.bag.book,1)
  assert(g.craft('crock'))
  g.structures=[]
  assert(tradeAction(g,'fill'))
  assert.deepEqual(g.bag,{book:1,empty:2,waterjar:1})
  assert(!tradeAction(g,'fill'))
  const h=world({saved:save(g)})
  assert.deepEqual(h.tradeskills.known,['pottery'])
  assert(tradeAction(h,'decant'))
  assert.deepEqual(h.bag,{book:1,crock:1,water:2})
  assert(tradeAction(h,'fill'))
  h.water=15
  assert(h.use('waterjar'))
  assert.equal(h.water,91)
  assert.equal(h.bag.crock,1)
})
test('TV lessons require a nearby set, real time and a cell only during a blackout',()=>{
  for(const dark of [true,false]){
    const g=world({rules:journeys[dark?'After the grid':'Open roads']})
    g.clock=360
    g.bag={}
    assert(!tradeAction(g,'watch'))
    const tv={type:'television',p:[6,0]}
    g.space.room=()=>({fittings:[tv]})
    assert(!tradeAction(g,'watch'))
    tv.p=[2,0]
    if(dark)assert(!tradeAction(g,'watch'))
    g.bag.cell=2
    const start=g.clock
    assert.match(tradePanel(g),/Watch · 10 min/)
    assert(tradeAction(g,'watch'))
    assert.equal(g.clock,start+10)
    assert.equal(g.bag.cell,dark?1:2)
    assert.deepEqual(g.tradeskills.known,['weaving'])
    assert(!tradeAction(g,'watch'))
    assert.equal(g.bag.cell,dark?1:2)
  }
})
test('all trade chains spend the selected recipe and respect lessons, stations and inventory',()=>{
  for(const r of preparations.filter(r=>r.trade)){
    const g=world({testKit:false})
    g.bag={...r.cost}
    if(r.fire)g.structures.push({type:'fire',p:[0,0],until:g.clock+100})
    if(r.bench)g.space.get(g.p).containers.push({id:'work',p:[0,1],y:1,fitting:'bench'})
    if(r.lesson)assert(!g.craft(r.key??r.id))
    assert.deepEqual(g.bag,r.cost)
    assert(!!trades[r.trade])
    g.tradeskills={day:1,squares:[],known:[r.trade]}
    assert(recipeList(g,'Trades',null,trades[r.trade][0]).some(s=>s.r===r&&!s.reason))
    assert(g.craft(r.key??r.id))
    assert.deepEqual(g.bag,{[r.id]:r.n})
  }
})
test('replacing glass closes the real opening across saves and rejects stale actions',()=>{
  const g=world(),id='room/727@2',f={id,p:[0,1]}
  g.bag={pane:2,wood:1}
  g.brokenPanes[id]=true;g.glassVersion=1
  patchWindow(g,f)
  assert(!g.brokenPanes[id])
  assert.equal(g.glassChanges.get('room/727'),2)
  patchWindow(g,f)
  assert.deepEqual(g.bag,{pane:1,wood:1})
  assert(!world({saved:save(g)}).brokenPanes[id])
})
test('streamed glazing returns to the correct intact exterior material after repair',()=>{
  for(const material of [T.homeGlass,T.marketGlass]){
    const data=Array(4).fill(material)
    const surfaceData={getX:i=>data[i],setX:(i,n)=>{data[i]=n},data:{stride:4,addUpdateRange(){}}}
    const glazing={room:'room',wall:1,levels:[[{slot:0,x:2}]]}
    const tile={glass:{geometry:{attributes:{surfaceData}}},d:{solids:[{glazing}]}}
    syncGlass(tile,{glassVersion:1,brokenPanes:{'room@1/0/2000':true}})
    assert.deepEqual(data,Array(4).fill(T.broken))
    syncGlass(tile,{glassVersion:2,brokenPanes:{}})
    assert.deepEqual(data,Array(4).fill(material))
  }
})
test('survival recipes link to alternate workshop ingredients without leaking into Horde',()=>{
  assert.match(renderCraft({selected:'collector'},world()),/recipe:empty-glass/)
  assert(!renderCraft({},world({mode:'horde'})).includes('group:Trades'))
})
