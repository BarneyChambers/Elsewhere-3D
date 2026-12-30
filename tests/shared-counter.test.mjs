import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {displayedOrder} from './counter-button.mjs'
import {world} from './fixture.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {action} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {marketDay,costOf,bidFor} from '../src/trade.js'
import {counterOrder} from '../src/stock/checkout.js'
import {openWorldStore} from '../tools/world-store.mjs'

const settings={seed:'Unit',mode:'explore',nonce:17}
const profile={name:'Walker',outfit:'hiker'}
const roles=['host','guest','guest2']
const id='grocer/shelf'
const ticket=(n=1,float=17,day=1)=>({day,shelf:{kit:n,tape:2},float,wanted:'cloth'})
const same=assert.deepEqual
const count=(g,k)=>g.bag[k]||0

function arrive(room,role,saved){
  const g=world({...settings,testKit:false,outfit:profile.outfit,saved})
  g.seatId=role
  g.readyAtSpawn(!!saved)
  if(!saved){
    g.bag={coins:40}
    g.equip={}
    g.shopping=[{kind:'item',id:'kit',n:1},{kind:'item',id:'coins',n:28}]
    g.trades[id]=ticket(1,17,g.day)
    g.reindex()
  }
  const shop={id,counter:true,court:true,p:g.p.slice(),y:g.y,place:'grocery'}
  g.space.get(g.p).containers.push(shop)
  room?.bind(role,g)
  return {g,shop}
}

function order({g,shop}){
  const {total,key}=counterOrder(g,shop)
  assert.equal(total,12)
  return {cmd:'buyList',k:key}
}

test('two quotes for the last kit allocate one kit to either seat, even after guest-first restore',()=>{
  for(const first of ['host','guest']){
    const other=first==='guest'?'host':'guest'
    const room=new SharedState(settings)
    const winner=arrive(room,first),loser=arrive(room,other)
    const offer=order(winner)
    same(order(loser),offer)
    const privateList=structuredClone(loser.g.shopping)
    assert.equal(action(winner.g,offer),true)
    assert.equal(action(loser.g,offer),false)
    assert.equal(action(loser.g,{cmd:'buy',k:'kit'}),false)
    assert.equal(action(winner.g,offer),false)
    const {personal,shared}=room.checkpointGroup()
    for(const role of [first,other]){
      const {bag,stats,shopping}=personal[role]
      same([bag.coins,bag.kit||0,stats.traded||0],role===first?[28,1,1]:[40,0,0])
      same(shopping,privateList)
      assert.ok(!Object.hasOwn(personal[role],'trades'))
    }
    same(shared.trades,{[id]:ticket(0,29,winner.g.day)})
    const next=new SharedState(settings,shared)
    for(const role of ['guest','host']){
      const saved=restoreState(settings,personal[role],shared)
      const {g,shop}=arrive(next,role,saved)
      assert.equal(action(g,offer),false)
      same(marketDay(g,shop),shared.trades[id])
      same(g.bag,personal[role].bag)
    }
    same(next.checkpointGroup().shared.trades,shared.trades)
  }
})

test('each displayed order belongs to the seat that opened it',()=>{
  const room=new SharedState(settings)
  const a=arrive(room,'host'),b=arrive(room,'guest')
  const host=displayedOrder(a.g),guest=displayedOrder(b.g)
  assert.equal(action(b.g,host),false,'guest accepted the host button before any purchase')
  assert.equal(action(a.g,guest),false)
  assert.equal(action(b.g,guest),true)
  assert.equal(action(a.g,host),false)
  same([a.g.bag.coins,b.g.bag.coins],[40,28])
})

test('two displayed disjoint orders still settle when the other seat changes the till',()=>{
  for(const first of ['host','guest']){
    const room=new SharedState(settings)
    const a=arrive(room,'host'),b=arrive(room,'guest')
    b.g.shopping=[{kind:'item',id:'tape',n:2}]
    const rows=[[a,displayedOrder(a.g)],[b,displayedOrder(b.g)]]
    if(first==='guest')rows.reverse()
    for(const [{g},message] of rows)assert.equal(action(g,message),true,'the other item was still in stock')
    for(const [{g},message] of rows)assert.equal(action(g,message),false)
    same(marketDay(a.g,a.shop).shelf,{kit:0,tape:0})
    same([a.g.bag.coins,b.g.bag.coins],[28,40-2*costOf('tape')])
  }
})

test('independent lines both settle and the same remaining till funds just one sale',()=>{
  const room=new SharedState(settings)
  const a=arrive(room,'host'),b=arrive(room,'guest')
  const offer=order(a)
  b.g.shopping=[{kind:'item',id:'tape',n:2}]
  const other={cmd:'buyList',k:counterOrder(b.g,b.shop).key}
  assert.equal(action(a.g,offer),true)
  assert.equal(action(b.g,other),true)
  const till=marketDay(a.g,a.shop)
  same(till.shelf,{kit:0,tape:0})
  same([till.float,a.g.bag.coins,b.g.bag.coins],[29+2*costOf('tape'),28,40-2*costOf('tape')])
  a.g.bag.cloth=b.g.bag.cloth=1
  const bid=bidFor(till,'cloth')
  till.float=bid
  const sell={cmd:'sell',k:'cloth'}
  assert.equal(action(b.g,sell),true)
  assert.equal(action(a.g,sell),false)
  same([till.float,count(a.g,'cloth'),count(b.g,'cloth'),b.g.bag.coins],[0,1,0,40-2*costOf('tape')+bid])
  const day=a.g.day
  a.g.clock+=1440
  b.g.clock+=1440
  same(marketDay(a.g,a.shop),marketDay(b.g,b.shop))
  assert.equal(marketDay(a.g,a.shop).day,day+1)
  assert.equal(action(a.g,offer),false)
  assert.equal(action(b.g,other),false)
})

test('a rejected order does not alter another seat and a long shop history cannot hide a nearby sale',()=>{
  const room=new SharedState(settings)
  const a=arrive(room,'host'),b=arrive(room,'guest'),viewer=arrive(null,'guest').g
  const offer=order(a)
  const context={}
  const before=structuredClone([a.g.bag,a.g.trades,b.g.bag,b.g.trades])
  for(const k of [offer.k+'9',offer.k.replace('~1~12','~-1~12')])assert.equal(action(b.g,{cmd:'buyList',k}),false)
  same([a.g.bag,a.g.trades,b.g.bag,b.g.trades],before)
  for(let i=0;i<300;i++)a.g.trades['far/'+i]=ticket()
  applyFrame(viewer,makeFrame(b.g,context))
  assert.equal(action(a.g,offer),true)
  for(let i=0;i<5;i++)applyFrame(viewer,makeFrame(b.g,context))
  same(viewer.trades[id],ticket(0,29,a.g.day))
  assert.ok(!Object.hasOwn(viewer.trades,'far/0'))
  same([viewer.bag.coins,count(viewer,'kit')],[40,0])
})

test('read all legacy seats before a new shopper can reopen stock, then prefer the committed market',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'counter-world-'))
  let store=openWorldStore(dir,2,true)
  t.after(async()=>{store.close();await rm(dir,{force:true,recursive:true})})
  const room=new SharedState(settings)
  for(const role of roles)arrive(room,role)
  const {personal,shared}=room.checkpointGroup()
  delete shared.trades
  personal.host.trades={[id]:ticket(1,22),other:ticket(1,9,1)}
  personal.guest.trades={[id]:ticket(0,29),other:ticket(1,13,2)}
  personal.guest2.trades={[id]:ticket(1,12),east:ticket(0,10)}
  const expected={[id]:ticket(0,12),other:ticket(1,13,2),east:ticket(0,10)}
  const key='1'.repeat(32)
  store.create(key,settings,profile)
  store.invites(key,4)
  for(const role of ['guest','guest2'])store.load(key,role,profile)
  store.commitWorld(key,0,personal,shared)
  store.close()
  store=openWorldStore(dir,2,true)
  for(const role of ['guest3','guest2','guest','host']){
    const loaded=store.load(key,role,profile)
    same(loaded.shared.trades,expected)
    assert.equal(loaded.revision,1)
    const next=new SharedState(settings,loaded.shared)
    const {g}=arrive(next,role,restoreState(settings,loaded.personal,loaded.shared))
    assert.equal(action(g,{cmd:'buy',k:'kit'}),false)
    same(g.trades,expected)
  }
  const current=structuredClone(expected)
  current[id]=ticket(1,24,2)
  store.commitWorld(key,1,{guest3:null},{...shared,trades:current})
  const host=store.load(key,'host')
  same(restoreState(settings,host.personal,host.shared).trades,current)
  const forged={...host.shared,trades:{[id]:ticket(-1)}}
  assert.throws(()=>restoreState(settings,null,forged),/shop stock/)
})

test('an earlier button cannot charge again when the same shopping need returns',()=>{
  const room=new SharedState(settings)
  const {g,shop}=arrive(room,'host')
  g.trades[id].shelf.kit=2
  g.shopping=g.shopping.slice(0,1)
  const request={cmd:'buyList',k:counterOrder(g,shop).key,source:id}
  assert.equal(action(g,request),true)
  assert.equal(g.bag.kit,1)
  assert.equal(g.drop('kit'),true)
  const {personal,shared}=room.checkpoint('host')
  const restored=restoreState(settings,personal,shared)
  const again=arrive(new SharedState(settings,shared),'host',restored)
  const retry=again.g
  same([retry.bag.coins,count(retry,'kit'),retry.trades[id].shelf.kit],[28,0,1])
  assert.equal(action(retry,request),false)
  const current={...request,k:counterOrder(retry,again.shop).key}
  assert.notEqual(current.k,request.k)
  assert.equal(action(retry,{...current,source:'a/different/shelf'}),false)
  same([retry.bag.coins,count(retry,'kit'),retry.trades[id].shelf.kit],[28,0,1])
  assert.equal(action(retry,current),true)
  same([retry.bag.coins,count(retry,'kit'),retry.trades[id].shelf.kit],[16,1,0])
})

test('unrepresentable till and trade totals refuse the entire order',()=>{
  for(const field of ['float','traded']){
    const {g,shop}=arrive(new SharedState(settings),'host')
    const target=field==='traded'?g.stats:g.trades[id]
    target[field]=Number.MAX_SAFE_INTEGER
    const command=order({g,shop})
    const before=structuredClone([g.bag,g.trades,g.stats])
    assert.equal(action(g,command),false)
    same([g.bag,g.trades,g.stats],before)
  }
})
