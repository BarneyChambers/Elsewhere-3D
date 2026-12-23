import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {nightKit} from '../src/stock/night-kit.js'
import {nightRestWarning} from '../src/night-watch.js'
import {consumption,horizon} from '../src/climate.js'
import {recoveryFood,recoveryWater} from '../src/condition-guide.js'
import {shoppingPlan,editList,validList} from '../src/shopping.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'

function survivor(){
  const g=world({mode:'survival',testKit:false,nonce:42})
  g.readyAtSpawn()
  return g
}

const kit=g=>nightKit(g,shoppingPlan(g))
const render=g=>shoppingPage(g,new Map(),new Map(),[],{nightOpen:true})
const wire=v=>JSON.parse(JSON.stringify(v))

test('the kit uses the coming dawn across midnight, latitude and both night boundaries',()=>{
  const g=survivor()
  for(const south of [-3500000,0,3100000])for(const day of [1,52,117,265]){
    g.p=[88,south]
    const dawn=horizon(g.seedInt,day+1,south,false)
    const sunset=horizon(g.seedInt,day,south,true)
    for(const clock of [day*1440+720,sunset-.001,sunset,(day+1)*1440,dawn-.001]){
      g.clock=clock
      assert.equal(kit(g).dawn,dawn)
      assert.equal(kit(g).watch.night,clock>=sunset)
    }
    g.clock=dawn
    assert(kit(g).dawn>dawn)
  }
  assert.match(render(g),/Through dawn/)
  g.rules={...g.rules,population:0}
  assert(!kit(g))
  assert.doesNotMatch(render(g),/data-toggle-night/)
  g.rules={...g.rules,population:1}
  for(g.mode of ['explore','horde'])assert(!kit(g))
})

test('door boards and broken panes share timber correctly and rest uses the same window rule',()=>{
  const g=survivor()
  g.clock=1320
  g.room={id:'loft',stairs:{id:'farm'}}
  g.enemies=[{p:g.p,hp:10}]
  g.space.open.add('farm')
  g.bag={wood:2,cloth:1,soap:1,pane:1,tape:1}
  g.brokenPanes={'farm@0/0/1':1,'farm@1/0/1':1,'farm@3/0/1':1,'farm@3/1/1':1,'barn@1/0/1':1}
  g.space.patches.set('farm@1/0/1',{})
  const first=kit(g)
  assert.match(first.rows[1].note,/Close the front door/)
  assert.match(nightRestWarning(g,first.watch),/Close/)
  assert.equal(first.rows[2].n,1)
  assert.match(first.rows[2].note,/2 on the ground floor/)
  assert(editList(g,first.token))
  const {need}=shoppingPlan(g)
  assert.deepEqual(need.get('wood'),{id:'wood',held:2,wanted:3,left:1})
  assert.equal(need.get('tape').wanted,2)
  assert.equal(kit(g).token,'')
  assert(!editList(g,first.token))
  g.space.open.delete('farm')
  g.space.blocked.add('farm')
  assert.match(nightRestWarning(g,first.watch),/Board up/)
  g.space.patches.set('farm@3/0/1',{})
  g.space.patches.set('farm@0/0/1',{})
  assert.equal(nightRestWarning(g,first.watch),'')
  assert(!kit(g).rows.some(row=>row.title==='Broken windows'))
  assert.equal(kit(g).rows[1].title,'Entrance sealed')
})

test('a teammate’s lamp protects only this floor and a fire must last until morning',()=>{
  const g=survivor()
  g.bag={kit:1,board:1}
  const pos={p:g.p.slice(),y:g.y}
  g.structures=[{...pos,type:'fire',until:kit(g).dawn}]
  g.coopWorld={lights:[{...pos,type:'workLight',y:g.y+3}]}
  assert.match(kit(g).token,/lantern/)
  g.coopWorld.lights[0].y=g.y
  assert.equal(kit(g).token,'')
  assert.equal(kit(g).rows[0].id,'workLight')
  g.coopWorld.lights[0].p=[g.p[0]+35,g.p[1]]
  assert.match(kit(g).token,/lantern/)
  g.structures[0].until++
  assert.equal(kit(g).rows[0].id,'fire')
  assert.equal(kit(g).token,'')
})

test('the ration estimate uses surviving portions, credits both effects, and protects listed ingredients',()=>{
  const g=survivor()
  g.food=16;g.water=16
  g.bag={dirty:2,freshfish:3,salt:1,milk:3,water:1}
  g.perishable={milk:[[kit(g).dawn,2],[kit(g).dawn+24,1]],freshfish:kit(g).dawn+100}
  assert(editList(g,'recipe~tonic~0~1'))
  const {packed,more}=kit(g).meals
  assert.deepEqual(packed,{milk:1})
  assert.deepEqual(more,{beans:1,water:1})
  const before={...g.bag}
  assert(editList(g,kit(g).token))
  assert.equal(shoppingPlan(g).need.get('water').wanted,2)
  assert.deepEqual(before,g.bag)
  assert(!kit(g).token)
  g.bag={appleLoops:2}
  const {packed:dry,more:extra}=kit(g).meals
  assert.deepEqual(dry,{appleLoops:2})
  assert.equal(extra.water,2)
})

test('the proposed rations keep both reserves over the indoor recovery thresholds',()=>{
  const g=survivor()
  for(const needs of [.5,1,2])for(const clock of [361,864,1255,1711])for(const food of [2,14,50,81]){
    for(const water of [1,28,100])for(const bag of [{},{appleLoops:3,sunPlums:1},{water:2,beans:3,cereal:2}]){
      g.rules={...g.rules,needs}
      g.clock=clock;g.food=food;g.water=water
      g.bag={...bag}
      const {dawn,meals:{packed,more}}=kit(g)
      const minutes=(dawn-clock)*needs
      for(const [key,min] of [['food',recoveryFood],['water',recoveryWater]]){
        let estimate=g[key]
        for(const stock of [packed,more])for(const [id,n] of Object.entries(stock))
          estimate=Math.min(100,estimate+(items[id][key]||0)*n)
        assert(estimate-minutes*consumption[key]>min,key)
      }
    }
  }
})

test('one click tracks shortages for one survivor, validates on the host and survives a save',()=>{
  const g=survivor(),client=survivor(),tx={},rx={}
  g.bag={water:1,bandage:2,beans:1,cloth:2};g.food=g.water=8
  assert(editList(g,'item~water~0~1'))
  assert(editList(g,'item~book~0~1'))
  const first=kit(g),change=wire(menuAction('shopping',first.token))
  assert.match(render(g),/Track shortages/)
  assert.equal(action(g,{cmd:'shopping',k:first.token+'~i.ammo.0.9'}),false)
  assert.equal(g.shopping.length,2)
  g.bag.lantern=1
  assert.equal(action(g,change),false)
  delete g.bag.lantern
  const before={...g.bag}
  assert(action(g,change))
  assert(!action(g,change))
  assert.deepEqual(g.bag,before)
  assert(validList(g.shopping,g.mode))
  assert.equal(g.shopping[0].n,2)
  assert.equal(g.shopping[1].id,'book')
  assert.equal(kit(g).token,'')
  assert.match(render(g),/Shortages on your list/)
  const state=validateSurvivor(wire(g.snapshot()))
  assert.deepEqual(world({saved:state}).shopping,g.shopping)
  assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  assert.deepEqual(client.shopping,g.shopping)
})

test('a full list never drops an existing entry or adds a partial kit',()=>{
  const g=survivor()
  g.bag={}
  for(const id of ['coins','watch','cell','camera','book','gloves','boots','wrap','thread','salt','wood'])
    assert(editList(g,'item~'+id+'~0~1'))
  const before=wire(g.shopping)
  assert.match(render(g),/Free 2 list slots/)
  assert(!editList(g,kit(g).token))
  assert.deepEqual(g.shopping,before)
})
