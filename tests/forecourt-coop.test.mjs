import test from 'node:test'
import assert from 'node:assert/strict'
import {menuAction,action} from '../src/server-actions.js'
import {makeFrame,applyFrame,refreshAfterAction,encodeFrame} from '../src/server-frame.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {CoopSession} from '../src/coop-session.js'
import {garagePanel} from '../src/garage-panel.js'
import {serviceBay} from '../src/garage.js'
import {exchangeQuote,collectParts} from '../src/forecourt/exchange.js'
import {exchangeCommand} from '../src/forecourt/commands.js'
import {cabinetCode} from '../src/forecourt/cabinets.js'
import {forecourtRows,validForecourts} from '../src/forecourt/channel.js'
import {station,forecourt,pumps,config,car} from './forecourt-fixture.mjs'

const wire=v=>JSON.parse(JSON.stringify(v))
const request=(g,pump,key)=>menuAction('counterParts',exchangeQuote(g,pump,key)?.token,{pump})
const run=(app,cmd,k)=>exchangeCommand(app,cmd,k,garagePanel,menuAction)

test('a rival at the other island and an ordinary bay repair contend for the same final case',()=>{
  for(const first of ['portable','service']){
    const state=new SharedState(config)
    const {g:host,a}=forecourt({state,bag:{scrap:1,parts:1}})
    const {g:guest,b}=forecourt({role:'guest',state,bag:{cloth:1}})
    const v=car(host)
    host.driving=v.id
    guest.p=[2,0]
    host.garages[station]={repairs:1,paint:0,fuel:13,tour:true}
    const q=request(guest,b,'lash')
    assert.ok(q.k)
    const portable=()=>action(guest,wire(q))
    const service=()=>serviceBay(host,a,'repair')
    if(first==='service'){
      assert.ok(service())
      assert.equal(portable(),false)
      assert.deepEqual(host.bag,{})
      assert.deepEqual(guest.bag,{cloth:1})
      assert.equal(v.hp,100)
    }else{
      assert.ok(portable())
      assert.equal(service(),false)
      assert.deepEqual(host.bag,{scrap:1,parts:1})
      assert.deepEqual(guest.bag,{scrap:2,wire:1})
      assert.equal(v.hp,45)
    }
    assert.equal(portable(),false)
    assert.deepEqual(guest.garages[station],{repairs:0,paint:0,fuel:13,tour:true})
    assert.equal(host.garages,guest.garages)
  }
})

test('a guest checkpoint and a joining third seat see the exact shared debit and individual inventory',()=>{
  const state=new SharedState(config)
  const {g:host,a}=forecourt({state})
  const {g:guest,b}=forecourt({role:'guest',state})
  const q=request(guest,b,'lash'),before=request(host,a,'lash')
  assert.ok(action(guest,wire(q)))
  assert.equal(action(guest,q),false)
  assert.equal(action(host,before),false)
  assert.ok(serviceBay(host,a,'can'))
  const {personal,shared}=wire(state.checkpoint('guest'))
  const next=new SharedState(config,shared)
  const {g:joined}=forecourt({state:next,role:'guest',saved:restoreState(config,personal,shared)})
  const {g:late}=forecourt({state:next,role:'guest2'})
  assert.equal(joined.bag.wire,1)
  assert.equal(joined.bag.scrap,2)
  assert.equal(late.bag.scrap,undefined)
  assert.equal(host.bag.scrap,undefined)
  assert.deepEqual(late.garages[station],{repairs:2,fuel:76,paint:1})
  assert.equal(joined.garages,late.garages)
  assert.deepEqual(makeFrame(late).forecourts,[[station,76,2,1,false]])
})

function paired(){
  const server=forecourt(),client=forecourt(),tx={},notices=[]
  const rx={refresh:kind=>notices.push(kind),ack:0}
  client.g.serverReplica=true
  const online={dedicated:true,replica:rx,seq:1,sent:[],command(m){this.sent.push(wire(m));this.seq++;return true}}
  const app={game:client.g,panelId:'garage',data:{pump:client.a},online}
  const deliver=f=>applyFrame(client.g,wire(f||makeFrame(server.g,tx)),rx)
  return {server,client,rx,tx,app,online,notices,deliver}
}

test('an unconfirmed client stays shuttered and ordinary deltas retain its last live offer',()=>{
  const {server,client,app,tx,deliver}=paired()
  const {g,a}=client
  g.garages[station]={fuel:50,repairs:2,paint:1}
  g.pumpReadings=new Set([station])
  const older=makeFrame(server.g,tx)
  delete older.forecourts
  assert.ok(deliver(older))
  assert.equal(cabinetCode(g,a),-1)
  assert.match(garagePanel(app),/Awaiting pump stock/)
  assert.doesNotMatch(garagePanel(app),/counterParts:/)
  refreshAfterAction(tx,{cmd:'bay'})
  assert.ok(deliver())
  assert.equal(g.garages[station],undefined)
  assert.equal(cabinetCode(g,a),107)
  const stable=makeFrame(server.g,tx)
  assert.equal(stable.forecourts,undefined)
  assert.ok(deliver(stable))
  assert.match(garagePanel(app),/counterParts:/)
  assert.equal(collectParts(g,a.id,exchangeQuote(g,a,'lash').token),false)
  server.g.p=[181,0]
  assert.deepEqual(forecourtRows(server.g),[[station]])
  server.g.p=[186,0]
  const left=makeFrame(server.g,tx)
  assert.deepEqual(left.forecourts,[])
  assert.ok(deliver(left))
  assert.equal(cabinetCode(g,a),-1)
})

test('a receipt waits for the matching host acknowledgement and inventory, without local prediction',()=>{
  const {server,client,app,rx,tx,online,notices,deliver}=paired()
  assert.ok(deliver())
  const before=wire(client.g.bag)
  run(app,'pit','lash')
  const k=app.data.partsChoice.token
  run(app,'counterParts',k)
  run(app,'counterParts',k)
  assert.deepEqual(client.g.bag,before)
  assert.deepEqual(client.g.garages,{})
  assert.equal(online.sent.length,1)
  assert.match(garagePanel(app),/Checking the order/)
  assert.ok(deliver())
  assert.ok(rx.partsWait)
  const m=online.sent[0]
  assert.deepEqual(m,{cmd:'counterParts',k,source:client.a.id})
  assert.ok(action(server.g,m))
  refreshAfterAction(tx,m)
  rx.ack=online.seq
  const next=makeFrame(server.g,tx)
  delete next.pack
  assert.ok(deliver(next))
  assert.equal(app.data.partsReceipt.ok,undefined)
  assert.equal(client.g.garages[station].repairs,2)
  delete tx.previous.pack
  assert.ok(deliver())
  assert.equal(app.data.partsReceipt.ok,true)
  assert.equal(rx.partsWait,undefined)
  assert.match(garagePanel(app),/Packed Scrap metal/)
  assert.deepEqual(client.g.bag,server.g.bag)
  assert.ok(notices.includes('forecourts'))
})

test('a paused session uses the action decision even if the input sequence never changes',()=>{
  for(const ok of [true,false]){
    const {server,client,app,rx,tx,deliver}=paired()
    assert.ok(deliver())
    const sent=[],ws={readyState:1,bufferedAmount:0,send:raw=>sent.push(JSON.parse(raw)),close(){}}
    const session=app.online=new CoopSession({hello:{},origin:'https://test.example',socket:()=>ws,change(){}})
    session.connect()
    try{
      Object.assign(session,{game:client.g,dedicated:true,simReady:true,replica:rx})
      run(app,'pit','lash')
      run(app,'counterParts',app.data.partsChoice.token)
      const [{seq,data}]=sent
      assert.equal(seq,1)
      // Even a matching-looking combination of stock and inventory must
      // not override an explicit refusal for our own outgoing command.
      assert.ok(action(server.g,data))
      refreshAfterAction(tx,data)
      const frame={type:'frame',tick:1,seq:0,actionAck:seq,decisions:[[seq,ok]],data:makeFrame(server.g,tx)}
      ws.onmessage({data:JSON.stringify(frame)})
      assert.equal(rx.ack,0)
      assert.equal(rx.partsWait,undefined)
      assert.equal(app.data.partsReceipt.ok,ok)
    }finally{session.finish()}
  }
})

test('a reconnect during an order leaves a reviewable failure rather than an unfinishable receipt',()=>{
  const {app,online,deliver}=paired()
  assert.ok(deliver())
  run(app,'pit','lash')
  run(app,'counterParts',app.data.partsChoice.token)
  assert.match(garagePanel(app),/Checking the order/)
  online.replica={}
  assert.match(garagePanel(app),/Order not confirmed/)
  run(app,'pit','again')
  assert.match(garagePanel(app),/counterParts:/)
  assert.equal(online.sent.length,1)
})

test('no false receipt for a rival withdrawal or rejection at a now unreachable counter',()=>{
  for(const rival of [true,false]){
    const {server,client,app,rx,tx,online,deliver}=paired()
    assert.ok(deliver())
    run(app,'pit','lash')
    run(app,'counterParts',app.data.partsChoice.token)
    const m=online.sent[0],g=server.g
    if(rival)g.garages[station]={repairs:2,fuel:120,paint:1}
    else g.p=[0,13]
    assert.equal(action(g,m),false)
    refreshAfterAction(tx,m)
    rx.ack=online.seq
    const frame=makeFrame(g,tx)
    assert.ok(frame.pack&&frame.forecourts)
    assert.ok(deliver(frame))
    assert.equal(app.data.partsReceipt.ok,false)
    assert.equal(client.g.bag.wire,undefined)
    assert.equal(client.g.garages[station]?.repairs,rival?2:undefined)
    assert.equal(rx.partsWait,undefined)
  }
})

test('bad source, stale pump face and malformed offers never reach an inventory write',()=>{
  const {g,a,b}=forecourt()
  const valid=request(g,a,'lash')
  for(const data of [{source:b.id},{source:'mx/fuel/A'},{source:'constructor'},{source:'unloaded/carpark/pump/1'},
    {source:undefined},{k:'lash'},{k:[]},{k:'constructor'},{k:'lash.3.guessed'},{k:'__proto__'}])
    assert.equal(action(g,{...valid,...data}),false)
  assert.deepEqual(g.garages,{})
  assert.equal(g.bag.cloth,2)
  assert.ok(action(g,valid))
  assert.equal(g.bag.cloth,1)
})

test('frame validation rejects malformed or repeated stations before changing actor or inventory',()=>{
  const {server,client,rx,deliver}=paired()
  const rows=[[station]],before=wire(client.g.bag)
  const corrupt=[null,{},[null],['x'],[...rows,...rows],[['mx/fuel/A/carpark']],[['x\n/carpark']],[[station,120,4,1,false]],
    [[station,-1,2,1,false]],[[station,171,2,1,false]],[[station,1,1,2,false]],
    [[station,1,1,1,0]],[[station,1,1,1,false,null]],Array.from({length:13},(_,i)=>[i+'/carpark'])]
  const f=makeFrame(server.g)
  f.actor.health=55;f.pack.bag.cloth=1
  for(const forecourts of corrupt){
    assert.equal(validForecourts(forecourts),false)
    assert.throws(()=>deliver({...f,forecourts}),/Invalid actor/)
    assert.deepEqual(client.g.bag,before)
    assert.equal(client.g.health,100)
    assert.equal(rx.last,undefined)
  }
  assert.ok(validForecourts([[station,43.99,0,1,true]]))
})

test('the nearest bounded service channel ignores distant history, duplicates and Motor Pool stock',()=>{
  const {g}=forecourt()
  const fixtures=[...pumps(),...pumps(),...pumps(2,[3,0],[1,0],'mx/fuel/A/carpark')]
  for(let i=19;i>=1;i--){
    const id='road/'+i+'/carpark'
    fixtures.push(...pumps(1,[i*2,0],[1,0],id))
    g.garages[id]={fuel:17.21,repairs:2,paint:1}
  }
  fixtures.push(...pumps(0,[186,0],[1,0],'other/carpark'))
  g.space.sectors.values().next().value.fixtures=fixtures
  for(let i=0;i<1500;i++)g.garages['distant/'+i+'/carpark']={fuel:0,repairs:0,paint:0}
  const rows=forecourtRows(g)
  assert.equal(rows.length,12)
  assert.deepEqual(rows[0],[station])
  assert.equal(rows.at(-1)[0],'road/11/carpark')
  assert.ok(validForecourts(rows))
  const encoded=encodeFrame(g)
  assert.deepEqual(JSON.parse(encoded.raw).forecourts,rows)
})
