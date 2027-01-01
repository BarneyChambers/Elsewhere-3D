import test from 'node:test'
import {mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {openWorldStore} from '../tools/world-store.mjs'
import {fileURLToPath} from 'node:url'
import {checkBuildPin,git} from '../tools/pin.mjs'
import {MessageChannel,Worker} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game,gameFormat} from '../src/game.js'
import {add,centerBox,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {walkingGrid} from '../src/floor-space.js'
import {buyOrder,costOf,localCounter,marketDay,quote} from '../src/trade.js'
import {displayedOrder} from './counter-button.mjs'
import {counterPanel} from '../src/trade-panel.js'
import {action,menuAction} from '../src/server-actions.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {roomCounterAction} from '../src/stock/room-counter.js'
import {lastCounterReceipt,purchaseKey,seatCounterBook} from '../src/stock/counter-binding.js'

import {CoopSession} from '../src/coop-session.js'
import {confirmCounter} from '../src/stock/room-receipt.js'
import {encodeFrame,applyFrame} from '../src/server-frame.js'
import {stageLocalPurchase} from '../src/stock/counter-binding.js'
import {editList} from '../src/shopping.js'
import {counterOrder} from '../src/stock/checkout.js'
import {packing} from '../src/packing.js'
import {fillPockets} from './fixture.mjs'
const options={cacheScale:.06}
const atlasPin=checkBuildPin()
const atlas=git(fileURLToPath(new URL('../Elsewhere/',import.meta.url)),'rev-parse','HEAD')
const source=git(fileURLToPath(new URL('../',import.meta.url)),'rev-parse','HEAD')
const files={atlasPin,release:{source,atlas,format:gameFormat,generator:GENERATOR_ID}}

function approach(g,data,room){
  const entry=data.doors.find(d=>d.id===room.id)
  const grid=walkingGrid(room,add(room.door,entry.out,-.87))
  assert(grid.walk(room.fittings))
  g.p=grid.approach(room.fittings.find(f=>f.counter))
  g.y=room.y
  g.room=g.space.room(g.p,g.y)
  const f=localCounter(g)
  assert.equal(f?.id,room.id+'/shelf')
  return f
}

// Use the same real merchant survey as the solo checkout. The server
// binds the seat before its terrain arrives. The client gets no grant.
function visit(world,shared,role,checkpoint,files){
  const {seed,home}=world
  const saved=checkpoint&&restoreState(shared.settings,checkpoint.personal[role],checkpoint.shared,role)
  const data=new Land(world).generate(...home.p.map(tile),0)
  const generator=world.generatorId,planKey=viewWorldKey(seed,generator)
  const g=new Game({seed,generator,planKey,p:home.p,centre:home.p,town:home.name,yaw:0},
    {mode:'explore',nonce:7,testKit:false,saved,marketFiles:files})
  if(shared){g.seatId=role;shared.bind(role,g)}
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
    g.bag={coins:40}
    g.equip={}
    g.reindex()
    approach(g,data,data.rooms.find(r=>r.id===shop.id))
  }
  const f=localCounter(g)
  assert(f)
  return {g,f,data}
}

function persist(shared){
 const snapshot=shared.captureGroup()
 const {rows,sharedText}=prepareCheckpoint(shared.settings,snapshot.personal,snapshot.shared)
 return {shared:JSON.parse(sharedText),personal:Object.fromEntries(Object.entries(rows)
  .map(([seat,row])=>[seat,JSON.parse(row.text)]))}
}
// The receipt books move on a return visit. Independent host commitments
// remain in purchase order, including one commitment per mixed checkout.
function counterReturn(world,room,g,data,files){
 const first=g.room.id,other=data.rooms.find(r=>r.id!==first&&r.counter&&!r.level)
 const latest=(save,receipt)=>{
  const {personal,shared}=save,settings=room.settings
  const cold=new SharedState(settings,shared)
  const {g:buyer}=visit(world,cold,'host',save,files)
  assert.deepEqual(lastCounterReceipt(buyer),receipt)
  const changed=structuredClone(personal.host),journal=changed.roomCounter.journal
  journal.books.reverse()
  journal.latest=journal.books.at(-1).receipts.at(-1).request
  assert.notEqual(journal.latest,receipt.request)
  assert.throws(()=>validateGroup(settings,{...personal,host:changed},shared))
  assert.throws(()=>restoreState(settings,changed,shared,'host'))
 }
 const second=approach(g,data,other)
 const stock=marketDay(g,second)
 const ids=Object.keys(stock.shelf).filter(id=>!g.bag[id]&&!quote(g,stock,id).error)
   .sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
 assert.equal(ids.length,2)
 for(const id of ids)assert.ok(editList(g,'item~'+id+'~0~1'))
 const mixed=roomCounterAction(room,'host',menuAction('buyList',counterOrder(g,second).key))
 assert.ok(mixed.ok&&!mixed.replayed&&mixed.receipt.order.length===2)
 latest(persist(room),mixed.receipt.order.at(-1))
 const back=approach(g,data,data.rooms.find(r=>r.id===first))
 const ticket=marketDay(g,back),item=Object.keys(ticket.shelf).find(k=>!quote(g,ticket,k).error)
 const buy=menuAction('buy',item,undefined,undefined,purchaseKey(g,back,ticket,item))
 const paid=roomCounterAction(room,'host',buy)
 assert.ok(paid.ok&&!paid.replayed)
 const saved=persist(room)
 latest(saved,paid.receipt)
 // Older hosts retained just the other counter's mixed basket.
 const {host}=saved.personal,orders=saved.shared.roomOrders
 orders.host=orders.host.purchases.filter(row=>row.length===4)
 host.roomCounter.checkouts=orders.host.length
 delete host.roomTradeSeat
 assert.ok(restoreState(room.settings,host,saved.shared,'host'))
}

// The transport captures JSON packets only. The ordinary client owns
// command sequencing and the actual game replica applies its frame.
function observer(world,files,role){
 const packets=[],client=new CoopSession({})
 const view=visit(world,null,role,null,files)
 Object.assign(client,{dedicated:true,durable:true,state:'online',role,counterVersion:1,
   simReady:true,room:world.seed,ws:{readyState:1,bufferedAmount:0,send:s=>packets.push(JSON.parse(s))}})
 client.prepare(view.g)
 client.attach(view.g,()=>{})
 return {client,view:view.g,packets}
}
function exercise(seed,files){
 const settings={seed,nonce:7,mode:'explore'}
 const shared=new SharedState(settings)
 const world=new World(seed,options)
 const {g,f}=visit(world,shared,'host',null,files)
 const {g:b,f:h}=visit(world,shared,'guest',null,files)
 assert.equal(h.id,f.id)
 assert.equal(g.trades,b.trades)
 const ticket=marketDay(g,f)
 const item=Object.keys(ticket.shelf).find(k=>ticket.shelf[k]===1&&!quote(g,ticket,k).error)
 assert(item)
 function click(who,site){
  const token=purchaseKey(who,site,ticket,item)
  assert.ok(counterPanel(who).includes('data-do="buy:'+item+':'+token+'"'))
  return displayedOrder(who,'buy:'+item+':'+token)
 }
 const {client,view,packets}=observer(world,files,'host')
 const host=click(view,localCounter(view)),guest=click(b,h)
 assert.ok(client.command(host))
 const sent=packets.at(-1)
 assert.equal(sent.type,'action')
 assert.equal(client.command(host),false)
 assert.notEqual(host.dye,guest.dye)
 const price=costOf(item)
 assert.equal(roomCounterAction(shared,'host',{...sent.data,counterRead:true}).reason,'unconfirmed')
 const invalid=roomCounterAction(shared,'host',{...sent.data,offer:sent.data.offer+'x'})
 assert.equal(invalid.ok,false)
 assert.equal(g.bag.coins,40)
 const once=roomCounterAction(shared,'host',sent.data)
 assert.ok(once.ok,once.reason+': '+JSON.stringify(g.messages.at(-1)))
 assert.equal(once.receipt.amount,price)
 assert.equal(g.bag[item],1)
 assert.equal(g.bag.coins,40-price)
 assert.equal(g.trades[f.id].float,ticket.float+price)
 assert.equal(g.trades[f.id].shelf[item],0)
 const lost=roomCounterAction(shared,'guest',guest)
 assert.equal(lost.ok,false)
 assert.equal(b.bag.coins,40)
 assert.equal(b.bag[item],undefined)
 const competitor=b.bag.coins
 const saved=persist(shared)
 const refused=(slot,role)=>{
  assert.throws(()=>validateGroup(settings,slot.personal,slot.shared))
  assert.throws(()=>restoreState(settings,slot.personal[role],slot.shared))
 }
 const lostSingle=structuredClone(saved)
 delete lostSingle.personal.host.roomCounter
 refused(lostSingle,'host')
 delete lostSingle.personal.host.roomTradeSeat
 refused(lostSingle,'host')
 const rejoin=(role,personal,shared)=>Object.assign(new CoopSession({}),
  {dedicated:true,role,personal,shared,settings}).restore()
 assert.throws(()=>rejoin('host',lostSingle.personal.host,lostSingle.shared))
 assert.throws(()=>rejoin('guest',saved.personal.host,saved.shared))
 assert.throws(()=>restoreState(settings,lostSingle.personal.host,lostSingle.shared,'host'))
 const restored=new SharedState(settings,saved.shared)
 const cold=new World(seed,options)
 const {g:second}=visit(cold,restored,'guest',saved,files)
 const {g:first,data}=visit(cold,restored,'host',saved,files)
 // Drop the first acknowledgement. An obsolete reply on the old socket
 // cannot clear the new read or charge the player on its behalf.
 client.active()
 const read=packets.at(-1)
 assert.ok(read.data.counterRead&&read.seq>sent.seq)
 confirmCounter(client,{...once,seq:sent.seq})
 assert.ok(client.waitingCounter)
 const retry=roomCounterAction(restored,'host',read.data)
 const frame=JSON.parse(encodeFrame(first).raw)
 // A shelf is shared. Seeing it depleted cannot acknowledge money or goods.
 const delayed=structuredClone(frame)
 delayed.pack.bag=structuredClone(view.bag)
 assert.ok(applyFrame(view,delayed,client.replica))
 assert.equal(view.trades[f.id].shelf[item],0)
 confirmCounter(client,{seq:read.seq,...retry})
 assert.ok(client.waitingCounter&&!client.counterReceipt)
 assert.equal(packets.at(-1),read)
 const complete=JSON.parse(encodeFrame(first,{seq:16}).raw)
 assert.ok(applyFrame(view,complete,client.replica))
 confirmCounter(client,{seq:read.seq,...retry})
 assert.deepEqual(packets.at(-1),{type:'counterAck',seq:read.seq})
 assert.equal(client.waitingCounter,null)
 assert.deepEqual(client.counterReceipt,once.receipt)
 assert.equal(view.bag.coins,40-price)
 assert.equal(view.bag[item],1)
 assert.equal(view.trades[f.id].shelf[item],0)
 assert.equal(retry.replayed,true)
 assert.deepEqual(retry.receipt,once.receipt)
 assert.equal(first.bag[item],1)
 assert.equal(first.bag.coins,40-price)
 assert.equal(first.trades[f.id].shelf[item],0)
 assert.equal(first.trades,second.trades)
 assert.equal(seatCounterBook(first).books[0].receipts.length,1)
 assert.equal(seatCounterBook(second),undefined)
 // The second seat now checks out one remaining stack worth exactly
 // twelve. Its purchase cannot replay the other seat's receipt.
 const station=localCounter(second)
 const last=marketDay(second,station)
 const supply=Object.keys(last.shelf).find(k=>last.shelf[k]*costOf(k)===12)
 const n=last.shelf[supply]
 assert.ok(editList(second,'item~'+supply+'~0~'+n))
 assert.ok(editList(second,'item~coins~0~28'))
 const {key,total}=counterOrder(second,station,last)
 assert.equal(total,12)
 const held=stageLocalPurchase(second,station,last,supply,n,total)
 assert.ok(held.ok,held.reason)
 const purse=held.held.accounts.find(r=>r.id==='purse')
 assert.deepEqual([purse.posted,purse.available],[40,28])
 const quoted=menuAction('buyList',key)
 const paid=roomCounterAction(restored,'guest',quoted)
 assert.ok(paid.ok,paid.reason)
 assert.equal(second.bag.coins,28)
 assert.equal(second.bag[supply],n)
 assert.equal(first.trades[station.id].shelf[supply],0)
 assert.equal(first.bag.coins,40-price)
 assert.equal(roomCounterAction(restored,'guest',{...host,counterRead:true}).ok,false)
 const before=structuredClone([first.trades,first.bag,second.bag])
 assert.equal(roomCounterAction(restored,'guest',{...quoted,count:-1}).ok,false)
 assert.equal(roomCounterAction(restored,'guest',{...quoted,k:key+'0'}).ok,false)
 const reread=roomCounterAction(restored,'guest',{...quoted,counterRead:true})
 assert.deepEqual(reread.receipt,paid.receipt)
 assert.deepEqual([first.trades,first.bag,second.bag],before)
 const closed=persist(restored)
 for(const [role,expected] of [['host',once],['guest',paid]]){
  const record=closed.personal[role].roomCounter
  assert.equal(record.seat,role)
  assert.equal(record.journal.books.length,1)
  assert.deepEqual(record.journal.books[0].receipts,[expected.receipt])
 }
 const missingQuantity=structuredClone(closed)
 assert.equal(missingQuantity.shared.roomOrders.guest.purchases[0][4],n)
 delete missingQuantity.personal.guest.roomCounter
 refused(missingQuantity,'guest')
 const changed=structuredClone(closed)
 changed.personal.guest.roomCounter.seat='host'
 assert.throws(()=>validateGroup(settings,changed.personal,changed.shared))
 // Exercise the still-open original counter without another world build.
 // Reselling two items restores the same list, but not its original stock.
 const ids=Object.keys(ticket.shelf).filter(id=>ticket.shelf[id]>1)
   .sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
 assert.equal(ids.length,2)
 for(const id of ids)assert.ok(editList(g,'item~'+id+'~0~1'))
 const old=counterOrder(g,f)
 assert.equal(old.lines.length,2)
 const mixed=menuAction('buyList',old.key)
 const batch=roomCounterAction(shared,'host',mixed)
 assert.ok(batch.ok&&!batch.replayed)
 assert.deepEqual(batch.receipt.order.map(r=>r.item),old.lines.map(r=>r.id))
 assert.equal(batch.receipt.amount,old.total)
 assert.deepEqual(roomCounterAction(shared,'host',mixed),{...batch,replayed:true})
 const shelf={...g.trades[f.id].shelf}
 for(const id of ids)assert.ok(action(g,menuAction('sell',id)))
 assert.deepEqual(g.trades[f.id].shelf,shelf)
 const fresh=counterOrder(g,f)
 assert.notEqual(fresh.key,old.key)
 const unchanged=persist(shared)
 assert.equal(action(g,mixed),false)
 assert.deepEqual(persist(shared),unchanged)
 const next=roomCounterAction(shared,'host',menuAction('buyList',fresh.key))
 assert.ok(next.ok&&!next.replayed)
 assert.deepEqual(seatCounterBook(g).books[0].receipts,[once.receipt,...batch.receipt.order,...next.receipt.order])
 const damaged=persist(shared)
 const book=damaged.personal.host.roomCounter.journal.books[0]
 assert.deepEqual(book.orders,[1,2,2])
 const stripped=structuredClone(damaged),account=stripped.personal.host.roomCounter.journal
 for(const r of account.books[0].receipts)r.request=JSON.stringify(JSON.parse(r.request).slice(0,5))
 account.latest=account.books[0].receipts.at(-1).request
 assert.throws(()=>validateGroup(settings,stripped.personal,stripped.shared))
 assert.throws(()=>restoreState(settings,stripped.personal.host,stripped.shared))
 const split=structuredClone(damaged)
 split.personal.host.roomCounter.journal.books[0].orders=[1,1,1,1,1]
 assert.throws(()=>validateGroup(settings,split.personal,split.shared))
 // Reclassifying each component as a standalone sale changes both
 // the request labels and every count. The host quoted two real lists.
 const combined=structuredClone(stripped)
 combined.personal.host.roomCounter.journal.books[0].orders=book.receipts.map(()=>1)
 assert.throws(()=>validateGroup(settings,combined.personal,combined.shared))
 assert.throws(()=>restoreState(settings,combined.personal.host,combined.shared))
 const history=damaged.shared.roomOrders.host
 assert.equal(history.version,2)
 assert.deepEqual(history.purchases.map(row=>row[3]),[item,old.key,fresh.key])
 const earlier=structuredClone(damaged)
 // Previous dedicated hosts stored only the two lists. An offline
 // customer's untouched ledger gains the single on the first return.
 for(const [role,row] of Object.entries(earlier.shared.roomOrders)){
  earlier.shared.roomOrders[role]=row.purchases.filter(entry=>entry.length===4)
  delete earlier.personal[role].roomTradeSeat
 }
 earlier.personal.host.roomCounter.checkouts=2
 validateGroup(settings,earlier.personal,earlier.shared)
 const noLists=structuredClone(earlier)
 delete noLists.personal.host.roomCounter
 refused(noLists,'host')
 const mixedOnly=new SharedState(settings,earlier.shared)
 visit(cold,mixedOnly,'host',earlier,files)
 const upgraded=persist(mixedOnly)
 assert.deepEqual(upgraded.shared.roomOrders.host,history)
 // The absent guest still has its original, unmarked personal row.
 const absentGuest=earlier.personal.guest
 assert.ok(!absentGuest.roomCounter&&!absentGuest.roomTradeSeat)
 assert.deepEqual(rejoin('guest',absentGuest,upgraded.shared).bag,absentGuest.bag)
 assert.throws(()=>rejoin('host',absentGuest,upgraded.shared))
 assert.equal(rejoin('guest2',null,upgraded.shared),null)
 const absent=structuredClone(damaged)
 delete absent.shared.roomOrders
 assert.throws(()=>restoreState(settings,absent.personal.host,absent.shared))
 // Seats saved before the host retained list quotes still restore.
 for(const p of Object.values(absent.personal))delete p.roomTradeSeat
 delete absent.personal.host.roomCounter.checkouts
 const oldRoom=new SharedState(settings,absent.shared)
 visit(cold,oldRoom,'host',absent,files)
 assert.deepEqual(persist(oldRoom).shared.roomOrders.host,damaged.shared.roomOrders.host)
 const back=new SharedState(settings,damaged.shared)
 const {g:customer}=visit(cold,back,'host',damaged,files)
 const readOrder=data=>roomCounterAction(back,'host',{...data,counterRead:true})
 assert.deepEqual(readOrder(host).receipt,once.receipt)
 assert.deepEqual(readOrder(mixed).receipt,batch.receipt)
 assert.deepEqual(readOrder(menuAction('buyList',fresh.key)).receipt,next.receipt)
 assert.deepEqual(customer.bag,g.bag)
 assert.deepEqual(customer.trades,g.trades)
 assert.deepEqual(persist(back).shared.roomOrders.host,damaged.shared.roomOrders.host)
 // Buying the same two items separately is legitimate. The host
 // has no list quote for this branch and each individual key replays.
 const singles=new SharedState(settings,saved.shared)
 const separate=visit(cold,singles,'host',saved,files)
 for(const id of ids){
  const ticket=marketDay(separate.g,separate.f)
  const key=purchaseKey(separate.g,separate.f,ticket,id)
  const direct=menuAction('buy',id,undefined,undefined,key)
  const paid=roomCounterAction(singles,'host',direct)
  assert.ok(paid.ok&&!paid.replayed)
  assert.deepEqual(roomCounterAction(singles,'host',{...direct,counterRead:true}).receipt,paid.receipt)
  assert.equal(readOrder(direct).reason,'unconfirmed')
 }
 const separateSave=persist(singles)
 assert.deepEqual(separateSave.personal.host.roomCounter.journal.books[0].orders,[1,1,1])
 assert.deepEqual(separateSave.shared.roomOrders.host.purchases.map(row=>row[3]),[item,...ids])
 assert.ok(restoreState(settings,separateSave.personal.host,separateSave.shared))
 const short=structuredClone(separateSave),record=short.personal.host.roomCounter
 const shortened=record.journal.books[0]
 shortened.receipts.pop()
 shortened.orders.pop()
 shortened.revision-=2
 record.journal.latest=shortened.receipts.at(-1).request
 refused(short,'host')
 record.checkouts--
 refused(short,'host')
 // Each line must also belong to the complete original order.
 const parts=JSON.parse(book.receipts[1].request)
 parts.pop()
 book.receipts[1].request=JSON.stringify(parts)
 assert.throws(()=>validateGroup(settings,damaged.personal,damaged.shared))
 const result={seed,item,price,id:f.id,account:first.bag.coins,competitor,retry,remaining:first.trades[f.id].shelf[item],lost,
  checkout:{item:supply,n,reserve:[purse.posted,purse.available],paid:paid.receipt,coins:second.bag.coins}}
 counterReturn(cold,restored,first,data,files)
 return result
}

async function inRoom(seed,snapshot,body,commit){
 const settings={seed,mode:'explore',nonce:7,generator:GENERATOR_ID}
 const {port1:writer,port2:saves}=new MessageChannel()
 const worker=new Worker(new URL('../tools/simulation.mjs',import.meta.url),{
  workerData:{settings,shared:snapshot.shared,saves},transferList:[saves],env:{NODE_ENV:'production'}})
 let fault,capture,authorised=false,early=false
 const clients=new Map()
 const settle=(token,ok)=>worker.postMessage({op:'committed',token,ok})
 worker.on('error',e=>{fault=e})
 worker.on('message',e=>{
  if(e.op==='failure'||e.op==='invalid'){fault=Error('Room '+e.op);return}
  const c=clients.get(e.role)
  if(!c||e.epoch!==c.epoch)return
  if(e.op==='emit'){
   if(e.message.type==='ready')c.ready=e.message
   if(e.message.type==='error')fault=Error(e.message.message)
  }
  if(e.op==='frame'){
   const m=c.frame=JSON.parse(e.raw)
   c.frames?.push(m.data)
   Object.assign(c.view,m.data)
   if(!authorised&&!snapshot.personal.host.roomCounter&&
      (m.counterReply?.ok||m.data.pack&&m.data.pack.bag.coins<40))early=true
  }
 })
 writer.on('message',s=>{
  try{
   if(commit)return settle(s.token,commit(s))
   const {rows,sharedText}=prepareCheckpoint(settings,s.personal,s.shared)
   if(!snapshot.personal.host.roomCounter&&s.personal.host?.roomCounter&&!capture){
    capture={token:s.token,shared:JSON.parse(sharedText),
     personal:Object.fromEntries(Object.entries(rows).map(([r,v])=>[r,JSON.parse(v.text)]))}
   }else settle(s.token,true)
  }catch(e){fault=e}
 })
 async function until(ready){
  const end=Date.now()+40000
  while(!ready()){
   if(fault)throw fault
   if(Date.now()>end)throw Error('Timed out '+ready)
   await delay(15)
  }
 }
 async function join(role,frames){
  const c={role,epoch:1,view:{},frames}
  clients.set(role,c)
  c.post=(op,data={})=>worker.postMessage({op,role,epoch:c.epoch,...data})
  c.post('load',{personal:snapshot.personal[role],shared:snapshot.shared,profile:{name:role,outfit:'hiker'}})
  await until(()=>c.ready)
  assert.equal(c.ready.counterVersion,1)
  c.post('active')
  await until(()=>c.frame)
  return c
 }
 try{
  return await body({join,until,checkpoint:async(ok=true)=>{
   await until(()=>capture||clients.get('host').frame.counterReply)
   assert.ok(capture,JSON.stringify(clients.get('host').frame.counterReply))
   assert.ok(!early)
   authorised=ok
   settle(capture.token,ok)
   if(!ok){
    await until(()=>fault)
    assert.equal(fault.message,'Room failure')
    assert.ok(!early)
    return
   }
   return capture
  }})
 }finally{writer.close();await worker.terminate()}
}

async function checkoutRoom(seed,files){
 const settings={seed,mode:'explore',nonce:7},room=new SharedState(settings)
 const w=new World(seed,options),{g,f}=visit(w,room,'host',null,files),{g:guest,f:h}=visit(w,room,'guest',null,files)
 const t=marketDay(g,f),item=Object.keys(t.shelf).find(k=>t.shelf[k]===1&&!quote(g,t,k).error)
 const click=(player,site)=>menuAction('buy',item,undefined,undefined,purchaseKey(player,site,t,item))
 const pay=click(g,f),rival=click(guest,h),opening=persist(room)
 const durable=await inRoom(seed,opening,async({join,checkpoint,until})=>{
  const a=await join('host'),b=await join('guest')
  a.post('action',{seq:1,data:pay})
  b.post('action',{seq:1,data:rival})
  const saved=await checkpoint()
  await until(()=>a.frame.counterReply&&b.frame.counterReply)
  assert.ok(a.frame.counterReply.ok)
  assert.ok(!b.frame.counterReply.ok)
  assert.ok(!b.frame.counterReply.receipt)
  assert.equal(b.view.pack.bag.coins,40)
  assert.equal(a.view.pack.bag.coins,40-costOf(item))
  // Drop the customer's acknowledgement. The cold worker gets only the
  // original checkpoint bytes, with the same invitation seat.
  return saved
 })
 return inRoom(seed,durable,async({join,until})=>{
  const b=await join('guest'),a=await join('host')
  a.post('action',{seq:1,data:{...pay,counterRead:true}})
  await until(()=>a.frame.counterReply)
  const got=a.frame.counterReply
  assert.ok(got.ok&&got.replayed)
  const rows=durable.personal.host.roomCounter.journal.books[0].receipts
  assert.deepEqual(rows,[got.receipt])
  assert.equal(durable.shared.roomTrades[f.id].shelf[item],0)
  assert.equal(a.view.pack.bag.coins,40-costOf(item))
  assert.equal(a.view.pack.bag[item],1)
  assert.equal(b.view.pack.bag.coins,40)
  assert.ok(!b.frame.counterReply)
  a.post('counterAck',{seq:1})
  await until(()=>!a.frame.counterReply)
  return {seed,item,paid:got.receipt.amount,coins:a.view.pack.bag.coins,guest:b.view.pack.bag.coins,
    left:durable.shared.roomTrades[f.id].shelf[item],count:rows.length,replayed:got.replayed}
 })
}

async function basketRoom(seed,files){
 const settings={seed,mode:'explore',nonce:7},room=new SharedState(settings)
 const world=new World(seed,options),{g,f}=visit(world,room,'host',null,files)
 const {g:guest}=visit(world,room,'guest',null,files)
 const {client,view,packets}=observer(world,files,'host')
 const t=marketDay(g,f)
 const ids=Object.keys(t.shelf).filter(id=>t.shelf[id]>1)
   .sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
 const reserve=40-ids.reduce((sum,id)=>sum+costOf(id),0)
 for(const who of [g,guest,view]){
  for(const id of ids)assert.ok(editList(who,'item~'+id+'~0~1'))
  assert.ok(editList(who,'item~coins~0~'+reserve))
 }
 const cart=counterOrder(g,f)
 assert.equal(cart.lines.length,2)
 assert.equal(cart.reserve,reserve)
 assert.equal(cart.available,cart.total)
 assert.deepEqual(counterOrder(view,localCounter(view)),cart)
 const order=menuAction('buyList',cart.key)
 assert.ok(counterPanel(view).includes('buyList:'+cart.key))
 assert.equal(roomCounterAction(room,'guest',order).ok,false)
 assert.equal(roomCounterAction(room,'host',{...order,k:order.k.slice(5)}).ok,false)
 assert.equal(roomCounterAction(room,'host',{...order,source:'elsewhere'}).ok,false)
 assert.equal(roomCounterAction(room,'host',{...order,count:-1}).ok,false)
 assert.equal(roomCounterAction(room,'host',{...order,k:order.k+'0'}).ok,false)
 const opening=persist(room)
 // One free slot can fit either new stack. The group needs both.
 for(const id of ['thread','cell','matches','soap','rag','seed','scrap','bandage','wire','cloth'])
  assert.ok(g.give(id))
 fillPockets(g,1)
 assert.equal(packing(g).used,119)
 assert.match(counterOrder(g,f).error,/Pockets full/)
 const before=persist(room)
 assert.equal(roomCounterAction(room,'host',order).ok,false)
 assert.deepEqual(persist(room),before)
 assert.ok(client.command(order))
 const sent=packets.at(-1)
 assert.ok(client.waitingCounter)
 assert.equal(client.command(order),false)
 assert.equal(action(view,order),false)
 assert.equal(buyOrder(view,localCounter(view),cart.lines),false)
 assert.equal(view.bag.coins,40)
 assert.equal(view.trades[f.id],undefined)
 // Withhold the checkpoint and reject it. No success or bag can escape.
 await inRoom(seed,opening,async({join,checkpoint})=>{
  const a=await join('host')
  a.post('action',{seq:sent.seq,data:sent.data})
  await checkpoint(false)
  assert.equal(a.view.pack.bag.coins,40)
  assert.ok(!a.frame.counterReply)
 })
 const durable=await inRoom(seed,opening,async({join,checkpoint,until})=>{
  const a=await join('host'),b=await join('guest')
  client.active()
  const read=packets.at(-1)
  assert.ok(read.data.counterRead)
  a.post('action',{seq:read.seq,data:read.data})
  await until(()=>a.frame.counterReply)
  assert.equal(a.frame.counterReply.reason,'unconfirmed')
  confirmCounter(client,a.frame.counterReply)
  assert.equal(client.waitingCounter,null)
  assert.equal(a.view.pack.bag.coins,40)
  a.post('counterAck',{seq:read.seq})
  await until(()=>!a.frame.counterReply)
  // Only a second explicit purchase can spend the still available coins.
  assert.ok(client.command(order))
  const paid=packets.at(-1)
  a.post('action',{seq:paid.seq,data:paid.data})
  b.post('action',{seq:1,data:paid.data})
  const saved=await checkpoint()
  await until(()=>a.frame.counterReply?.ok&&b.frame.counterReply)
  assert.equal(b.frame.counterReply.ok,false)
  assert.equal(b.view.pack.bag.coins,40)
  assert.ok(!saved.personal.guest.roomCounter)
  assert.equal(a.view.pack.bag.coins,reserve)
  assert.equal(view.bag.coins,40)
  const rows=saved.personal.host.roomCounter.journal.books[0].receipts
  assert.deepEqual(rows,a.frame.counterReply.receipt.order)
  assert.equal(rows.length,2)
  assert.equal(saved.shared.roomTrades[f.id].float,t.float+cart.total)
  for(const id of ids){
   assert.equal(saved.personal.host.bag[id],1)
   assert.equal(saved.shared.roomTrades[f.id].shelf[id],t.shelf[id]-1)
  }
  return saved
 })
 // Drop the ACK, rejoin the other guest first and restore from durable bytes.
 return inRoom(seed,durable,async({join,until})=>{
  const frames=[],b=await join('guest'),a=await join('host',frames)
  client.active()
  const read=packets.at(-1)
  assert.ok(read.data.counterRead)
  b.post('action',{seq:1,data:read.data})
  a.post('action',{seq:read.seq,data:read.data})
  await until(()=>a.frame.counterReply&&b.frame.counterReply)
  assert.equal(b.frame.counterReply.reason,'unconfirmed')
  assert.ok(!b.frame.counterReply.receipt)
  assert.equal(b.view.pack.bag.coins,40)
  const ack=a.frame.counterReply,rows=durable.personal.host.roomCounter.journal.books[0].receipts
  assert.ok(ack.ok&&ack.replayed)
  assert.deepEqual(ack.receipt.order,rows)
  confirmCounter(client,ack)
  assert.ok(client.waitingCounter)
  // Deliver the accepted stock and receipt but withhold the private pack.
  // The next genuine pack baseline must settle this same outstanding read.
  for(const frame of frames){
    const delayed={...frame}
    delete delayed.pack
    assert.ok(applyFrame(view,delayed,client.replica))
  }
  assert.equal(view.bag.coins,40)
  assert.deepEqual(ack.inventory,[reserve,1,1])
  for(const id of ids){
    assert.equal(view.bag[id],undefined)
    assert.equal(view.trades[f.id].shelf[id],t.shelf[id]-1)
  }
  confirmCounter(client,ack)
  assert.ok(client.waitingCounter&&!client.counterReceipt)
  assert.equal(packets.at(-1),read)
  const received=frames.length
  await until(()=>frames.slice(received).some(f=>f.pack))
  for(const f of frames.slice(received))assert.ok(applyFrame(view,f,client.replica))
  const stale=structuredClone(ack)
  stale.inventory[2]=0
  confirmCounter(client,stale)
  assert.ok(client.waitingCounter)
  const altered=structuredClone(ack)
  altered.receipt.order[1].amount++
  confirmCounter(client,altered)
  assert.ok(client.waitingCounter)
  const partial=structuredClone(ack)
  partial.receipt.order.pop()
  confirmCounter(client,partial)
  assert.ok(client.waitingCounter)
  confirmCounter(client,ack)
  assert.equal(client.waitingCounter,null)
  assert.deepEqual(client.counterReceipt,ack.receipt)
  assert.equal(view.bag.coins,reserve)
  for(const id of ids)assert.equal(view.bag[id],1)
  assert.deepEqual(view.trades[f.id],durable.shared.roomTrades[f.id])
  assert.deepEqual(packets.at(-1),{type:'counterAck',seq:read.seq})
  a.post('counterAck',{seq:read.seq})
  await until(()=>!a.frame.counterReply)
  return {seed,id:f.id,amount:cart.total,reserve,coins:view.bag.coins,guest:b.view.pack.bag.coins,
    initial:40,receipt:ack.receipt,replayed:ack.replayed,foreign:b.frame.counterReply.reason,
    remaining:rows.map(row=>view.trades[f.id].shelf[row.item])}
 })
}

// These are two old host formats. One saved the wallet and its receipt
// book only. The other already recorded mixed orders independently.
async function rejectedDeparture(seed,role,mixed){
 const settings={seed,mode:'explore',nonce:7,generator:GENERATOR_ID}
 const room=new SharedState(settings),world=new World(seed,options)
 const other=role==='host'?'guest':'host'
 const {g,f}=visit(world,room,role,null,files)
 visit(world,room,other,null,files)
 const market=marketDay(g,f)
 const item=Object.keys(market.shelf).find(k=>market.shelf[k]===1&&!quote(g,market,k).error)
 const buy=menuAction('buy',item,undefined,undefined,purchaseKey(g,f,market,item))
 const first=roomCounterAction(room,role,buy)
 assert.ok(first.ok&&!first.replayed)
 const reads=[[buy,first.receipt]]
 if(mixed){
  const ids=Object.keys(market.shelf).filter(k=>!g.bag[k]&&market.shelf[k]>1)
    .sort((a,b)=>costOf(a)-costOf(b)).slice(0,2)
  assert.equal(ids.length,2)
  for(const id of ids)assert.ok(editList(g,'item~'+id+'~0~1'))
  const order=menuAction('buyList',counterOrder(g,f).key)
  const paid=roomCounterAction(room,role,order)
  assert.ok(paid.ok&&!paid.replayed&&paid.receipt.order.length===2)
  reads.push([order,paid.receipt])
 }
 const old=persist(room),upgraded=old.shared.roomOrders[role],buyer=old.personal[role]
 delete buyer.roomTradeSeat
 if(mixed){
  old.shared.roomOrders[role]=upgraded.purchases.filter(row=>row.length===4)
  buyer.roomCounter.checkouts=1
 }else{
  delete old.shared.roomOrders[role]
  delete buyer.roomCounter.checkouts
 }
 const dir=await mkdtemp(join(tmpdir(),'ew-checkout-'))
 let store
 try{
  store=openWorldStore(dir,1,true)
  const id='checkout',profile=r=>({name:r,outfit:old.personal[r].outfit})
  assert.ok(store.create(id,settings,profile('host')))
  store.load(id,'guest',profile('guest'))
  assert.equal(store.commitWorld(id,0,old.personal,old.shared),1)
  let leaving=false,rejected=false,saved=false
  await inRoom(seed,old,async({join,until})=>{
   const peer=await join(other),customer=await join(role)
   leaving=true
   customer.post('leave')
   await until(()=>rejected)
   peer.post('save',{seq:8})
   await until(()=>saved)
  },({personal,shared,requests})=>{
   if(!leaving)return false
   if(!rejected){
    assert.equal(personal[role].roomTradeSeat,role)
    assert.deepEqual(shared.roomOrders[role],upgraded)
    // The rejected revision cannot publish either half of the upgrade.
    assert.throws(()=>store.commitWorld(id,0,personal,shared),/Stale dedicated checkpoint/)
    rejected=true
    return false
   }
   if(!requests.some(r=>r.role===other&&r.seq===8))return false
   assert.deepEqual(Object.keys(personal),[other])
   assert.equal(store.commitWorld(id,1,personal,shared),2)
   saved=true
   return true
  })
  store.close()
  store=openWorldStore(dir,1,true)
  const peer=store.load(id,other),customer=store.load(id,role)
  assert.equal(customer.revision,2)
  assert.deepEqual(customer.personal,buyer)
  assert.deepEqual(peer.shared.roomOrders[role],old.shared.roomOrders[role])
  const cold={personal:{[other]:peer.personal,[role]:customer.personal},shared:peer.shared}
  const reopened=new SharedState(settings,cold.shared)
  visit(world,reopened,other,cold,files)
  const {g:back}=visit(world,reopened,role,cold,files)
  for(const [command,receipt] of reads){
   const retry=roomCounterAction(reopened,role,{...command,counterRead:true})
   assert.deepEqual(retry,{ok:true,replayed:true,receipt})
  }
  assert.deepEqual(back.bag,buyer.bag)
  assert.deepEqual(back.trades[f.id],old.shared.roomTrades[f.id])
  const next=persist(reopened)
  assert.deepEqual(next.shared.roomOrders[role],upgraded)
  assert.equal(store.commitWorld(id,2,next.personal,next.shared),3)
  const confirmed=store.load(id,role)
  assert.equal(confirmed.personal.roomTradeSeat,role)
  // A rejected death must leave the last saved seat recoverable too.
  // The connected peer keeps its new record even if no prior one existed.
  back.health=0
  reopened.unbind(role)
  assert.equal(persist(reopened).shared.roomOrders[role],undefined)
  reopened.restoreDepartedOrders(other,null)
  reopened.restoreDepartedOrders(role,confirmed.shared)
  const survivor=persist(reopened)
  assert.deepEqual(survivor.shared.roomOrders,next.shared.roomOrders)
  assert.equal(store.commitWorld(id,3,survivor.personal,survivor.shared),4)
  assert.deepEqual(store.load(id,role).personal,confirmed.personal)
  // Restoring a live book must never lend a mutable array to the host.
  const {g:again,f:shop}=visit(world,reopened,role,next,files)
  const ticket=marketDay(again,shop)
  const extra=Object.keys(ticket.shelf).find(k=>!quote(again,ticket,k).error)
  assert.ok(extra)
  const pay=menuAction('buy',extra,undefined,undefined,purchaseKey(again,shop,ticket,extra))
  assert.ok(roomCounterAction(reopened,role,pay).ok)
  assert.equal(persist(reopened).shared.roomOrders[role].purchases.length,reads.length+1)
  assert.deepEqual(confirmed.shared.roomOrders[role],upgraded)
 }finally{
  store?.close()
  await rm(dir,{recursive:true,force:true,maxRetries:3})
 }
}

for(const [seed,role,mixed] of [['0','host',false],['00','guest',true]]){
 test('a failed departure and another seat’s save preserve the '+role+' checkout on '+seed,
  {timeout:90000},()=>rejectedDeparture(seed,role,mixed))
}

test('a single offer has one buyer, one book and a replay after the other seat returns first',()=>{
 for(const seed of ['0','00'])exercise(seed,files)
})

test('dedicated shop frames publish only after the checkpoint and reconcile after a cold restart',
 {timeout:120000},async()=>{
  for(const seed of ['00','0'])await checkoutRoom(seed,files)
 })

test('dedicated lists wait for every line, an accepted checkpoint and a matching cold receipt',
 {timeout:120000},async()=>{
  for(const seed of ['0','00'])await basketRoom(seed,files)
 })
