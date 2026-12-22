import test from 'node:test'
import assert from 'node:assert/strict'
import {papers,paperStories} from '../src/papers.js'
import {isPaper,transcribe,journalPoint} from '../src/finds.js'
import {items} from '../src/items.js'
import {stackSize} from '../src/packing.js'
import {paperArt} from '../src/item-art/papers.js'
import {specialtyFor,venueLines,businessLines} from '../src/stock/specialties.js'
import {displayFor} from '../src/stock/displays.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {matchingGoods} from '../src/stock/guide.js'
import {manifest} from '../src/delivery.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'
import {checkSource} from '../tools/stock-audit.mjs'
import {flat,world} from './fixture.mjs'

const shelf=(business,venue)=>({id:business+'/'+(venue??'shelf'),kind:'parts',business,venue,fitting:'shelf'})
const paperIds=Object.keys(papers)
test('all printed items have an illustration, source and two readable clues with ordinary supplies',()=>{
  assert.equal(paperIds.length,36)
  assert.deepEqual(new Set(Object.keys(paperArt)),new Set(paperIds))
  const listed=new Set(matchingGoods({query:'printed journal'}).map(r=>r.id))
  const titles=new Set()
  for(const [id,rows] of Object.entries(paperStories)){
    assert.ok(isPaper(id)&&sourceIndex().has(id))
    if(papers[id]){
      assert.equal(items[id].action,'Read')
      assert.equal(stackSize(id),12)
      assert.ok(listed.has(id),id)
      assert.equal(rows.length,2)
    }
    for(const [title,text,...ids] of rows){
      assert.ok(!titles.has(title)&&text.length>30)
      titles.add(title)
      assert.equal(ids.length,2)
      for(const item of ids)assert.ok(items[item]&&!restricted(item)&&!items[item].souvenir)
    }
  }
  assert.equal(titles.size,101)
})

test('the production tables can actually issue every print without a second generic ticket roll',()=>{
  const sources=[{...shelf('clothes'),fitting:'till'},{...shelf('house'),fitting:'trunk'},
    {...shelf('house'),post:true},manifest({id:'driver',model:0,operator:1})]
  for(const venue of Object.keys(venueLines))sources.push(shelf('store',venue))
  for(const business of Object.keys(businessLines))sources.push(shelf(business))
  const found=new Set()
  for(const f of sources){
    const allowed=new Set(surfaceGoods(f))
    for(let seed=1;seed<=96;seed++){
      const bag=stockFor(f,seed,seed%11)
      if(bag.ticket)assert.equal(specialtyFor(f),'terminal')
      for(const id of Object.keys(bag))if(items[id].printed){
        assert.ok(allowed.has(id),f.id+' missing '+id)
        found.add(id)
      }
    }
  }
  assert.deepEqual(found,new Set(paperIds))
})

test('passengers and travellers get tickets for the right service, including at the counter',()=>{
  for(const [business,expected] of [['station','ticket'],['train_station','ticket'],['bus_station','coachPass'],
    ['ferry_terminal','ferryStub'],['terminal','boardingPass'],['cinema','boxStub'],['theatre','playbill']]){
    const line=surfaceGoods(shelf(business))
    if(expected==='ticket')checkSource(shelf(business),{ticket:1})
    else assert.throws(()=>checkSource(shelf(business),{ticket:1}),/railway ticket/)
    for(const id of ['ticket','coachPass','ferryStub','boardingPass','boxStub','playbill'])
      assert.equal(line.includes(id),id===expected,business+' / '+id)
    for(let salt=1;salt<64;salt++){
      const pick=displayFor({id:'front',business,salt},'civic')
      if(pick?.item==='ticket')assert.equal(expected,'ticket')
    }
  }
  for(const [change,expected] of [
    [{post:true},'parcelSlip'],[{fitting:'till'},'tillRoll'],[{fitting:'counter',place:'electronics'},'tillRoll'],
    [{fitting:'desk',venue:'ferry'},'ferryStub'],[{fitting:'counter',venue:'cinema'},'boxStub'],
    [{fitting:'trunk'},'baggageTag'],[{stall:'books',storage:true},'libraryCard']
  ]){
    const choices=surfaceGoods({...shelf('store'),...change})
    assert.ok(choices.includes(expected)&&!choices.includes('ticket'),expected)
  }
  for(const [operator,item] of [[1,'boardingPass'],[5,'waybill']]){
    const line=surfaceGoods(manifest({id:'company',model:2,operator}))
    assert.ok(line.includes(item)&&!line.includes('ticket'))
  }
  for(const place of ['office','bank','medical','civic','car_repair','post_office']){
    assert.ok(!surfaceGoods({...shelf(place),fitting:'counter',place}).includes('ticket'))
  }
})

test('a printed note survives sale, reload and a second visit without spending or renewing the parcel',()=>{
  for(const id of paperIds){
    const t=flat(),f={id:'front/'+id,p:[0,-1],kind:'display',fitting:'table',pickup:id,y:.9,room:'front'}
    const next={...shelf('post_office'),room:'next',p:[34,-2],y:1,name:'The post office'}
    t.containers.push(f,next)
    const g=world({testKit:false},t)
    g.bag={}
    assert.equal(g.peekLoot(f)[id],1)
    assert.equal(g.finds.length,0)
    g.openLoot(f)
    assert.equal(g.bag[id],1)
    assert.equal(g.finds.length,1)
    assert.equal(g.finds[0].item,id)
    assert.deepEqual(journalPoint(g,'n0'),next.p)
    assert.ok(!Object.hasOwn(g.cache,next.id))
    assert.ok(g.give(id,-1))
    transcribe(g,f,id)
    assert.equal(g.finds.length,1)
    const h=world({saved:structuredClone(g.snapshot())},t)
    assert.deepEqual(h.finds,g.finds)
    const expected=h.peekLoot(next)
    for(const [k,n] of Object.entries(h.finds[0].target.goods))assert.ok(expected[k]>=n)
    h.reveal(next)
    assert.deepEqual(h.cache[next.id],expected)
    assert.ok(h.finds[0].found)
    h.cache[next.id]={}
    h.reveal(next)
    assert.deepEqual(h.cache[next.id],{})
  }
})

test('draft review rejects broken, duplicated, unregistered and restricted paper rewards',()=>{
  for(const [edit,match] of [
    [p=>delete p.gigPass,/missing field/],
    [p=>p.gigPass[1][0]=p.waybill[0][0],/duplicate/],
    [p=>p.boxStub[0][1]='',/expected text/],
    [p=>p.menuCard[0][2]='noSuchItem',/unknown reference/],
    [p=>p.menuCard[0][2]='comet',/restricted item/],
    [p=>p.playbill[0][2]=p.playbill[0][3],/different items/]
  ]){
    const data=contentCatalogue()
    edit(data.supply.paperStories)
    assert.throws(()=>checkContent(data),match)
  }
})
