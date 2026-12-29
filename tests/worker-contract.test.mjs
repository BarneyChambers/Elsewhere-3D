import assert from 'node:assert/strict'
import test from 'node:test'
import {once} from 'node:events'
import {Worker} from 'node:worker_threads'
import {validWorldReply,validWorldRequest,validWorldResult} from '../src/worker-contract.js'
import {world,flat} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Generator} from '../src/files.js'
import {VERSION,saveWorld,readWorldSave} from '../Elsewhere/src/index.js'

const point=[4,-6],fixture={id:'rail/stop',p:point}
const start={id:1,op:'start',nonce:3,seed:'Unit',point}
const tile={id:2,op:'tile',mode:'explore',detail:512,i:-1,j:2,coarse:false}

test('a world worker accepts restart seeds, helper tiles and additional optional metadata',()=>{
  const progress=world().snapshot()
  const requests=[start,tile,{op:'near',i:0,j:2},{op:'rally',nonce:1,attempt:0,point},
    {op:'panorama',origin:point,res:0,moved:[]},{op:'survey',origin:point,res:2048},
    {op:'departures',fixture},{op:'board',nonce:2,trip:fixture},
    {op:'field',box:[-20,-20,300,110]},{op:'route',a:point,b:[1,3],mode:'drive'},
    {op:'save',progress},{op:'open',text:'{}'},{op:'airport',p:point,terminal:false,departed:['p0']},
    ...['garage','directory','classifieds','details'].map(op=>({op,p:point}))]
  for(const q of requests)assert(validWorldRequest({id:1,seed:'Unit',...q,future:{version:3}}),q.op)
  const route={id:4,op:'route',a:point,b:[12,-8]}
  for(const mode of ['walk','wheelchair','park','cycle','transit','stepTransit','parkTransit','stepParkTransit'])
    assert(validWorldRequest({...route,mode}),mode)
  const floors={startLevel:-1,endLevel:1}
  for(const mode of ['walk','wheelchair'])assert(validWorldRequest({...route,mode,floors}))
  assert(!validWorldRequest({...route,mode:'park',floors}))
  assert(!validWorldRequest({...route,mode:'walk',floors:{...floors,mode:'drive'}}))
  assert(!validWorldRequest({...route,mode:'wheelchair',floors:{...floors,endLevel:3}}))
  assert(validWorldRequest({id:4,op:'start',point:null},true))
  assert(validWorldRequest({id:3,op:'tile',i:0,j:-3},true))
  assert(validWorldRequest({id:3,op:'sector',i:0,j:-3},true))
  assert(validWorldRequest({id:5,op:'board',fixture,ticket:{id:'p/2',line:'cross'}},true))
})

test('worker request checks precede world changes, route queries and texture allocations',()=>{
  const bad=[null,[],{...start,nonce:-1},{...start,seed:'  '},{...start,id:NaN},{...start,op:'unknown'},
    {...start,point:[0,Infinity]},{...start,point:[0,0,3]},{...tile,i:1.5},{...tile,j:Infinity},
    {...tile,detail:1e6},{...tile,coarse:'false'},{...tile,mode:'unknown'},
    {id:9,op:'survey',origin:point,res:2048},{id:9,op:'panorama',origin:point,moved:[null]},
    {id:9,op:'field',box:[20,30,10,50]},{id:9,op:'route',a:point,b:undefined},
    {id:9,op:'board',trip:{id:'station'},nonce:2},{id:9,op:'save',progress:{p:point}}]
  for(const q of bad)assert(!validWorldRequest(q),q?.op)
  for(const q of [{id:4,op:'transfer',i:1,j:2},{id:1,op:'start',point:[0,NaN]},
    {id:5,op:'board',fixture,ticket:{id:'p/2'}},{id:3,op:'tile',i:0,j:Infinity}])
    assert(!validWorldRequest(q,true),q.op)
})

test('worker replies keep successful nulls separate from failures and reject malformed timings',()=>{
  for(const row of [{id:1,error:'Unsupported route'},{id:0,data:null},{id:3,data:[],cost:[0,1],future:3}])
    assert(validWorldReply(row))
  for(const row of [null,{},[],{id:1},{id:4,error:'Bad input',data:[]},{id:-1,data:{}},
    {id:1,data:{},cost:[NaN,1]},{id:2,data:null,cost:[0]},{id:3,error:[]},{id:4,data:{},cost:new Array(2)}])
    assert(!validWorldReply(row))
})

test('the result type, seed, sector key and buffer sizes belong to the issued request',()=>{
  const spawn={p:point,centre:point,seed:'Unit',town:'Field',yaw:0}
  assert.ok(validWorldResult(start,spawn))
  assert.ok(!validWorldResult(start,{...spawn,seed:'Different'}))
  const mesh={data:new Float32Array(30),indices:new Uint16Array(3)}
  const d={...flat(-1,2),base:mesh,glass:mesh,near:mesh,boats:[],future:true}
  assert.ok(validWorldResult(tile,d))
  assert.ok(validWorldResult(tile,{...d,base:{...mesh,blocks:new Float32Array(6)}}))
  for(const blocks of [new Float32Array(5),new Uint32Array(6),{}]){
    assert.ok(!validWorldResult(tile,{...d,base:{...mesh,blocks}}))
    assert.ok(!validWorldResult({...tile,op:'near'},{...mesh,blocks}))
  }
  assert.ok(validWorldResult(tile,flat(-1,2),true))
  for(const patch of [{origin:point},{key:'0:0'},{heights:new Float32Array(3)},
    {solids:{boxes:[]}}, {near:{...mesh,indices:new Uint16Array(2)}},{glass:null}])
    assert.ok(!validWorldResult(tile,{...d,...patch}))
  const rows=[
    ['near',mesh],['sector',d],['rally',spawn],['board',spawn],['departures',{trips:[fixture]}],
    ['details',{p:point,seed:'Unit'}],['route',{p:[point]}],['route',null],['airport',null],
    ['garage',fixture],['classifieds',[fixture]],['directory',[fixture]],['field',[]],
    ['save','{}'],['open',{seed:'Unit'}]
  ]
  for(const [op,data] of rows)assert.ok(validWorldResult({...tile,op},data),op)
  const panorama={origin:point,position:new Float32Array(9),slope:new Int8Array(12),colour:new Uint8Array(12),indices:mesh.indices}
  for(const op of ['survey','panorama']){
    assert.ok(validWorldResult({op},panorama))
    assert.ok(!validWorldResult({op},{...panorama,colour:new Uint8Array(8)}))
    const row={...panorama,indices:new Uint32Array(99),blocks:new Float32Array(12)}
    assert.ok(validWorldResult({op},row))
    for(const blocks of [new Float32Array(6),new Uint32Array(12),[]])
      assert.ok(!validWorldResult({op},{...row,blocks}))
  }
  assert.ok(!validWorldResult({op:'route'},{p:[[1,Infinity]]}))
  assert.ok(!validWorldResult({op:'tile'},mesh))
})

test('session-only data cannot enter local or worker saves, optional metadata survives both checks',()=>{
  const s=world({mode:'survival',nonce:3}).snapshot()
  const save=progress=>validWorldRequest({op:'save',id:1,progress})
  assert.ok(save(validateSurvivor({...s,legacy:true,passenger:null})))
  for(const key of ['board','passenger','passengerOrigin','rideBoard','motionHistory','peers','ridePeer',
    'seatId','helmOrigin','helmSeat','helmView','serverReplica','shots']){
    const bad={...s,[key]:key==='helmSeat'?0:{id:'example'}}
    assert.ok(!save(bad),key)
    assert.throws(()=>validateSurvivor(bad),/session state/)
  }
})

test('a rejected worker request cannot displace the active world or export a different survivor',async t=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'self')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'self',prior);else delete globalThis.self})
  let response
  globalThis.self={postMessage:m=>{response=m}}
  await import('../src/worker.js')
  async function send(q){
    response=undefined
    await self.onmessage({data:q})
    assert(response)
    if(response.data!==undefined)assert.ok(validWorldResult(q,response.data),q.op)
    return response
  }
  assert.match((await send(null)).error,/request/i)
  // Geometry-only helpers may visit several worlds before any primary game.
  {
    const exact=String.fromCharCode(112,97,105,114,45,55296,45,65)
    const printed=String.fromCharCode(112,97,105,114,45,92,117,100,56,48,48,45,65)
    let id=90
    for(const seed of [exact,printed,exact,'0']){
      const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
      const q={id:++id,op:'tile',seed,planKey,i:0,j:0,mode:'explore',detail:0,coarse:true}
      const reply=await send(q)
      assert.equal(reply.id,q.id)
      assert.equal(reply.error,undefined)
      assert.equal(reply.planKey,planKey)
      assert.ok(validWorldResult(q,reply.data))
    }
    const queue=[]
    const client=new Generator({prepare:async()=>'isolated',create:()=>({
      postMessage:task=>queue.push(structuredClone(task)),terminate(){}
    })})
    try{
      await client.init()
      const first=client.ask('details',{seed:'0',p:[0,0]})
      const queued=client.ask('details',{p:[0,0]})
      for(const pending of [first,queued]){
        client.worker.onmessage({data:await send(queue.shift())})
        assert.equal((await pending).seed,'0')
      }
      assert.equal(client.seed,'0')
      assert.equal(client.waiting.size,0)
      assert.equal(queue.length,0)
    }finally{client.close()}
  }
  const spawned=await send(start)
  assert.equal(spawned.data.seed,'Unit')
  assert.equal(spawned.generator,GENERATOR_ID)
  assert.match((await send({...start,id:2,seed:'Different',point:[1,NaN]})).error,/request/i)
  assert.match((await send({id:3,op:'tile',i:Infinity,j:0})).error,/request/i)
  const g=world({nonce:3})
  g.readyAtSpawn()
  const progress=structuredClone(g.snapshot())
  const save={id:4,op:'save',progress}
  for(const bad of [{health:-10},{seed:'Different'},{rideBoard:{id:'car'}},{savedGenerator:'old'},{format:'old'}]){
    const reply=await send({...save,progress:{...progress,...bad}})
    assert(reply.error)
    assert(!reply.data)
  }
  const backup=await send({...save,progress:{...progress,futureField:'optional'}})
  assert.equal(typeof backup.data,'string')
  const opened=await send({id:5,op:'open',text:backup.data})
  assert.equal(opened.data.seed,'Unit')
  assert.equal(opened.data.progress.futureField,'optional')
  // The surrounding worker-contract test owns send(), backup and the
  // existing worker transport. Exercise a new client without another server.
  {
    const exact=String.fromCharCode(112,97,105,114,45,55296,45,65)
    const printed=String.fromCharCode(112,97,105,114,45,92,117,100,56,48,48,45,65)
    const key=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
    const queued=[]
    const client=new Generator({prepare:async()=>'isolated',create:()=>({
      postMessage:q=>queued.push(structuredClone(q)),terminate(){}
    })})
    try{
      await client.init()
      const complete=async(op,args)=>{
        const pending=client.ask(op,args)
        const task=queued.shift()
        const result=await send(task)
        assert.equal(result.error,undefined)
        assert.equal(result.planKey,key(task.seed))
        client.worker.onmessage({data:result})
        return pending
      }
      const point=[0,0]
      for(const [seed,other] of [['0','00'],['00','0'],[exact,printed],[printed,exact]]){
        const spawn=await complete('start',{seed,point,nonce:3})
        assert.equal(spawn.seed,seed)
        assert.equal(spawn.planKey,key(seed))
        const accepted={op:'start',id:180,seed,nonce:3,point,planKey:key(seed)}
        assert.match((await send({...accepted,planKey:'foreign'})).error,/Invalid world request/)
        for(const patch of [{planKey:'foreign'},{generator:'foreign'},{seed:other}]){
          assert.ok(!validWorldRequest({...accepted,...patch}))
          assert.ok(!validWorldResult(accepted,{...spawn,...patch}))
        }
        await assert.rejects(client.ask('start',{seed,planKey:'foreign',nonce:0}),/mismatch/)
        await assert.rejects(client.ask('details',{p:point,seed:other,planKey:key(other)}),/mismatch/)
        assert.equal(queued.length,0)
        const malformed=await send({op:'details',p:point,id:181,generator:'foreign'})
        assert.match(malformed.error,/Invalid world request/)
        assert.equal(malformed.data,undefined)
        const retained=await complete('details',{p:point})
        assert.equal(retained.seed,seed)
        const foreign={id:202,seed:other,planKey:key(other)}
        for(const wrong of [{op:'details',p:point},{op:'route',a:point,b:[1,1]},
          {op:'tile',i:0,j:0,detail:0},{op:'survey',origin:point,res:0}]){
          const denied=await send({...foreign,...wrong})
          assert.match(denied.error,/mismatch/)
          assert.equal(denied.data,undefined)
        }
        assert.match((await send({op:'open',text:backup.data,...foreign})).error,/mismatch/)
        const restored=await send({id:203,op:'open',seed:'Unit',planKey:key('Unit'),text:backup.data})
        assert.equal(restored.data.seed,'Unit')
        assert.equal(restored.data.progress.futureField,'optional')
        const file=await saveWorld({seed:other,version:VERSION,generatorId:GENERATOR_ID},
          {camera:{x:-0,y:3e-12,z:16.25}})
        assert.match((await send({id:204,op:'open',text:file,seed,planKey:key(seed)})).error,/mismatch/)
        const openedOther=await send({id:205,op:'open',text:file,seed:other,planKey:key(other)})
        assert.equal(openedOther.planKey,key(other))
        assert.equal(openedOther.data.seed,other)
        assert.equal((await readWorldSave(file)).seed,other)
        assert.equal((await complete('details',{p:point})).seed,seed)
        const copy=structuredClone(retained)
        for(const patch of [{planKey:key(other)},{planKey:undefined},{seed:other},
          {data:{...retained,seed:other}},{data:{...retained,planKey:key(other)}},{data:{...retained,generator:'foreign'}}]){
          const rejected=assert.rejects(client.ask('details',{p:point}),/unexpected data/)
          const q=queued.shift()
          assert.equal(q.seed,seed)
          assert.equal(q.planKey,key(seed))
          client.worker.onmessage({data:{id:q.id,generator:GENERATOR_ID,planKey:key(seed),data:retained,...patch}})
          await rejected
          assert.equal(client.seed,seed)
          assert.equal(client.waiting.size,0)
          assert.deepEqual(retained,copy)
        }
        assert.equal((await complete('details',{p:point})).seed,seed)
      }
      const obsolete=assert.rejects(client.ask('details',{p:point}),/unexpected data/)
      const earlier=await send(queued.shift())
      assert.equal((await complete('start',{seed:exact,point,nonce:3})).seed,exact)
      client.worker.onmessage({data:earlier})
      await obsolete
      const stale=client.worker
      const failed=assert.rejects(client.ask('start',{seed:printed,point,nonce:3}),/unexpected data/)
      const wrong=await send(queued.shift())
      stale.onmessage({data:{...wrong,planKey:key(exact)}})
      await failed
      assert.equal(client.seed,exact)
      assert.equal(client.worker,null)
      const retry=client.ask('start',{seed:exact,point,nonce:3})
      stale.onmessage({data:wrong})
      assert.equal(client.waiting.size,1)
      client.worker.onmessage({data:await send(queued.shift())})
      assert.equal((await retry).seed,exact)
      assert.equal(client.waiting.size,0)
      assert.equal(queued.length,0)
      const replaced=client.worker
      const nested=assert.rejects(client.ask('start',{seed:'0',point,nonce:0}),/unexpected data/)
      const message=await send(queued.shift())
      replaced.onmessage({data:{...message,data:{...message.data,planKey:key(exact)}}})
      await nested
      assert.equal(client.worker,null)
      assert.equal(client.seed,exact)
      assert.equal((await complete('start',{seed:exact,point,nonce:3})).seed,exact)
      assert.equal((await complete('details',{p:point})).seed,exact)
      assert.equal(client.waiting.size,0)
      assert.equal(queued.length,0)
    }finally{client.close()}
  }
})

test('the terrain worker rejects unrecognised requests without generating a fallback sector',async t=>{
  const worker=new Worker(new URL('../tools/terrain-worker.mjs',import.meta.url),
    {workerData:{seed:'Unit',nonce:1,mode:'survival'}})
  t.after(()=>worker.terminate())
  for(const data of [null,{id:8,op:'unknown',i:0,j:0},{id:9,op:'tile',i:.5,j:0},
    {id:10,op:'board',ticket:{},fixture:null}]){
    const next=once(worker,'message')
    worker.postMessage(data)
    const [reply]=await next
    assert.match(reply.error,/request/i)
    assert(!reply.data)
  }
  const next=once(worker,'message')
  worker.postMessage({id:11,op:'start',point})
  const [reply]=await next
  assert.equal(reply.generator,GENERATOR_ID)
  assert.ok(validWorldResult(start,reply.data,true))
})

async function checkRoomTerrain(){
  const {WorldEngine}=await import('../tools/world-engine.mjs')
  const key=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
  const exact='pair-'+String.fromCharCode(0xd800)+'-A'
  for(const [seed,other] of [['0','00'],[exact,'pair-\\ud800-A']]){
    const settings={seed,mode:'explore',nonce:3}
    const here={seed,planKey:key(seed)},away={seed:other,planKey:key(other)}
    assert.throws(()=>new WorldEngine({...settings,planKey:away.planKey}),/mismatch/)
    const engine=new WorldEngine(settings)
    const {terrain}=engine
    try{
      const first=terrain.ask('start',{})
      await assert.rejects(terrain.ask('start',away),/mismatch/)
      const spawn=await first
      assert.equal(spawn.seed,seed)
      const cell={i:0,j:0}
      const request=terrain.ask('tile',cell)
      await assert.rejects(terrain.ask('tile',{...cell,...away}),/mismatch/)
      const original=await request
      const count=terrain.id
      for(const patch of [away,{planKey:key(other)},{seed:other},{generator:'old'}]){
        await assert.rejects(terrain.ask('start',patch),/mismatch/)
        await assert.rejects(terrain.ask('tile',{...cell,...patch}),/mismatch/)
        await assert.rejects(terrain.request('start',{point,...patch}),/mismatch/)
      }
      assert.equal((await terrain.ask('tile',{...cell,...here})).key,original.key)
      assert.deepEqual(await terrain.ask('start',here),spawn)
      assert.equal(terrain.id,count)
      // Bypass the parent and prove the worker checks its own immutable room.
      for(const op of ['start','tile','sector']){
        const next=once(terrain.worker,'message')
        terrain.worker.postMessage({id:1001,op,...cell,point,...away})
        const [reply]=await next
        assert.match(reply.error,/mismatch/)
        assert.equal(reply.data,undefined)
      }
      // Intercept only the next genuine response, leaving its spawn intact.
      for(const patch of [{seed:other},{planKey:away.planKey},{planKey:undefined}]){
        terrain.worker.prependOnceListener('message',q=>Object.assign(q,patch))
        await assert.rejects(terrain.ask('start',{point}),/unexpected data/)
        assert.equal(terrain.pending.size,0)
      }
      const retry=await terrain.ask('start',{point,...here})
      assert.equal(retry.seed,seed)
      assert.deepEqual(retry.p,point)
    }finally{engine.close()}
  }
}

test('dedicated room seed survives cold, pending and cached terrain, stale replies and retry',checkRoomTerrain)
