import test from 'node:test'
import assert from 'node:assert/strict'
import {MessageChannel,Worker} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {gameFormat} from '../src/saves.js'
import {enter,approach} from './market-visit.mjs'
import {displayedOrder} from './counter-button.mjs'
import {marketDay,costOf} from '../src/trade.js'
import {editList} from '../src/shopping.js'
import {counterOrder} from '../src/stock/checkout.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {overlapPostLedger} from '../src/world-depth/cash/owner/overlap.js'
import {menuAction} from '../src/server-actions.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'

const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const same=assert.deepEqual
const roles=['host','guest']

function visitors(seed){
  const world=new World(seed,{cacheScale:.10})
  const settings={seed,mode:'survival',nonce:0}
  const room=new SharedState(settings)
  const buttons={}
  let order
  for(const role of roles){
    const shop=enter(world,pair),{g,counter}=shop
    approach(shop)
    const {shelf,float}=marketDay(g,counter)
    const item=Object.keys(shelf).filter(k=>costOf(k)*shelf[k]===12).sort()[0]
    const quantity=shelf[item]
    assert.ok(editList(g,'item~'+item+'~0~'+quantity))
    assert.ok(editList(g,'item~coins~0~28'))
    const offer=counterOrder(g,counter)
    assert.equal(offer.total,12)
    const row={data:menuAction('buyList',offer.key,counter),item,quantity,float,seller:shop.seller}
    if(order)same(row,order)
    else order=row
    g.seatId=role
    room.bind(role,g)
    buttons[role]=displayedOrder(g)
  }
  room.sync()
  assert.notEqual(buttons.host.offer,buttons.guest.offer)
  return {settings,order,buttons,...room.checkpointGroup()}
}

// Resolve two independent proposals against the actual generated price
// board. This comparison never supplies balances to the room worker.
function settle({seed},{seller,data,item,quantity,float},first,other){
  const purse=owner=>({id:owner,owner,posted:40,available:40,stock:[],capacity:quantity})
  const initial={planKey:seller.planKey,revision:0,receipts:[],pending:[],accounts:[
    purse(first),purse(other),{id:'shop',owner:seller.entity,posted:float,available:float,
      stock:[{item,quantity}],capacity:quantity}
  ]}
  const proposal=role=>({
    state:structuredClone(initial),
    input:{request:role+'/'+data.k,wallet:role,source:role,sink:seller.entity,item,quantity,amount:12,state:'reserve'},
    context:{seed,pair,identity:seller,payer:role,target:seller.entity,authority:'host',expectedRevision:0,
      reason:'purchase',price:12,access:true}
  })
  const a=proposal(first),b=proposal(other)
  for(const {state,input,context} of [a,b]){
    const inspected=overlapPostLedger(state,input,{...context,phase:'inspect'})
    assert.ok(inspected.ok,inspected.reason)
    assert.equal(inspected.next,state)
    same(inspected.events,[])
  }
  const hold=overlapPostLedger(initial,a.input,a.context)
  assert.ok(hold.ok,hold.reason)
  const payer=hold.next.accounts.find(row=>row.owner===first)
  same([payer.posted,payer.available],[40,28])
  const lock={...a.input,state:'commit'},context={...a.context,expectedRevision:hold.next.revision}
  const sale=overlapPostLedger(structuredClone(hold.next),lock,context)
  assert.ok(sale.ok,sale.reason)
  const restored=JSON.parse(JSON.stringify(sale.next))
  const stale=overlapPostLedger(restored,b.input,b.context)
  const refused=overlapPostLedger(restored,b.input,{...b.context,proposal:b,expectedRevision:restored.revision})
  same([stale.reason,refused.reason],['revision_conflict','insufficient_stock'])
  const replay=overlapPostLedger(restored,lock,context)
  same(replay.receipt,sale.receipt)
  for(const result of [stale,refused,replay]){
    assert.equal(result.next,restored)
    same(result.events,[])
  }
  same(restored,sale.next)
  return Object.fromEntries(restored.accounts.map(row=>[row.id,row]))
}

// Pause only the private checkpoint reply. Both clients still use the
// real terrain, simulation, pricing, frame encoder and checkpoint codec.
async function purchase({settings,order,buttons,personal,shared},first,accept){
  const {port1:writer,port2:saves}=new MessageChannel()
  const worker=new Worker(new URL('../tools/simulation.mjs',import.meta.url),{
    workerData:{settings,shared,saves},transferList:[saves],env:{NODE_ENV:'production'},stderr:!accept})
  if(!accept)worker.stderr.resume()
  const {data,item,quantity,float}=order
  const other=first==='host'?'guest':'host'
  const view=Object.fromEntries(roles.map(role=>[role,{decisions:[]}]))
  const post=(role,op,row={})=>worker.postMessage({role,op,epoch:1,...row})
  const ack=({token},ok)=>worker.postMessage({op:'committed',token,ok})
  let failed=false,fault,prior,held,released=false,early=false
  worker.on('error',error=>{fault=error})
  worker.on('message',m=>{
    if(m.op==='failure')failed=true
    if(m.op==='invalid')fault=Error('Checkpoint invalid')
    const c=view[m.role]
    if(!c)return
    if(m.op==='emit'){
      if(m.message.type==='error')fault=Error(m.message.message)
      if(m.message.type==='ready')c.ready=true
    }else if(m.op==='frame'){
      const frame=JSON.parse(m.raw)
      Object.assign(c,frame.data)
      c.decisions.push(...(frame.decisions||[]))
      if(!released&&(frame.actionAck||c.decisions.length||c.pack?.bag[item]||c.trades?.[data.source]))early=true
    }
  })
  writer.on('message',capture=>{
    try{
      prepareCheckpoint(settings,capture.personal,capture.shared)
      if(capture.shared.trades[data.source])held=capture
      else if(capture.requests.length)prior=capture
      else ack(capture,true)
    }catch(e){fault=e}
  })
  async function until(done){
    const end=Date.now()+45000
    while(!done()){
      if(fault)throw fault
      if(failed||Date.now()>end)throw Error('Counter did not reach '+String(done))
      await delay(10)
    }
  }
  try{
    for(const role of roles){
      post(role,'load',{personal:personal[role],shared,profile:{name:role,outfit:personal[role].outfit}})
      await until(()=>view[role].ready)
      post(role,'active')
      await until(()=>view[role].pack)
      assert.equal(view[role].pack.bag.coins,40)
    }
    post(first,'save',{seq:1})
    await until(()=>prior)
    post(first,'action',{seq:1,data:buttons[first]})
    post(other,'action',{seq:1,data:buttons[other]})
    ack(prior,true)
    await until(()=>held||early)
    assert.equal(early,false,'no receipt or stock change before a durable write')
    const ledger=settle(settings,order,first,other)
    const ticket=held.shared.trades[data.source]
    same([ticket.float,ticket.shelf[item]],[ledger.shop.posted,ledger.shop.stock[0]?.quantity||0])
    same([ticket.float,ticket.shelf[item]],[float+12,0])
    for(const role of roles){
      const {bag}=restoreState(settings,held.personal[role],held.shared)
      same([bag.coins,bag[item]||0],role===first?[28,quantity]:[40,0])
      same([bag.coins,bag[item]||0],[ledger[role].posted,ledger[role].stock[0]?.quantity||0])
    }
    ack(prior,true)
    await delay(200)
    assert.equal(early,false,'a delayed acknowledgement cannot release a newer order')
    released=accept
    ack(held,accept)
    if(!accept){
      await until(()=>failed)
      assert.equal(early,false)
      return
    }
    await until(()=>roles.every(role=>view[role].decisions.length&&view[role].trades?.[data.source]))
    same(view[first].decisions,[[1,true]])
    same(view[other].decisions,[[1,false]])
    for(const role of roles){
      same(view[role].trades[data.source],ticket)
      same(view[role].pack.bag,held.personal[role].bag)
    }
  }finally{
    writer.close()
    await worker.terminate()
  }
}

test('a purchase and its shop balance become visible together after the correct write succeeds',async()=>{
  for(const [seed,role] of [['0','host'],['00','guest']])await purchase(visitors(seed),role,true)
})
test('a rejected shop write cannot publish either a charge or a receipt',async()=>{
  await purchase(visitors('00'),'host',false)
})
