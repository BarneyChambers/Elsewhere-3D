import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items,preparations} from '../src/items.js'
import {companies} from '../src/companies.js'
import {prices,specialOrder,floatRange} from '../src/stock/prices.js'
import {issued} from '../src/wardrobe/ratings.js'
import {marketDay,tradable,quote,costOf,bidFor} from '../src/trade.js'
import {restricted,stockFor} from '../src/local-stock.js'
import {sourceIndex} from '../src/stock/sources.js'
import {counters,specialistCounters,merchantFor} from '../src/stock/merchants.js'
import {businessLines,venueLines} from '../src/stock/specialties.js'
import {placeKind} from '../src/places.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

const counter={id:'high-street/2/shelf',fitting:'shelf',counter:true,place:'grocery',kind:'food'}
const profiles=[
  ...Object.keys(counters).map(place=>[{...counter,place},counters[place]]),
  ...Object.entries(businessLines).map(([business,line])=>[{...counter,business},specialistCounters[line]]),
  ...Object.entries(venueLines).map(([venue,line])=>[{...counter,venue},specialistCounters[line]])
]
const player=()=>({seedInt:7114,day:0,trades:{}})

test('every frontage sells six different items in its trade and orders a seventh',()=>{
  assert.equal(new Set(profiles.map(([,profile])=>profile)).size,82)
  const index=sourceIndex()
  for(const [f,profile] of profiles){
    assert.equal(merchantFor(f),profile)
    const g=player(),available=new Set(),wanted=new Set()
    for(g.day=1;g.day<=128;g.day++){
      const today=marketDay(g,f)
      const advertised=Object.keys(today.shelf)
      assert.equal(advertised.length,6,profile.label)
      assert(profile.wanted.includes(today.wanted))
      assert(!today.shelf[today.wanted])
      assert(today.float>=bidFor(today,today.wanted),profile.label)
      assert(today.float>=floatRange.shop[0]&&today.float<=floatRange.shop[1])
      wanted.add(today.wanted)
      for(const k of advertised){
        assert(profile.wares.includes(k),profile.label+' / '+k)
        assert(!restricted(k)&&tradable(k)&&!items[k].souvenir&&!items[k].salvage,k)
        assert(today.shelf[k]>0&&today.shelf[k]<=4)
        assert(index.get(k).get('For sale').has(profile.label))
        available.add(k)
      }
    }
    assert.deepEqual(available,new Set(profile.wares),profile.label)
    assert.deepEqual(wanted,new Set(profile.wanted),profile.label)
    assert.deepEqual(g.trades,{})
  }
})

test('branded counters reserve exactly one product, then fill out their own trade',()=>{
  for(const {business,index:company,products} of companies){
    const f={...counter,business,company,place:placeKind({business,store:true})}
    const g=player(),seen=new Set()
    if(business==='bicycle')assert.equal(merchantFor(f),specialistCounters.bicycle)
    for(g.day=1;g.day<=90;g.day++){
      const {shelf,float}=marketDay(g,f),ids=Object.keys(shelf)
      assert(float>=floatRange.supplier[0]&&float<=floatRange.supplier[1])
      assert.equal(ids.length,6,business)
      const special=ids.filter(k=>products.includes(k))
      assert.equal(special.length,1,business)
      seen.add(special[0])
      for(const id of ids)assert(products.includes(id)||merchantFor(f).wares.includes(id),business)
    }
    assert.deepEqual(seen,new Set(products))
  }
})

test('new orders leave saved tickets and independent rolls alone, including exhausted stock',()=>{
  const g=player(),f={...counter,business:'shoes',place:'clothes'}
  const stock=stockFor(f,g.seedInt)
  const saved=g.trades[f.id]={day:g.day,wanted:'coffee',shelf:{thread:0,apple:1},float:1}
  assert.equal(marketDay(g,f),saved)
  g.day++
  const next=marketDay(g,f)
  assert.notEqual(next,saved)
  assert(Object.keys(next.shelf).every(k=>specialistCounters.footwear.wares.includes(k)))
  assert(!next.shelf.coffee&&!next.shelf.apple)
  assert.deepEqual(next,marketDay(g,f))
  assert.deepEqual(stockFor(f,g.seedInt),stock)
  assert.equal(g.trades[f.id],saved)
  assert(!tradable('spoiled'))
})

test('a new merchant must have six distinct products and separate, eligible requests',()=>{
  for(const edit of [m=>delete m.specialistCounters.bicycle,m=>m.counters.bank.wares.push('fuse'),
    m=>m.counters.coffee.wares.splice(0,12),m=>m.counters.medical.wanted.push('salve'),
    m=>m.specialistCounters.cinema.wanted.push('comet'),m=>m.specialistCounters.alpine.wares.push('torch'),
    m=>m.counters.bakery.wanted.push('honey'),m=>m.specialistCounters.paint.wares.push('spoiled')]){
    const data=contentCatalogue()
    edit(data.supply.merchants)
    assert.throws(()=>checkContent(data),/merchants/)
  }
})

test('an older till is still playable but altered tickets cannot offer invalid goods or extra rows',()=>{
  const g=world({testKit:false})
  const ticket=g.trades[counter.id]={day:g.day,wanted:'berries',shelf:{coffee:2,wood:0,wire:1,tape:2},float:12}
  const saved=structuredClone(g.snapshot())
  const next=world({saved:validateSurvivor(saved)})
  assert.deepEqual(marketDay(next,counter),ticket)
  for(const alter of [t=>t.float=-1,t=>t.day=1.5,t=>t.shelf.wire=5,t=>t.wanted='notListed',t=>t.wanted='wood',
    t=>t.shelf.skylark=1,t=>t.shelf.comet=1,t=>t.shelf.vaultRation=1,t=>t.shelf.spoiled=1,
    t=>t.shelf.coffee=1.2,t=>t.shelf.letter=-1,t=>t.shelf.foobar=0,t=>Object.assign(t.shelf,{seed:1,rag:1,soap:2})]){
    const change=structuredClone(saved)
    alter(change.trades[counter.id])
    assert.throws(()=>validateSurvivor(change),/shop/)
  }
  for(const id of ['vaultRation','comet','skylark','costume122','oldClamp']){
    g.bag={coins:500}
    assert(quote(g,{...ticket,shelf:{[id]:1}},id).error,id)
  }
})

test('every tradable unit has a price, including the complete wardrobe and the rarest finds',()=>{
  const wardrobe=new Set()
  for(const k of Object.keys(items)){
    const price=costOf(k),bid=bidFor({},k)
    if(!tradable(k)){
      assert.equal(price,0,k)
      assert.equal(bid,0,k)
      assert(!Object.hasOwn(prices,k))
      continue
    }
    assert(Number.isSafeInteger(price)&&price>0,k)
    assert(bid>=1&&bid<=price,k)
    assert.equal(bidFor({wanted:k},k),bid+specialOrder)
    assert(bid<=floatRange.supplier[0],k)
    if(issued[k])wardrobe.add(price)
  }
  assert(wardrobe.size>=25)
  assert(costOf('found_chefJacket')>costOf('found_toque'))
  assert(costOf('found_plateCarrier')>costOf('found_chefJacket'))
  assert(costOf('powerStation')>costOf('cell'))
  assert(costOf('dijonChicken')>costOf('dijon'))
  assert(costOf('wristSplint')>costOf('gauze'))
  for(const k of ['__proto__','constructor','not-an-item'])assert.equal(costOf(k),0)
})

test('splitting ordinary materials cannot mint a profit at an unmarked counter',()=>{
  for(const r of preparations){
    if(r.fire||!tradable(r.id)||!Object.keys(r.cost).every(k=>tradable(k)))continue
    const cost=Object.entries(r.cost).reduce((sum,[k,n])=>sum+costOf(k)*n,0)
    assert(bidFor({},r.id)*r.n<=cost,r.id)
  }
})

test('content export rejects prices for reserved goods, partial tables and impossible opening floats',()=>{
  for(const edit of [m=>delete m.prices.apple,m=>m.prices.comet=1,m=>m.prices.found_chefJacket=1.4,
    m=>m.specialOrder=-1,m=>m.floatRange.shop=[24,17],m=>m.floatRange.supplier=[0,10]]){
    const data=contentCatalogue()
    edit(data.supply.merchants)
    assert.throws(()=>checkContent(data),/merchants/)
  }
})
