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
import {checkout,counterOrder,shopRun,markShop} from '../src/stock/checkout.js'
import {nearbyOffers,markOffer} from '../src/stock/offers.js'
import {counterPanel} from '../src/trade-panel.js'
import {action,menuAction} from '../src/server-actions.js'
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
function openShop(world,saved,versions=pair){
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
    const hit=resolveRole({planKey},input,{plan,pair:versions,lookup})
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

// Restore an older survivor *before* the first saved shopping list or trade.
// The panel and route can preview stock, but only the checkout buys goods.
async function legacyCounter(t,record,other,world,progress){
  const {seed,item,quantity,order}=record
  const legacy=copy(progress)
  delete legacy.trades
  delete legacy.shopping
  delete legacy.stats.traded
  const original=copy(legacy)
  assert.equal(validateSurvivor(legacy,seed),legacy)
  assert.deepEqual(validateLocalCheckpoint(legacy,seed),legacy)
  assert.equal(validateSurvivors([legacy],seed),undefined)
  assert.deepEqual(legacy,original)
  const atlas='d503a2a2908e063d26bc231b20223ebe8b2cbb86'
  const versions={game:'a05f2ff9642a1ea2f9d241e370da2865801b140e',atlas,pin:atlas,generator:GENERATOR_ID}
  const {g,counter,seller}=openShop(world,copy(legacy),versions)
  const snapshot=()=>copy({bag:g.bag,equip:g.equip,shopping:g.shopping,trades:g.trades,
    traded:g.stats.traded,finds:g.finds,perishable:g.perishable,marker:g.marker})
  const before=snapshot()
  assert.equal(targetCount(g,'item',item),0)
  assert.equal(shoppingPlan(g).need.size,0)
  assert.equal(counterOrder(g,counter),undefined)
  assert(!counterPanel(g).includes('buyList:'))
  assert.equal(action(g,menuAction('buyList',order.key)),false)
  const sign=marketDay(g,counter)
  assert.equal(sign.shelf[item],quantity)
  assert.equal(sign.float,record.before.float)
  assert.equal(Object.hasOwn(g.trades,counter.id),false)
  assert.deepEqual(snapshot(),before)
  for(const [field,message] of [['float',/^Invalid survivor data for shop counter\./],
    ['wanted',/^Invalid survivor data for shop request\./]]){
    const broken=copy(legacy)
    broken.trades={[counter.id]:copy(sign)}
    delete broken.trades[counter.id][field]
    refused(broken,message)
  }
  for(const [id,n] of [[item,quantity],['coins',28]]){
    const command=menuAction('shopping','item~'+id+'~0~'+n)
    assert.equal(action(g,command),true)
    assert.equal(action(g,command),false)
  }
  const listed=snapshot()
  assert.deepEqual(listed.bag,before.bag)
  assert.deepEqual(listed.trades,before.trades)
  const basket=counterOrder(g,counter)
  assert.deepEqual(basket,order)
  assert(counterPanel(g).includes('buyList:'+basket.key))
  const signpost=nearbyOffers(g).buy.get(item)
  const route=shopRun(g)
  assert(signpost&&route.stops.length)
  const stop=copy(route.stops[0])
  assert.equal(signpost.day,g.day)
  assert.equal(stop.day,g.day)
  assert.deepEqual(snapshot(),listed)

  // With no new clock tick, a passenger cannot authorise the nearby sale.
  const command=menuAction('buyList',basket.key)
  g.passenger='test-ride'
  assert.equal(action(g,command),false)
  delete g.passenger
  assert.deepEqual(snapshot(),listed)
  const {schemaPostLedger:post}=await import('../src/world-depth/cash/owner/schema.js')
  const {readPostLedger:read}=await import('../src/world-depth/cash/owner/read.js')
  const {state,input,context}=copy(record.original)
  const host={...context,pair:versions,identity:seller,mode:g.mode,phase:'commit'}
  const source=copy({state,input,host})
  const fail=(result,prior,reason,field)=>{
    assert.equal(result.ok,false)
    assert.equal(result.reason,reason)
    assert.equal(result.receipt.field,field)
    assert.equal(result.next,prior)
    assert.deepEqual(result.events,[])
  }
  assert.equal(host.target,counter.id)
  assert.equal(host.price,basket.total)
  assert.equal(input.request,basket.key)
  const start=read(state,input,host)
  assert.equal(start.ok,true,start.reason)
  assert.equal(start.next,state)
  assert.deepEqual(start.events,[])
  assert(Object.isFrozen(start.record))
  assert(Object.values(start.record).every(value=>['number','boolean','string'].includes(typeof value)))
  assert.deepEqual([start.record.posted,start.record.available,start.record.sinkQuantity,
    start.record.sourceQuantity,start.record.recipientPosted],[40,40,quantity,0,sign.float])
  const initial=copy(start.record)
  route.stops[0].lines[0].price++
  basket.lines[0].n++
  assert.deepEqual(read(state,input,host).record,initial)
  assert.deepEqual(counterOrder(g,counter),order)
  const missing=copy(input)
  delete missing.amount
  fail(read(state,missing,host),state,'missing_field','input.amount')
  fail(read(state,input,undefined),state,'invalid_context','context')
  fail(read(state,input,{...host,authority:'guest'}),state,'guest','context.authority')
  const staged=post(state,input,host)
  assert.equal(staged.ok,true,staged.reason)
  assert.deepEqual(staged.next,record.pending.state)
  const commit={...input,state:'commit'}
  const commitHost={...host,expectedRevision:staged.next.revision}
  const held=read(staged.next,commit,commitHost)
  assert.equal(held.next,staged.next)
  assert.deepEqual([held.record.posted,held.record.available,held.record.pending,
    held.record.sourceQuantity,held.record.sinkQuantity],[40,28,true,0,quantity])
  fail(read(staged.next,{...commit,amount:13},commitHost),staged.next,'request_conflict','input.amount')
  fail(read(staged.next,{...commit,quantity:-1},commitHost),staged.next,'invalid_quantity','input.quantity')
  const {eligiblePostLedger:eligible}=await import('../src/world-depth/cash/owner/eligible.js')
  const foreign={...copy(other.original.context),pair:versions,phase:'commit',mode:g.mode}
  assert.notEqual(foreign.seed,host.seed)
  assert.equal(post(other.original.state,other.original.input,foreign).ok,true)
  assert.equal(host.authority,'host')
  const choose=candidates=>eligible(state,input,{...host,candidates})
  fail(eligible(state,input,undefined),state,'invalid_context','context')
  fail(eligible(state,input,{...host,authority:'guest',candidates:[host]}),state,'guest','context.authority')
  fail(eligible(state,input,{...host,access:false,candidates:[host]}),state,'access_denied','context.access')
  const stale={...host,pair:{...host.pair,pin:'unmatched'}}
  const otherMode=g.mode==='explore'?'survival':'explore'
  for(const candidates of [[],[foreign],[stale],[{...host,mode:otherMode}],[{...host,authority:'guest'}]])
    fail(choose(candidates),state,'no_eligible_candidate','context.candidates')
  assert.deepEqual(eligible(state,input,host),staged)

  // A quote needs its own host authority, including on a held commit.
  // Neither the active host nor an inherited value can fill in a missing one.
  const excluded=[]
  for(const [prior,request,active] of [[state,input,host],[staged.next,commit,commitHost]]){
    for(const phase of ['inspect','commit']){
      const local={...active,phase}
      const unsigned=copy(local)
      delete unsigned.authority
      const inherited=Object.assign(Object.create({authority:'host'}),unsigned)
      const neighbour={...foreign,phase,expectedRevision:active.expectedRevision}
      const offer=candidates=>eligible(prior,request,{...local,candidates})
      const expected=post(prior,request,local)
      assert.equal(expected.ok,true)
      for(const row of [unsigned,inherited]){
        const denied=offer([row])
        fail(denied,prior,'no_eligible_candidate','context.candidates')
        excluded.push([request.state,phase,Object.hasOwn(row,'authority'),row.authority??null,denied.reason])
      }
      fail(offer([neighbour,unsigned]),prior,'no_eligible_candidate','context.candidates')
      for(const rows of [[neighbour,unsigned,local],[local,unsigned,neighbour]]){
        const selected=offer(rows)
        assert.deepEqual(selected,expected)
        if(phase==='inspect')assert.equal(selected.next,prior)
      }
    }
  }
  const settle=(request,active)=>eligible(staged.next,request,{...active,candidates:[active]})
  fail(settle({...commit,amount:13},commitHost),staged.next,'request_conflict','input.amount')
  fail(settle({...commit,quantity:-1},commitHost),staged.next,'invalid_quantity','input.quantity')
  const paid=settle(commit,commitHost)
  assert.deepEqual(paid,record.expected)
  assert.deepEqual(paid.next.accounts[0].stock,[{item,quantity}])
  assert(!paid.next.accounts[1].stock.some(row=>row.item===item))
  assert.deepEqual(paid.receipt.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  const retry=eligible(paid.next,commit,{...commitHost,candidates:[commitHost]})
  assert.equal(retry.next,paid.next)
  assert.deepEqual(retry.receipt,paid.receipt)
  assert.deepEqual(retry.events,[])
  assert.deepEqual({state,input,host},source)
  assert.deepEqual(snapshot(),listed)
  const quoted=g.day
  g.clock+=1440
  assert.equal(g.day,quoted+1)
  assert.equal(markOffer(g,signpost),false)
  assert.equal(markShop(g,stop),false)
  assert(!counterPanel(g).includes('buyList:'+basket.key))
  assert.equal(action(g,command),false)
  assert.deepEqual(snapshot(),listed)
  // Expiry invalidates the native menu key. The separate ledger has no day
  // field. Its host can withdraw access or requote, then unwind the hold.
  const expired={...commitHost,price:order.total+1}
  fail(read(staged.next,commit,expired),staged.next,'price_conflict','input.amount')
  fail(post(staged.next,commit,expired),staged.next,'price_conflict','input.amount')
  const withdrawn={...expired,access:false}
  fail(read(staged.next,commit,withdrawn),staged.next,'access_denied','context.access')
  const cancel={...input,state:'cancel'}
  fail(settle(commit,expired),staged.next,'price_conflict','input.amount')
  fail(settle(commit,withdrawn),staged.next,'access_denied','context.access')
  // Cancel the uncommitted branch. The paid result above is a separate
  // proposal from the very same hold and has not been applied to the Game.
  const rollback=settle(cancel,withdrawn)
  assert.deepEqual(rollback,post(staged.next,cancel,withdrawn))
  assert.equal(rollback.ok,true,rollback.reason)
  assert.deepEqual(rollback.receipt.lines,[])
  assert.deepEqual(rollback.next.pending,[])
  assert.deepEqual(rollback.next.accounts,state.accounts)
  assert.deepEqual(rollback.next.title,state.title)
  const release=read(rollback.next,cancel,withdrawn)
  assert.equal(release.next,rollback.next)
  assert.deepEqual([release.record.cancelled,release.record.pending,release.record.available],[true,false,40])
  assert.deepEqual(staged.next,record.pending.state)
  assert.deepEqual(snapshot(),listed)
  t.diagnostic('CASH_ELIGIBILITY '+JSON.stringify({seed,mode:g.mode,other:foreign.seed,excluded,
    held:staged.next.accounts[0].available,posted:paid.next.accounts[0].posted,
    units:paid.next.accounts[0].stock,retryEvents:retry.events.length,released:rollback.next.accounts[0].available}))
  assert.deepEqual(legacy,original)
  t.diagnostic('CASH_LEGACY '+JSON.stringify({seed,counter:seller.entity,quoted,now:g.day,
    previous:basket.key,coins:g.bag.coins,units:g.bag[item]||0,stock:sign.shelf[item],
    priorFloat:sign.float,persistedCounters:Object.keys(g.trades).length}))
}

async function recover(t,record,other){
  const {seed,before,order,item,quantity}=record
  const {world,progress}=await restoreWorld(record.save,options)
  await legacyCounter(t,record,other,world,progress)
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
  const command=menuAction('buyList',order.key)
  assert.equal(action(g,command),true)
  const after=readShop(shop,item)
  const [purse,till]=paid.next.accounts
  assert.deepEqual([purse.posted,purse.available,after.coins],[28,28,28])
  assert.deepEqual([till.posted,till.available,after.float],[before.float+12,before.float+12,before.float+12])
  assert.deepEqual(purse.stock,[{item,quantity}])
  assert.deepEqual([after.stock,after.need,after.units,after.traded],[0,0,quantity,quantity])
  const final=await restoreWorld(await exportRun(validateSurvivor(copy(g.snapshot()),seed)),options)
  const reopened=openShop(final.world,validateSurvivor(final.progress,seed))
  assert.deepEqual(readShop(reopened,item),after)
  assert.equal(action(reopened.g,command),false)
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
  await walletDisplay(t,record,reopened,final.world,reverse)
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
  for(const record of records.toReversed())await recover(t,record,records.find(other=>other.seed!==record.seed))
})

// A-CASH.B03. Feed actual owner replies through the wire decoder. This
// comparison journal must never issue a second checkout against the game.
async function walletDisplay(t,record,shop,world,reverse){
  const {commitPostLedger}=await import('../src/world-depth/cash/owner/commit.js')
  const {presentPostLedger}=await import('../src/world-depth/cash/client/present.js')
  const {seed,quantity,original:{context},pending:{lock,authority}}=record
  const {g,counter,seller,planKey}=shop
  const before=copy(g.snapshot())
  function display(state,input,host){
    const untouched=copy({state,input,host})
    const result=commitPostLedger(state,input,host)
    assert.ok(result.ok,result.reason)
    const {schema,role,entity,slot}=host.identity
    const packet=copy({pair:host.pair,identity:{planKey,schema,role,entity,slot},result})
    const shown=presentPostLedger(state,input,host,packet)
    assert.ok(shown.ok,shown.reason)
    assert.deepEqual(shown.events,[])
    assert.deepEqual(shown.receipt,result.receipt)
    assert.equal(Object.hasOwn(shown,'next'),false)
    assert.deepEqual({state,input,host},untouched)
    return {result,packet,...shown}
  }
  const preview=display(record.pending.state,lock,{...authority,phase:'inspect'})
  assert.equal(preview.result.next,record.pending.state)
  assert.deepEqual([preview.view.status,preview.view.recorded,preview.view.payer.available],['pending',false,28])
  const paid=display(record.pending.state,lock,authority)
  assert.equal(paid.view.status,'settled')
  assert.equal(paid.view.payer.posted,g.bag.coins)
  assert.equal(paid.view.payer.ownedUnits,g.bag[record.item])
  assert.equal(paid.view.counterparty.posted,marketDay(g,counter).float)

  // Both accessible counters physically stock the same line. Use the
  // second door's own walkable approach, resolved identity and daily float.
  const here=marketDay(g,counter)
  const other=countersNearby(g).find(f=>f.id!==counter.id&&
    Object.keys(marketDay(g,f).shelf).some(k=>here.shelf[k]&&tradable(k)))
  assert(other)
  const ticket=marketDay(g,other)
  const item=Object.keys(ticket.shelf).find(k=>here.shelf[k]&&tradable(k))
  const room=g.space.room(other.p),door=g.space.get(other.p).doors.find(d=>d.id===room.id)
  const grid=walkingGrid(room,add(room.door,door.out,-.87))
  assert(grid.walk(room.fittings))
  const p=grid.approach(room.fittings.find(f=>f.counter))
  assert.equal(localCounter({p,room,space:g.space,y:room.y})?.id,other.id)
  const {role,schema}=seller,slot=1,source=room.id,[x,z]=door.p
  const binding={role,id:other.id,level:0,slot,source,siteId:source+'/door',at:[x,world.groundAt(x,z),z]}
  const plan={key:planKey,seed,version:1,bindings:[binding]}
  const resolved=resolveRole({planKey},{planKey,schema,role,entity:other.id,slot,source,level:0},
    {plan,lookup,pair:context.pair})
  assert.ok(resolved.ok,resolved.reason)
  const stock=Object.entries(ticket.shelf).map(([item,quantity])=>({item,quantity}))
  const reopened=copy(reverse.next)
  reopened.accounts.unshift({id:other.id,owner:other.id,posted:ticket.float,available:ticket.float,
    capacity:stock.reduce((n,s)=>n+s.quantity,0),stock})
  function hold(state,identity,market){
    const {amount,error}=quote(g,market,item)
    assert.equal(error,'')
    const sink=identity.entity,request=JSON.stringify([sink,market.day,item])
    const input={...lock,request,sink,item,quantity:1,amount,state:'reserve'}
    const host={...context,target:sink,identity,price:amount,expectedRevision:state.revision}
    return {input,host,...display(state,input,host)}
  }
  const a=hold(reopened,seller,here),b=hold(a.result.next,resolved.receipt,ticket)
  const held=copy(b.result.next),again=display(held,a.input,a.host)
  for(const [shown,id,market] of [[again,counter.id,here],[b,other.id,ticket]]){
    const {status,payer,counterparty}=shown.view
    assert.equal(status,'pending')
    assert.equal(counterparty.owner,id)
    assert.deepEqual([counterparty.ownedUnits,counterparty.availableUnits],[market.shelf[item],market.shelf[item]-1])
    assert.deepEqual([payer.posted,payer.available,payer.freeSpace],[40,40-2*costOf(item),quantity-2])
  }
  // A historical commit still names the original sale after compensation.
  // Its display uses today's wallet and all pending holds, without replay.
  const retry=display(held,lock,authority)
  assert.equal(retry.result.next,held)
  assert.deepEqual(retry.result.events,[])
  assert.deepEqual(retry.receipt,record.expected.receipt)
  assert.equal(retry.view.revision,held.revision)
  assert.equal(retry.view.recorded,true)
  assert.equal(retry.view.status,'reversed')
  assert.equal(retry.view.payer.available,again.view.payer.available)
  assert.equal(retry.view.counterparty.owner,counter.id)
  assert.equal(retry.view.counterparty.posted,record.before.float)
  const changed=copy(retry.packet),swapped=copy(retry.packet)
  changed.result.receipt.lines[0].amount++
  swapped.identity.entity=other.id
  const refused=[]
  for(const [packet,reason] of [[paid.packet,'result_conflict'],[changed,'result_conflict'],[swapped,'version_conflict']]){
    const denied=presentPostLedger(held,lock,authority,packet)
    assert.equal(denied.reason,reason)
    assert.equal(denied.next,held)
    assert.equal(denied.view,undefined)
    assert.deepEqual(denied.events,[])
    refused.push(denied.receipt.field)
  }
  assert.deepEqual(held,b.result.next)
  assert.deepEqual(copy(g.snapshot()),before)
  t.diagnostic('CASH_DISPLAY '+JSON.stringify({seed,item,shops:[counter.id,other.id],status:retry.view.status,
    receipt:retry.receipt.revision,current:retry.view.revision,wallet:retry.view.payer,refused}))
}
