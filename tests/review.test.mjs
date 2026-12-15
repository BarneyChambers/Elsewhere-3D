import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue,category,csv,priorities,phases,statuses,scopes} from '../tools/production/catalogue.mjs'

const items=JSON.parse(readFileSync('docs/Production-backlog.json','utf8'))
const changes=JSON.parse(readFileSync('tools/production/changes.json','utf8'))
const {select,reverse,index,categories}=catalogue(items)
test('the production worklist reproduces the assessment and its dependency graph',()=>{
  assert.equal(index.size,226)
  assert.equal(categories.size,29)
  assert.equal([...reverse.values()].flat().length,387)
  for(const [key,values,counts] of [
    ['priority',priorities,[47,152,15,12]],['scope',scopes,[203,11,12]],
    ['status',statuses,[120,35,39,32]],['phase',phases,[16,46,112,43,5,4]]
  ])assert.deepEqual(values.map(v=>select({[key]:v}).length),counts)
  for(const [id,change] of Object.entries(changes)){
    assert(index.has(id),id)
    assert(/^[0-9a-f]{7,40}$/.test(change[0]))
    assert(change[1].length>20)
  }
  assert.throws(()=>catalogue([{id:'PRD-01',dependencies:['PRD-01']}]),/Circular/)
})
test('building interiors has a focused review list and traceable source revisions',()=>{
  const work=select({search:'building interiors'})
  assert.deepEqual(work.map(i=>i.id).sort(),['ART-09','ART-10','ART-11','WLD-05','WLD-10','WLD-11'])
  assert(work.every(i=>i.track==='Building interiors'&&i.priority==='P1'&&i.scope==='Core'))
  const exportText=csv(work,new Set(),changes)
  assert.match(exportText,/"Building interiors","aa07870"/)
  assert.match(exportText,/"Building interiors","0b28c92"/)
})

test('the interiors baseline links to real stops and its totals reconcile',async()=>{
  const {postcards}=await import('../src/postcards.js')
  const {tileAt}=await import('../src/geo.js')
  const {stops,totals,revision}=JSON.parse(readFileSync('docs/Interior-sample.json','utf8'))
  assert.equal(revision,changes['WLD-10'][0])
  assert.equal(stops.length,12)
  assert.equal(new Set(stops.map(s=>s.id)).size,12)
  assert.equal(new Set(stops.map(s=>s.seed)).size,1)
  assert.equal(new Set(stops.map(s=>s.sector)).size,stops.length)
  for(const s of stops){
    assert.equal(postcards.find(c=>c.id===s.id)?.title,s.title)
    const data=JSON.parse(readFileSync('assets/postcards/'+s.id+'.json','utf8'))
    assert.equal(data.seed,s.seed)
    assert.equal(tileAt(data.p),s.sector)
    for(const key of Object.keys(totals))assert.ok(Number.isSafeInteger(s[key])&&s[key]>=0,s.id+' '+key)
    assert.ok(s.commonStart<=s.homes&&s.homes<=s.floors)
    assert.ok(s.bath<=s.homes&&s.upperHomes<=Math.min(s.upper,s.homes))
    assert.ok(s.homesAboveStore<=s.upperHomes)
    assert.ok(s.homesAboveStore<=s.aboveStore&&s.aboveStore<=s.upper)
    assert.equal(s.upper+s.buildings,s.floors)
  }
  for(const [key,sum] of Object.entries(totals))assert.equal(stops.reduce((n,s)=>n+s[key],0),sum,key)
})

test('search, categories, review marks, and follow-ups filter the original evidence independently',()=>{
  assert.deepEqual(select({search:'8 MiB'}).map(i=>i.id),['SAV-07'])
  assert.deepEqual(select({area:'SAV',search:'SAV 01',priority:'P0',updates:new Set(Object.keys(changes))}).map(i=>i.id),['SAV-01'])
  assert(select({area:'WLD'}).every(i=>category(i)==='WLD'))
  const checked=new Set(['PRD-01'])
  assert.equal(select({review:'Reviewed'},checked).length,1)
  assert.equal(select({review:'Unread'},checked).length,225)
  const data=csv([index.get('PRD-01'),index.get('SAV-01')],checked,changes)
  assert.match(data,/"Yes"\r\n"SAV-01"/)
  assert(data.includes(changes['SAV-01'][1]))
  assert(data.endsWith('"No"'))
})
