import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {add,centerBox,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {walkingGrid} from '../src/floor-space.js'
import {tradable,localCounter,countersNearby,marketDay,costOf,quote} from '../src/trade.js'
import {listLimit,targetLimit,targetCount,validList} from '../src/shopping.js'
import {checkout,counterOrder} from '../src/stock/checkout.js'
import {counterPanel} from '../src/trade-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {validateSurvivor,validateLocalCheckpoint,validateSurvivors} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'
import {commitPostLedger as post} from '../src/world-depth/cash/owner/commit.js'
import {presentPostLedger as present} from '../src/world-depth/cash/client/present.js'
import {intentPostLedger as intent} from '../src/world-depth/cash/client/intent.js'

// Record the exact supplier pair, independently of the later test integration.
const pin='121afa08e22962d2a4da97adddd02a1546563253'
const pair={game:'b581d94403540b8ee3db5b4375520435eb2eeb40',atlas:pin,pin,generator:GENERATOR_ID}
const options={cacheScale:.08}
const copy=x=>JSON.parse(JSON.stringify(x))

// Use the native commerce test's generated public shop and buyer selection.
// Place the initial forty-credit fixture on the actual walkable shop floor.
// Every later location, balance and purchase must come from the save.
function visit(world,saved){
  const {home,seed,generatorId}=world
  const planKey=JSON.stringify([generatorId,seed,'world',1])
  const fs=world.query(centerBox(home.p,192),19)
  const index=new Map(fs.map(f=>[f.id,f]))
  const door=f=>index.get(f.id+'/door')
  const open=f=>f&&!['no','private'].includes(f.tags.access)
  const sites=fs.filter(f=>f.kind==='area'&&f.tags.building&&open(f)&&open(door(f))&&door(f).tags.entrance==='main')
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const shops=sites.filter(f=>f.tags.building==='retail')
  const store=shops.find(f=>door(f).p[0].every((v,i)=>Math.abs(v-home.p[i])<55))||shops[0]
  const house=sites.find(f=>['house','apartments','detached','semidetached_house'].includes(f.tags.building))
  const data=new Land(world).generate(...home.p.map(tile),0)
  const room=data.rooms.find(r=>r.id===store.id),entry=data.doors.find(d=>d.id===room.id)
  const counter=data.containers.find(f=>f.counter&&f.id===store.id+'/shelf')
  const grid=walkingGrid(room,add(room.door,entry.out,-.87))
  assert.ok(counter&&room.counter&&grid.walk(room.fittings))
  const stand=grid.approach(room.fittings.find(f=>f.counter))
  assert.ok(stand)
  function binding(role,id,site){
    const [x,z]=door(site).p[0]
    return {role,id,siteId:door(site).id,level:0,slot:0,at:[x,world.groundAt(x,z),z],source:site.id}
  }
  const bindings=[binding('buyer',JSON.stringify(['resident',house.id]),house),binding('counter',counter.id,store)]
  const plan={key:planKey,seed,version:1,bindings}
  const [buyer,seller]=bindings.map(({role,id,siteId,source,at})=>{
    const input={schema:1,planKey,role,entity:id,level:0,slot:0,source}
    const result=resolveRole({planKey},input,{plan,pair,lookup})
    assert.ok(result.ok,result.reason)
    assert.deepEqual([result.receipt.entity,result.receipt.siteId,result.receipt.at],[id,siteId,at])
    return result.receipt
  })
  const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{testKit:false,saved})
  g.integrate(data)
  g.readyAtSpawn(!!saved)
  if(!saved){
    g.bag={coins:40}
    g.equip={}
    g.reindex()
    g.p=stand.slice()
    g.y=room.y
    g.room=g.space.room(g.p,g.y)
  }
  assert.equal(g.room?.id,room.id)
  assert.ok(!g.space.solid(g.p,g.y,.32))
  assert.equal(localCounter(g)?.id,seller.entity)
  assert.ok(countersNearby(g).some(f=>f.id===counter.id))
  return {g,counter,buyer,seller,planKey,stand}
}

function snapshot(g){
  const snap=copy(g.snapshot()),before=copy(snap)
  assert.equal(validateSurvivor(snap,g.seed),snap)
  assert.deepEqual(validateLocalCheckpoint(snap,g.seed),snap)
  assert.equal(validateSurvivors([snap],g.seed),undefined)
  assert.deepEqual(snap,before)
  return snap
}

function goal(g,id,n){
  const old=targetCount(g,'item',id)
  assert.ok(action(g,menuAction('shopping',['item',id,old,n].join('~'))))
  assert.equal(targetCount(g,'item',id),n)
  assert.ok(n<=targetLimit('item')&&g.shopping.length<=listLimit&&validList(g.shopping,g.mode))
}

function wire({pair,identity},result){
  const {schema,planKey,role,entity,slot}=identity
  return copy({pair,identity:{schema,planKey,role,entity,slot},result})
}

function denied(result,state,reason,field){
  assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field}})
  assert.equal(result.next,state)
  return [reason,field]
}

function send(state,input,ctx){
  const queued=intent(state,input,ctx)
  assert.ok(queued.ok,queued.reason)
  assert.equal(queued.next,state)
  assert.deepEqual(queued.send,input)
  assert.deepEqual(queued.events,[])
  const result=post(state,queued.send,ctx)
  assert.ok(result.ok,result.reason)
  const packet=wire(ctx,result)
  const decoded=intent(state,input,ctx,{pending:queued.pending,packet})
  assert.deepEqual(decoded,result)
  assert.deepEqual(decoded.events,[{type:'ledger.'+input.state,request:input.request,revision:state.revision+1}])
  return decoded
}

function till(seller,ticket){
  const stock=Object.entries(ticket.shelf).filter(([,n])=>n).map(([item,quantity])=>({item,quantity}))
  return {id:'till',owner:seller.entity,posted:ticket.float,available:ticket.float,
    capacity:stock.reduce((n,r)=>n+r.quantity,0),stock}
}

// The native buyList action alone writes to the Game. Record it first.
// The comparison journal travels separately from the survivor.
async function buy(seed){
  const world=new World(seed,options)
  const {g,counter,buyer,seller,stand,planKey}=visit(world)
  const original=copy(marketDay(g,counter))
  const item=Object.keys(original.shelf).filter(k=>original.shelf[k]*costOf(k)===12).sort()[0]
  assert.ok(tradable(item))
  const quantity=original.shelf[item]
  const price=quote(g,original,item)
  assert.equal(price.error,'')
  goal(g,item,quantity)
  goal(g,'coins',28)
  const order=counterOrder(g,counter)
  assert.deepEqual([order.total,order.units,order.reserve],[12,quantity,28])
  const request=order.key,command=menuAction('buyList',request)
  assert.ok(counterPanel(g).includes('buyList:'+request))
  const before=snapshot(g)
  assert.equal(checkout(g,request+'.'),false)
  assert.deepEqual(snapshot(g),before)
  assert.ok(action(g,command))
  const after=snapshot(g),sold=copy(marketDay(g,counter))
  assert.deepEqual([after.bag.coins,after.bag[item],sold.shelf[item],sold.float,after.stats.traded],
    [28,quantity,0,original.float+12,quantity])
  assert.equal(action(g,command),false)
  assert.deepEqual(snapshot(g),after)

  const state={planKey,revision:0,pending:[],receipts:[],title:{keeper:buyer.entity},accounts:[
    {id:'purse',owner:buyer.entity,posted:before.bag.coins,available:before.bag.coins,capacity:2*quantity,stock:[]},
    till(seller,original)]}
  const input={request,wallet:'purse',source:buyer.entity,sink:seller.entity,item,quantity,amount:order.total,state:'reserve'}
  const ctx={pair,seed,identity:seller,payer:buyer.entity,target:seller.entity,authority:'host',reason:'purchase',
    expectedRevision:0,price:price.amount*quantity,access:localCounter(g)?.id===counter.id}
  const held=send(state,input,ctx).next
  assert.deepEqual([held.accounts[0].posted,held.accounts[0].available,held.pending.length,held.receipts.length],[40,28,1,0])
  const lock={...input,state:'commit'},host={...ctx,expectedRevision:held.revision}
  const changed={...lock,amount:lock.amount+1}
  const compete={...input,request:JSON.stringify([request,'competing'])}
  const race=denied(intent(held,compete,host),held,'insufficient_stock','input.quantity')
  const invalid=denied(intent(held,{...lock,quantity:-1},host),held,'invalid_quantity','input.quantity')
  const conflict=denied(intent(held,changed,host),held,'request_conflict','input.amount')
  denied(intent(held,changed,host),held,...conflict)
  denied(intent(held,lock,{...host,access:false}),held,'access_denied','context.access')

  // Persist the outgoing command before the owner publishes. Lose the
  // original reply and keep independent host and client checkpoints.
  const outgoing=intent(held,lock,host)
  assert.deepEqual(outgoing.send,lock)
  assert.equal(outgoing.next,held)
  assert.deepEqual(outgoing.events,[])
  const pending=outgoing.pending
  const client=await saveWorld(world,{compact:true,progress:{held,pending}})
  const paid=post(held,outgoing.send,host)
  assert.ok(paid.ok,paid.reason)
  assert.deepEqual(paid.events,[{type:'ledger.commit',request,revision:2}])
  assert.deepEqual(paid.next.receipts,[paid.receipt])
  assert.deepEqual(paid.receipt.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  const server=await saveWorld(world,{compact:true,progress:paid.next})
  const survivor=await exportRun(after)
  assert.deepEqual(snapshot(g),after)
  return {seed,seller,buyer,stand,original,sold,state,lock,host,paid,client,server,survivor,
    command,before,after,denials:{race,invalid,conflict}}
}

async function recover(record,other){
  const {seed,buyer,seller,stand,original,sold,state,lock,host,paid,client,server,survivor,command,after}=record
  const {item,quantity,request}=lock
  const {world,progress}=await restoreWorld(survivor,options)
  const shop=visit(world,validateLocalCheckpoint(progress,seed))
  const {g,counter}=shop
  assert.deepEqual([shop.buyer,shop.seller,shop.stand],[buyer,seller,stand])
  assert.deepEqual([g.bag,g.trades,g.shopping,g.stats.traded],[after.bag,after.trades,after.shopping,quantity])
  const {progress:{held,pending}}=await restoreWorld(client,options)
  const {progress:committed}=await restoreWorld(server,options)
  const prior=copy({held,pending,committed})
  assert.equal(held.revision,1)
  assert.deepEqual(committed,paid.next)
  assert.deepEqual(pending.input,lock)
  const wait=intent(held,lock,host,{pending})
  assert.deepEqual(wait.pending,pending)
  assert.equal(wait.send,null)
  const retry=intent(held,lock,host,{pending,retry:true})
  assert.deepEqual(retry.send,lock)
  assert.equal(retry.pending.retried,true)
  const again=intent(held,lock,host,{pending:copy(retry.pending),retry:true})
  assert.equal(again.send,null)
  const ack=post(committed,retry.send,host)
  assert.equal(ack.next,committed)
  assert.deepEqual(ack.events,[])
  assert.deepEqual(ack.receipt,paid.receipt)
  const packet=wire(host,ack)
  const accept=(packet,prior=retry.pending)=>intent(held,lock,host,{pending:prior,packet})
  // Require the persisted retransmission and a byte-equivalent outcome.
  denied(accept(packet,pending),held,'result_conflict','packet.result.events')
  const foreign=wire(other.host,other.paid)
  denied(accept(foreign),held,'version_conflict','packet.identity.planKey')
  for(const [field,alter] of [
    ['receipt',x=>x.receipt.lines[0].amount++],['next',x=>x.next.accounts[0].posted++],
    ['events',x=>x.events.push({type:'ledger.commit',request,revision:1})]
  ]){
    const forged=copy(packet)
    alter(forged.result)
    denied(accept(forged),held,'result_conflict','packet.result.'+field)
  }
  const local=accept(packet)
  assert.ok(local.ok,local.reason)
  assert.deepEqual(local,ack)
  assert.notEqual(local.next,packet.result.next)
  assert.deepEqual(intent(local.next,lock,host,{pending,packet:wire(host,paid)}),ack)
  assert.deepEqual(intent(local.next,lock,host),ack)
  assert.deepEqual({held,pending,committed},prior)
  const [purse,merchant]=local.next.accounts
  assert.deepEqual([purse.posted,purse.available,purse.stock],[g.bag.coins,g.bag.coins,[{item,quantity:g.bag[item]}]])
  assert.equal(merchant.posted,sold.float)
  assert.deepEqual(merchant.stock,till(seller,marketDay(g,counter)).stock)
  assert.deepEqual(local.next.title,state.title)
  const refund=send(local.next,{...lock,state:'reverse'},{...host,expectedRevision:2})
  assert.deepEqual(refund.next.accounts[0],state.accounts[0])
  assert.deepEqual(refund.next.receipts[0],paid.receipt)
  assert.deepEqual(refund.next.title,state.title)
  assert.deepEqual(intent(refund.next,lock,host).events,[])

  // Advance the real survivor clock. Project the market's new published
  // shelf and float into a fresh comparison revision, retaining the sale.
  const checkpoint=snapshot(g)
  assert.equal(action(g,command),false)
  assert.deepEqual(snapshot(g),checkpoint)
  assert.ok(g.advance(1440-g.clock%1440+1))
  const fresh=copy(marketDay(g,counter))
  assert.equal(fresh.day,original.day+1)
  assert.ok(fresh.shelf[item]>0)
  goal(g,item,quantity+1)
  goal(g,'coins',28-costOf(item))
  const today=counterOrder(g,counter)
  assert.ok(today&&today.key!==request)
  assert.deepEqual([today.units,today.total],[1,costOf(item)])
  const journal={...local.next,revision:local.next.revision+1,accounts:[purse,till(seller,fresh)]}
  const bytes=await saveWorld(world,{compact:true,progress:journal})
  const shelf=await restoreWorld(await exportRun(snapshot(g)),options)
  const reopened=visit(shelf.world,validateSurvivor(shelf.progress,seed))
  const actor=reopened.g
  assert.deepEqual(marketDay(actor,reopened.counter),fresh)
  assert.deepEqual(counterOrder(actor,reopened.counter),today)
  const untouched=snapshot(actor)
  assert.ok(counterPanel(actor).includes('buyList:'+today.key))
  assert.equal(action(actor,command),false)
  assert.equal(checkout(actor,request),false)
  const {progress:loaded}=await restoreWorld(bytes,options)
  assert.deepEqual(loaded,journal)
  const old=post(loaded,lock,host)
  assert.equal(old.next,loaded)
  assert.deepEqual(old.receipt,paid.receipt)
  assert.deepEqual(old.events,[])
  const decoded=intent(loaded,lock,host,{pending:retry.pending,packet:wire(host,old)})
  assert.equal(decoded.next,loaded)
  assert.deepEqual(decoded,old)
  const late=denied(intent(loaded,lock,host,{pending,packet:wire(host,paid)}),loaded,'result_conflict','packet.result.next')
  const {view}=present(loaded,lock,host,wire(host,old))
  assert.deepEqual([view.status,view.recorded,view.revision,view.payer.posted,view.payer.available],
    ['settled',true,loaded.revision,28,28])
  assert.deepEqual([view.counterparty.owner,view.counterparty.ownedUnits,view.counterparty.posted],
    [counter.id,fresh.shelf[item],fresh.float])

  const order={...lock,state:'reserve',request:today.key,quantity:today.units,amount:today.total}
  const quoteToday={...host,expectedRevision:loaded.revision,price:today.total}
  const full=copy(loaded)
  full.accounts[0].capacity=quantity
  const overflow=denied(intent(full,order,quoteToday),full,'storage_full','input.quantity')
  const next=send(loaded,order,quoteToday)
  assert.notEqual(next.receipt.request,request)
  const cancelled=send(next.next,{...order,state:'cancel'},{...quoteToday,expectedRevision:next.next.revision,access:false})
  assert.deepEqual(cancelled.next.accounts,loaded.accounts)
  assert.deepEqual(cancelled.receipt.lines,[])
  assert.deepEqual(loaded,journal)
  assert.deepEqual(snapshot(actor),untouched)
  return {seed,plan:shop.planKey,stand,buyer:buyer.entity,seller:seller.entity,
    lock,held:held.accounts[0],receipt:ack.receipt,retryEvents:ack.events,received:local.next.revision,
    paid:[purse.posted,purse.available,sold.float,g.bag[item]],before:[original.float,original.shelf[item]],
    today:[today.key,view.counterparty.ownedUnits,view.counterparty.posted],reversed:refund.next.accounts[0].posted,
    denied:{...record.denials,late,overflow}}
}

test('a held shop order recovers from a lost reply and remains closed across a real restock',async t=>{
  const observed=new Map()
  for(const seeds of [['0','00'],['00','0']]){
    const first=await buy(seeds[0]),second=await buy(seeds[1])
    assert.notEqual(first.buyer.entity,second.buyer.entity)
    assert.notEqual(first.seller.entity,second.seller.entity)
    assert.notDeepEqual(first.stand,second.stand)
    assert.notEqual(first.lock.item,second.lock.item)
    for(const record of [second,first]){
      const row=await recover(record,record===first?second:first)
      if(observed.has(record.seed))assert.deepEqual(row,observed.get(record.seed))
      else observed.set(record.seed,row)
      t.diagnostic('CASH_INTENT '+JSON.stringify({order:seeds,...row}))
    }
  }
})
