import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import examples from '../src/world-depth/save/examples.json' with {type:'json'}
import {restoreLedger} from '../src/world-depth/save/contract.js'
import {readRestoreLedger} from '../src/world-depth/save/owner/read.js'

// Keep the original K02 exchange intact. Its moduleDigest describes the
// earlier reader. Replay those same saves through the hardened array gate.
test('A-SAVE.K01 preserves the historical fixture identity across the list guard revision',()=>{
  const source=new URL('../src/world-depth/save/contract.js',import.meta.url)
  assert.equal(examples.contract.moduleDigest,'d629fea2b6693f758da7fb5a4629f061c628c415430ed72e9cb8938f1b403511')
  const digest=createHash('sha256').update(readFileSync(source)).digest('hex')
  assert.equal(digest,'1f448fc3e3f22fef4d17a4b9a98389809ab4ba992eb8795d5e3ba491cc09b39d')
})

const copy=value=>JSON.parse(JSON.stringify(value))
const read=({state,input,context})=>readRestoreLedger(state,input,context)
const expected=({state,input,context})=>restoreLedger(state,input,context)

function interrupted(row){
  const seven=expected(row)
  const eight=restoreLedger(seven.next,row.follow,row.context)
  const state=copy(eight.next)
  state.active=seven.next.active
  return {state,input:copy(row.follow),context:copy(row.context)}
}

for(const fixture of examples.cases){
  const seed=JSON.stringify(fixture.seed)
  test('the save reader retains plain 6 to 7 and interrupted 8 on '+seed,()=>{
    const row=copy(fixture),previous=copy(row)
    const seven=read(row)
    assert.deepEqual(seven,expected(row))
    assert.deepEqual(seven.next.slots.map(s=>s.seq),[6,7])
    assert.deepEqual(seven.next.slots[1].receipts,['change-7'])
    assert.deepEqual(row,previous)
    const cut=interrupted(row),before=copy(cut)
    const retry=read({...cut,input:row.input})
    assert.equal(retry.next,cut.state)
    assert.deepEqual(retry.receipt,seven.receipt)
    const eight=read(cut)
    assert.deepEqual(eight,expected(cut))
    assert.deepEqual(eight.next.slots.map(s=>s.seq),[8,7])
    assert.deepEqual(eight.next.slots[0].receipts,['change-7','change-8'])
    assert.equal(eight.next.slots[0].shared.count,1)
    assert.equal(eight.next.slots[0].progress.visits,1)
    assert.deepEqual(eight.events,[])
    assert.deepEqual(read({...cut,state:copy(eight.next)}),eight)
    assert.deepEqual(cut,before)
    for(const bad of [row.invalid.input,row.expected.gap.input]){
      const request={...row,input:bad}
      assert.deepEqual(read(request),expected(request))
    }
  })

  test('an inherited mapper cannot rewrite the validated cargo amount on '+seed,()=>{
    const row=copy(fixture)
    let calls=0
    class RewritingList extends Array{
      map(){calls++;return [{...this[0],amount:41}]}
    }
    row.input.changes=RewritingList.of(...row.input.changes)
    const result=read(row)
    assert.equal(calls,0)
    assert.equal(result.ok,false)
    assert.equal(result.reason,'receipt_count')
    assert.equal(result.receipt.field,'input.changes')
    assert.equal(result.next,row.state)
    assert.deepEqual(result.events,[])
    assert.equal(row.state.slots[0].seq,6)
    assert.equal(row.input.changes[0].amount,1)
  })

  test('malformed list prototypes never run save hooks on '+seed,()=>{
    for(const [path,hook] of [
      ['input.receipts','slice'],['input.receipts','every'],['input.changes','entries'],
      ['state.slots','slice'],['state.migrations','toJSON'],
      ['state.slots.1.changes','entries'],['state.slots.1.changes','slice'],
      ['state.slots.1.receipts','slice'],['state.slots.0.changes','some']
    ]){
      const row=interrupted(fixture)
      const keys=path.split('.'),last=keys.pop()
      const parent=x=>keys.reduce((object,k)=>object[k],x)
      const invalid=copy(row)
      parent(invalid)[last]=null
      const baseline=expected(invalid)
      assert.equal(baseline.ok,false,path)
      let calls=0
      const proto=Object.create(Array.prototype)
      Object.defineProperty(proto,hook,{get(){calls++;throw Error('Unexpected '+hook)}})
      const list=parent(row)[last]
      for(const prototype of [proto,null]){
        Object.setPrototypeOf(list,prototype)
        const rejected=read(row)
        assert.deepEqual(expected(row),rejected,path)
        assert.equal(calls,0,path)
        assert.equal(rejected.next,row.state)
        assert.deepEqual(rejected,{...baseline,next:row.state},path)
        assert.equal(Object.getPrototypeOf(list),prototype)
        assert.equal(row.state.active,1)
      }
    }
  })
}
