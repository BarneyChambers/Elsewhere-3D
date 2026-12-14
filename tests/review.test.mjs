import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {catalogue,category,csv,priorities,phases,statuses,scopes} from '../tools/production/catalogue.mjs'

const items=JSON.parse(readFileSync('docs/Production-backlog.json','utf8'))
const changes=JSON.parse(readFileSync('tools/production/changes.json','utf8'))
const {select,reverse,index,categories}=catalogue(items)
test('the production worklist reproduces the assessment and its dependency graph',()=>{
  assert.equal(index.size,221)
  assert.equal(categories.size,29)
  assert.equal([...reverse.values()].flat().length,378)
  for(const [key,values,counts] of [
    ['priority',priorities,[47,147,15,12]],['scope',scopes,[198,11,12]],
    ['status',statuses,[116,34,39,32]],['phase',phases,[16,46,107,43,5,4]]
  ])assert.deepEqual(values.map(v=>select({[key]:v}).length),counts)
  for(const [id,change] of Object.entries(changes)){
    assert(index.has(id),id)
    assert(/^[0-9a-f]{7,40}$/.test(change[0]))
    assert(change[1].length>20)
  }
  assert.throws(()=>catalogue([{id:'PRD-01',dependencies:['PRD-01']}]),/Circular/)
})
test('search, categories, review marks, and follow-ups filter the original evidence independently',()=>{
  assert.deepEqual(select({search:'8 MiB'}).map(i=>i.id),['SAV-07'])
  assert.deepEqual(select({area:'SAV',search:'SAV 01',priority:'P0',updates:new Set(Object.keys(changes))}).map(i=>i.id),['SAV-01'])
  assert(select({area:'WLD'}).every(i=>category(i)==='WLD'))
  const checked=new Set(['PRD-01'])
  assert.equal(select({review:'Reviewed'},checked).length,1)
  assert.equal(select({review:'Unread'},checked).length,220)
  const data=csv([index.get('PRD-01'),index.get('SAV-01')],checked,changes)
  assert.match(data,/"Yes"\r\n"SAV-01"/)
  assert(data.includes(changes['SAV-01'][1]))
  assert(data.endsWith('"No"'))
})
