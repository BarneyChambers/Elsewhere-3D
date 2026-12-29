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
import {tradable,localCounter,countersNearby,marketDay,costOf,quote,buyOrder} from '../src/trade.js'
import {listLimit,targetLimit,targetCount,validList,editList,shoppingPlan} from '../src/shopping.js'
import {checkout,counterOrder} from '../src/stock/checkout.js'
import {validateSurvivor,validateLocalCheckpoint,validateSurvivors} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'

const pin='0e9b1c9c3d8a494430bb103eb4709e723d539fff'
const pair={game:'7e1d92414148540d3772536fcc46c88cd8c31746',atlas:pin,pin,generator:GENERATOR_ID}
const options={cacheScale:.1}
const copy=value=>JSON.parse(JSON.stringify(value))
const checks={validateSurvivor,validateLocalCheckpoint,validateSurvivors}

function refused(save,why){
  const before=copy(save),messages={}
  for(const [name,check] of Object.entries(checks)){
    assert.throws(()=>check(name==='validateSurvivors'?[save]:save,save.seed),error=>{
      messages[name]=error.message
      return why.test(error.message)
    })
    assert.deepEqual(save,before)
  }
  return messages
}

test('legacy malformed saves report format first and empty commerce lists stay empty',t=>{
  const errors=refused({'':1},/^Unsupported survivor format/)
  const ticket={day:1,float:0,shelf:{parcel:1}}
  const g={day:1,trades:{counter:ticket},shopping:[],p:[0,0],room:{level:1},space:{
    nearby(p,kind,radius){
      assert.deepEqual([p,kind,radius],[[0,0],'containers',580])
      return [{id:'far',p:[4,0],counter:true},{id:'ordinary',p:[0,0]},{id:'near',p:[1,0],counter:true}]
    }
  }}
  assert.equal(tradable(''),false)
  assert.equal(localCounter(g),null)
  assert.deepEqual(countersNearby(g).map(f=>f.id),['near','far'])
  assert.equal(marketDay(g,{id:'counter'}),ticket)
  assert.equal(validList(g.shopping),true)
  assert.equal(validList([{id:'parcel',kind:'item',n:0}]),false)
  const limits=[listLimit,targetLimit('item'),targetLimit('recipe'),targetCount(g,'item','parcel')]
  assert.deepEqual(limits,[12,99,12,0])
  t.diagnostic('CASH_NATIVE '+JSON.stringify({errors,limits,market:ticket,emptyTradable:false,local:null,nearby:['near','far']}))
})

// Follow the walkable counter selection in household-market.test.mjs. Use
// the generated doors and stock, so this is not a relabelled shop fixture.
function openShop(world,saved){
  const {seed,home,generatorId}=world
  const planKey=JSON.stringify([generatorId,seed,'world',1])
  const rows=world.query(centerBox(home.p,192),19)
  const byId=new Map(rows.map(f=>[f.id,f]))
  const door=f=>byId.get(f.id+'/door')
  const open=f=>f&&!['no','private'].includes(f.tags.access)
  const sites=rows.filter(f=>f.kind==='area'&&f.tags.building&&open(f)&&open(door(f))&&door(f).tags.entrance==='main')
    .sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
  const shops=sites.filter(f=>f.tags.building==='retail')
  const store=shops.find(f=>door(f).p[0].every((v,i)=>Math.abs(v-home.p[i])<55))||shops[0]
  const house=sites.find(f=>['house','apartments','detached','semidetached_house'].includes(f.tags.building))
  function binding(role,id,site){
    const [x,z]=door(site).p[0]
    return {role,id,siteId:door(site).id,level:0,slot:0,at:[x,world.groundAt(x,z),z],source:site.id}
  }
  const bindings=[binding('buyer',JSON.stringify(['resident',house.id]),house),binding('counter',store.id+'/shelf',store)]
  const plan={key:planKey,seed,version:1,bindings}
  const [buyer,seller]=bindings.map(({role,id,siteId,source,at})=>{
    const input={schema:1,planKey,role,entity:id,level:0,slot:0,source}
    const hit=resolveRole({planKey},input,{plan,pair,lookup})
    assert.equal(hit.ok,true)
    assert.deepEqual([hit.receipt.entity,hit.receipt.siteId,hit.receipt.at],[id,siteId,at])
    return hit.receipt
  })
  const data=new Land(world).generate(...home.p.map(tile),0)
  const counter=data.containers.find(f=>f.counter&&f.id===seller.entity)
  const room=data.rooms.find(r=>r.id===seller.source),entry=data.doors.find(d=>d.id===room?.id)
  assert(counter&&room?.counter&&entry)
  const grid=walkingGrid(room,add(room.door,entry.out,-.87))
  assert(grid.walk(room.fittings))
  const stand=grid.approach(room.fittings.find(f=>f.counter))
  assert(stand)
  const g=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{testKit:false,saved})
  g.integrate(data)
  g.readyAtSpawn(Boolean(saved))
  if(!saved){
    g.bag={coins:40}
    g.equip={}
    g.reindex()
    g.p=stand.slice()
    g.y=room.y
    g.room=g.space.room(g.p,g.y)
  }
  assert.equal(g.room?.id,room.id)
  assert(!g.space.solid(g.p,g.y,.32))
  assert.equal(localCounter(g)?.id,counter.id)
  return {g,counter,buyer,seller,stand,planKey}
}

function readShop({g,counter},item){
  const save=copy(g.snapshot()),before=copy(save)
  assert.equal(validateSurvivor(save,g.seed),save)
  assert.deepEqual(validateLocalCheckpoint(save,g.seed),save)
  assert.equal(validateSurvivors([save,copy(save)],g.seed),undefined)
  assert.deepEqual(save,before)
  const bad=copy(save)
  bad.shopping[0].n=0
  assert.equal(validList(bad.shopping,g.mode),false)
  const rejected=refused(bad,/^Invalid survivor data for shopping list/)
  const nearby=countersNearby(g).map(f=>f.id)
  const current=marketDay(g,counter)
  assert.equal(tradable(item),true)
  assert.equal(localCounter(g)?.id,counter.id)
  assert(nearby.includes(counter.id))
  assert.equal(validList(g.shopping,g.mode),true)
  assert.equal(targetCount(g,'item','coins'),28)
  return copy({counter:counter.id,nearby,day:current.day,stock:current.shelf[item],float:current.float,
    tradable:tradable(item),validList:validList(g.shopping,g.mode),goal:targetCount(g,'item',item),
    need:shoppingPlan(g).need.get(item).left,coins:g.bag.coins,units:g.bag[item]||0,traded:g.stats.traded||0,
    bag:g.bag,list:g.shopping,market:current,trades:g.trades,rejected})
}

async function stage(seed){
  const world=new World(seed,options)
  const shop=openShop(world)
  const {g,counter,buyer,seller,stand,planKey}=shop
  const ticket=marketDay(g,counter)
  const item=Object.keys(ticket.shelf).filter(id=>ticket.shelf[id]*costOf(id)===12).sort()[0]
  assert(item)
  const quantity=ticket.shelf[item]
  const price=quote(g,ticket,item)
  assert.equal(price.error,'')
  assert.equal(editList(g,'item~'+item+'~0~'+quantity),true)
  assert.equal(editList(g,'item~coins~0~28'),true)
  const order=counterOrder(g,counter)
  assert.deepEqual([order.total,order.available,order.reserve],[12,12,28])
  const before=readShop(shop,item)
  assert.equal(before.goal,quantity)
  assert.equal(before.need,quantity)
  assert.equal(checkout(g,order.key+'.'),false)
  assert.equal(buyOrder(g,counter,[{id:item,n:quantity,price:price.amount+1}]),false)
  assert.equal(buyOrder(g,counter,[{id:item,n:-1,price:price.amount}]),false)
  assert.deepEqual(readShop(shop,item),before)
  const stock=Object.keys(ticket.shelf).sort().map(id=>({item:id,quantity:ticket.shelf[id]}))
  const state={planKey,revision:0,pending:[],receipts:[],title:{keeper:buyer.entity},accounts:[
    {id:'purse',owner:buyer.entity,posted:before.coins,available:before.coins,capacity:quantity,stock:[]},
    {id:'till',owner:seller.entity,posted:ticket.float,available:ticket.float,
      capacity:stock.reduce((n,row)=>n+row.quantity,0),stock}]}
  const input={request:order.key,wallet:'purse',source:buyer.entity,sink:seller.entity,item,
    quantity,amount:order.total,state:'reserve'}
  const context={seed,pair,identity:seller,payer:buyer.entity,target:seller.entity,
    expectedRevision:0,reason:'purchase',price:order.total,access:localCounter(g)?.id===counter.id,authority:'host'}
  // Exercise real callers before importing the adapter. Preserve the
  // pending command separately from the legacy survivor document.
  const {schemaPostLedger:post}=await import('../src/world-depth/cash/owner/schema.js')
  const original=copy({state,input,context})
  const missing=copy(input)
  delete missing.request
  const noId=post(state,missing,context)
  assert.deepEqual(noId,{ok:false,next:state,events:[],reason:'missing_field',receipt:{field:'input.request'}})
  assert.equal(noId.next,state)
  const held=post(state,input,context)
  assert.equal(held.ok,true)
  assert.equal(held.events.length,1)
  assert.deepEqual([held.next.accounts[0].posted,held.next.accounts[0].available],[40,28])
  assert.equal(held.next.pending.length,1)
  assert.deepEqual(held.next.receipts,[])
  assert.deepEqual(held.next.accounts[1],state.accounts[1])
  assert.deepEqual({state,input,context},original)
  assert.deepEqual(readShop(shop,item),before)
  const lock={...input,state:'commit'},authority={...context,expectedRevision:held.next.revision}
  const expected=post(held.next,lock,authority)
  assert.equal(expected.ok,true)
  const pending={state:held.next,lock,authority}
  const journal=await saveWorld(world,{progress:pending,compact:true})
  const save=await exportRun(validateLocalCheckpoint(copy(g.snapshot()),seed))
  assert.deepEqual(readShop(shop,item),before)
  return {seed,seller,buyer,stand,before,order,item,quantity,save,journal,expected,pending,original}
}

async function recover(t,record){
  const {seed,before,order,item,quantity}=record
  const {world,progress}=await restoreWorld(record.save,options)
  const shop=openShop(world,validateLocalCheckpoint(progress,seed))
  const {g,counter,seller,buyer,stand}=shop
  assert.deepEqual([seller,buyer,stand],[record.seller,record.buyer,record.stand])
  assert.deepEqual(readShop(shop,item),before)
  assert.deepEqual(counterOrder(g,counter),order)
  const restored=await restoreWorld(record.journal,options)
  assert.deepEqual(restored.progress,record.pending)
  const {state,lock,authority}=restored.progress
  const {schemaPostLedger:post}=await import('../src/world-depth/cash/owner/schema.js')
  const denials=[]
  for(const [change,reason,field] of [
    [{amount:13},'request_conflict','input.amount'],
    [{quantity:-1},'invalid_quantity','input.quantity']
  ]){
    const bad={...lock,...change}
    const refused=post(state,bad,authority)
    assert.deepEqual(refused,{ok:false,next:state,events:[],reason,receipt:{field}})
    assert.equal(refused.next,state)
    assert.deepEqual(post(state,bad,authority),refused)
    denials.push([reason,field])
  }
  const paid=post(state,lock,authority)
  assert.deepEqual(paid,record.expected)
  assert.deepEqual(restored.progress,record.pending)
  assert.equal(paid.events.length,1)
  assert.deepEqual(paid.next.receipts,[paid.receipt])
  assert.deepEqual(paid.next.pending,[])
  assert.deepEqual(paid.receipt.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  assert.deepEqual(paid.next.title,state.title)
  assert.deepEqual(readShop(shop,item),before)
  // The native checkout alone mutates the Game. CASH is a comparison.
  assert.equal(checkout(g,order.key),true)
  const after=readShop(shop,item)
  const [purse,till]=paid.next.accounts
  assert.deepEqual([purse.posted,purse.available,after.coins],[28,28,28])
  assert.deepEqual([till.posted,till.available,after.float],[before.float+12,before.float+12,before.float+12])
  assert.deepEqual(purse.stock,[{item,quantity}])
  assert.deepEqual([after.stock,after.need,after.units,after.traded],[0,0,quantity,quantity])
  const final=await restoreWorld(await exportRun(validateSurvivor(copy(g.snapshot()),seed)),options)
  const reopened=openShop(final.world,validateSurvivor(final.progress,seed))
  assert.deepEqual(readShop(reopened,item),after)
  assert.equal(checkout(reopened.g,order.key),false)
  assert.deepEqual(readShop(reopened,item),after)
  const accepted=copy(paid.next)
  const retry=post(accepted,lock,authority)
  assert.equal(retry.next,accepted)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(retry.receipt,paid.receipt)
  assert.deepEqual(accepted,paid.next)
  const reverse=post(accepted,{...lock,state:'reverse'},{...authority,expectedRevision:accepted.revision})
  assert.equal(reverse.ok,true)
  // Stock is fungible. Reversing an exhausted line may append it to the
  // shelf. Compare every item and quantity, retaining order as evidence.
  const byItem=rows=>rows.map(row=>({...row,stock:row.stock.toSorted((a,b)=>a.item<b.item?-1:a.item>b.item?1:0)}))
  assert.deepEqual(byItem(reverse.next.accounts),byItem(record.original.state.accounts))
  const orderRestored=JSON.stringify(reverse.next.accounts[1].stock)===JSON.stringify(record.original.state.accounts[1].stock)
  assert.deepEqual(reverse.next.title,state.title)
  assert.deepEqual(reverse.next.receipts,[paid.receipt,reverse.receipt])
  assert.deepEqual(readShop(reopened,item),after)
  const summary=({coins,units,goal,need,stock,float,traded})=>({coins,units,goal,need,stock,float,traded})
  t.diagnostic('CASH_NATIVE '+JSON.stringify({seed,plan:shop.planKey,buyer:buyer.entity,seller:seller.entity,
    stand,item,quantity,tradable:before.tradable,nearby:before.nearby,validList:before.validList,day:before.day,
    refused:before.rejected,missing:'input.request',denials,before:summary(before),after:summary(after),
    held:state.accounts[0],request:lock,lines:paid.receipt.lines,posted:purse.posted,available:purse.available,
    receiptCount:accepted.receipts.length,retryEvents:retry.events.length,rollback:reverse.next.accounts[0].posted,orderRestored}))
}

test('two generated shops retain legacy saves and charge one twelve-credit order through interruption',async t=>{
  const records=[]
  for(const seed of ['0','00'])records.push(await stage(seed))
  assert.notEqual(records[0].buyer.entity,records[1].buyer.entity)
  assert.notEqual(records[0].seller.entity,records[1].seller.entity)
  for(const record of records.toReversed())await recover(t,record)
})
