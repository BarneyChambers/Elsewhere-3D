import assert from 'node:assert/strict'
import test from 'node:test'
import {once} from 'node:events'
import {Worker} from 'node:worker_threads'
import {validWorldReply,validWorldRequest,validWorldResult} from '../src/worker-contract.js'
import {world,flat} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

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
