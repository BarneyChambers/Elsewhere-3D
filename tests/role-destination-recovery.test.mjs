import test from 'node:test'
import assert from 'node:assert/strict'
import {CoopSession} from '../src/coop-session.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'

function open(t){
  t.mock.timers.enable({apis:['setTimeout']})
  const sockets=[]
  const game={seed:'00',mode:'explore',nonce:0}
  const session=new CoopSession({hello:{seed:game.seed},origin:'https://example.invalid',change(){},socket(){
    const ws={readyState:1,sent:[],send(text){this.sent.push(JSON.parse(text))},
      receive(packet){this.onmessage({data:JSON.stringify(packet)})},
      close(code){if(this.readyState===3)return;this.code=code;this.readyState=3;this.onclose()}}
    sockets.push(ws)
    return ws
  }})
  t.after(()=>session.finish())
  function ready(ws){
    ws.onopen()
    ws.receive({type:'welcome',game,durable:true,dedicated:true,role:'host',
      room:'a'.repeat(32),worldId:worldIdentity(game),planKey:viewWorldKey(game.seed)})
    if(!session.requested)session.load()
    ws.receive({type:'ready'})
    assert(session.simReady)
    return ws
  }
  session.connect()
  const first=ready(sockets[0])
  return {session,first,resume(){
    t.mock.timers.tick(800)
    assert.equal(sockets.length,2)
    const current=ready(sockets[1])
    assert.deepEqual(current.sent.map(m=>m.type),['resume','load'])
    return current
  }}
}
const ticket={source:'station/first',id:'station/second',line:'rail'}
const result=point=>({type:'destination',point})

test('a lost fare confirmation cannot land another request or trigger a second charge',async t=>{
  const {session,first,resume}=open(t)
  const trip=session.regroup(null,ticket)
  assert.equal(session.regroup(null,ticket),null)
  t.mock.timers.tick(29999)
  assert(session.destination)
  t.mock.timers.tick(1)
  assert.equal(await trip,null)
  assert.equal(session.regroup([-40,-90]),null)
  assert.equal(first.code,4000)
  assert.equal(first.sent.filter(m=>m.type==='regroup').length,1)
  const next=resume()
  const retry=session.regroup([-40,-90])
  first.receive(result([300,450]))
  assert(session.destination)
  next.receive(result([-40,-90]))
  assert.deepEqual(await retry,[-40,-90])
  assert.deepEqual(next.sent.filter(m=>m.type==='regroup'),[{type:'regroup',point:[-40,-90]}])
  t.mock.timers.tick(30000)
  assert.equal(next.readyState,1)
})

test('a disconnected room clears its pending destination before the next seat is ready',async t=>{
  const {session,first,resume}=open(t)
  const trip=session.regroup(null,ticket)
  first.close(4000)
  assert.equal(session.destination,null)
  assert.equal(await trip,null)
  const current=resume()
  const refused=session.regroup(null,ticket)
  current.receive(result(null))
  assert.equal(await refused,null)
  t.mock.timers.tick(30000)
  assert.equal(current.readyState,1)
  current.send=()=>{throw Error('socket closed')}
  assert.equal(await session.regroup(null,ticket),null)
  assert.equal(current.code,4000)
  assert.equal(session.destination,null)
})

test('a stuck close handshake resumes once and rejects a late destination on the retired socket',async t=>{
  const {session,first,resume}=open(t)
  let closes=0
  first.close=code=>{
    assert.equal(code,4000)
    first.readyState=2
    closes++
  }
  const pending=session.regroup(null,ticket)
  t.mock.timers.tick(30000)
  assert.equal(await pending,null)
  assert.equal(session.state,'retry')
  assert.equal(session.simReady,false)
  assert.equal(session.ws,null)
  assert.equal(closes,1)
  const next=resume()
  const travel=session.regroup([45,-73])
  first.receive(result([980,1]))
  first.onclose()
  assert.equal(session.ws,next)
  assert.equal(session.state,'online')
  assert(session.destination)
  next.receive(result([45,-73]))
  assert.deepEqual(await travel,[45,-73])
  assert.deepEqual(next.sent.map(m=>m.type),['resume','load','regroup'])
  assert.equal(first.sent.filter(m=>m.type==='regroup').length,1)
  t.mock.timers.tick(45000)
  assert.equal(session.ws,next)
  assert.equal(session.simReady,true)
  assert.equal(closes,1)
})
