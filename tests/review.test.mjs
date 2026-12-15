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
