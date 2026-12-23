import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {costOf,bidFor,exchange,marketDay} from '../src/trade.js'
import {nearbyOffers,markOffer} from '../src/stock/offers.js'
import {matchingGoods} from '../src/stock/guide.js'

function market(reverse=false){
  const shelves=[
    {id:'near',room:'room1',counter:true,place:'coffee',p:[1,1]},
    {id:'far',room:'room2',counter:true,place:'auto',p:[7,0]},
    {id:'outside',counter:true,court:true,place:'hardware',p:[0,481]},
    {id:'closed',room:'room3',place:'medical',p:[0,0]}
  ]
  if(reverse)shelves.reverse()
  const rooms={room1:{id:'room1',door:[1,3],name:'Blue Pot'},room2:{id:'room2',door:[6,4],name:'Petrol'}}
  const space={nearby:()=>shelves,room:p=>rooms[shelves.find(f=>f.p===p).room]}
  const trades={
    near:{day:5,shelf:{coffee:3,water:0},wanted:'cloth',float:2},
    far:{day:5,shelf:{coffee:1,water:1},wanted:'cloth',float:21},
    outside:{day:5,shelf:{wrench:3},wanted:'parts',float:16},
    closed:{day:5,shelf:{soap:1},wanted:'wire',float:16}
  }
  const g={p:[0,0],space,trades,day:5,seedInt:1972,marker:[54,54],route:1,directions:1}
  Object.defineProperty(g,'cache',{get:()=>assert.fail('looked into a private container')})
  return {g,rooms,shelves}
}

test('shop signs distinguish verified offers from unopened containers at the same address',()=>{
  const {g}=market(),before=structuredClone(g.trades),offers=nearbyOffers(g)
  const buy=offers.buy.get('coffee'),sell=offers.sell.get('cloth')
  assert.deepEqual(offers,nearbyOffers(market(true).g))
  assert.equal(buy.name,'Blue Pot')
  assert.equal(buy.count,3)
  assert.equal(buy.price,costOf('coffee'))
  assert.deepEqual(buy.p,[1,3])
  assert.equal(sell.key,'far')
  assert.equal(sell.price,bidFor(g.trades.far,'cloth'))
  assert.equal(sell.count,Math.floor(21/sell.price))
  assert.equal(offers.buy.get('water').key,'far')
  assert.equal(offers.buy.size,2)
  assert.equal(offers.sell.size,1)
  for(const scope of ['sell','buy'])assert.deepEqual(
    new Set(matchingGoods({scope,offers}).map(i=>i.id)),new Set(offers[scope].keys()))
  assert.equal(matchingGoods({scope:'buy',query:'coffee',offers})[0].id,'coffee')
  assert.deepEqual(g.trades,before)
  assert(markOffer(g,buy))
  assert.deepEqual(g.marker,[1,3])
  assert(!g.route&&!g.directions)
  assert.deepEqual(g.trades,before)
})

test('a sold unit, moved entrance, empty till, different day or changed shop cannot reuse the old map button',()=>{
  for(const change of [
    ({g})=>g.day++,
    ({g})=>g.trades.near.shelf.coffee--,
    ({g})=>g.trades.near.shelf.coffee=0,
    ({rooms})=>rooms.room1.door[1]++,
    ({shelves})=>shelves.shift(),
    ({g})=>g.p=[500,1000],
    ({offer})=>offer.price++
  ]){
    const context=market(),{g}=context,offer=nearbyOffers(g).buy.get('coffee')
    change({...context,offer})
    assert(!markOffer(g,offer))
    assert.deepEqual(g.marker,[54,54])
    assert.equal(g.route,1)
    assert.equal(g.directions,1)
  }
  const {g}=market(),offer=nearbyOffers(g).sell.get('cloth')
  g.trades.far.float=1
  assert(!markOffer(g,offer))
  assert(!nearbyOffers(g).sell.has('cloth'))
  assert(!markOffer(g,null))
})

test('actual purchases and sales update signs without refilling searched shelves or mailing the goods',()=>{
  const g=world({testKit:false}),f={id:'shop',p:g.p,y:g.y,court:true,counter:true,place:'bakery'}
  g.space.get(g.p).containers.push(f)
  g.cache.shop={cell:1}
  g.bag={coins:80}
  const offers=nearbyOffers(g),ticket=marketDay(g,f)
  assert.deepEqual(g.trades,{})
  assert.equal(offers.buy.size,6)
  for(const [id,n] of Object.entries(ticket.shelf)){
    const ad=offers.buy.get(id)
    assert.equal(ad.count,n)
    assert(markOffer(g,ad))
    assert(!g.bag[id])
    for(let i=0;i<n;i++)assert(exchange(g,id))
    assert(!markOffer(g,ad))
    assert(!nearbyOffers(g).buy.has(id))
    break
  }
  const wanted=ticket.wanted
  assert(g.give(wanted))
  const ad=nearbyOffers(g).sell.get(wanted)
  assert(ad)
  assert(exchange(g,wanted,true))
  assert(!markOffer(g,ad))
  assert.deepEqual(g.cache.shop,{cell:1})
})
