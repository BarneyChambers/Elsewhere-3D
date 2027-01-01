import {test} from 'node:test'
import assert from 'node:assert/strict'
import {heavyCargo,world} from './fixture.mjs'
import {shoppingPlan} from '../src/shopping.js'
import {shoppingPage} from '../src/shopping-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {shopRun,markShop,checkout,counterOrder} from '../src/stock/checkout.js'
import {costOf,marketDay,buyOrder} from '../src/trade.js'
import {counterPanel} from '../src/trade-panel.js'

const target=(id,n=1,kind='item')=>({kind,id,n})
const stops=[
  ['grocer',3,{apple:2,pear:1,flour:1}],
  ['stall',5,{apple:2,pear:2,spinach:1}],
  ['hardware',20,{wire:2,wood:1}],
  ['garage',12,{wire:1,parts:1}],
  ['surplus',43,{tape:1}]
]
function shopper(coins=14){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.bag={coins}
  g.equip={}
  g.shopping=[target('pie',1,'recipe'),target('apple',2),target('wire',2),target('coins',3)]
  const shops=stops.map(([id,x,shelf])=>{
    g.trades[id]={day:g.day,shelf:{...shelf},float:17,wanted:'cloth'}
    return {id,p:[g.p[0]+x,g.p[1]],y:g.y,court:true,counter:true,name:id,place:'grocery'}
  })
  shops[0].p=g.p.slice()
  g.space.get(g.p).containers.push(...shops)
  return {g,shops,f:shops[0]}
}
const account=g=>structuredClone([g.bag,g.trades,g.shopping,g.stats.traded])

test('the paid route and the till agree on a recipe, personal targets and a protected purse',()=>{
  const {g,f}=shopper(),before=account(g)
  const run=shopRun(g)
  const order=counterOrder(g,f)
  assert.equal(run.available,11)
  assert.equal(run.reserve,3)
  assert.equal(run.stops.length,2)
  assert.equal(run.total,10)
  assert.equal(run.missing,1)
  assert.equal(run.stops[0].key,f.id)
  assert.deepEqual(order.lines,run.stops[0].lines)
  assert.deepEqual(order.change,{coins:-8,apple:2,pear:1,flour:1})
  const html=shoppingPage(g,new Map(),new Map(),[],{shopsOpen:true},run)
  assert.match(html,/10 of 11 coins · 3 set aside/)
  assert.match(html,/data-mark-shop="1"/)
  assert(counterPanel(g).includes('buyList:'+order.key))
  assert(markShop(g,run.stops[0]))
  assert.deepEqual(g.marker,f.p)
  assert.deepEqual(account(g),before)
  const command=menuAction('buyList',order.key)
  assert(action(g,command))
  assert.deepEqual(g.bag,{coins:6,apple:2,pear:1,flour:1})
  assert.equal(g.stats.traded,4)
  assert.deepEqual(g.trades.grocer.shelf,{apple:0,pear:0,flour:0})
  assert.equal(g.trades.grocer.float,25)
  assert.equal(shoppingPlan(g).need.get('apple').left,1)
  assert(!counterOrder(g,f))
  assert(!markShop(g,run.stops[0]))
  assert(!action(g,command))
  const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(account(next),account(g))
})

test('a combined till transaction rechecks reach, day, exact basket, capacity, quantity and price',()=>{
  for(const alter of [
    ({g})=>g.clock+=1440,
    ({g})=>g.bag.coins=8,
    ({g})=>g.shopping=[],
    ({g})=>g.shopping.splice(1,1),
    ({g})=>g.trades.grocer.shelf.pear=0,
    ({g})=>g.bag={coins:20,radio:119},
    ({g})=>g.bag={...heavyCargo,coins:14,wood:1,rag:1},
    ({f})=>f.p=[490,490],
    ({f})=>f.counter=false,
    s=>s.key+='.',
    s=>s.key=s.key.slice(0,-1)+'0',
    s=>s.key=null
  ]){
    const setup=shopper(),{g,f}=setup
    setup.key=counterOrder(g,f).key
    alter(setup)
    const before=account(g)
    assert(!action(g,{cmd:'buyList',k:setup.key}),String(alter))
    assert(!checkout(g,setup.key),String(alter))
    assert.deepEqual(account(g),before)
  }
  const {g,f}=shopper(),before=account(g),apple={id:'apple',n:1,price:costOf('apple')}
  for(const lines of [[apple,apple],[{...apple,n:12}],[{...apple,price:1}],[{...apple,n:-1}],[{...apple,id:'__proto__'}]]){
    assert(!buyOrder(g,f,lines))
    assert.deepEqual(account(g),before)
  }
})

test('the shop route spends each coin and unit at most once and is stable when the map loads in a different order',()=>{
  for(let coins=1;coins<=45;coins++){
    const {g,shops}=shopper(coins)
    g.shopping.push(target('tape'),target('parts'),target('spinach'),target('wood'))
    const {need}=shoppingPlan(g),run=shopRun(g),paid=new Map()
    assert(run.total<=Math.max(0,coins-3))
    assert(run.stops.length<=3)
    assert.equal(new Set(run.stops.map(s=>s.key)).size,run.stops.length)
    let total=0
    for(const stop of run.stops){
      const stock=marketDay(g,shops.find(s=>s.id===stop.key)).shelf
      for(const {id,n,price} of stop.lines){
        assert(n>0&&n<=stock[id])
        total+=n*price
        paid.set(id,(paid.get(id)||0)+n)
        assert(paid.get(id)<=need.get(id).left)
      }
    }
    assert.equal(total,run.total)
    g.space.get(g.p).containers.reverse()
    assert.deepEqual(shopRun(g),run)
  }
})

test('a fully reserved wallet leaves all stock in place and unavailable private purchases stay hidden',()=>{
  const {g,f}=shopper(3)
  const run=shopRun(g)
  assert.equal(run.stops.length,0)
  assert(run.listed)
  assert(!counterOrder(g,f))
  assert(!markShop(g))
  g.shopping=[target('comet'),target('vaultRation')]
  assert(!shopRun(g).listed)
  assert(!counterPanel(g).includes('buyList:'))
})
