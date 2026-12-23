import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {items,preparations,recipeFor} from '../src/items.js'
import {salvage,materials} from '../src/salvage.js'
import {usedSlots,pockets} from '../src/packing.js'
import {action,menuAction} from '../src/server-actions.js'
import {recipeList,renderCraft} from '../src/recipe-panel.js'
import {reclaimPlans,confirmReclaim} from '../src/reclaim.js'

function start(bag){
  const tile=flat()
  tile.containers=[{id:'Tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}]
  const g=world({testKit:false},tile)
  g.readyAtSpawn()
  g.bag={...bag}
  g.equip={}
  aimAt(g,tile.containers[0].p,1)
  return g
}
const offers=(g,key)=>reclaimPlans(g,recipeFor(key,g))
const wire=m=>JSON.parse(JSON.stringify(m))

test('ordinary actions keep the lamp intact until a quoted exchange is confirmed',()=>{
  const g=start({dentedFlash:1})
  const [offer]=offers(g,'lantern')
  assert.deepEqual(offer.take,{dentedFlash:1})
  assert.deepEqual(offer.short,{wire:1,scrap:1,cell:1})
  assert.deepEqual(offer.left,{})
  assert.equal(g.craft('lantern'),false)
  assert.equal(g.craft('lantern',2,offer.token),false)
  assert.deepEqual(g.bag,{dentedFlash:1})
  const html=renderCraft({selected:'lantern',group:'Camp'},g)
  assert.match(html,/Dismantle and make/)
  assert.match(html,/Dented hand lamp/)
  assert.ok(html.includes('reclaim:'+offer.token+'"'))
  assert.ok(confirmReclaim(g,offer.token))
  assert.deepEqual(g.bag,{lantern:1})
  assert.equal(g.prepared.lantern,1)
  assert.equal(confirmReclaim(g,offer.token),false)
  assert.equal(g.prepared.lantern,1)
})

test('both orders of the same bag show the same offers and keep the unchosen object',()=>{
  const g=start({tinSpeaker:1,coilPhone:1})
  const first=offers(g,'fuse')
  assert.equal(first.length,2)
  g.bag={coilPhone:1,tinSpeaker:1}
  assert.deepEqual(offers(g,'fuse'),first)
  const choice=first.find(p=>p.take.tinSpeaker)
  const app={group:'Salvage',selected:'fuse',reclaimChoice:choice.token}
  const html=renderCraft(app,g)
  assert.match(html,/Torn loudspeaker/)
  assert.match(html,/Next option/)
  assert.match(html,/Scrap metal/)
  assert.ok(html.includes('reclaim:'+choice.token+'"'))
  assert.ok(confirmReclaim(g,choice.token))
  assert.deepEqual(g.bag,{fuse:1,scrap:1,coilPhone:1})
  assert.equal(offers(g,'fuse').length,1)
})

test('reserve loose ingredients and show every extra piece, including a spare copy of the product',()=>{
  const g=start({wire:1,fuseBoard:1})
  const [plan]=offers(g,'fuse')
  assert.deepEqual(plan.short,{parts:1})
  assert.deepEqual(plan.left,{wire:1,fuse:1})
  assert.ok(confirmReclaim(g,plan.token))
  assert.deepEqual(g.bag,{wire:1,fuse:2})
  assert.equal(g.prepared.fuse,1)
  g.bag={wire:1,parts:1,coilPhone:1}
  assert.deepEqual(offers(g,'fuse'),[])
  assert.ok(g.craft('fuse'))
  assert.deepEqual(g.bag,{fuse:1,coilPhone:1})
})

test('recheck the actual bench when the survivor moves away before confirming',()=>{
  const g=start({mainsCord:1})
  const [offer]=offers(g,'batterycase')
  assert.equal(offer.reason,'')
  assert.deepEqual(offer.left,{wire:2})
  g.p=[10,0]
  assert.match(offers(g,'batterycase')[0].reason,/workbench/)
  assert.equal(confirmReclaim(g,offer.token),false)
  assert.deepEqual(g.bag,{mainsCord:1})
  g.p=[0,0]
  assert.ok(confirmReclaim(g,offer.token))
  assert.deepEqual(g.bag,{batterycase:2,wire:2})
})

test('a full pack can use a complete exchange but cannot discard surplus material',()=>{
  const seed=16*(pockets-1),g=start({hubDynamo:1,seed})
  assert.equal(usedSlots(g.bag,g.equip),pockets)
  const [blocked]=offers(g,'fuse')
  assert.match(blocked.reason,/Pockets/)
  assert.equal(confirmReclaim(g,blocked.token),false)
  assert.deepEqual(g.bag,{seed,hubDynamo:1})
  g.bag={oldHeadset:1,seed}
  assert.equal(g.use('oldHeadset'),false)
  assert.ok(confirmReclaim(g,offers(g,'fuse')[0].token))
  assert.deepEqual(g.bag,{seed,fuse:1})
})

test('two copies can be necessary and one cannot be counted twice',()=>{
  const g=start({palletEnds:1,scrap:1})
  assert.deepEqual(offers(g,'wall'),[])
  g.bag.palletEnds=2
  const [plan]=offers(g,'wall')
  assert.deepEqual(plan.take,{palletEnds:2})
  assert.deepEqual(plan.left,{wood:1})
  assert.ok(confirmReclaim(g,plan.token))
  assert.deepEqual(g.bag,{wall:1,wood:1})
})

test('the room rebuilds each offer, refuses stale or padded commands and credits one craft',()=>{
  const g=start({loomBundle:1,crateBands:1,clockWorks:1})
  const [plan]=offers(g,'service')
  assert.deepEqual(plan.take,{loomBundle:1,crateBands:1,clockWorks:1})
  const msg=wire(menuAction('reclaim',plan.token))
  assert.deepEqual(msg,{cmd:'reclaim',k:plan.token})
  for(const k of [null,'','constructor','service','service~constructor','a~'.repeat(200),plan.token+'~1',
    plan.token.replace('clockWorks','pagerShell'),plan.token.replace('loomBundle','loomBundle.loomBundle')]){
    assert.equal(action(g,{cmd:'reclaim',k}),false)
  }
  g.bag.tape=1
  assert.equal(action(g,msg),false)
  assert.deepEqual(g.bag,{loomBundle:1,crateBands:1,clockWorks:1,tape:1})
  delete g.bag.tape
  const before=g.stats.crafted
  assert.ok(action(g,msg))
  assert.deepEqual(g.bag,{service:1,wire:3,parts:1})
  assert.equal(action(g,msg),false)
  assert.equal(g.stats.crafted,before+1)
})

test('the salvage tab contains only recipes that all the proposed objects can cover',()=>{
  const g=start({coilPhone:1,canvasRoll:1})
  const hits=recipeList(g,'Salvage',null,'')
  assert.ok(hits.some(s=>s.r.id==='line'))
  assert.ok(hits.every(s=>s.missing&&s.plans.length))
  assert.ok(!recipeList(g,'Available').some(s=>s.r.id==='line'))
  assert.ok(!hits.some(s=>s.r.id==='lantern'))
  const [plan]=offers(g,'line')
  assert.deepEqual(plan.left,{cloth:3,thread:1,wire:1,parts:1})
  g.dead=true
  assert.equal(confirmReclaim(g,plan.token),false)
  assert.deepEqual(g.bag,{coilPhone:1,canvasRoll:1})
})

test('all material recipes quote a reachable, bounded set without charging for superfluous objects',()=>{
  const g=start(Object.fromEntries(salvage.map(([id])=>[id,5])))
  let tested=0
  for(const row of preparations){
    const stock={...g.bag}
    for(const [id,n] of Object.entries(row.cost))if(!materials.includes(id))g.bag[id]=n
    const eligible=Object.keys(row.cost).some(id=>materials.includes(id))
    const list=reclaimPlans(g,row,true,true)
    assert.equal(!!list.length,eligible,row.id)
    if(eligible)tested++
    for(const {take,token,short,left} of list){
      assert.ok(token.length<=256&&!token.includes(':'))
      const given={}
      for(const [id,n] of Object.entries(take)){
        assert.ok(n>0&&g.bag[id]>=n)
        for(const [key,count] of Object.entries(items[id].salvage))given[key]=(given[key]||0)+n*count
      }
      for(const key of new Set([...Object.keys(given),...Object.keys(short)]))
        assert.equal(given[key],(short[key]||0)+(left[key]||0))
      for(const id of Object.keys(take)){
        assert.ok(Object.keys(short).some(k=>given[k]-(items[id].salvage[k]||0)<short[k]))
      }
    }
    g.bag=stock
  }
  assert.ok(tested>=48)
})
