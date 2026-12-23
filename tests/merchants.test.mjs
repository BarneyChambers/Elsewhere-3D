import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items} from '../src/items.js'
import {companies} from '../src/companies.js'
import {marketDay,tradable,quote} from '../src/trade.js'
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
      const {shelf}=marketDay(g,f),ids=Object.keys(shelf)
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
