import test from 'node:test'
import assert from 'node:assert/strict'
import {counterPanel} from '../src/trade-panel.js'
import {button} from './counter-button.mjs'
import {world} from './fixture.mjs'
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
    online:{dedicated:true,command(m){sent.push(structuredClone(m));return true}},
    audio:{unlock(){},play(){}},save(){this.saves++},show(id){this.shown=id}}
}
const click=(app,{cmd,offer})=>counterCommand(app,cmd,offer,()=>{})

test('one click gives one local receipt and one matching host receipt, even with delayed duplicates',async()=>{
  const {g,f}=shopper(),host=shopper().g,app=client(g)
  const apple=button(g,'buy:apple')
  await click(app,apple)
  assert.equal(app.saves,1)
  assert.equal(app.sent.length,1)
  const [message]=app.sent
  assert.deepEqual(message,{cmd:'buy',k:'apple',source:f.id,offer:apple.offer})
  assert.equal(g.bag.apple,1)
  assert.equal(g.bag.coins,40-costOf('apple'))
  assert.equal(g.trades[f.id].float,17+costOf('apple'))
  assert(action(host,message))
  const after=account(g)
  assert.deepEqual(account(host),after)
  await click(app,apple)
  assert.equal(app.saves,1)
  assert.equal(app.sent.length,1)
  assert(!action(host,message))
  assert.deepEqual(account(host),after)
  assert.deepEqual(account(g),after)
  await click(app,button(g,'buy:apple'))
  assert.equal(app.saves,2)
  assert(action(host,app.sent[1]))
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
  await click(app,sell)
  assert.equal(app.saves,1)
  assert.equal(app.sent.length,1)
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
  assert.equal(g.bag.apple,2)
  assert(action(host,app.sent[0]))
  assert(!action(host,app.sent[0]))
  await click(app,button(g,'sell:found_chefJacket:f3e9c8-plain'))
  assert.equal(app.sent[1].dye,'f3e9c8-plain')
  assert(action(host,app.sent[1]))
  assert(!action(host,app.sent[1]))
  assert.equal(g.bag.found_chefJacket,1)
  assert.equal(g.fabrics.found_chefJacket.color,0x195388)
  assert.equal(g.stats.traded,3)
  assert.deepEqual(account(host),account(g))
})
