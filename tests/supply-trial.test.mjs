import test from 'node:test'
import assert from 'node:assert/strict'
import {readOptions,trials} from '../tools/supply-trial.mjs'
import {recorder,stockOf} from '../tools/supply/record.mjs'
import {getStart} from '../tools/supply/ground.mjs'

test('supply runs use explicit choices and never interpret a start as a path',()=>{
  const settings=readOptions(['--days=21','--start=farm,fish,farm','--route=walk','--skip=rack,contour','--detail'])
  assert.deepEqual(settings,{days:21,starts:['farm','fish'],routes:['walk'],journey:'Cross country',
    skip:['rack','contour'],json:true,detail:true})
  for(const v of ['--start=../','--route=skip','--days=-1','--days=2.6','--journey=__proto__','--skip=x']){
    assert.throws(()=>readOptions([v]))
  }
  assert.throws(()=>getStart('../fish'))
  assert.match(readOptions(['--help']).help,/--route/)
})

test('edible reserves exclude raw fish, spoiled food and unsafe water, and keep fuel separate',()=>{
  assert.deepEqual(stockOf({water:1,dirty:2,beans:2,freshfish:1,spoiled:2,bandage:2,tapeDeck:1,wood:3,fuel:1,roadTin:2}),{
    units:17,water:46,food:68,care:2,salvage:1,supplies:3,fuel:3
  })
})

test('daily snapshots keep a single sighting, count replacements after a drop and ignore private stores',()=>{
  const sites=[{id:'drop/8'},{id:'pantry',room:'kitchen'},{id:'camp/2',type:'stash'},{id:'road'}]
  const g={health:100,food:72,water:90,warmth:67,energy:70,p:[0,0],bag:{},structures:[],clock:500,stats:{distance:0},
    space:{nearby:()=>sites,decks:new Map()},peekLoot:f=>{assert.equal(f.id,'road');return {water:2,beans:1}}}
  const ledger=recorder(g.p,true),act=ledger.begin(g)
  act('find','bottle',()=>{g.clock++;g.bag.water=1;return true})
  act('awake','',()=>{g.bag.spoiled=2;g.food=70;return true})
  const a=ledger.finish(g,1,true)
  const next=ledger.begin(g)
  next('drop','spoiled',()=>{delete g.bag.spoiled;return true})
  next('awake','',()=>{g.bag.spoiled=1;g.food=68;return true})
  const b=ledger.finish(g,2,false)
  assert.equal(a.sites,1)
  assert.equal(a.outdoor.water,80)
  assert.deepEqual(a.outdoor,b.outdoor)
  assert.equal(a.taken.water,38)
  assert.equal(b.totals.spoiled,3)
  assert.equal(a.totals.spoiled,2)
  assert.equal(a.actions[0].minutes,1)
  assert.equal(a.low.food,70)
  assert.equal(b.low.food,68)
  assert.equal(b.totals.dropped,2)
  assert.equal(b.donors,0)
})

test('one opt-in farm day uses the live post and round trips its snapshot',()=>{
  const [result]=trials(readOptions(['--start=farm','--route=home','--days=1','--detail']))
  assert.deepEqual(result.resumed,[1])
  const [day]=result.days
  assert.equal(day.minute,Math.round(result.clock+1440))
  assert.equal(day.alive,true)
  assert.equal(day.success,true)
  assert.equal(day.handovers,1)
  assert.ok(day.actions.some(a=>a.type==='post'&&a.id==='start'))
  assert.ok(day.supplies.units>0)
})
