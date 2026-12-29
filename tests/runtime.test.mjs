import assert from 'node:assert/strict'
import test from 'node:test'
import {checkRuntime,checkWorker,inspectRuntime,diagnosticReport} from '../src/runtime.js'

function fixture(){
  const active=new Set(),urls=new Set()
  class Worker{
    constructor(){active.add(this)}
    postMessage(data){queueMicrotask(()=>this.onmessage({data:{data,canvas:true}}))}
    terminate(){active.delete(this)}
  }
  const gl={MAX_TEXTURE_SIZE:2048,MAX_RENDERBUFFER_SIZE:4096,MAX_VERTEX_TEXTURE_IMAGE_UNITS:16,
    MAX_ARRAY_TEXTURE_LAYERS:256,getParameter:key=>key,isContextLost:()=>false}
  const env={Worker,CompressionStream,DecompressionStream,structuredClone,crypto,
    URL:{createObjectURL(){urls.add('probe');return 'probe'},revokeObjectURL(url){urls.delete(url)}}}
  const canvas={getContext:()=>gl}
  const map=new Map([['unrelated','keep']])
  const records={store:{db:Promise.resolve({})},storage:{
    getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)
  }}
  return {env,canvas,gl,records,urls,active,map}
}

test('the preflight uses one short worker and leaves no object URL, listener or storage key',async()=>{
  const {env,canvas,records,urls,active,map}=fixture()
  const status=await checkRuntime(env,canvas,records)
  assert.deepEqual(status.blocks,[])
  assert.deepEqual(status.warnings,[])
  assert.equal(urls.size+active.size,0)
  assert.deepEqual([...map],[['unrelated','keep']])
})

test('the presentation canvas skips depth and multisampling when preflight acquires the context',()=>{
  const {env,canvas,gl}=fixture()
  const requests=[]
  canvas.getContext=(kind,options)=>{requests.push([kind,options]);return gl}
  assert.deepEqual(inspectRuntime(env,canvas).blocks,[])
  assert.deepEqual(requests,[['webgl2',{
    powerPreference:'high-performance',antialias:false,alpha:false,depth:false,stencil:false
  }]])
})

test('graphics, worker, clone and codec failures each have a specific early explanation',()=>{
  const {env,canvas,gl}=fixture()
  const check=(overrides,display=canvas)=>inspectRuntime({...env,...overrides},display).blocks.join(' ')
  assert.match(check({},{getContext(){throw Error()}}),/WebGL 2/)
  assert.match(check({Worker:undefined}),/workers/)
  assert.match(check({structuredClone:undefined}),/clone/)
  assert.match(check({DecompressionStream:undefined}),/gzip/)
  assert.match(check({DecompressionStream:class{constructor(){throw Error()}}}),/gzip/)
  for(const limit of Object.keys(gl).filter(k=>k.startsWith('MAX_'))){
    gl[limit]--
    if(limit==='MAX_RENDERBUFFER_SIZE')gl[limit]=1024
    assert.match(check({}),/render limits/)
    gl[limit]=4096
  }
})

test('blocked and timed-out workers release every resource, including when postMessage throws',async()=>{
  for(const fault of ['late','denied','post','read','policy']){
    const {env,urls,active}=fixture()
    const Worker=env.Worker
    env.Worker=class extends Worker{
      constructor(){
        if(fault==='denied')throw Error()
        super()
      }
      postMessage(){
        if(fault==='post')throw Error()
        if(fault==='read')this.onmessageerror()
        if(fault==='policy')this.onerror({preventDefault(){}})
      }
    }
    assert.equal(await checkWorker(env,5),null)
    assert.equal(urls.size+active.size,0)
  }
})

test('optional graphics, checksum, compression and partial storage have distinct playable fallbacks',async()=>{
  const {env,canvas,records}=fixture()
  env.crypto={};env.CompressionStream=undefined
  env.Worker.prototype.postMessage=function(data){this.onmessage({data:{data,canvas:false}})}
  records.storage=null
  const result=await checkRuntime(env,canvas,records)
  assert.deepEqual(result.blocks,[])
  assert.equal(result.warnings.length,4)
  assert.match(result.warnings.join(' '),/verification.*8 MiB.*decoder.*One save location/)
  records.store.db=Promise.resolve(null)
  assert.match((await checkRuntime(env,canvas,records)).warnings.join(' '),/Browser storage/)
})

test('a diagnostic shares only the displayed fields and never reads a raw save or exception',()=>{
  const privateValue='C:/someone/private/May'
  const fields={agent:'Mozilla Chrome/130 '+privateValue,quality:2,category:'Saved games',stack:privateValue,
    manifest:{source:'a'.repeat(40),build:'b'.repeat(64),atlas:privateValue,label:privateValue},
    runtime:{blocks:[],warnings:[privateValue],secret:privateValue},saved:{seed:'private'}}
  const text=diagnosticReport(fields),report=JSON.parse(text)
  assert.ok(!text.includes('private'))
  assert.equal(report.browser,'Chromium')
  assert.equal(report.symptom,'Saved games')
  assert.equal(report.game,'a'.repeat(40))
  assert.equal(report.atlas,'development')
  assert.ok(!('seed' in report||'metrics' in report))
  const withData=JSON.parse(diagnosticReport({...fields,seed:'東京 & Côte',timings:{ready:54.85,first:-6,fps:Infinity,trace:privateValue}}))
  assert.deepEqual(withData.metrics,{readyMs:55})
  assert.equal(withData.seed,'東京 & Côte')
  const prefix='山'.repeat(79)
  assert(!Object.hasOwn(JSON.parse(diagnosticReport({...fields,seed:prefix+'🚢'})),'seed'))
  assert.equal(JSON.parse(diagnosticReport({...fields,seed:prefix+'A'})).seed,prefix+'A')
})
