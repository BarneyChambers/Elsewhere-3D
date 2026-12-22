import test from 'node:test'
import assert from 'node:assert/strict'
import {venues} from '../src/venues/sites.js'
import {buildingVisits} from '../src/venues/visits.js'
import {collections,souvenirs,souvenirAt,souvenirIds} from '../src/souvenirs.js'
import {items,preparations} from '../src/items.js'
import {bidFor,tradable} from '../src/trade.js'
import {matchingGoods} from '../src/stock/guide.js'
import {surfaceGoods,supplyLeads} from '../src/stock/sources.js'
import {stockFor,addStock} from '../src/local-stock.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {checkSource} from '../tools/stock-audit.mjs'
import {world} from './fixture.mjs'

const shelf=venue=>({room:'visit',id:'visit/shelf',fitting:'shelf',kind:'library',place:'civic',venue})
const shelter={id:'tunnel/reserve/relic',kind:'crate',metro:true,stock:'relic',depth:32,reserve:'bunker'}
const source=key=>key==='bunker'?shelter:shelf(key)

test('each venue has one named keepsake with a distinct origin, illustration key and story',()=>{
  assert.equal(collections.length,10)
  assert.equal(souvenirIds.size,100)
  assert.equal(new Set(collections.map(c=>c.title)).size,collections.length)
  for(const c of collections)assert.equal(c.pieces.length,10,c.title)
  const rows=Object.values(souvenirs)
  for(const key of ['id','venue','name','note'])assert.equal(new Set(rows.map(r=>r[key])).size,venues.length,key)
  const finds=matchingGoods({group:'Keepsakes'})
  assert.deepEqual(new Set(finds.map(r=>r.id)),souvenirIds)
  assert.deepEqual(new Set(Object.keys(souvenirs)),new Set(venues.map(v=>v.id)))
  for(const {id:venue,title} of venues){
    const {id,name,note}=souvenirs[venue],it=items[id]
    assert.equal(it.souvenir,venue)
    assert.ok(buildingVisits.has('building-'+venue))
    assert.equal(it.name,name)
    assert.equal(it.note,note)
    assert.ok(tradable(id)&&bidFor({},id)>=2&&it.weight>0&&it.weight<=.5,name)
    assert.ok(!preparations.some(r=>r.id===id))
    const matches=matchingGoods({query:title,group:'Keepsakes'})
    assert.ok(matches.some(r=>r.id===id),title)
    assert.equal(finds.find(r=>r.id===id).sources.size,1,title)
  }
})

test('each venue keeps its ordinary draw stream and adds a single object only on the main shelf',()=>{
  for(const {id,venue} of Object.values(souvenirs)){
    const f=source(venue)
    assert.equal(souvenirAt(f),id)
    if(f.metro)assert.equal(surfaceGoods(f),undefined)
    else assert.deepEqual(surfaceGoods(f).filter(k=>souvenirIds.has(k)),[id])
    for(let i=0;i<32;i++){
      const bag=stockFor(f,i,i%11)
      checkSource(f,bag,i)
      assert.deepEqual(bag,{...addStock(f,null,i,i%11),[id]:1})
    }
    if(!f.metro){
      for(const change of [{fitting:'rack'},{id:'visit/other'},{post:true},{storage:true},{pickup:'book'},
        {stall:'fruit'},{type:'stash'},{kind:'infected'},{venue:'bunker'},{venue:'constructor'}])
        assert.equal(souvenirAt({...f,...change}),null)
    }
  }
  assert.deepEqual(addStock({id:'kitchen',kind:'library'},{bookOwl:5,book:1},7),{book:1})
})

test('only the expedition case in a real bunker holds a shelter radio, with no public map pin',()=>{
  for(const depth of [16,24,32,40])assert.equal(stockFor({...shelter,depth},32).shelterRadio,1)
  for(const change of [{reserve:'depot'},{stock:'supply'},{stock:'aid'},{stock:'arsenal'},{depth:8},{metro:false}])
    assert.equal(stockFor({...shelter,...change},32).shelterRadio,undefined)
  const f={...shelf('gymnasium'),p:[10,0]}
  const g={p:[0,0],cache:{},space:{nearby:()=>[f,{...shelter,p:[2,0]}],room:()=>null}}
  assert.equal(supplyLeads(g).has('shelterRadio'),false)
  assert.equal(supplyLeads(g).get('pennant').key,f.id)
  g.cache[f.id]={book:1}
  assert.equal(supplyLeads(g).has('pennant'),false)
})

test('saving and loading never backfills an old shelf, an emptied shelf or a deposited object',()=>{
  const f=shelf('reading'),g=world({testKit:false})
  assert.equal(g.peekLoot(f).bookOwl,1)
  for(const bag of [{book:2},{},{skateWheel:1}]){
    g.cache[f.id]=bag
    const h=world({saved:structuredClone(g.snapshot())})
    assert.deepEqual(h.peekLoot(f),bag)
  }
})

test('draft validation and the district checker reject misplaced or missing souvenirs',()=>{
  for(const change of [d=>delete d.items.bookOwl.souvenir,d=>d.items.bookOwl.souvenir='dental',
    d=>d.items.bookOwl.souvenir='constructor',d=>d.items.book.souvenir='reading',d=>d.supply.pools.bag.push('bookOwl')]){
    const d=contentCatalogue()
    change(d)
    assert.throws(()=>checkContent(d),/souvenir|restricted item/)
  }
  const f=shelf('reading')
  assert.throws(()=>checkSource(f,{book:1}),/missing keepsake/)
  assert.throws(()=>checkSource(f,{bookOwl:1,stageMask:1}),/misplaced keepsake/)
})
