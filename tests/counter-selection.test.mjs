import test from 'node:test'
import assert from 'node:assert/strict'
import {counterPanel} from '../src/trade-panel.js'
import {button} from './counter-button.mjs'
import {world} from './fixture.mjs'
import {makeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {CoopSession} from '../src/coop-session.js'
import {counterReceipt} from '../src/stock/counter-receipt.js'
import {counterCommand} from '../src/panel-command.js'
import {action} from '../src/server-actions.js'
import {countersNearby,costOf} from '../src/trade.js'

const nearby=()=>{
  const vendors=[
    {id:'stall:west',counter:true,name:'West Exchange',p:[-41,0]},
    {id:'stall:east',counter:true,name:'East Exchange',p:[41,0]}
  ]
  const game={p:[-27,0],room:null,space:{nearby(p,type,radius){
    assert.equal(type,'containers')
    return radius>100?vendors:[]
  }}}
  return {vendors,game}
}

function commands(game){
  const html=counterPanel(game)
  const rows=[...html.matchAll(/<span>([^<>]+)<\/span><button [^>]*data-do="(counterMap:[^"]+)"/g)]
  assert.equal(rows.length,countersNearby(game).length)
  return Object.fromEntries(rows.map(([,name,command])=>[name,command]))
}

test('moving between two shops must keep the original map button bound to its vendor',()=>{
  const {vendors,game}=nearby()
  const west=commands(game)['West Exchange']
  assert.equal(countersNearby(game)[0],vendors[0])
  game.p=[27,0]
  const after=commands(game)
  assert.equal(countersNearby(game)[0],vendors[1])
  assert.notEqual(after['East Exchange'],west,'the old West Exchange command now points at East Exchange')
  assert.equal(after['West Exchange'],west)
})

test('a map action marks the same live vendor after a sort and ignores a lost or ambiguous entry',async()=>{
  const {vendors,game:g}=nearby()
  g.seed='A:"\ud800 Place'
  g.nonce=17
  g.messages=[]
  g.message=text=>g.messages.push({text})
  const app=client(g)
  const west=commands(g)['West Exchange']
  assert.equal(west.split(':').length,2)
  g.p=[22,0]
  g.route=g.directions={prior:true}
  await click(app,{cmd:west})
  assert.equal(app.shown,'map')
  assert.notEqual(g.marker,vendors[0].p)
  assert.deepEqual(g.marker,[-41,0])
  assert.equal(g.route,null)
  assert.equal(g.directions,null)
  const marker=g.marker=[98,2],prior=g.route=g.directions={prior:true}
  app.shown=null
  vendors.unshift({...vendors[0],p:[9,0]})
  await click(app,{cmd:west})
  vendors.splice(0,2)
  await click(app,{cmd:west})
  await click(app,{cmd:'counterMap:0'})
  assert.equal(g.marker,marker)
  assert.equal(g.directions,prior)
  assert.equal(g.route,prior)
  assert.equal(app.shown,null)
  assert.equal(app.saves,0)
  assert.deepEqual(app.sent,[])
  assert.equal(g.messages.length,3)
})

function shopper(){
  const g=world({testKit:false})
  g.readyAtSpawn()
  g.bag={coins:40}
  g.equip={}
  g.shopping=[]
  const f={id:'shop:west',p:g.p.slice(),y:g.y,court:true,counter:true,name:'West',place:'grocery'}
  const ticket=g.trades[f.id]={day:g.day,shelf:{apple:2,pear:1},float:17,wanted:'cloth'}
  g.space.get(g.p).containers.push(f)
  return {g,f,ticket}
}
const account=g=>structuredClone([g.bag,g.trades,g.shopping,g.stats.traded,g.fabrics])
function client(g){
  const sent=[]
  return {game:g,playing:true,panelId:'exchange',shown:null,saves:0,sent,
    online:{dedicated:true,seq:7,replica:{},command(m){this.seq++;sent.push(structuredClone(m));return true}},
    audio:{unlock(){},play(){}},save(){this.saves++},show(id){this.shown=id}}
}
const click=(app,{cmd,offer})=>counterCommand(app,cmd,offer,()=>{})

function publish(app,host){
  const {game,online}=app,{seq,replica}=online,tx=app.tx??={}
  const message=app.sent.at(-1)
  assert(action(host,message))
  assert(!action(host,message))
  refreshAfterAction(tx,message)
  const data=makeFrame(host,tx)
  assert(applyFrame(game,data,replica))
  const receipt=counterReceipt(replica,{data,decisions:[[seq,true]],actionAck:seq})
  assert.ok(receipt&&!receipt.problem)
  assert.equal(counterReceipt(replica,{data,decisions:[[seq,true]],actionAck:seq}),undefined)
  assert.deepEqual(account(host),account(game))
  return receipt
}

test('sending an order cannot change the pack, save, or announce payment before the host replies',async()=>{
  const {g}=shopper(),app=client(g)
  const apple=button(g,'buy:apple'),prior=account(g)
  await click(app,apple)
  assert.deepEqual(account(g),prior,'the client spent coins before a durable host receipt')
  assert.equal(app.saves,0)
  assert.equal(app.sent.length,1)
  assert.ok(!g.messages.some(m=>m.text.startsWith('Bought ')))
  await click(app,apple)
  await click(app,button(g,'buy:pear'))
  assert.equal(app.sent.length,1)
})

test('one click gives one local receipt and one matching host receipt, even with delayed duplicates',async()=>{
  const {g,f}=shopper(),host=shopper().g,app=client(g)
  const apple=button(g,'buy:apple')
  await click(app,apple)
  assert.equal(app.saves,0)
  assert.equal(app.sent.length,1)
  const [message]=app.sent
  assert.deepEqual(message,{cmd:'buy',k:'apple',source:f.id,offer:apple.offer})
  publish(app,host)
  assert.equal(g.bag.apple,1)
  assert.equal(g.bag.coins,40-costOf('apple'))
  assert.equal(g.trades[f.id].float,17+costOf('apple'))
  const after=account(g)
  assert.deepEqual(account(host),after)
  await click(app,apple)
  assert.equal(app.saves,0)
  assert.equal(app.sent.length,1)
  assert(!action(host,message))
  assert.deepEqual(account(host),after)
  assert.deepEqual(account(g),after)
  await click(app,button(g,'buy:apple'))
  assert.equal(app.saves,0)
  publish(app,host)
  assert.equal(g.bag.apple,2)
  assert.deepEqual(account(host),account(g))
})

test('an open offer cannot cross a changed counter, day, stock, seat, mode or run at either end',async()=>{
  for(const change of [
    ({g})=>{g.clock+=1440},
    ({g})=>{g.seed='New world'},
    ({g})=>{g.nonce++},
    ({g})=>{g.mode='explore'},
    ({g})=>{g.stats.traded=1},
    ({g})=>{g.roadSeat='guest'},
    ({g})=>{g.slot='second copy'},
    ({ticket})=>{ticket.shelf.apple--},
    ({g,f,ticket})=>{g.trades[f.id='shop:east']=ticket},
    ({f})=>{f.counter=false},
    ({g})=>{g.bag.coins=0}
  ]){
    const shop=shopper(),{g,f}=shop,app=client(g),apple=button(g,'buy:apple')
    const message={cmd:'buy',k:'apple',source:f.id,offer:apple.offer}
    change(shop)
    const prior=account(g)
    await click(app,apple)
    assert.equal(app.saves,0,String(change))
    assert.deepEqual(app.sent,[],String(change))
    assert(!action(g,message),String(change))
    assert.deepEqual(account(g),prior)
  }
})

test('a falling till must still cover the full bid before accepting a sale',async()=>{
  const {g,f,ticket}=shopper(),app=client(g)
  g.bag.cloth=1
  const sell=button(g,'sell:cloth')
  ticket.float=0
  const prior=account(g)
  await click(app,sell)
  assert.deepEqual(app.sent,[])
  assert(!action(g,{cmd:'sell',source:f.id,k:'cloth',offer:sell.offer}))
  assert.deepEqual(account(g),prior)
  ticket.float=16
  delete app.online
  await click(app,sell)
  assert.equal(app.saves,1)
  assert.equal(app.sent.length,0)
  assert.ok(!g.bag.cloth&&g.bag.coins>40)
  assert.equal(g.bag.coins+ticket.float,56)
})

test('an unavailable host, a hidden menu or a changed command cannot trigger local payment',async()=>{
  const {g,f}=shopper(),app=client(g),apple=button(g,'buy:apple'),prior=account(g)
  app.panelId='pack'
  await click(app,apple)
  app.panelId='exchange'
  for(const bad of [{...apple,cmd:'buy:pear'},{...apple,cmd:'buy:apple:extra'},{cmd:apple.cmd},{...apple,offer:apple.offer+'x'}])
    await click(app,bad)
  assert.deepEqual(app.sent,[])
  const message={cmd:'buy',k:'apple',source:f.id,offer:apple.offer}
  for(const change of [{source:undefined},{source:'other'},{offer:null},{k:'pear'},{dye:'x'},{cmd:'sell'}])
    assert(!action(g,{...message,...change}))
  app.online.command=()=>false
  await click(app,apple)
  assert.match(g.messages.at(-1).text,/not sent/)
  assert.equal(app.saves,0)
  assert.deepEqual(account(g),prior)
  delete app.online
  await click(app,apple)
  assert.equal(app.saves,1)
  assert.equal(g.bag.apple,1)
})

test('a list retains its quantities and the spare jacket retains its fabric across the host boundary',async()=>{
  function prepare(){
    const {g}=shopper()
    g.shopping=[{kind:'item',id:'apple',n:2}]
    g.bag.found_chefJacket=2
    g.equip={body:'found_chefJacket'}
    g.fabrics={found_chefJacket:{color:0x195388,pattern:'check',spares:[{color:0xf3e9c8,pattern:'plain',n:1}]}}
    return g
  }
  const g=prepare(),host=prepare(),app=client(g)
  const basket=button(g,'buyList')
  g.shopping[0].n=1
  await click(app,basket)
  assert.deepEqual(app.sent,[])
  g.shopping[0].n=2
  g.shopping.push({kind:'item',id:'coins',n:7})
  await click(app,basket)
  assert.deepEqual(app.sent,[])
  g.shopping.pop()
  await click(app,basket)
  assert.match(counterPanel(g,app.online.replica.counterWait),/Waiting for the host/)
  const receipt=publish(app,host)
  assert.match(counterPanel(g,null,receipt),/Purchase complete\. 2 items added/)
  assert.equal(g.bag.apple,2)
  await click(app,button(g,'sell:found_chefJacket:f3e9c8-plain'))
  assert.equal(app.sent[1].dye,'f3e9c8-plain')
  const sale=publish(app,host)
  assert.match(counterPanel(g,null,sale),/Sale complete/)
  assert.doesNotMatch(counterPanel(g,null,{...sale,day:0}),/Sale complete/)
  assert.equal(g.bag.found_chefJacket,1)
  assert.equal(g.fabrics.found_chefJacket.color,0x195388)
  assert.equal(g.stats.traded,3)
  assert.deepEqual(account(host),account(g))
})

// Only transport is in memory. Use the real join and resume handshake,
// frame decoder, action sequence, inventory and receipt handlers.
function room(g,t){
  const sent=[],receipts=[],room='a'.repeat(32)
  const settings={seed:g.seed,mode:g.mode,nonce:g.nonce,generator:GENERATOR_ID}
  const online=new CoopSession({origin:'https://example.invalid',change(){},
    hello:{type:'join',room,seed:g.seed,name:'Guest',outfit:'hiker'},
    socket:()=>({readyState:1,bufferedAmount:0,send:s=>sent.push(JSON.parse(s)),close(){this.readyState=3}})})
  t.after(()=>online.finish())
  function open(returning=false){
    online.connect()
    const ws=online.ws
    ws.onopen()
    const receive=m=>ws.onmessage({data:JSON.stringify(m)})
    assert.equal(sent.at(-1).type,returning?'resume':'join')
    receive({type:'welcome',room,role:'guest',game:settings,durable:true,dedicated:true,
      worldId:worldIdentity(settings),generator:GENERATOR_ID,online:1,token:'temporary'})
    if(!returning){
      online.prepare(g)
      online.attach(g,(kind,receipt)=>{if(kind==='exchange')receipts.push(receipt)})
      online.load()
    }
    assert.equal(sent.at(-1).type,'load')
    receive({type:'ready'})
    assert.equal(sent.at(-1).type,'active')
    return (data,seq,decisions=[])=>receive({type:'frame',seq:0,held:0,tick:data.seq,actionAck:seq,decisions,
      net:{hz:30},data})
  }
  const app=client(g)
  app.online=online
  return {open,online,app,receipts,actions:()=>sent.filter(x=>x.type==='action')}
}

test('a room waits for the matching action and both inventory channels before displaying a receipt',async t=>{
  const {g}=shopper(),host=shopper().g
  host.roadSeat='guest'
  const {app,online,open,actions,receipts}=room(g,t)
  const read=open(),tx={}
  read(makeFrame(host,tx),0)
  const prior=account(g)
  await click(app,button(g,'buy:apple'))
  const [{seq,data}]=actions()
  assert.equal(seq,online.replica.counterWait.seq)
  assert.deepEqual(account(g),prior)
  assert(action(host,data))
  refreshAfterAction(tx,data)
  const update=makeFrame(host,tx)
  const stock=update.trades
  assert(stock&&update.pack&&update.stats)
  delete update.trades
  read(update,seq,[[seq,true]])
  assert.equal(g.bag.apple,1)
  assert.ok(online.replica.counterWait)
  assert.deepEqual(receipts,[])
  await click(app,button(g,'buy:pear'))
  assert.equal(actions().length,1)
  read({...update,trades:stock},seq,[[seq,true]])
  assert.deepEqual(receipts,[],'a duplicate frame must not finish the trade')
  read({...makeFrame(host,tx),trades:stock},seq)
  assert.equal(online.replica.counterWait,undefined)
  assert.deepEqual(account(g),account(host))
  assert.equal(receipts.length,1)
  assert.match(counterPanel(g,null,receipts[0]),/Purchase complete/)
  read(makeFrame(host,tx),seq,[[seq,true]])
  assert.equal(receipts.length,1)
  assert.equal(app.saves,0)
})

test('a positive decision still needs the right wallet, units, stock and trade count',async()=>{
  const {g,f}=shopper(),app=client(g)
  await click(app,button(g,'buy:apple'))
  const {seq,replica}=app.online
  const data={seq:10,stats:{traded:1},trades:{[f.id]:{day:g.day}},pack:{bag:{coins:40,apple:1}}}
  assert.equal(counterReceipt(replica,{data,actionAck:seq,decisions:[[seq,true]]}),undefined)
  assert.equal(counterReceipt(replica,{actionAck:seq,data:{seq:11,pack:{bag:{coins:38}}}}),undefined)
  assert.equal(counterReceipt(replica,{actionAck:seq,data:{seq:12,pack:{bag:{coins:38,apple:1}},stats:{traded:0}}}),undefined)
  const result=counterReceipt(replica,{actionAck:seq,data:{seq:13,stats:{traded:1}}})
  assert.ok(result&&!result.problem)
  assert.equal(replica.counterWait,undefined)
})

test('a connection that never acknowledges the action also releases the pending button',async()=>{
  const {g}=shopper(),app=client(g)
  await click(app,button(g,'buy:apple'))
  const {replica}=app.online
  assert.equal(counterReceipt(replica,{data:{seq:9}}),undefined)
  assert.match(counterReceipt(replica,{data:{seq:137}}).problem,/unconfirmed/)
  assert.equal(replica.counterWait,undefined)
  assert.equal(app.sent.length,1)
  assert.equal(app.saves,0)
  assert.deepEqual(g.bag,{coins:40})
})

test('a refusal or lost decision cannot be mistaken for another buyer changing the till',async t=>{
  const {g}=shopper(),host=shopper().g
  host.roadSeat='guest'
  const {app,open,actions,receipts,online}=room(g,t)
  const read=open(),tx={}
  read(makeFrame(host,tx),0)
  await click(app,button(g,'buy:apple'))
  const [{seq,data}]=actions()
  host.trades[data.source].shelf.apple=0
  assert.equal(action(host,data),false)
  refreshAfterAction(tx,data)
  read(makeFrame(host,tx),seq,[[seq,false]])
  assert.equal(g.bag.coins,40)
  assert.match(counterPanel(g,null,receipts[0]),/host declined/)
  assert.equal(online.replica.counterWait,undefined)
  await click(app,button(g,'buy:pear'))
  const next=actions()[1].seq
  for(let i=0;i<33;i++)read(makeFrame(host,tx),next,i?[]:[[seq,true]])
  assert.equal(receipts.length,2)
  assert.match(receipts[1].problem,/unconfirmed/)
  assert.equal(online.replica.counterWait,undefined)
  assert.equal(actions().length,2)
  assert.equal(g.bag.coins,40)
})

test('reconnect restores a saved purchase without replay or a late callback to the previous seat',async t=>{
  const {g}=shopper(),host=shopper().g
  host.roadSeat='guest'
  const {app,open,actions,receipts,online}=room(g,t)
  const old=open()
  old(makeFrame(host),0)
  await click(app,button(g,'buy:apple'))
  const [{seq,data}]=actions()
  assert(action(host,data))
  const replica=online.replica
  online.ws.onclose()
  clearTimeout(online.retry)
  assert.equal(replica.counterWait,undefined)
  assert.match(receipts[0].problem,/unconfirmed/)
  assert.equal(g.bag.coins,40)
  const read=open(true)
  assert.notEqual(online.replica,replica)
  old(makeFrame(host,{seq:10}),seq,[[seq,true]])
  assert.equal(g.bag.coins,40)
  read(makeFrame(host),0)
  assert.deepEqual(account(g),account(host))
  assert.equal(actions().length,1)
  assert.equal(receipts.length,1)
  assert.equal(app.saves,0)
})
