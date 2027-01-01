import {gameFormat} from '../src/saves.js'
import {fileURLToPath} from 'node:url'
import {existsSync,readFileSync} from 'node:fs'
import {checkBuildPin,git} from '../tools/pin.mjs'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'
import {openDeposits,depositCoins,depositBalance,validDeposits} from '../src/world-depth/cash/client/deposit.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {items} from '../src/items.js'
import {packing,stackSize} from '../src/packing.js'
import {fillPockets} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {add,centerBox,centroid,normal,tile} from '../src/geo.js'
import {buildingVisits} from '../src/venues/visits.js'
import {packSectorObstacles,unpackObstacles} from '../src/sector-packet.js'
import {validWorldResult} from '../src/worker-contract.js'
import {Land} from '../src/tiles.js'
import {walkingGrid} from '../src/floor-space.js'
import {editList} from '../src/shopping.js'
import {checkout,checkoutReceipt,counterOrder} from '../src/stock/checkout.js'
import {buyOrder,costOf,exchange,lastCounterReceipt,localCounter,marketDay,quote} from '../src/trade.js'
import {counterPanel} from '../src/trade-panel.js'
import {action,menuAction,packAction} from '../src/server-actions.js'
import {exportRun} from '../src/saves.js'
import {validateLocalCheckpoint,validateSurvivor,validateSurvivors} from '../src/survivor-save.js'
import {stageLocalPurchase,publishCounterPurchase} from '../src/stock/counter-binding.js'
import {counterQuote} from '../src/stock/counter-owner.js'
import {prices} from '../src/stock/prices.js'
import {bindPostLedger,stageCounterPurchase} from '../src/world-depth/cash/client/bind.js'

const options={cacheScale:.1}
const atlasPin=checkBuildPin()
const atlas=git(fileURLToPath(new URL('../Elsewhere/',import.meta.url)),'rev-parse','HEAD')
const source=git(fileURLToPath(new URL('../',import.meta.url)),'rev-parse','HEAD')
const manifest=new URL('../dist/game-manifest.json',import.meta.url)
const packed=existsSync(manifest)&&JSON.parse(readFileSync(manifest,'utf8'))
// The source runner can precede the build. Keep an exact existing package
// identity when available, otherwise use the checked Git and format inputs.
const marketFiles=packed?.source===source?{atlasPin,release:packed,build:packed.build}:
  {atlasPin,release:{source,atlas,format:gameFormat,generator:GENERATOR_ID}}
const copy=value=>JSON.parse(JSON.stringify(value))
const accounting=g=>copy([g.bag,g.trades,g.shopping,g.stats.traded,lastCounterReceipt(g)])

// Reach the same generated store as world-depth-cash-native, this time
// observing the receipt actually published by the native checkout.
function visit(world,saved,files=marketFiles){
  const {seed,home}=world
  const data=new Land(world).generate(...home.p.map(tile),0)
  const generator=world.generatorId,planKey=viewWorldKey(seed,generator)
  const g=new Game({seed,generator,planKey,p:home.p,centre:home.p,town:home.name,yaw:0},
    {mode:'explore',nonce:7,testKit:false,saved,marketFiles:files})
  g.integrate(data)
  g.readyAtSpawn(Boolean(saved))
  if(!saved){
    const rows=world.query(centerBox(home.p,192),19)
    const byId=new Map(rows.map(f=>[f.id,f]))
    const door=f=>byId.get(f.id+'/door')
    const open=f=>f&&!['no','private'].includes(f.tags.access)
    const shops=rows.filter(f=>f.kind==='area'&&f.tags.building==='retail'&&open(f)&&open(door(f))&&
      door(f).tags.entrance==='main').sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)
    const shop=shops.find(f=>door(f).p[0].every((v,i)=>Math.abs(v-home.p[i])<55))||shops[0]
    const room=data.rooms.find(r=>r.id===shop.id),entry=data.doors.find(d=>d.id===room.id)
    const grid=walkingGrid(room,add(room.door,entry.out,-.87))
    assert(grid.walk(room.fittings))
    g.bag={coins:40}
    g.equip={}
    g.reindex()
    g.p=grid.approach(room.fittings.find(f=>f.counter))
    g.y=room.y
    g.room=g.space.room(g.p,g.y)
    assert.equal(localCounter(g)?.id,shop.id+'/shelf')
  }
  const f=localCounter(g)
  assert(f)
  return {g,f}
}

async function reopen(g){
  const save=validateLocalCheckpoint(copy(g.snapshot()),g.seed)
  const {world,progress}=await restoreWorld(await exportRun(save),options)
  return visit(world,validateLocalCheckpoint(progress,g.seed))
}

function checkTampering(g){
  const base=copy(g.snapshot())
  for(const edit of [
    j=>j.kind='deposit',j=>j.schema=2,j=>j.latest='foreign',j=>j.books.push(copy(j.books[0])),
    (j,b)=>b.day++,(j,b)=>b.pending.push(b.receipts[0]),(j,b)=>b.revision++,
    (j,b,r)=>r.request+='!',(j,b,r)=>r.source='someone else',(j,b,r)=>r.sink='wrong',
    (j,b,r)=>r.amount++,(j,b,r)=>r.quantity=-1,(j,b,r)=>r.item='coins',
    (j,b,r)=>r.wallet='pocket',(j,b,r)=>r.reason='deposit',(j,b,r)=>r.role='T011-0001',
    (j,b,r)=>r.state='cancel',(j,b,r)=>r.expectedRevision++,(j,b,r)=>r.reservedAt++,
    (j,b,r)=>r.lines[0].amount++,(j,b,r)=>r.lines[1].wallet='pocket',(j,b,r)=>r.unknown=1,
    (j,b,r,s)=>s.nonce++,(j,b,r,s)=>s.trades[b.sink].shelf[r.item]++,
    (j,b,r,s)=>s.counterJournal=null
  ]){
    const save=copy(base),journal=save.counterJournal,book=journal.books[0]
    edit(journal,book,book.receipts[0],save)
    const original=copy(save)
    assert.throws(()=>validateLocalCheckpoint(save,g.seed),/counter purchases/,String(edit))
    assert.throws(()=>validateSurvivor(save,g.seed),/counter purchases/)
    assert.throws(()=>validateSurvivors([base,save],g.seed),/counter purchases/)
    assert.deepEqual(save,original)
  }
  const detached=g.snapshot()
  detached.counterJournal.books[0].receipts[0].lines[0].amount=0
  assert.deepEqual(g.snapshot().counterJournal,base.counterJournal)
}

function acknowledged(g,key,expected){
  const before=copy(g.snapshot()),message=g.messages.at(-1)
  const answer=checkoutReceipt(g,key)
  assert.equal(answer.ok,true)
  assert.deepEqual(answer.receipt,expected)
  assert.deepEqual(answer.events,[])
  assert.equal(checkout(g,key),false)
  assert.equal(g.messages.at(-1),message)
  assert.deepEqual(copy(g.snapshot()),before)
  assert(Object.isFrozen(answer.receipt))
  assert(Object.isFrozen(answer.receipt.lines))
  return answer
}

async function exercise(seed){
  const {g,f}=visit(new World(seed,options))
  const ticket=marketDay(g,f)
  const item=Object.keys(ticket.shelf).filter(k=>ticket.shelf[k]*costOf(k)===12).sort()[0]
  assert(item)
  const n=ticket.shelf[item],price=costOf(item)
  assert(editList(g,'item~'+item+'~0~'+n))
  assert(editList(g,'item~coins~0~28'))
  const order=counterOrder(g,f)
  assert.deepEqual([order.total,order.available,order.reserve],[12,12,28])
  const before=accounting(g)
  assert(!Object.hasOwn(g.snapshot(),'counterJournal'))
  assert.equal(stageCounterPurchase(g,f,ticket,item,n,12).reason,'missing_binding')
  for(const line of [{id:item,n,price:price+1},{id:item,n:-1,price}]){
    assert.equal(buyOrder(g,f,[line]),false)
  }
  assert.equal(checkout(g,order.key+'.'),false)
  assert.equal(stageLocalPurchase(g,f,ticket,item,n,13).reason,'price_conflict')
  assert.equal(stageLocalPurchase(g,f,ticket,item,-1,12).reason,'invalid_quantity')
  assert.deepEqual(accounting(g),before)
  // A full till was previously accepted by direct arithmetic. The owner
  // must now reject it without falling back to that old settlement.
  g.trades[f.id]={...ticket,float:2147483647}
  const full=accounting(g)
  assert.equal(checkout(g,order.key),false)
  assert.deepEqual(accounting(g),full)
  delete g.trades[f.id]
  // Discard a staged result, then refuse at the final inventory boundary.
  // The retry starts from the original stock and posts exactly once.
  const staged=stageLocalPurchase(g,f,ticket,item,n,12)
  assert.equal(staged.ok,true)
  const [purse,till]=staged.held.accounts
  assert.deepEqual([purse.posted,purse.available,till.posted],[40,28,ticket.float])
  assert.deepEqual([staged.held.pending.length,staged.held.receipts.length],[1,0])
  const exchangeBag=g.exchange,attempts=[]
  g.exchange=delta=>{attempts.push(copy(delta));return false}
  assert.equal(checkout(g,order.key),false)
  assert.deepEqual(accounting(g),before)
  assert(!Object.hasOwn(g.snapshot(),'counterJournal'))
  g.exchange=delta=>{attempts.push(copy(delta));return exchangeBag.call(g,delta)}
  assert.equal(checkout(g,order.key),true)
  delete g.exchange
  const paid=lastCounterReceipt(g)
  assert.deepEqual(attempts,[order.change,order.change])
  assert.deepEqual(paid,staged.receipt)
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  assert.deepEqual([paid.source,paid.sink,paid.item,paid.quantity,paid.amount],
    [JSON.stringify([planKey,g.mode,7]),f.id,item,n,12])
  assert.deepEqual([paid.reservedAt,paid.expectedRevision,paid.revision,paid.state],[0,1,2,'commit'])
  assert.deepEqual(paid.lines,[{wallet:'purse',amount:-12},{wallet:'till',amount:12}])
  assert.deepEqual([g.bag.coins,g.bag[item],g.stats.traded],[28,n,n])
  assert.deepEqual(g.trades[f.id],{...ticket,float:ticket.float+12,shelf:{...ticket.shelf,[item]:0}})
  const after=accounting(g)
  assert.equal(checkout(g,order.key),false)
  assert.deepEqual(accounting(g),after)
  const restored=await reopen(g)
  const recovered=restored.g.bag.coins
  assert.deepEqual(accounting(restored.g),after)
  assert.deepEqual(lastCounterReceipt(restored.g),paid)
  assert.notEqual(lastCounterReceipt(restored.g),paid)
  assert(Object.isFrozen(lastCounterReceipt(restored.g).lines[0]))
  assert.equal(acknowledged(restored.g,order.key,paid).next.revision,2)
  assert.equal(checkoutReceipt(restored.g,order.key+'.'),undefined)
  checkTampering(restored.g)
  assert.equal(lastCounterReceipt(g),paid)
  // A second product with remaining stock makes the same list attainable
  // again. Spending the first unit must not revive its old purchase button.
  const other=Object.keys(ticket.shelf).find(k=>k!==item&&ticket.shelf[k]>1)
  assert(other)
  g.shopping=[{id:other,kind:'item',n:1}]
  const first=counterOrder(g,f)
  assert.equal(checkout(g,first.key),true)
  const second=lastCounterReceipt(g)
  assert.deepEqual([second.reservedAt,second.expectedRevision,second.revision],[2,3,4])
  assert(g.exchange({[other]:-1}))
  const reload=await reopen(g)
  const next=counterOrder(reload.g,reload.f)
  assert.deepEqual(next.lines,first.lines)
  assert.notEqual(next.key,first.key)
  const consumed=accounting(reload.g)
  assert.deepEqual(lastCounterReceipt(reload.g),second)
  assert.equal(acknowledged(reload.g,first.key,second).next.revision,4)
  assert.equal(acknowledged(reload.g,order.key,paid).next.revision,4)
  assert.deepEqual(accounting(reload.g),consumed)
  // The ordinary buy button includes its seen offer. Losing its response
  // does not permit an extra unit, even when there is still stock.
  const match=counterPanel(reload.g).match(new RegExp('data-do="buy:'+other+':([^"]+)"'))
  assert(match)
  assert.equal(exchange(reload.g,other,false,match[1]),true)
  const third=lastCounterReceipt(reload.g)
  assert.equal(third.revision,6)
  assert.notEqual(lastCounterReceipt(reload.g).request,lastCounterReceipt(g).request)
  assert.equal(reload.g.bag.coins,28-2*costOf(other))
  assert.equal(reload.g.trades[f.id].shelf[other],ticket.shelf[other]-2)
  const button=await reopen(reload.g)
  const once=accounting(button.g)
  assert.equal(exchange(button.g,other,false,match[1]),false)
  assert.deepEqual(accounting(button.g),once)
  assert.deepEqual(acknowledged(button.g,match[1],third).next.receipts,[paid,second,third])
  const sale=quote(button.g,marketDay(button.g,button.f),other,true)
  assert.equal(sale.error,'')
  assert(exchange(button.g,other,true))
  assert.equal(button.g.bag.coins,once[0].coins+sale.amount)
  assert.deepEqual(lastCounterReceipt(button.g),third)
  const sold=await reopen(button.g)
  assert.equal(acknowledged(sold.g,match[1],third).next.accounts[0].posted,button.g.bag.coins)
  sold.g.clock+=1440
  acknowledged(sold.g,match[1],third)
  assert.equal(exchange(sold.g,other,false,match[1]),false)
  assert.deepEqual(lastCounterReceipt(sold.g),third)
  const morning=marketDay(sold.g,sold.f)
  const morningItem=Object.keys(morning.shelf).find(id=>!quote(sold.g,morning,id).error)
  assert(morningItem)
  assert(exchange(sold.g,morningItem))
  const freshBook=sold.g.snapshot().counterJournal.books.at(-1)
  assert.deepEqual([freshBook.day,freshBook.revision,freshBook.receipts.length],[ticket.day+1,2,1])
  assert.notEqual(freshBook.receipts[0].request,third.request)
  acknowledged(sold.g,match[1],third)
  validateSurvivor(copy(sold.g.snapshot()),seed)
  // Different products must still publish as a single native exchange.
  const basket=Object.entries(restored.g.trades[f.id].shelf).filter(([,count])=>count>0)
    .map(([id])=>({id,n:1,price:costOf(id)})).sort((a,b)=>a.price-b.price).slice(0,2)
  assert.equal(basket.length,2)
  assert.equal(buyOrder(restored.g,restored.f,basket),true)
  assert.deepEqual(lastCounterReceipt(restored.g),paid)
  assert.equal(restored.g.bag.coins,28-basket[0].price-basket[1].price)
  for(const {id} of basket)assert.equal(restored.g.trades[f.id].shelf[id],ticket.shelf[id]-1)
  const mixed=await reopen(restored.g)
  assert.deepEqual(lastCounterReceipt(mixed.g),paid)
  mixed.g.roadSeat='guest'
  assert.equal(checkoutReceipt(mixed.g,order.key),undefined)
  assert.equal(lastCounterReceipt(mixed.g),undefined)
  assert(!/data-do="buy:[^"]+:[^"]+"/.test(counterPanel(mixed.g)))
  const historical=copy(mixed.g.snapshot().counterJournal)
  const peerTicket=marketDay(mixed.g,mixed.f)
  const peerItem=Object.keys(peerTicket.shelf).find(id=>!quote(mixed.g,peerTicket,id).error)
  assert(peerItem)
  const peerCoins=mixed.g.bag.coins
  assert(exchange(mixed.g,peerItem))
  assert.equal(mixed.g.bag.coins,peerCoins-costOf(peerItem))
  assert.deepEqual(mixed.g.snapshot().counterJournal,historical)
  for(const marker of [{guest:true},{coopWorld:{}},{seatId:0},{serverReplica:true}]){
    assert.equal(stageLocalPurchase({...g,...marker},f,ticket,item,n,12).reason,'access_denied')
  }
  assert.equal(bindPostLedger({}, {}, {}, undefined).reason,'invalid_packet')
  return {seed,request:paid.request,input:staged.input,held:purse,receipt:paid,order:order.key,coins:[40,after[0].coins],
    float:[ticket.float,after[1][f.id].float],stock:[n,after[1][f.id].shelf[item]],
    recovered,stale:first.key,fresh:next.key,revisions:[paid.revision,second.revision,third.revision],
    retryEvents:checkoutReceipt(reload.g,order.key).events,sale:sale.amount}
}

async function observe(seed){
  const world=new World(seed,options)
  const {g,f}=visit(world),ticket=marketDay(g,f)
  const item=Object.keys(ticket.shelf).filter(k=>ticket.shelf[k]*costOf(k)===12).sort()[0]
  const n=ticket.shelf[item]
  assert(editList(g,'item~'+item+'~0~'+n))
  const order=counterOrder(g,f)
  assert.ok(counterPanel(g).includes('buyList:'+order.key))
  const command=menuAction('buyList',order.key),native=g.exchange
  const before=accounting(g)
  const quoteNow=counterQuote(g,f,ticket,item,n)
  assert.ok(quoteNow.ok)
  assert.deepEqual(quoteNow.context.pair,{game:source,atlas,pin:atlasPin,generator:world.generatorId})
  assert.equal(quoteNow.context.version.format,gameFormat)
  assert.equal(quoteNow.context.version.build,marketFiles.build)
  assert.equal(quoteNow.context.identity.entity,f.id)
  assert.equal(quoteNow.context.identity.planKey,viewWorldKey(seed,world.generatorId))
  assert.equal(quoteNow.context.price,12)
  assert.equal(stageLocalPurchase({...g},f,ticket,item,n,12).reason,'missing_provider')
  assert.equal(stageLocalPurchase(g,copy(f),ticket,item,n,12).reason,'binding_conflict')
  assert.equal(stageLocalPurchase(g,f,{...ticket,float:ticket.float+1},item,n,12).reason,'market_day_conflict')
  g.nonce++
  assert.equal(stageLocalPurchase(g,f,ticket,item,n,12).reason,'access_denied')
  g.nonce--
  for(const bad of [{...marketFiles,atlasPin:GENERATOR_ID},{...marketFiles,build:source},
    {...marketFiles,release:{...marketFiles.release,format:world.version}}]){
    const wrong=visit(world,null,bad)
    const balance=accounting(wrong.g)
    assert.equal(stageLocalPurchase(wrong.g,wrong.f,ticket,item,n,12).reason,'version_conflict')
    assert.equal(exchange(wrong.g,item),false)
    assert.deepEqual(accounting(wrong.g),balance)
  }
  g.exchange=()=>false
  assert.equal(action(g,command),false)
  assert.deepEqual(accounting(g),before)
  assert.equal(checkoutReceipt(g,order.key),undefined)
  // Stop a real exchange after just one half. A snapshot on the partial
  // path and the unwinding of a thrown exchange must both roll back.
  const prior=copy(g.snapshot()),bag=g.bag
  for(const debit of [true,false]){
    g.exchange=delta=>{
      assert.ok(native.call(g,debit?{coins:delta.coins}:{[item]:delta[item]}))
      if(!debit)g.snapshot()
      throw Error('interrupted supply')
    }
    try{assert.throws(()=>action(g,command),/Incomplete counter exchange/)}
    finally{delete g.exchange}
    assert.equal(g.bag,bag)
    assert.deepEqual(accounting(g),before)
    assert.equal(checkoutReceipt(g,order.key),undefined)
    assert.deepEqual(copy(g.snapshot()),prior)
    validateLocalCheckpoint(copy(g.snapshot()),seed)
  }
  let cut,calls=0
  g.exchange=delta=>{
    calls++
    assert.deepEqual(delta,order.change)
    assert.ok(native.call(g,delta))
    assert.equal(lastCounterReceipt(g),undefined)
    cut=copy(g.snapshot())
    throw Error('lost_after_exchange')
  }
  try{assert.throws(()=>action(g,command),/lost_after_exchange/)}
  finally{delete g.exchange}
  assert.equal(calls,1)
  assert.equal(cut.bag.coins,28)
  assert.equal(cut.bag[item],n)
  assert.equal(cut.trades[f.id].shelf[item],0)
  assert.equal(cut.trades[f.id].float,ticket.float+12)
  assert.equal(cut.stats.traded,n)
  const paid=lastCounterReceipt(g)
  assert.deepEqual(cut.counterJournal.books[0].receipts,[paid])
  acknowledged(g,order.key,paid)
  const {world:again,progress}=await restoreWorld(await exportRun(validateLocalCheckpoint(cut,seed)),options)
  const restored=visit(again,validateLocalCheckpoint(progress,seed))
  const active=restored.g
  acknowledged(active,order.key,paid)
  assert(active.give('coins',12))
  assert(active.exchange({[item]:-n}))
  assert.equal(acknowledged(active,order.key,paid).next.accounts[0].posted,40)
  active.clock+=1440
  const fresh=marketDay(active,restored.f)
  assert.equal(acknowledged(active,order.key,paid).next.accounts[1].posted,fresh.float)
  const other=Object.keys(fresh.shelf).find(id=>!quote(active,fresh,id).error)
  active.exchange=delta=>{
    assert.ok(native.call(active,delta))
    throw Error('dropped_without_snapshot')
  }
  try{assert.throws(()=>exchange(active,other),/dropped_without_snapshot/)}
  finally{delete active.exchange}
  const next=lastCounterReceipt(active)
  assert.notEqual(next.request,paid.request)
  const cold=await reopen(active)
  const expected=accounting(cold.g)
  cold.g.exchange=()=>assert.fail('A retry reached the bag')
  const answer=acknowledged(cold.g,order.key,paid)
  assert.equal(action(cold.g,command),false)
  assert.deepEqual(accounting(cold.g),expected)
  assert.deepEqual(lastCounterReceipt(cold.g),next)
  // Rewind one day on a world with two closed books. A native sale and
  // a mixed order must both stop before the pack or its ticket is edited.
  cold.g.clock-=1440
  const earlier=marketDay(cold.g,cold.f)
  assert.equal(earlier.day,1)
  assert.equal(cold.g.trades[cold.f.id].day,2)
  const sale=Object.keys(cold.g.bag).find(k=>!quote(cold.g,earlier,k,true).error)
  assert.ok(sale)
  const mixed=Object.keys(earlier.shelf).sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
    .map(id=>({id,n:1,price:costOf(id)}))
  assert.equal(mixed.length,2)
  assert.ok(mixed[0].price+mixed[1].price<=cold.g.bag.coins)
  assert.equal(exchange(cold.g,sale,true),false)
  assert.equal(buyOrder(cold.g,cold.f,mixed),false)
  assert.deepEqual(accounting(cold.g),expected)
  const rewound=await reopen(cold.g)
  assert.equal(rewound.g.day,1)
  assert.deepEqual(accounting(rewound.g),expected)
  rewound.g.clock+=1440
  assert.deepEqual(marketDay(rewound.g,rewound.f),cold.g.trades[cold.f.id])
  const saved=copy(cold.g.snapshot())
  assert.equal(saved.counterJournal.books.length,2)
  assert.equal(answer.next.accounts[0].posted,40-costOf(other))
  const changed=copy(saved)
  changed.counterJournal.books[0].receipts[0].lines[0].amount++
  assert.throws(()=>validateSurvivor(changed,seed),/counter purchases/)
  return {seed,item,n,calls,rewind:{sale,mixed,latest:rewound.g.trades[cold.f.id].day},coinsAtCut:cut.bag.coins,receiptAtCut:paid.amount,stockAtCut:cut.trades[f.id].shelf[item],
    dayTwoCoins:cold.g.bag.coins,priorDay:answer.receipt.request===paid.request,events:answer.events,
    books:saved.counterJournal.books.map(b=>[b.day,b.revision]),counter:f.id,
    pair:quoteNow.context.pair,version:quoteNow.context.version,identity:quoteNow.context.identity}
}

function kioskVisit(){
  const {seed,point,parcel}=buildingVisits.get('building-mall')
  const world=new World(seed,options),generator=world.generatorId,planKey=viewWorldKey(seed,generator)
  const feature=world.query(centerBox(point,128),19).find(f=>f.id===parcel)
  const [i,j]=centroid(feature.p).map(tile)
  const raw=new Land(world).generate(i,j,0,'explore'),transfer=[]
  packSectorObstacles(raw,transfer)
  const sector=structuredClone(raw,{transfer})
  assert.ok(validWorldResult({op:'tile',seed,generator,planKey,i,j,mode:'explore'},sector))
  if(sector.solids.boxes)sector.solids=unpackObstacles(sector.solids)
  const g=new Game({seed,generator,planKey,p:point,centre:point,town:world.home.name,yaw:0},
    {mode:'explore',nonce:7,testKit:false,marketFiles})
  g.integrate(sector)
  g.readyAtSpawn(false)
  const room=sector.rooms.find(r=>r.id===parcel)
  const shops=sector.containers.filter(f=>f.counter&&f.room===parcel)
  const stalls=room.fittings.filter(f=>f.type==='mallKiosk')
  assert.ok(shops.length>1&&shops.length===stalls.length)
  g.bag={coins:40}
  g.equip={}
  g.reindex()
  for(const [i,stall] of stalls.entries()){
    g.p=add(stall.p,normal(stall.u),1.717)
    g.y=room.y
    g.room=g.space.room(g.p,g.y)
    const f=localCounter(g)
    assert.equal(f,shops[i])
    const ticket=marketDay(g,f),item=Object.keys(ticket.shelf).find(id=>!quote(g,ticket,id).error)
    assert.ok(item)
    const answer=counterQuote(g,f,ticket,item,1)
    assert.ok(answer.ok)
    assert.equal(answer.context.identity.entity,f.id)
    if(!i){
      assert.ok(exchange(g,item))
      assert.equal(lastCounterReceipt(g).sink,f.id)
      assert.equal(g.bag.coins,40-costOf(item))
    }
  }
  assert.equal(g.snapshot().counterJournal.books.length,1)
  return {seed,parcel,shops:shops.length,receipt:lastCounterReceipt(g),coins:g.bag.coins}
}

function expectStale(g,f,purchase,label){
  const before=copy(g.snapshot()),bag=g.bag,ticket=g.trades[f.id],paid=lastCounterReceipt(g)
  let exchanges=0,notifications=0
  const published=publishCounterPurchase(g,purchase,()=>{
    exchanges++
    return g.exchange(purchase.delta)
  },()=>notifications++)
  assert.deepEqual([published,exchanges,notifications],[false,0,0],label)
  assert.equal(g.bag,bag)
  assert.equal(g.trades[f.id],ticket)
  assert.equal(lastCounterReceipt(g),paid)
  assert.deepEqual(copy(g.snapshot()),before)
}

async function mixedRace(seed){
  const {g,f}=visit(new World(seed,options))
  const lines=Object.keys(marketDay(g,f).shelf).map(id=>({id,n:1,price:costOf(id)}))
    .sort((a,b)=>a.price-b.price)
  // Open the real ticket first. A mixed order then edits that same object
  // without replacing the previous single-product purchase journal.
  assert.ok(exchange(g,lines[2].id))
  const paid=lastCounterReceipt(g),ticket=marketDay(g,f)
  const {id,price}=lines[0],other=lines[1].id,coins=g.bag.coins
  const basket=lines.slice(0,2),total=price+lines[1].price,limit=2147483647
  // Neither a full till nor one that can only take the first line may
  // touch the pack. A refusal must survive closing the shop and reloading.
  const exchangeBag=g.exchange
  let moves=0
  g.exchange=delta=>{moves++;return exchangeBag.call(g,delta)}
  for(const remaining of [0,total-1]){
    ticket.float=limit-remaining
    const before=accounting(g),snapshot=copy(g.snapshot())
    assert.equal(buyOrder(g,f,basket),false)
    assert.equal(moves,0)
    assert.deepEqual(accounting(g),before)
    assert.equal(lastCounterReceipt(g),paid)
    assert.deepEqual(copy(g.snapshot()),snapshot)
  }
  const refused=await reopen(g)
  assert.deepEqual(accounting(refused.g),accounting(g))
  ticket.float=limit-total
  const opening=copy(ticket)
  const staged=stageLocalPurchase(g,f,ticket,id,1,price)
  assert.ok(staged.ok,staged.reason)
  assert.ok(buyOrder(g,f,basket))
  assert.equal(moves,1)
  assert.equal(ticket.float,limit)
  assert.equal(g.trades[f.id],ticket)
  assert.equal(lastCounterReceipt(g),paid)
  assert.equal(g.bag.coins,coins-price-lines[1].price)
  assert.equal(ticket.float,opening.float+price+lines[1].price)
  for(const k of [id,other])assert.equal(ticket.shelf[k],opening.shelf[k]-1)
  expectStale(g,f,staged,'a newer mixed basket owns its till and stock')
  const closed=await reopen(g)
  assert.deepEqual(accounting(closed.g),accounting(g))
  return {seed,counter:f.id,purse:g.bag.coins,till:ticket.float,other,stock:ticket.shelf[other],
    revision:lastCounterReceipt(g).revision}
}

test('a stale single purchase cannot overwrite a mixed basket at the same counter',async()=>{
  assert.notEqual((await mixedRace('0')).counter,(await mixedRace('00')).counter)
})

// Capture real checkpoints from inside the native pack callback. Neither
// mixed orders nor sales should change the last single-product receipt.
async function interruptExchange(seed,selling){
  const {g,f}=visit(new World(seed,options))
  const [a,b,first]=Object.keys(marketDay(g,f).shelf).sort((a,b)=>costOf(a)-costOf(b))
  assert(exchange(g,first))
  const ticket=marketDay(g,f),paid=lastCounterReceipt(g),native=g.exchange
  assert(paid)
  let command,delta
  if(selling){
    const id='found_chefJacket',key='f3e9c8-plain'
    assert(g.give(id,3))
    g.equip={body:id}
    g.fabrics={[id]:{color:0x195388,pattern:'check',spares:[
      {color:0x812532,pattern:'stripe',n:1},{color:0xf3e9c8,pattern:'plain',n:1}]}}
    g.reindex()
    command=menuAction('sell',id,null,undefined,key)
    delta=quote(g,ticket,id,true,key).delta
  }else{
    for(const id of [a,b])assert(editList(g,'item~'+id+'~0~1'))
    const order=counterOrder(g,f)
    assert.equal(order.lines.length,2)
    command=menuAction('buyList',order.key)
    delta=order.change
  }
  const state=s=>copy([s.bag,s.trades,s.stats.traded,s.fabrics,s.equip,s.counterJournal])
  const prior=copy(g.snapshot())
  let refused,cut
  g.exchange=change=>{
    assert.deepEqual(change,delta)
    refused=g.snapshot()
    return false
  }
  try{assert.equal(action(g,command),false)}
  finally{delete g.exchange}
  assert.deepEqual(state(refused),state(prior))

  // A lone cash or goods move must roll back before it can be written.
  for(const coins of [true,false]){
    g.exchange=change=>{
      assert(native.call(g,Object.fromEntries(Object.entries(change).filter(([k])=>(k==='coins')===coins))))
      g.snapshot()
    }
    try{assert.throws(()=>action(g,command),/Incomplete counter exchange/)}
    finally{delete g.exchange}
    assert.deepEqual(copy(g.snapshot()),prior)
  }

  g.exchange=change=>{
    assert(native.call(g,change))
    cut=g.snapshot()
    assert.deepEqual(state(g.snapshot()),state(cut))
    throw Error('lost acknowledgement')
  }
  try{assert.throws(()=>action(g,command),/lost acknowledgement/)}
  finally{delete g.exchange}
  assert.equal(g.trades[f.id],ticket)
  assert.equal(lastCounterReceipt(g),paid)
  assert.deepEqual(state(cut),state(g.snapshot()))
  assert.deepEqual(state(refused),state(prior))
  const before=prior.trades[f.id]
  assert.equal(cut.bag.coins,prior.bag.coins+delta.coins)
  assert.equal(cut.trades[f.id].float,before.float-delta.coins)
  assert.equal(cut.stats.traded,prior.stats.traded+(selling?1:2))
  const shelf={...before.shelf}
  for(const [id,n] of Object.entries(delta))if(id!=='coins'){
    assert.equal(cut.bag[id],(prior.bag[id]||0)+n)
    if(!selling)shelf[id]-=n
  }
  assert.deepEqual(cut.trades[f.id].shelf,shelf)
  if(selling){
    const saved=cut.fabrics[cut.equip.body]
    assert.equal(saved.color,0x195388)
    assert.deepEqual(saved.spares,[{color:0x812532,pattern:'stripe',n:1}])
  }
  for(const [save,retry] of [[refused,true],[cut,false]]){
    const {world,progress}=await restoreWorld(await exportRun(validateLocalCheckpoint(copy(save),seed)),options)
    const cold=visit(world,validateLocalCheckpoint(progress,seed)).g
    assert.deepEqual(state(cold.snapshot()),state(save))
    assert.equal(action(cold,command),retry)
    assert.deepEqual(state(cold.snapshot()),state(cut))
    assert.equal(action(cold,command),false)
    assert.deepEqual(state(cold.snapshot()),state(cut))
  }
  return f.id
}

test('mixed checkouts and selected spare sales checkpoint every payment with its goods',async()=>{
  for(const selling of [false,true]){
    const first=await interruptExchange('0',selling)
    const second=await interruptExchange('00',selling)
    assert.notEqual(first,second)
  }
})

function checkoutChanges(seed){
  const world=new World(seed,options),{g,f}=visit(world)
  const [item,other,sold]=Object.keys(marketDay(g,f).shelf).sort((a,b)=>costOf(a)-costOf(b))
  const price=costOf(item),refusals=[]
  const stage=()=>{
    const purchase=stageLocalPurchase(g,f,marketDay(g,f),item,1,price)
    assert.ok(purchase.ok,purchase.reason)
    return purchase
  }
  function change(label,apply,undo){
    const staged=stage()
    apply()
    try{expectStale(g,f,staged,label)}
    finally{undo()}
    // Restoring an old value cannot revive a refused publication.
    expectStale(g,f,staged,label+' after restoring the value')
    refusals.push(label)
  }
  // A ticket returned by marketDay can still be provisional.
  const opening=marketDay(g,f)
  change('new ticket',()=>{g.trades[f.id]=copy(opening)},()=>{delete g.trades[f.id]})
  assert.ok(exchange(g,sold))
  const paid=lastCounterReceipt(g),ticket=g.trades[f.id],shelf=ticket.shelf
  const sale=quote(g,ticket,sold,true),coins=g.bag.coins,till=ticket.float
  const earlier=stage()
  assert.ok(exchange(g,sold,true))
  assert.equal(lastCounterReceipt(g),paid)
  assert.equal(ticket.float,till-sale.amount)
  assert.equal(g.bag.coins,coins+sale.amount)
  expectStale(g,f,earlier,'a completed sale')
  const bag=g.bag,at=g.p,room=g.room
  change('ticket replaced',()=>{g.trades[f.id]=copy(ticket)},()=>{g.trades[f.id]=ticket})
  change('shelf replaced',()=>{ticket.shelf={...shelf}},()=>{ticket.shelf=shelf})
  change('stack',()=>shelf[item]--,()=>shelf[item]++)
  change('other stock',()=>shelf[other]--,()=>shelf[other]++)
  change('till',()=>ticket.float++,()=>ticket.float--)
  change('price',()=>prices[item]++,()=>prices[item]--)
  change('purse',()=>assert.ok(g.give('coins',1)),()=>assert.ok(g.exchange({coins:-1})))
  for(const id of [item,other]){
    change('bag '+id,()=>assert.ok(g.give(id,1)),()=>assert.ok(g.exchange({[id]:-1})))
  }
  change('pack replaced',()=>{g.bag={...bag}},()=>{g.bag=bag})
  change('out of reach',()=>{
    g.p=world.home.p
    g.room=g.space.room(g.p,g.y)
    assert.notEqual(localCounter(g),f)
  },()=>{g.p=at;g.room=room})
  change('payer replaced',()=>g.nonce++,()=>g.nonce--)
  change('another seat',()=>{g.roadSeat='guest'},()=>{delete g.roadSeat})
  change('new day',()=>{g.clock+=1440},()=>{g.clock-=1440})
  const before=accounting(g)
  assert.equal(publishCounterPurchase(g,stage(),()=>false,()=>assert.fail('notice on refusal')),false)
  assert.deepEqual(accounting(g),before)
  // A streamed replacement has the same generated ID and position. Its
  // freshly integrated fixture must obtain a new approval of its own.
  const displaced=stage()
  g.integrate(new Land(world).generate(...world.home.p.map(tile),0))
  g.room=g.space.room(g.p,g.y)
  assert.equal(localCounter(g)?.id,f.id)
  assert.notEqual(localCounter(g),f)
  expectStale(g,f,displaced,'counter streamed out and back')
  const available=g.bag.coins,openingFloat=ticket.float,count=shelf[item]
  assert.ok(exchange(g,item))
  assert.equal(lastCounterReceipt(g).revision,paid.revision+2)
  assert.equal(g.bag.coins,available-price)
  assert.equal(g.trades[f.id].float,openingFloat+price)
  assert.equal(g.trades[f.id].shelf[item],count-1)
  validateLocalCheckpoint(copy(g.snapshot()),seed)
  return {seed,item,sold,refusals,price,revision:lastCounterReceipt(g).revision}
}

test('publication rechecks the live ticket, full pack, current price, payer and reach before exchange',()=>{
  for(const seed of ['0','00'])checkoutChanges(seed)
})

async function exchangeGuard(seed){
  const {g,f}=visit(new World(seed,options))
  const [item,other,sold]=Object.keys(marketDay(g,f).shelf).sort((a,b)=>costOf(a)-costOf(b))
  assert.ok(exchange(g,sold))
  const ticket=g.trades[f.id],paid=lastCounterReceipt(g),before=copy(g.snapshot())
  const stage=()=>stageLocalPurchase(g,f,ticket,item,1,costOf(item))
  // Even a checkpoint taken from within the pack operation must never
  // publish an older ticket or leave a debit without a receipt.
  const stale=stage()
  let cut,notified=0
  assert.ok(stale.ok)
  assert.equal(publishCounterPurchase(g,stale,()=>{
    assert.ok(g.exchange(stale.delta))
    ticket.float++
    cut=copy(g.snapshot())
  },()=>notified++),false)
  assert.equal(notified,0)
  assert.equal(lastCounterReceipt(g),paid)
  assert.equal(g.trades[f.id],ticket)
  assert.equal(ticket.float,before.trades[f.id].float+1)
  assert.deepEqual(cut.bag,before.bag)
  assert.deepEqual(cut.trades[f.id],ticket)
  assert.deepEqual(cut.counterJournal,before.counterJournal)
  assert.deepEqual(copy(g.snapshot()),cut)
  validateLocalCheckpoint(cut,seed)
  // The debit and requested stack alone cannot prove that the pack
  // applied the agreed delta. An extra product cannot be free.
  const extra=stage()
  assert.ok(extra.ok)
  assert.equal(publishCounterPurchase(g,extra,
    ()=>g.exchange({...extra.delta,[other]:1}),()=>notified++),false)
  assert.equal(notified,0)
  assert.deepEqual(copy(g.snapshot()),cut)
  // Ordinary pack expiry during a real exchange remains legitimate.
  assert.ok(g.give('apple'))
  g.perishable.apple=g.clock
  // A callback cannot run the unjournalled native branch inside the
  // critical section. Both routes must work normally after publication.
  const fresh=stage(),mixed=[other,sold].map(id=>({id,price:costOf(id),n:1}))
  assert.ok(fresh.ok)
  const till=ticket.float,count=ticket.shelf[other]
  const nested=[]
  assert.ok(publishCounterPurchase(g,fresh,()=>{
    assert.ok(g.exchange(fresh.delta))
    nested.push(exchange(g,sold,true),buyOrder(g,f,mixed))
    // A retained preview must never supply later edits to committed stock.
    Reflect.set(fresh.ticket,'float',till)
    Reflect.set(fresh.ticket.shelf,other,0)
  },()=>notified++))
  assert.deepEqual(nested,[false,false])
  assert.equal(notified,1)
  assert.ok(!g.bag.apple)
  assert.equal(g.bag.spoiled,1)
  assert.equal(g.trades[f.id].float,till+costOf(item))
  assert.equal(g.trades[f.id].shelf[other],count)
  assert.notEqual(g.trades[f.id].shelf,fresh.ticket.shelf)
  assert.equal(lastCounterReceipt(g).revision,paid.revision+2)
  expectStale(g,f,fresh,'the same authorisation cannot publish again')
  assert.ok(exchange(g,sold,true))
  assert.ok(buyOrder(g,f,mixed))
  const restored=await reopen(g)
  assert.deepEqual(accounting(restored.g),accounting(g))
  return {seed,nested,notified,revision:lastCounterReceipt(restored.g).revision,
    purse:restored.g.bag.coins,till:restored.g.trades[f.id].float}
}

test('a checkpoint retries the live quote and prevents nested sales until the pack has settled',async()=>{
  for(const seed of ['0','00'])await exchangeGuard(seed)
})

test('ground-floor mall racks retain their individual counter identities across worker transfer',()=>{
  kioskVisit()
})

test('a native bag exchange survives a dropped reply, top-up, item use, restock and cold reload',async()=>{
  const rows=[]
  for(const seed of ['0','00'])rows.push(await observe(seed))
  assert.notEqual(rows[0].counter,rows[1].counter)
  for(const row of rows.toReversed())assert.deepEqual(await observe(row.seed),row)
})

test('A-CASH.B02 binds a native checkout to one posted purchase across failure, retry and reload',async t=>{
  const observations=[]
  for(const seed of ['0','00']){
    const result=await exercise(seed)
    observations.push(result)
    t.diagnostic(JSON.stringify(result))
  }
  assert.notEqual(observations[0].request,observations[1].request)
  for(const row of observations.toReversed())assert.deepEqual(await exercise(row.seed),row)
})

test('one opaque request can belong to separate buyer and deposit journals without crossing receipts',async t=>{
  const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  const host=member=>({member,pair,authority:'host',access:true})
  for(const seed of ['0','00']){
    const world=new World(seed,options)
    const site=depositSite(world)
    assert(site.ok)
    const {g,f}=visit(world)
    const ticket=marketDay(g,f)
    const item=Object.keys(ticket.shelf).filter(k=>ticket.shelf[k]*costOf(k)===12).sort()[0]
    const n=ticket.shelf[item]
    assert(editList(g,'item~'+item+'~0~'+n))
    assert(openDeposits(g).ok)
    const before=stageLocalPurchase(g,f,ticket,item,n,12)
    // Use the same opaque request ID in the two independent authority scopes.
    const request=before.input.request
    const bank=(game,phase,amount=5,key=request)=>depositCoins(game,site,{phase,request:key,amount,role:site.role},host(game))
    assert(bank(g,'reserve').ok)
    const order=counterOrder(g,f)
    assert.equal(order.total,12)
    assert.equal(g.bag.coins,35)
    assert(checkout(g,order.key))
    const paid=lastCounterReceipt(g)
    assert.deepEqual(paid,before.receipt)
    assert.equal(paid.amount,12)
    assert.equal(paid.wallet,'purse')
    const pending=depositBalance(g)
    assert.deepEqual([pending.pocket,pending.available,pending.pending.amount],[28,23,5])
    const reopened=await reopen(g)
    const next=reopened.g
    assert(validDeposits(next))
    assert.deepEqual(depositBalance(next),pending)
    const decision=acknowledged(next,order.key,paid)
    assert.equal(decision.next.accounts[0].posted,23)
    const post=bank(next,'commit')
    assert(post.ok)
    assert.equal(post.receipt.wallet,'pocket')
    assert.equal(post.receipt.request,paid.request)
    assert.equal(bank(next,'commit').events.length,0)
    assert.deepEqual([next.bag.coins,depositBalance(next).protected],[23,5])
    const closed=await reopen(next)
    assert.deepEqual(lastCounterReceipt(closed.g),paid)
    assert.deepEqual(acknowledged(closed.g,order.key,paid).events,[])
    assert(bank(closed.g,'reserve',5,'another').ok)
    assert.equal(closed.g.bag.coins,18)
    assert(bank(closed.g,'cancel',5,'another').ok)
    assert.equal(closed.g.bag.coins,23)
    const snapshot=copy(closed.g.snapshot())
    assert.equal(snapshot.counterJournal.books[0].receipts.length,1)
    assert.equal(snapshot.depositAccount.receipts.length,2)
    const bad=copy(snapshot)
    bad.counterJournal.books[0].receipts[0]=copy(snapshot.depositAccount.receipts[0])
    assert.throws(()=>validateSurvivor(bad,seed),/counter purchases/)
    const inverse=copy(snapshot)
    inverse.depositAccount.receipts[0]=copy(snapshot.counterJournal.books[0].receipts[0])
    assert.throws(()=>validateSurvivor(inverse,seed),/deposit account/)
    t.diagnostic(JSON.stringify({seed,item,availableBefore:35,heldAtBank:5,bought:n,price:paid.amount,
      availableAfter:closed.g.bag.coins,protected:depositBalance(closed.g).protected,
      checkoutWallet:paid.wallet,bankWallet:post.receipt.wallet,retryEvents:decision.events,
      purchaseReceipts:snapshot.counterJournal.books[0].receipts.length,bankReceipts:snapshot.depositAccount.receipts.length}))
  }
})

// The last portion can turn between a shop preview and the native pack
// exchange. Compost then occupies the old slot and fresh stock needs another.
function fullPackExpiry(seed){
  const {g}=visit(new World(seed,options))
  const data=g.space.sectors.values().next().value
  for(const room of data.rooms){
    const counter=room.fittings.find(f=>f.counter)
    const entry=data.doors.find(d=>d.id===room.id)
    if(!counter||!entry)continue
    const grid=walkingGrid(room,add(room.door,entry.out,-.87))
    if(!grid.walk(room.fittings))continue
    const p=grid.approach(counter)
    if(!p)continue
    g.p=p
    g.y=room.y
    g.room=g.space.room(g.p,g.y)
    const f=localCounter(g)
    if(!f)continue
    const ticket=marketDay(g,f)
    const item=Object.keys(ticket.shelf).find(id=>items[id].perish&&stackSize(id)>1)
    if(!item||!counterQuote(g,f,ticket,item,1).ok)continue
    assert.ok(g.give(item))
    // A partial transfer can silently renew the old portion. The resulting
    // spendable balance and product count alone would look unchanged.
    g.perishable[item]=g.clock
    const unpaid=stageLocalPurchase(g,f,ticket,item,1,costOf(item))
    assert.ok(unpaid.ok)
    const held=copy(g.snapshot())
    assert.throws(()=>publishCounterPurchase(g,unpaid,()=>{
      assert.ok(g.exchange({[item]:1}))
      g.snapshot()
    },()=>assert.fail('no paid goods')),/Incomplete counter exchange/)
    assert.deepEqual(copy(g.snapshot()),held)
    g.perishable[item]=g.clock+1
    for(const id of ['thread','cell','matches','soap','rag','seed','scrap','bandage','tape','wire']){
      assert.ok(g.give(id))
    }
    fillPockets(g)
    assert.equal(packing(g).used,120)
    const price=costOf(item),purchase=stageLocalPurchase(g,f,ticket,item,1,price)
    assert.ok(purchase.ok)
    assert.equal(quote(g,ticket,item).error,'')
    assert.ok(editList(g,'item~'+item+'~0~2'))
    g.clock++
    const before=copy(g.snapshot())
    assert.equal(exchange(g,item),false)
    assert.match(quote(g,ticket,item).error,/Pockets full/)
    const order=counterOrder(g,f)
    assert.match(order.error,/Pockets full/)
    assert.equal(checkout(g,order.key),false)
    assert.equal(buyOrder(g,f,[{id:item,n:1,price}]),false)
    assert.equal(publishCounterPurchase(g,purchase,()=>assert.fail('no exchange space'),
      ()=>assert.fail('no completed purchase')),false)
    assert.deepEqual(copy(g.snapshot()),before)
    assert.ok(g.exchange({wire:-1}))
    assert.ok(exchange(g,item))
    assert.equal(g.bag.spoiled,1)
    assert.equal(g.bag[item],1)
    assert.ok(g.perishable[item]>g.clock)
    assert.equal(g.bag.coins,40-price)
    assert.equal(lastCounterReceipt(g).revision,2)
    validateLocalCheckpoint(copy(g.snapshot()),seed)
    return {seed,shop:f.id,item,price}
  }
  assert.fail('No generated counter with perishable food')
}

test('the last expired portion frees no room for a fresh checkout',()=>{
  for(const seed of ['00','0'])fullPackExpiry(seed)
})

// Native multi-product orders stay a single exchange. Moving the new
// supplies out of the pack can recreate every line of the old order.
function staleBasket(seed){
  const {g,f}=visit(new World(seed,options))
  const ticket=marketDay(g,f)
  const cart=Object.keys(ticket.shelf).filter(id=>ticket.shelf[id]>1)
    .sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
  assert.equal(cart.length,2)
  for(const id of cart)assert.ok(editList(g,'item~'+id+'~0~1'))
  const order=counterOrder(g,f)
  assert.equal(order.lines.length,2)
  assert.ok(checkout(g,order.key))
  assert.ok(g.exchange(Object.fromEntries(cart.map(id=>[id,-1]))))
  const current=counterOrder(g,f)
  assert.deepEqual(current.lines,order.lines)
  assert.notEqual(current.key,order.key)
  const before=copy(g.snapshot())
  assert.equal(checkout(g,order.key),false)
  assert.deepEqual(copy(g.snapshot()),before)
  assert.ok(checkout(g,current.key))
  assert.equal(g.bag.coins,40-2*order.total)
  for(const id of cart)assert.equal(g.trades[f.id].shelf[id],ticket.shelf[id]-2)
  assert.equal(lastCounterReceipt(g),undefined)
  validateLocalCheckpoint(copy(g.snapshot()),seed)
  return {seed,cart,once:before.bag.coins,renewed:g.bag.coins}
}

test('an old mixed order cannot redeem a restored shopping list',()=>{
  for(const seed of ['00','0'])staleBasket(seed)
})

// Do not serialize the checkpoints until a later basket has mutated the
// live shelf in place. A clone made by the test at capture time hides a
// missing snapshot boundary in the native exporter.
async function retainedCounter(seed){
  const {g,f}=visit(new World(seed,options))
  const opening=marketDay(g,f)
  const [a,b]=Object.keys(opening.shelf).filter(id=>opening.shelf[id]>1)
    .map(id=>({id,n:1,price:costOf(id)})).sort((x,y)=>x.price-y.price)
  const button=()=>counterPanel(g).match(new RegExp('data-do="buy:'+a.id+':([^"]+)"'))[1]
  const inventory=s=>({bag:s.bag,perishable:s.perishable,stats:s.stats,trades:s.trades,
    deck:s.deck,finds:s.finds})
  const capture=()=>({raw:g.snapshot(),expected:copy(inventory(g)),records:copy(g.records)})

  const empty=capture(),firstButton=button()
  assert.ok(exchange(g,a.id,false,firstButton))
  const first=lastCounterReceipt(g)
  assert.ok(g.give('apple'))
  g.perishable.apple=g.clock+1
  assert.ok(g.give('apple'))
  const before=capture(),nextButton=button()
  assert.ok(Array.isArray(g.perishable.apple))
  g.clock++
  assert.ok(exchange(g,a.id,false,nextButton))
  const second=lastCounterReceipt(g),after=capture()
  assert.equal(g.bag.spoiled,1)
  assert.equal(g.bag.apple,1)
  assert.deepEqual([first.revision,second.revision],[2,4])

  const active=g.trades[f.id]
  assert.ok(buyOrder(g,f,[a,b]))
  assert.equal(g.trades[f.id],active)
  assert.ok(g.give('apple'))
  assert.equal(g.stats.traded,4)
  const live=copy(inventory(g))
  const cuts=[]
  for(const [entry,receipts] of [[empty,[]],[before,[first]],[after,[first,second]]]){
    const {raw,expected}=entry
    const state=validateLocalCheckpoint(JSON.parse(JSON.stringify(raw)),seed)
    assert.deepEqual(copy(inventory(state)),expected)
    assert.deepEqual(state.records,entry.records)
    assert.equal(state.bag.coins,40-receipts.length*a.price)
    assert.deepEqual(state.counterJournal?.books[0].receipts??[],receipts)
    assert.equal(raw.cache,g.cache)
    if(receipts.length){
      assert.notEqual(raw.trades[f.id].shelf,g.trades[f.id].shelf)
      assert.equal(state.trades[f.id].shelf[a.id],opening.shelf[a.id]-receipts.length)
      assert.equal(state.trades[f.id].shelf[b.id],opening.shelf[b.id])
      assert.equal(state.trades[f.id].float,opening.float+receipts.length*a.price)
    }else{
      assert.equal(state.trades[f.id],undefined)
      assert.equal(state.counterJournal,undefined)
    }
    const {world,progress}=await restoreWorld(await exportRun(state),options)
    // Entering the store on restore can append its first visit to the log.
    assert.deepEqual(progress.records,entry.records)
    const restored=visit(world,validateLocalCheckpoint(progress,seed)).g
    assert.deepEqual(copy(inventory(restored)),expected)
    assert.deepEqual(restored.snapshot().counterJournal,state.counterJournal)
    assert.deepEqual(lastCounterReceipt(restored),receipts.at(-1))
    if(receipts.length)acknowledged(restored,firstButton,first)
    if(receipts.length===2)acknowledged(restored,nextButton,second)
    else assert.equal(checkoutReceipt(restored,nextButton),undefined)
    cuts.push({coins:restored.bag.coins,units:restored.stats.traded??0,revision:lastCounterReceipt(restored)?.revision??0})
  }
  assert.deepEqual(copy(inventory(g)),live)
  return {seed,site:f.id,cuts,live:g.bag.coins}
}

test('raw checkpoints keep their shelf, expiry, balances and receipts together through a later purchase',async()=>{
  for(const seed of ['00','0'])await retainedCounter(seed)
})

test('a retained solo pack stays paired with its camp and loose stock until encoding',async()=>{
  for(const seed of ['0','00']){
    const world=new World(seed,options),{home}=world
    const start={seed,p:home.p,centre:home.p,town:home.name,yaw:0,
      generator:world.generatorId,planKey:viewWorldKey(seed)}
    const g=new Game(start,{mode:'explore',nonce:12,testKit:false,marketFiles})
    g.integrate(new Land(world).generate(...home.p.map(tile),0,'explore','coarse',g.nonce))
    g.readyAtSpawn(false)
    const kit=g.drops.find(d=>d.id==='drop/camp-kit')
    assert.ok(kit)
    g.p=kit.p.slice()
    g.reveal(kit)
    const before=g.snapshot()
    assert.equal(before.cache,g.cache)
    assert.equal(action(g,packAction('take','wall',kit,false,1)),true)
    assert.equal(g.bag.wall,1)
    const packed=g.snapshot()
    assert.equal(g.drop('bandage',1),true)
    const loose=g.drops.at(-1)
    const dropped=g.snapshot()
    assert.equal(action(g,packAction('take','bandage',loose,false,1)),true)
    assert.equal(g.bag.bandage,2)
    assert.ok(!g.drops.includes(loose))

    for(const [raw,wall,bandages,looseCount] of [[before,0,2,0],[packed,1,2,0],[dropped,1,1,1]]){
      const saved=validateLocalCheckpoint(copy(raw),seed)
      const {progress}=await restoreWorld(await exportRun(saved),options)
      const checked=validateSurvivor(progress,seed)
      assert.equal(checked.bag.wall??0,wall)
      assert.equal(checked.cache[kit.id].wall??0,1-wall)
      assert.equal(checked.bag.bandage,bandages)
      assert.equal(checked.cache[loose.id]?.bandage??0,looseCount)
      assert.equal(checked.drops.filter(d=>d.id===loose.id).length,looseCount)
      assert.equal(checked.serial,looseCount)
    }
  }
})
