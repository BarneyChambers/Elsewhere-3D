import test from 'node:test'
import assert from 'node:assert/strict'
import {on,once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {WebSocket} from 'ws'
import {createGameServer} from '../tools/serve.mjs'
import {checkpoint} from '../src/coop-save.js'
import {world} from './fixture.mjs'
import {worldContract,worldIdentity} from '../Elsewhere/src/world-contract.js'

const limit={timeout:10000}
const origin='https://worlds.example',hostKey='f'.repeat(64),build='a'.repeat(64)
const game={seed:'Unit',mode:'explore',nonce:73}
const owner={name:'Rowan',outfit:'hiker'},visitor={name:'Finch',outfit:'fisherman'}
const create={type:'host',build,hostKey,...owner,...game}
const reopen=room=>({type:'host',build,room,hostKey})
const joinWorld=room=>({type:'join',build,room,...visitor})
const resume=({room,token})=>({type:'resume',room,token,build})
const save=(seq,revision,data)=>({type:'checkpoint',seq,revision,...data})
const saved=(seq,revision)=>({type:'saved',seq,revision})
const active={type:'active'}
const gone={type:'peer',peer:null}

function snapshot(member,leader){
  const g=world({...game,outfit:member.outfit})
  g.p=member===owner?[4,6]:[8,10]
  g.space.open.add('lot~37/door')
  g.cache['lot~37/shelf']={soda:2}
  return JSON.parse(JSON.stringify(checkpoint(g,leader)))
}

// Drive the production HTTP and WebSocket paths. Restart the process-facing
// server with the same directory, preserving no JS objects or seat tokens.
async function fixture(t,options={}){
  const worldDir=await mkdtemp(join(tmpdir(),'elsewhere-world-'))
  const sockets=new Set()
  let current,address
  async function stop(){
    if(!current)return
    const closed=once(current.server,'close')
    for(const ws of sockets)ws.terminate()
    sockets.clear()
    current.stop()
    await closed
    current=null
  }
  t.after(async()=>{
    await stop()
    await rm(worldDir,{recursive:true,force:true})
  })
  async function restart(){
    await stop()
    current=createGameServer({origin,worldDir,hostKey,...options})
    current.server.listen(0,'127.0.0.1')
    await once(current.server,'listening')
    address='127.0.0.1:'+current.server.address().port
  }
  async function connect(){
    const ws=new WebSocket('ws://'+address+'/ws',{origin})
    sockets.add(ws)
    const inbox=on(ws,'message'),closed=once(ws,'close')
    closed.catch(()=>{})
    await once(ws,'open')
    const send=m=>ws.send(JSON.stringify(m))
    const next=async()=>JSON.parse((await inbox.next()).value[0].toString())
    return {ws,send,next,closed,async ask(m){send(m);return next()},async leave(){send({type:'leave'});await closed}}
  }
  async function request(key,path='/worlds'){
    const headers=key?{authorization:'Bearer '+key}:{}
    return fetch('http://'+address+path,{method:path==='/access'?'POST':'GET',headers:{origin,...headers}})
  }
  const list=async key=>(await (await request(key)).json()).worlds
  await restart()
  return {connect,request,list,restart}
}

test('owner catalog and invite lookup stay private across a restart with no connected players',limit,async t=>{
  const {connect,request,list,restart}=await fixture(t,{maxWorlds:2})
  assert.equal((await request()).status,403)
  assert.equal((await request('1'.repeat(32))).status,403)
  assert.equal((await request(hostKey)).headers.get('cache-control'),'no-store')
  const a=await connect(),b=await connect()
  const h=await a.ask(create),{room}=h
  assert.ok(h.durable&&h.leader)
  assert.deepEqual(h.profile,owner)
  assert.equal(h.personal,null)
  assert.equal(h.shared,null)
  assert.equal(h.revision,0)
  assert.equal((await request(h.token)).status,403)
  await b.ask({...create,seed:'Elsewhere'})
  assert.equal((await list(hostKey)).length,2)
  const [row]=await list(room)
  assert.ok(Number.isSafeInteger(row.updated))
  assert.deepEqual(await list(room),[{room,game,name:null,outfit:null,online:1,updated:row.updated}])
  assert.equal((await (await connect()).ask({...reopen(room),hostKey:room})).type,'error')
  await restart()
  assert.equal((await request(room,'/access')).status,204)
  assert.equal((await list(room))[0].online,0)
  assert.equal((await (await connect()).ask(resume(h))).code,'resumeExpired')
  assert.match((await (await connect()).ask(create)).message,/limit/)
  const guest=await (await connect()).ask(joinWorld(room))
  assert.ok(guest.leader)
  assert.equal(guest.role,'guest')
  assert.equal((await list(room))[0].name,visitor.name)
  assert.equal((await list(hostKey)).find(w=>w.room===room).name,owner.name)
})

test('independent saves survive guest-only play, server restart and owner return',limit,async t=>{
  const {connect,restart,list}=await fixture(t)
  const a=await connect(),b=await connect()
  const {room}=await a.ask(create)
  a.send(active)
  const hostSave=snapshot(owner,true),guestSave=snapshot(visitor,false)
  hostSave.shared.open=Array.from({length:1400},(_,i)=>'lot~'+i+'/door')
  assert.ok(JSON.stringify(hostSave).length>16384)
  assert.deepEqual(await a.ask(save(1,0,hostSave)),saved(1,1))
  const first=await b.ask(joinWorld(room))
  b.send(active)
  assert.equal(first.leader,false)
  assert.equal(first.personal,null)
  assert.deepEqual(first.shared,hostSave.shared)
  assert.deepEqual(await a.next(),{type:'peer',peer:visitor})
  assert.equal((await list(room))[0].online,2)
  assert.deepEqual(await b.ask(save(1,1,guestSave)),saved(1,1))
  await a.leave()
  assert.deepEqual(await b.next(),gone)
  assert.deepEqual(await b.next(),{type:'leader',leader:true,shared:hostSave.shared,revision:1})
  const next=snapshot(visitor,true)
  next.shared.cache['lot~37/shelf']={}
  assert.deepEqual(await b.ask(save(2,1,next)),saved(2,2))
  await restart()
  const c=await connect(),d=await connect()
  const again=await c.ask({...joinWorld(room),...owner})
  assert.ok(again.leader)
  assert.deepEqual(again.personal,next.personal)
  assert.deepEqual(again.profile,visitor)
  const returned=await d.ask(reopen(room))
  assert.equal(returned.leader,false)
  assert.deepEqual(returned.personal,hostSave.personal)
  assert.deepEqual(returned.shared,next.shared)
  assert.equal(returned.revision,2)
  assert.deepEqual(returned.peer,visitor)
  assert.deepEqual(await c.next(),{type:'peer',peer:owner})
  assert.deepEqual(await c.ask(save(1,2,{personal:null,shared:hostSave.shared})),saved(1,3))
  assert.deepEqual(await d.next(),{type:'shared',shared:hostSave.shared,revision:3})
  await c.leave()
  const respawn=await (await connect()).ask(joinWorld(room))
  assert.equal(respawn.personal,null)
  assert.deepEqual(respawn.shared,hostSave.shared)
})

test('entering play first takes authority from an idle lobby without revoking the owner seat',limit,async t=>{
  const {connect}=await fixture(t)
  const a=await connect(),b=await connect()
  const {room}=await a.ask(create)
  await b.ask(joinWorld(room))
  await a.next()
  b.send(active)
  const state={type:'leader',shared:null,revision:0}
  assert.deepEqual(await a.next(),{...state,leader:false})
  assert.deepEqual(await b.next(),{...state,leader:true})
  a.send(active)
  a.send({type:'world',data:{kind:'snapshot'}})
  assert.equal((await a.ask(save(1,0,snapshot(owner,true)))).type,'saveError')
  assert.deepEqual(await a.ask(save(2,0,snapshot(owner,false))),saved(2,0))
  const update={type:'world',data:{kind:'snapshot'}}
  b.send(update)
  assert.deepEqual(await a.next(),update)
  assert.deepEqual(await b.ask(save(1,0,snapshot(visitor,true))),saved(1,1))
  const shared=await a.next()
  assert.equal(shared.type,'shared')
  assert.equal(shared.revision,1)
  assert.equal(shared.personal,undefined)
  assert.deepEqual(await a.ask(save(3,0,snapshot(owner,false))),saved(3,1))
})

test('duplicate seats, stale sockets and failed checkpoints cannot overwrite committed state',limit,async t=>{
  const {connect}=await fixture(t)
  const a=await connect(),b=await connect()
  const h=await a.ask(create),{room}=h
  const j=await b.ask(joinWorld(room))
  await a.next()
  for(const hello of [reopen(room),joinWorld(room),{...joinWorld(room),build:'b'.repeat(64)}])
    assert.equal((await (await connect()).ask(hello)).type,'error')
  const c=await connect()
  assert.equal((await c.ask(resume(j))).token,j.token)
  assert.equal((await b.next()).type,'error')
  await b.closed
  assert.deepEqual(await a.next(),{type:'peer',peer:visitor})
  c.ws.terminate()
  assert.deepEqual(await a.next(),gone)
  const d=await connect()
  assert.notEqual((await d.ask(joinWorld(room))).token,j.token)
  assert.equal((await (await connect()).ask(resume(j))).code,'resumeExpired')
  assert.deepEqual(await a.next(),{type:'peer',peer:visitor})
  const data=snapshot(owner,true)
  assert.deepEqual(await a.ask(save(1,0,data)),saved(1,1))
  await d.next()
  for(const packet of [save(1,1,data),save(2,0,data),save(3,1,{...data,shared:null}),
    save(4,1,{...data,personal:{...data.personal,seed:'Another'}})])
    assert.equal((await a.ask(packet)).type,'saveError')
  assert.equal((await d.ask(save(1,1,snapshot(visitor,true)))).type,'saveError')
  await a.leave()
  assert.deepEqual(await d.next(),gone)
  assert.deepEqual(await d.next(),{type:'leader',leader:true,revision:1,shared:data.shared})
  const check=await (await connect()).ask(reopen(room))
  assert.deepEqual(check.personal,data.personal)
  assert.deepEqual(check.shared,data.shared)
})

test('only authenticated checkpoints may exceed 16 KiB and individual frames stay under 1 MiB',limit,async t=>{
  const {connect}=await fixture(t)
  const a=await connect(),b=await connect()
  const padding='a'.repeat(16384)
  assert.equal((await a.ask({...create,padding})).type,'error')
  await b.ask(create)
  assert.equal((await b.ask({type:'world',data:{kind:'snapshot',padding}})).type,'error')
  const c=await connect()
  await c.ask(create)
  c.send({type:'checkpoint',personal:{padding:padding.repeat(64)}})
  assert.equal((await c.closed)[0],1009)
})

test('dedicated invitations isolate each saved survivor through resume and server restarts',limit,async t=>{
  const {connect,list,request,restart}=await fixture(t,{dedicated:true,maxPlayers:4})
  const hello=m=>({worldContract,...m,protocol:2})
  const ask=async m=>(await connect()).ask(hello(m))
  assert.match((await ask({...create,worldContract:'obsolete'})).message,/generator/)
  let nested=[]
  for(let i=0;i<16;i++)nested=[nested]
  assert.match((await ask({...create,nested})).message,/Invalid message/)
  const host=await ask(create)
  assert.equal(host.worldId,worldIdentity(game))
  assert.equal(host.maxPlayers,4)
  assert.equal(host.invites.length,3)
  assert.equal(new Set(host.invites).size,3)
  const [first,second,third]=host.invites
  assert.equal(first,host.room)
  const b=await ask(joinWorld(first))
  const c=await ask({...joinWorld(second),name:'Marmot',role:'host'})
  assert.equal(c.role,'guest2')
  assert.equal(c.room,second)
  assert.equal(c.invites,undefined)
  assert.equal(c.online,3)
  assert(!JSON.stringify(c).includes(first))
  assert.equal((await request(second,'/access')).status,204)
  const [mine]=await list(second)
  assert.equal(mine.room,second)
  assert.equal(mine.name,'Marmot')
  assert.equal(mine.online,3)
  assert.equal((await list(first))[0].name,visitor.name)
  assert.equal((await list(third))[0].name,null)
  assert.equal((await ask(joinWorld(second))).type,'error')
  assert.equal((await ask({...resume(b),room:second})).type,'error')
  assert.equal((await ask({...resume(c),room:first})).type,'error')
  assert.equal((await ask(resume(c))).role,'guest2')
  const d=await ask(joinWorld(third))
  assert.equal(d.role,'guest3')
  assert.equal(d.online,4)
  await restart()
  assert.equal((await ask(resume(c))).code,'resumeExpired')
  const rejoined=await ask(joinWorld(second))
  assert.equal(rejoined.profile.name,'Marmot')
  assert.equal(rejoined.online,1)
  const returned=await ask(reopen(first))
  assert.deepEqual(returned.invites,host.invites)
  assert.deepEqual(returned.guestNames,[visitor.name,'Marmot',visitor.name])
  assert.equal((await ask(reopen(second))).type,'error')
})

test('server refuses invalid dedicated timing and memory bounds before opening the store',()=>{
  for(const option of [{maxPlayers:1},{maxPlayers:201},{maxPlayers:3.5},{hz:100},{snapHz:99},{heapMb:10240}]){
    assert.throws(()=>createGameServer({worldDir:'unused',dedicated:true,...option}),/MAX_PLAYERS|SIM_HZ|SNAPSHOT_HZ|ROOM_HEAP_MB/)
  }
})
