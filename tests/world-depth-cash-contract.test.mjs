import test from 'node:test'
import assert from 'node:assert/strict'
import {marketDay} from '../src/trade.js'
import {targetCount,validList} from '../src/shopping.js'
import {postLedger} from '../src/world-depth/cash/contract.js'
import fixture from '../src/world-depth/cash/examples.json' with {type:'json'}

const copy=value=>JSON.parse(JSON.stringify(value))
const units=value=>Array.from({length:value.length},(_,index)=>value.charCodeAt(index))
const keyFor=seed=>JSON.stringify([fixture.context.pair.generator,seed,'world',1])

function call(state,input,context) {
  const before=copy({state,input,context})
  const result=postLedger(state,input,context)
  assert.deepEqual({state,input,context},before)
  assert.deepEqual(copy(result),result)
  return result
}

function refuse(state,input,context,reason,field) {
  const result=call(state,input,context)
  assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field}})
  assert.equal(result.next,state)
  return result
}

function retry(state,input,context,receipt) {
  const reopened=copy(state)
  const result=call(reopened,copy(input),copy(context))
  assert.deepEqual(result,{ok:true,next:state,events:[],reason:null,receipt})
  assert.equal(result.next,reopened)
  return result
}

function reconcile(state,posted,available,stock) {
  const [payer,till]=state.accounts
  assert.deepEqual([payer.posted,payer.available],[posted,available])
  assert.deepEqual([till.posted,till.available],[40-posted,40-posted])
  assert.deepEqual(payer.stock,stock?[{item:'parcel',quantity:1}]:[])
  assert.deepEqual(till.stock,stock?[]:[{item:'parcel',quantity:1}])
  assert.deepEqual(state.title,fixture.state.title)
  for (const account of state.accounts) {
    assert.ok(Number.isInteger(account.posted)&&account.posted>=0)
    assert.ok(Number.isInteger(account.available)&&account.available>=0)
    assert.ok(account.stock.every(row=>Number.isInteger(row.quantity)&&row.quantity>0))
  }
  for (const receipt of state.receipts) {
    assert.equal(receipt.lines.reduce((sum,line)=>sum+line.amount,0),0)
  }
}

function world(codeUnits) {
  const seed=String.fromCharCode(...codeUnits)
  const planKey=keyFor(seed)
  const state={...copy(fixture.state),planKey}
  const context={...copy(fixture.context),seed,identity:{...fixture.context.identity,planKey}}
  return copy({state,input:fixture.input,context})
}

test('saved counter and shopping reads retain their existing result before CASH staging',()=>{
  const {game,counter,expected,targetCount:count,validList:valid}=copy(fixture.compatibility)
  const before=copy(game)
  const current=marketDay(game,counter)
  assert.equal(current,game.trades[counter.id])
  assert.deepEqual(current,expected)
  assert.equal(targetCount(game,'item',fixture.input.item),count)
  assert.equal(validList(game.shopping),valid)
  assert.deepEqual(game,before)
  assert.equal(current.float,fixture.state.accounts[1].posted)
  assert.equal(current.shelf[fixture.input.item],fixture.state.accounts[1].stock[0].quantity)
})

test('frozen producer and consumer cases agree across resolution loss and lost acknowledgement',()=>{
  const {state,input,context,expected,invalidInput,invalid,commit,race}=copy(fixture)
  assert.deepEqual(copy(fixture),fixture)
  assert.deepEqual(units(context.seed),fixture.seedUnits)
  assert.equal(state.planKey,keyFor(context.seed))
  assert.equal(context.identity.planKey,state.planKey)
  assert.equal(context.pair.atlas,context.pair.pin)
  assert.deepEqual(invalidInput,{...input,quantity:-1})
  assert.deepEqual(commit.invalidInput,{...commit.input,amount:13})
  assert.deepEqual(commit.input,{...input,state:'commit'})
  assert.deepEqual(commit.context,{...context,expectedRevision:1})
  reconcile(state,40,40,0)
  const negative=refuse(state,invalidInput,context,invalid.reason,invalid.receipt.field)
  assert.deepEqual(negative,invalid)
  assert.deepEqual(call(copy(state),copy(invalidInput),copy(context)),negative)
  const inspected=call(state,input,{...context,phase:'inspect'})
  assert.deepEqual(inspected,{ok:true,next:state,events:[],reason:null,receipt:expected.receipt})
  const held=call(state,input,context)
  assert.deepEqual(held,expected)
  reconcile(held.next,40,28,0)
  assert.equal(held.next.pending.length,1)
  assert.equal(held.next.receipts.length,0)
  retry(held.next,input,context,expected.receipt)
  refuse(held.next,race.input,commit.context,race.reason,race.field)
  const reordered={...copy(held.next),accounts:copy(held.next.accounts).reverse()}
  refuse(reordered,race.input,commit.context,race.reason,race.field)
  const saved=JSON.stringify({state:held.next,input:commit.input,context:commit.context})
  const first=call(held.next,commit.input,commit.context)
  assert.deepEqual(first,commit.expected)
  const reopened=JSON.parse(saved)
  const restored=call(reopened.state,reopened.input,reopened.context)
  assert.deepEqual(restored,first)
  reconcile(restored.next,28,28,1)
  assert.equal(restored.next.pending.length,0)
  const rejoined=retry(restored.next,commit.input,commit.context,first.receipt)
  assert.equal(rejoined.next.receipts.length,commit.retryReceiptCount)
  assert.deepEqual(rejoined.next.receipts,[first.receipt])
  retry(rejoined.next,input,context,held.receipt)
  const conflict=refuse(rejoined.next,commit.invalidInput,commit.context,commit.invalid.reason,commit.invalid.receipt.field)
  assert.deepEqual(conflict,commit.invalid)
  assert.deepEqual(call(copy(conflict.next),commit.invalidInput,commit.context),conflict)
  reconcile(conflict.next,28,28,1)
})

test('access and price failures preserve the hold and cancellation releases it once',()=>{
  const {expected,commit,context,race}=copy(fixture)
  const held=expected.next
  refuse(held,commit.input,{...commit.context,access:false},'access_denied','context.access')
  refuse(held,commit.input,{...commit.context,price:13},'price_conflict','input.amount')
  refuse(held,commit.invalidInput,commit.context,'request_conflict','input.amount')
  reconcile(held,40,28,0)
  const cancel={...commit.input,state:'cancel'}
  const expired={...commit.context,access:false,price:13}
  const result=call(held,cancel,expired)
  assert.equal(result.ok,true)
  assert.deepEqual(result.events,[{type:'ledger.cancel',request:cancel.request,revision:2}])
  assert.deepEqual(result.receipt.lines,[])
  assert.deepEqual(result.next.receipts,[result.receipt])
  assert.deepEqual(result.next.pending,[])
  reconcile(result.next,40,40,0)
  retry(result.next,cancel,expired,result.receipt)
  refuse(result.next,commit.input,commit.context,'request_closed','input.state')
  const next=call(copy(result.next),race.input,{...context,expectedRevision:2})
  assert.equal(next.ok,true)
  reconcile(next.next,40,28,0)
  assert.deepEqual(next.next.receipts,result.next.receipts)
})

test('compensation preserves the original receipt and a subsequent reward moves only stock',()=>{
  const {commit,reverse,context,reward}=copy(fixture)
  const saved=copy(commit.expected.next)
  const reverseContext={...context,expectedRevision:reverse.expectedRevision}
  const before=JSON.stringify(saved)
  const reversed=call(saved,reverse.input,reverseContext)
  assert.equal(reversed.ok,true)
  assert.deepEqual(reversed.receipt,reverse.receipt)
  assert.deepEqual(reversed.events,reverse.events)
  assert.deepEqual(reversed.next.receipts,[commit.expected.receipt,reverse.receipt])
  assert.deepEqual(call(JSON.parse(before),reverse.input,reverseContext),reversed)
  reconcile(reversed.next,40,40,0)
  retry(reversed.next,reverse.input,reverseContext,reverse.receipt)
  retry(reversed.next,commit.input,commit.context,commit.expected.receipt)
  const giftContext={...context,price:0,reason:reward.reason,expectedRevision:3}
  const gift=call(copy(reversed.next),reward.input,giftContext)
  assert.equal(gift.ok,true)
  reconcile(gift.next,40,40,0)
  const claim={...reward.input,state:'commit'}
  const claimContext={...giftContext,expectedRevision:4}
  const paid=call(copy(gift.next),claim,claimContext)
  assert.equal(paid.ok,true)
  assert.deepEqual(paid.receipt.lines,[])
  assert.deepEqual(paid.next.accounts,reward.accounts)
  assert.deepEqual(paid.next.receipts.slice(0,2),reversed.next.receipts)
  reconcile(paid.next,40,40,1)
  retry(paid.next,claim,claimContext,paid.receipt)
  retry(paid.next,commit.input,commit.context,commit.expected.receipt)
})

test('restocked host snapshot retains history and refuses storage overflow atomically',()=>{
  const {commit,race,context,reverse}=copy(fixture)
  const restocked=copy(commit.expected.next)
  restocked.revision=3
  restocked.accounts[1].stock=[{item:'parcel',quantity:1}]
  const current={...context,expectedRevision:3}
  retry(restocked,commit.input,commit.context,commit.expected.receipt)
  refuse(restocked,race.input,current,'storage_full','input.quantity')
  refuse(restocked,reverse.input,current,'storage_full','input.quantity')
  const expanded=copy(restocked)
  expanded.revision=4
  expanded.accounts[0].capacity=2
  const held=call(expanded,race.input,{...context,expectedRevision:4})
  assert.equal(held.ok,true)
  const next=call(copy(held.next),{...race.input,state:'commit'},{...context,expectedRevision:5})
  assert.equal(next.ok,true)
  assert.deepEqual(next.next.accounts[0].stock,[{item:'parcel',quantity:2}])
  assert.deepEqual(next.next.accounts[1].stock,[])
  assert.deepEqual(next.next.accounts.map(account=>account.posted),[16,24])
  assert.deepEqual(next.next.receipts,[commit.expected.receipt,next.receipt])
  retry(next.next,commit.input,commit.context,commit.expected.receipt)
})

test('payment without an item preserves absent fields and rejects invalid integer quotes',()=>{
  const {state,context,payment,input}=copy(fixture)
  const feeContext={...context,reason:payment.reason}
  const held=call(state,payment.input,feeContext)
  assert.equal(held.ok,true)
  assert.equal(Object.hasOwn(held.next.pending[0],'item'),false)
  assert.equal(held.next.pending[0].quantity,0)
  const command={...payment.input,state:'commit'}
  const locked={...feeContext,expectedRevision:1}
  const paid=call(copy(held.next),command,locked)
  assert.equal(paid.ok,true)
  assert.equal(Object.hasOwn(copy(paid.receipt),'item'),false)
  assert.deepEqual(paid.next.accounts.map(account=>account.stock),state.accounts.map(account=>account.stock))
  reconcile(paid.next,28,28,0)
  retry(paid.next,command,locked,paid.receipt)
  for (const amount of [-1,1.5,2147483648]) {
    refuse(state,{...input,amount},context,'invalid_amount','input.amount')
  }
  for (const quantity of [0,1.5,4294967296]) {
    refuse(state,{...input,quantity},context,'invalid_quantity','input.quantity')
  }
  refuse(state,{...payment.input,amount:0},feeContext,'invalid_amount','input.amount')
  refuse(state,{...input,amount:41},{...context,price:41},'insufficient_funds','input.amount')
  const full=copy(state)
  full.accounts[1].posted=2147483647
  full.accounts[1].available=2147483647
  refuse(full,input,context,'balance_overflow','input.amount')
  refuse({...state,revision:4294967294},input,{...context,expectedRevision:4294967294},'revision_overflow','state.revision')
})

test('world identity survives both evaluation orders and exact UTF-16 JSON boundaries',()=>{
  const cases=[fixture.seedUnits,fixture.otherSeedUnits,...fixture.unitCases]
  function run(codeUnits) {
    const {state,input,context}=world(codeUnits)
    assert.deepEqual(units(context.seed),codeUnits)
    assert.deepEqual(units(JSON.parse(state.planKey)[1]),codeUnits)
    const held=call(state,input,context)
    assert.equal(held.ok,true)
    const saved=JSON.stringify(held.next)
    const command={...input,state:'commit'}
    const locked={...context,expectedRevision:1}
    const settled=call(held.next,command,locked)
    assert.equal(settled.ok,true)
    assert.deepEqual(call(JSON.parse(saved),command,locked),settled)
    assert.deepEqual(units(JSON.parse(settled.next.planKey)[1]),codeUnits)
    reconcile(settled.next,28,28,1)
    retry(settled.next,command,locked,settled.receipt)
    return settled
  }
  const forward=cases.map(run)
  const backward=cases.slice().reverse().map(run).reverse()
  assert.deepEqual(backward,forward)
  const keys=forward.map(result=>result.next.planKey)
  assert.ok(keys.every((key,index)=>keys.indexOf(key)===index))
  const a=world(fixture.seedUnits)
  const b=world(fixture.otherSeedUnits)
  refuse(a.state,a.input,b.context,'version_conflict','state.planKey')
  refuse(b.state,b.input,{...b.context,identity:a.context.identity},'version_conflict','context.identity.planKey')
  for (const codeUnits of [[],[32,65],[65,32],[65,13,66],[65,10,66]]) {
    const invalid=world(codeUnits)
    refuse(invalid.state,invalid.input,invalid.context,'invalid_seed','context.seed')
  }
})
