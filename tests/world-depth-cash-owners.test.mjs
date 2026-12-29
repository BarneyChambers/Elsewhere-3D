import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/cash/examples.json' with {type:'json'}
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {evaluatePostLedger} from '../src/world-depth/cash/owner/evaluate.js'
import {refusePostLedger} from '../src/world-depth/cash/owner/refuse.js'
import {commitPostLedger} from '../src/world-depth/cash/owner/commit.js'
import {validateSurvivor,validateLocalCheckpoint,validateSurvivors} from '../src/survivor-save.js'
import {marketDay,localCounter,countersNearby,tradable} from '../src/trade.js'
import {listLimit,targetLimit,targetCount,validList} from '../src/shopping.js'

const copy=value=>JSON.parse(JSON.stringify(value))

function observe() {
  const {game,counter}=copy(fixture.compatibility)
  const rows=[{counter:true,id:'far',p:[4,0]},{id:'ordinary',p:[0,0]},{id:'near',p:[1,0],counter:true}]
  const original=copy({game,rows,counter})
  const errors={},queries=[]
  for(const [name,check] of Object.entries({validateSurvivor,validateLocalCheckpoint,validateSurvivors})) {
    const save={'':1},input=check===validateSurvivors?[save]:save,before=copy(input)
    assert.throws(()=>check(input),error=>{
      errors[name]=error.message
      return error.message==='Unsupported survivor format. Use the version of Elsewhere 3D that created this save.'
    })
    assert.deepEqual(input,before)
  }
  const space={nearby(point,kind,radius){
    queries.push({point,kind,radius})
    return rows.slice()
  }}
  const trade={marketDay:marketDay(game,counter),tradable:tradable(''),
    localCounter:localCounter({room:{level:1}}),
    countersNearby:countersNearby({...game,p:[0,0],space}).map(row=>row.id),queries}
  const shopping={listLimit,itemLimit:targetLimit('item'),recipeLimit:targetLimit('recipe'),
    targetCount:targetCount(game,'item','parcel'),validList:validList(game.shopping),
    invalidList:validList([{kind:'item',id:'parcel',n:0}])}
  assert.equal(trade.marketDay,game.trades.counter)
  assert.deepEqual(trade,{marketDay:fixture.compatibility.expected,tradable:false,localCounter:null,
    countersNearby:['near','far'],queries:[{point:[0,0],kind:'containers',radius:580}]})
  assert.deepEqual(shopping,{listLimit:12,itemLimit:99,recipeLimit:12,targetCount:0,validList:true,invalidList:false})
  assert.deepEqual({game,rows,counter},original)
  return {trade,shopping,errors}
}

for(const seed of ['0','00'])test('native save, trade and shopping survive refusal and interrupted settlement on '+seed,t=>{
  const {input,context,state,invalidInput,commit}=copy(fixture)
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  state.planKey=planKey
  const authority={...context,seed,authority:'host',identity:{...context.identity,planKey},
    pair:{...context.pair,generator:GENERATOR_ID}}
  const original=copy({state,input,invalidInput,authority})
  const native=observe()
  const bad=refusePostLedger(state,invalidInput,authority)
  assert.equal(bad.reason,'invalid_quantity')
  assert.equal(bad.recovery,'correct_input')
  assert.equal(bad.next,state)
  assert.deepEqual(bad.events,[])
  const held=evaluatePostLedger(state,input,authority)
  assert.equal(held.ok,true)
  assert.deepEqual(held.next.accounts,fixture.expected.next.accounts)
  const before=JSON.stringify(held.next)
  const quote={...authority,mode:'exploration',expectedRevision:held.next.revision}
  const proposed=commitPostLedger(held.next,commit.input,quote)
  assert.equal(proposed.ok,true)
  assert.equal(JSON.stringify(held.next),before)
  assert.deepEqual(observe(),native)
  const recovered=commitPostLedger(JSON.parse(before),commit.input,quote)
  assert.deepEqual(recovered,proposed)
  assert.deepEqual(recovered.next.accounts,commit.expected.next.accounts)
  assert.deepEqual(recovered.receipt,commit.expected.receipt)
  const loaded=copy(recovered.next)
  const retry=commitPostLedger(loaded,commit.input,quote)
  assert.equal(retry.next,loaded)
  assert.deepEqual(retry.receipt,recovered.receipt)
  assert.deepEqual(retry.events,[])
  assert.equal(loaded.receipts.length,1)
  assert.deepEqual(loaded.title,state.title)
  assert.deepEqual({state,input,invalidInput,authority},original)
  assert.deepEqual(observe(),native)
  t.diagnostic('CASH_OWNERS '+JSON.stringify({seed,native,refusal:bad.reason,reserved:held.next.accounts[0],
    balance:loaded.accounts[0],receipt:retry.receipt,retryEvents:retry.events}))
})
