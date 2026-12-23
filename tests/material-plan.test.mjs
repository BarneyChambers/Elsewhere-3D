import assert from 'node:assert/strict'
import test from 'node:test'
import {world,flat} from './fixture.mjs'
import {preparations,recipeFor} from '../src/items.js'
import {canExpand} from '../src/material-plan.js'
import {shoppingPlan,editList,validList,listMatch} from '../src/shopping.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {craftLimit} from '../src/craft-plan.js'
import {nextCraft,confirmCraft} from '../src/assembly.js'
import {trades} from '../src/trade-goods.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {neededItems} from '../src/transfer-plan.js'

const goal=(id,n=1,kind='item')=>({kind,id,n,expand:true})
const steps=g=>shoppingPlan(g).steps.map(({key,count})=>[key,count])
const missing=g=>Object.fromEntries(neededItems(g))
const wire=value=>JSON.parse(JSON.stringify(value))
function bench(){
  const tile=flat()
  tile.containers=[{id:'tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.structures=[{id:'camp/1',type:'fire',until:g.clock+420,p:[1,0],y:0,u:[1,0],w:1.06,d:1.06,h:.44}]
  g.tradeskills={known:Object.keys(trades),day:g.day,squares:[]}
  g.bag={}
  g.equip={}
  return g
}

test('a tower shares intermediate batteries across branches and reprices when a complete lamp turns up',()=>{
  const g=bench()
  g.shopping=[goal('lightMast')]
  assert.deepEqual(missing(g),{parts:13,wire:9,scrap:11})
  assert.deepEqual(steps(g),[['cell',5],['lantern',2],['workLight',1],['powerStation',1],['lightMast',1]])
  assert.deepEqual(listMatch(shoppingPlan(g),'workLight'),{id:'workLight',component:true})
  g.bag={workLight:1}
  assert.deepEqual(missing(g),{parts:8,wire:5,scrap:6})
  assert.deepEqual(steps(g),[['cell',3],['powerStation',1],['lightMast',1]])
  g.bag.powerStation=1
  assert.deepEqual(missing(g),{scrap:2})
  g.bag.lightMast=1
  assert.deepEqual(missing(g),{})
  assert.deepEqual(steps(g),[])
})

test('stock set aside for an ordinary target is never counted again as a part',()=>{
  const g=bench()
  g.shopping=[goal('lightMast'),{kind:'item',id:'lantern',n:1},goal('workLight',1,'recipe')]
  g.bag={lantern:1}
  assert.deepEqual(missing(g),{parts:13,wire:9,scrap:11})
  assert.equal(steps(g).filter(([key])=>key==='workLight').length,1)
  g.bag.lantern=2
  assert.deepEqual(missing(g),{parts:11,wire:7,scrap:9})
  g.shopping.reverse()
  assert.deepEqual(missing(g),{parts:11,wire:7,scrap:9})
})

test('round whole batches once even when two plans use different numbers of pieces',()=>{
  const g=bench()
  g.shopping=[goal('boots'),goal('thread',4)]
  assert.deepEqual(missing(g),{rag:3,tape:2,scrap:1})
  assert.equal(steps(g).find(([key])=>key==='thread')[1],3)
  g.bag={trainers:1,thread:1,cloth:1}
  assert.deepEqual(missing(g),{rag:1,tape:1,scrap:1})
  g.bag.thread=4
  assert.deepEqual(missing(g),{tape:1,scrap:1})
})

test('every eligible permanent product and preparation can be made from the quoted materials alone',()=>{
  const rows=preparations.map(r=>goal(r.key??r.id,1,'recipe'))
  for(const id of new Set(preparations.map(r=>r.id)))rows.push(goal(id))
  let planned=0
  for(const row of rows){
    if(!canExpand(row,'survival'))continue
    const g=bench()
    g.shopping=[row]
    const plan=shoppingPlan(g)
    g.bag=missing(g)
    assert.equal(shoppingPlan(g).missing,0,row.id)
    const batch=plan.steps
    assert(batch.length,row.id)
    const root=row.kind==='recipe'?recipeFor(row.id):null
    for(const {key,count} of batch){
      // The quote totals the material. A survivor still has to submit
      // separate exchanges when a component takes more than 12 batches.
      for(let left=count;left>0;left-=craftLimit){
        assert(g.craft(key,Math.min(left,craftLimit)),row.id+' — '+key+' — '+g.messages.at(-1)?.text)
        assert.equal(shoppingPlan(g).missing,0,row.id+' — '+key)
      }
    }
    assert(g.bag[root?.id??row.id]>=(root?.n??1),row.id)
    assert.deepEqual(steps(g),[],row.id)
    planned++
  }
  assert(planned>220)
})

test('a rucksack uses thirteen batches of braid without bypassing the single exchange limit',()=>{
  const g=bench()
  g.shopping=[goal('found_rucksack')]
  g.bag=missing(g)
  assert.equal(shoppingPlan(g).steps.find(s=>s.key==='braid').count,13)
  const before={...g.bag}
  assert(!g.craft('braid',13))
  assert.deepEqual(g.bag,before)
  const batches=[]
  for(let i=0;i<32;i++){
    const step=nextCraft(g)
    if(!step)break
    if(step.key==='braid')batches.push(step.count)
    assert(confirmCraft(g,step.token))
    assert(!confirmCraft(g,step.token))
    assert.equal(shoppingPlan(g).missing,0)
  }
  assert.deepEqual(batches,[12,1])
  assert.equal(g.bag.found_rucksack,1)
  assert.deepEqual(steps(g),[])
})

test('expanded rows and alternatives survive a checkpoint and the dedicated inventory channel',()=>{
  const g=bench(),other=bench()
  const command=menuAction('shopping','expand~item~lightMast~2~1')
  assert(!action(g,command))
  assert(editList(g,'item~lightMast~0~2'))
  assert(action(g,command))
  assert(!action(g,command))
  assert(editList(g,'item~lightMast~2~1'))
  assert(g.shopping[0].expand)
  assert(!action(g,command))
  assert(editList(g,'recipe~cell-salvage~0~2'))
  assert(editList(g,'expand~recipe~cell-salvage~2~1'))
  assert.deepEqual(validateSurvivor(wire(g.snapshot())).shopping,g.shopping)
  assert(applyFrame(other,wire(makeFrame(g)),{}))
  assert.deepEqual(missing(other),missing(g))
  assert(steps(g).some(([key])=>key==='batterycase'))
  assert(steps(g).some(([key])=>key==='cell-salvage'))
  assert(steps(g).some(([key])=>key==='cell'))
  const html=shoppingPage(g,new Map(),new Map())
  assert.match(html,/Make in order/)
  assert.match(html,/data-do="supplyRecipe:cell-salvage"/)
  assert.match(html,/expand~item~lightMast~1~0/)
  assert(editList(g,'expand~item~lightMast~1~0'))
  assert.deepEqual(g.shopping[0],{kind:'item',id:'lightMast',n:1})
  assert(!editList(g,'expand~item~lightMast~1~0'))
})

test('the planner refuses invalid targets, unsupported trades, ad hoc recipes and extra fields',()=>{
  assert(!canExpand(goal('empty'),'horde'))
  for(const invalid of [goal('wire'),goal('wire',1,'recipe'),goal('pack-0'),goal('constructor'),
    {...goal('boots'),expand:false},{...goal('boots'),extra:true},{...goal('boots'),expand:1}]){
    assert(!validList([invalid],'survival'))
  }
  const g=bench()
  g.shopping=[{kind:'item',id:'wire',n:1}]
  for(const token of ['expand~item~wire~1~1','expand~recipe~wire~1~1','expand~item~wire~1~0~1']){
    assert(!editList(g,token))
  }
})
