import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as pause} from 'node:timers/promises'
import {parentPort,workerData,Worker} from 'node:worker_threads'
import {WebSocket} from 'ws'
import {createGameServer} from '../tools/serve.mjs'
import {worldContract} from '../Elsewhere/src/world-contract.js'

const source='drop/camp-kit',take={cmd:'pack',kind:'take',k:'wall',source,campTake:1}
const build='a'.repeat(64),seats=['host','guest']
const held=bag=>bag?.wall??0
const same=assert.deepEqual
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

// No room, survivor or checkpoint is injected. Abruptly retire only this
// test's own isolated gateway so shutdown cannot write a final save for us.
async function serve(worldDir){
  const {server}=createGameServer({worldDir,dedicated:true,serverBuild:build,maxPlayers:2})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  parentPort.postMessage(server.address().port)
}

function snapshot(file){
  const db=new DatabaseSync(file,{readOnly:true})
  try{
    const row=db.prepare('SELECT revision,shared,host_save,guest_save FROM worlds').get()
    return {revision:row.revision,shared:JSON.parse(row.shared),host:JSON.parse(row.host_save),guest:JSON.parse(row.guest_save)}
  }finally{db.close()}
}

async function connect(origin,hello,sockets){
  const ws=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
  sockets.push(ws)
  const c={data:{},out:[],frames:0,visible:false,decisions:0}
  let seq=0,fault
  const send=m=>ws.send(JSON.stringify(m))
  ws.on('error',error=>{fault=error})
  ws.on('message',bytes=>{
    const m=JSON.parse(bytes)
    if(m.type!=='frame'){c.out.push(m);return}
    c.frames++
    c.reply=m.campReply
    if(c.reply?.decision)c.decisions++
    c.applied=m.seq
    c.net=m.net
    Object.assign(c.data,m.data)
    const stock=m.data.stock?.find(row=>row[0]===source)
    if(stock)c.stock=held(stock[1])
    if(m.campReply?.decision?.result.ok||held(c.data.pack?.bag)||c.stock===0)c.visible=true
  })
  async function until(done){
    const end=Date.now()+45000
    while(!done()){
      if(fault)throw fault
      if(ws.readyState===WebSocket.CLOSED||Date.now()>end)throw Error('Dedicated room did not reach '+done)
      await pause(15)
    }
  }
  async function next(type){
    await until(()=>c.out.some(m=>m.type===type))
    return c.out.splice(c.out.findIndex(m=>m.type===type),1)[0]
  }
  async function play(){
    send({type:'load'})
    assert.equal((await next('ready')).campVersion,1)
    send({type:'active'})
    await until(()=>c.frames&&c.data.pack&&c.data.drops)
    assert.equal(c.reply,undefined)
  }
  async function approach(){
    const kit=c.data.drops.find(d=>d.id===source)
    assert.ok(kit)
    const distance=()=>Math.hypot(kit.p[0]-c.data.p[0],kit.p[1]-c.data.p[1])
    async function move(w){
      const camYaw=Math.atan2(kit.p[0]-c.data.p[0],c.data.p[1]-kit.p[1])
      send({type:'controls',seq:++seq,data:{camYaw,pitch:.15,paused:false,input:{w,slow:true}}})
      await until(()=>c.applied>=seq)
    }
    for(let n=0;n<80&&distance()>1.9;n++)await move(true)
    await move(false)
    await until(()=>c.data.speed<.2&&c.stock===1)
    assert.ok(distance()<2.75)
    return +distance().toFixed(3)
  }
  function bid(){
    const id=++seq
    send({type:'action',seq:id,data:take})
    return id
  }
  await once(ws,'open')
  send({...hello,build,protocol:2,worldContract})
  const welcome=await next('welcome')
  assert.ok(welcome.durable&&welcome.dedicated)
  assert.ok(!Object.hasOwn(welcome.shared??{},'roomCamp'))
  assert.ok(!Object.hasOwn(welcome.personal??{},'roomCamp'))
  assert.ok(!Object.hasOwn(welcome.personal??{},'campCommand'))
  return Object.assign(c,{welcome,play,approach,bid,send,next,until})
}

async function contest(seed,first){
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-camp-cold-'))
  const file=join(dir,'worlds.sqlite'),sockets=[]
  const order=first==='host'?seats:[...seats].reverse()
  let room,gateway
  async function stop(){
    if(gateway)await gateway.terminate()
    gateway=null
    for(const socket of sockets.splice(0))socket.terminate()
  }
  async function boot(roles,prior){
    await stop()
    gateway=new Worker(new URL(import.meta.url),{workerData:{campCold:dir},stderr:true})
    gateway.stderr.resume() // The failed SQLite write deliberately stops the simulation.
    const [port]=await once(gateway,'message')
    const clients={}
    for(const role of roles){
      const hello=role==='guest'?{type:'join',name:'Oak',outfit:'fisherman',room}:room?
        {type:'host',room}:{type:'host',name:'Ash',outfit:'hiker',seed,mode:'explore',nonce:1}
      const c=clients[role]=await connect('http://127.0.0.1:'+port,hello,sockets)
      const w=c.welcome
      room??=w.room
      assert.equal(w.role,role)
      assert.equal(w.game.seed,seed)
      if(prior){
        assert.equal(w.revision,prior.revision)
        same(w.personal.bag,prior[role].bag)
        same(w.shared.cache[source],prior.shared.cache[source])
      }
    }
    await Promise.all(roles.map(k=>clients[k].play()))
    return clients
  }
  try{
    const original=await boot(seats)
    await Promise.all(seats.map(role=>original[role].approach()))
    // Save only the pristine baseline, before *any* pickup is attempted.
    original.host.send({type:'save',seq:1})
    const saved=await original.host.next('saved')
    const before=snapshot(file)
    assert.equal(saved.revision,before.revision)
    assert.ok(!before.shared.roomCamp)
    assert.equal(before.shared.cache[source].wall,1)
    for(const k of seats)assert.equal(held(before[k].bag),0)

    // A second SQLite writer holds the real write lock. No substitute event,
    // injected save callback or forged checkpoint ACK is involved.
    const rejected=[]
    const lock=new DatabaseSync(file)
    try{
      lock.exec('BEGIN IMMEDIATE')
      original[first].bid()
      for(const k of seats){
        const c=original[k]
        assert.match((await c.next('error')).message,/simulation stopped/)
        const failure=c.out.find(m=>m.type==='autosave'&&m.ok===false)
        assert.equal(failure?.revision,before.revision)
        rejected.push(failure.revision)
        assert.equal(c.decisions,0)
        assert.equal(c.visible,false)
        assert.equal(c.stock,1)
      }
    }finally{lock.close()}
    await stop()
    const failed=snapshot(file)
    same(digest(failed),digest(before),'Failed commit changed the database')

    const players=await boot(order,failed)
    const distances=await Promise.all(seats.map(k=>players[k].approach()))
    // Both contenders are in reach and submit before either reply is read.
    const bids=Object.fromEntries(order.map(k=>[k,players[k].bid()]))
    await Promise.all(seats.map(k=>players[k].until(()=>players[k].reply?.seq===bids[k])))
    const won=seats.filter(k=>players[k].reply.decision?.result.ok)
    assert.equal(won.length,1)
    const winner=won[0],loser=seats.find(k=>k!==winner)
    const result=players[winner].reply.decision.result
    assert.equal(result.events.length,1)
    assert.equal(result.receipt.actor,winner)
    assert.equal(result.events[0].kind,'pack.taken')
    assert.equal(result.receipt.remaining,0)
    const {world,target,version:revision,remaining:reported}=result.receipt
    const resync={world,target,revision,remaining:reported}
    same(players[loser].reply,{seq:bids[loser],decision:null,reason:'stale_revision',resync})
    assert.equal(players[loser].decisions,0)
    const paid=snapshot(file)
    assert.ok(paid.revision>failed.revision)
    same(paid.shared.roomCamp,{receipt:result.receipt,event:result.events[0]})
    for(const k of seats){
      const c=players[k]
      await c.until(()=>c.stock===0)
      assert.equal(held(c.data.pack.bag),Number(k===winner))
      assert.equal(c.net.checkpointOk,true)
      same(paid[k].bag,k===winner?{...before[k].bag,wall:1}:before[k].bag)
    }
    const {wall,...remaining}=before.shared.cache[source]
    assert.equal(wall,1)
    same(paid.shared.cache[source],remaining)

    // Neither player sends campAck. Stop the gateway without a save or Leave.
    await stop()
    same(digest(snapshot(file)),digest(paid))
    const cold=await boot([loser,winner],paid),stale=[],retryEvents=[]
    for(const k of [loser,winner]){
      const c=cold[k]
      await c.until(()=>c.stock===0)
      same(c.data.pack.bag,paid[k].bag)
      for(let i=0;i<2;i++){
        const seq=c.bid()
        await c.until(()=>c.reply?.seq===seq)
        if(k===loser){
          same(c.reply,{seq,decision:null,reason:'stale_revision',resync})
          stale.push(c.reply.reason)
          assert.equal(c.decisions,0)
        }else{
          const replay=c.reply.decision.result
          assert.ok(replay.ok)
          same(replay.receipt,result.receipt)
          same(replay.events,[])
          retryEvents.push(replay.events.length)
        }
        same(c.data.pack.bag,paid[k].bag)
        assert.equal(c.stock,0)
        c.send({type:'campAck',seq})
        await c.until(()=>!c.reply)
      }
    }
    const after=snapshot(file)
    same(after.shared.roomCamp,paid.shared.roomCamp)
    same(after.shared.cache[source],remaining)
    for(const k of seats)same(after[k].bag,paid[k].bag)
    return {seed,first,winner,distances,revisions:[before.revision,failed.revision,paid.revision,after.revision],
      rejected,prePickup:seats.map(k=>held(failed[k].bag)),priorStock:held(failed.shared.cache[source]),
      held:seats.map(k=>held(after[k].bag)),remaining:held(after.shared.cache[source]),stale,retryEvents,
      revision:after.shared.roomCamp.receipt.worldRevision,event:result.events[0].kind,
      tick:result.receipt.tick,committedPair:digest(after.shared.roomCamp)}
  }finally{
    await stop()
    await rm(dir,{recursive:true,force:true,maxRetries:4})
  }
}

if(workerData?.campCold)await serve(workerData.campCold)
else for(const [seed,first] of [['0','host'],['00','guest'],['00','host'],['0','guest']]){
  test('cold camp contest, seed '+seed+', '+first+' requests first',{timeout:180000},async t=>{
    t.diagnostic(JSON.stringify(await contest(seed,first)))
  })
}
