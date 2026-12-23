import assert from 'node:assert/strict'
import test from 'node:test'
import {world,flat} from './fixture.mjs'
import {nextCraft,confirmCraft} from '../src/assembly.js'
import {shoppingPlan} from '../src/shopping.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {journalClickGuard,navigateMenu} from '../src/input-keys.js'

const goal=(id,n=1)=>({kind:'item',id,n,expand:true})
const assemble=(g,choice)=>action(g,menuAction('assemble',choice.token))
function start(bag,...jobs){
  const tile=flat()
  tile.containers=[{id:'tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.bag=bag
  g.equip={}
  g.shopping=jobs
  return g
}

test('make exactly three of four affordable batteries and reserve the rest for the tower',()=>{
  const g=start({workLight:1,wire:5,parts:8,scrap:7},goal('lightMast'))
  const first=nextCraft(g)
  assert.equal(first.key,'cell')
  assert.equal(first.count,3)
  assert.deepEqual(first.cost,[['parts',6],['wire',3],['scrap',3]])
  const html=shoppingPage(g,new Map(),new Map())
  assert(html.includes('assemble:'+first.token))
  assert.match(html,/Uses Electronic parts × 6 · Wire × 3 · Scrap metal × 3/)
  assert(assemble(g,first))
  assert.deepEqual(g.bag,{workLight:1,wire:2,parts:2,scrap:4,cell:3})
  assert(!assemble(g,first))
  const second=nextCraft(g)
  assert.equal(second.key,'powerStation')
  assert(assemble(g,second))
  assert(!assemble(g,second))
  const last=nextCraft(g)
  assert.equal(last.key,'lightMast')
  assert(assemble(g,last))
  assert.deepEqual(g.bag,{lightMast:1,scrap:1})
  assert(!nextCraft(g))
  assert.equal(g.stats.crafted,5)
  assert.equal(shoppingPlan(g).missing,0)
})

test('the server derives the station, count and current price and will never spend on a stale quote',()=>{
  const g=start({workLight:1,wire:5,parts:8,scrap:7},goal('lightMast'))
  const choice=nextCraft(g),before={...g.bag}
  g.p=[10,0]
  assert(!assemble(g,choice))
  g.p=[0,0]
  for(const token of [choice.token+'~0','cell~3~4~0','cell','__proto__',false,null]){
    assert(!assemble(g,{token}))
    assert(!confirmCraft(g,token))
  }
  assert.deepEqual(g.bag,before)
  g.bag.parts=3
  assert(!assemble(g,choice))
  assert.equal(g.bag.parts,3)
  const one=nextCraft(g)
  assert.equal(one.count,1)
  g.shopping=[]
  assert(!assemble(g,one))
  assert(!g.bag.cell)
})

test('do not use a worn piece or the final unit kept for another target',()=>{
  const g=start({trainers:1,tape:1,scrap:1},goal('boots'))
  const step=nextCraft(g)
  assert.equal(step.key,'boots')
  g.equip.feet='trainers'
  assert(!nextCraft(g))
  assert(!assemble(g,step))
  g.equip={}
  g.shopping.push({kind:'item',id:'trainers',n:1})
  assert(!nextCraft(g))
  assert(!assemble(g,step))
  g.bag.trainers=2
  assert(assemble(g,nextCraft(g)))
  assert.deepEqual(g.bag,{boots:1,trainers:1})
})

test('a batch keeps its whole yield and uses only the selected variant',()=>{
  const g=start({wire:5,cell:4,tape:5},goal('markerLamp',5))
  const part=nextCraft(g)
  assert.equal(part.count,2)
  assert.equal(part.total,6)
  assert(assemble(g,part))
  assert.deepEqual(g.bag,{wire:3,cell:2,tape:3,markerLamp:6})
  g.bag={batterycase:2,parts:3,wire:3,scrap:3}
  g.shopping=[{kind:'recipe',id:'cell-salvage',n:2,expand:true}]
  assert(!nextCraft(g))
  g.tradeskills={known:['salvage']}
  assert(assemble(g,nextCraft(g)))
  assert.deepEqual(g.bag,{cell:2,parts:1,wire:3,scrap:3})
  assert(!g.shopping)
})

test('repainting the list cannot spend a second recipe under a double click or held Enter',()=>{
  const repeat=journalClickGuard()
  const click=timeStamp=>({timeStamp,detail:1,clientX:45,clientY:90})
  assert(!repeat('assemble:cell~3~3~0',click(100)))
  const next='assemble:powerStation~1~1~0'
  assert(repeat(next,click(223)))
  assert(!repeat(next,click(640)))
  const key={code:'Enter',repeat:true,target:{dataset:{do:next}},preventDefault(){this.blocked=true}}
  assert(navigateMenu(null,{id:'confirm'},key)&&key.blocked)
})
