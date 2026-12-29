// One disposable thread per endpoint. Only the transport is supplied here.
// Observe the loaded game's own World, including the browser's lazy creation.
import assert from 'node:assert/strict'
import {DisplayCache} from '../Elsewhere/src/display.js'
import {createHash} from 'node:crypto'
import {isMainThread,parentPort,workerData} from 'node:worker_threads'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {LRU} from '../Elsewhere/src/math.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {departures} from '../src/transit.js'
import {inspect} from '../src/inspection.js'

export const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex')
export const receiptOf=(route,data)=>route==='host'?data.trip.boarding.roleClaim.receipt:
  route==='inspector'?data.item.stationRole:data.stationRole

// Install counters only in this thread. No module or prototype in the
// test runner is changed. A hit rewrites an LRU even when order ends equal.
function meter(seed){
  let active,current,worlds=0
  const caches=[],live=new WeakSet(),seen=new WeakSet(),lruMaps=new WeakSet()
  const define=Object.defineProperty
  Object.defineProperty=function(target,name,descriptor){
    const result=Reflect.apply(define,this,arguments)
    if(name==='lakeStage'&&target instanceof World&&target.seed===seed){
      active??=target
      worlds++
    }
    return result
  }
  function attach(){
    if(caches.length||!active?.conurbations)return
    for(const value of Object.values(active)){
      if(value instanceof LRU){
        caches.push(value)
        live.add(value.map)
      }else if(value instanceof Map||value instanceof WeakMap)live.add(value)
    }
  }
  function order(){
    attach()
    // The lazy browser World has no caches before the first packet. Empty
    // caches still count as empty once its constructor has installed them.
    return digest(caches.flatMap(({map},i)=>map.size?[[i,...map.keys()]]:[]))
  }
  function observe(prototype,methods,measure){
    for(const method of methods){
      const original=prototype[method]
      assert.equal(typeof original,'function')
      prototype[method]=function(...args){
        if(current)measure(this,args,method)
        return Reflect.apply(original,this,args)
      }
    }
  }
  observe(World.prototype,['query','chunk','cityLevels'],world=>{
    attach()
    if(world===active)current.query++
    else current.otherQuery++
  })
  observe(LRU.prototype,['get','clear'],(cache,args,method)=>{
    attach()
    // The first worker packet constructs a World. DisplayCache.clear()
    // initializes its two empty maps before the cache belongs to any world.
    if(method==='clear'&&cache instanceof DisplayCache&&!Object.hasOwn(cache,'slots')&&
       !cache.map.size&&!cache.dictionary.size&&!live.has(cache.map))current.displayInit++
    current.lru++
    lruMaps.add(cache.map)
    if(live.has(cache.map))current.liveLru++
  })
  function mutation(map,args){
    attach()
    if(live.has(map))current.liveWrite++
    if(seen.has(map))current.knownWrite++
    if(lruMaps.has(map))current.lruWrite++
    if(map instanceof WeakMap){
      current.weakWrite++
      if(active&&args[0]===active)current.liveWeakKey++
    }else current.mapWrite++
    if(!current.refusal)seen.add(map)
  }
  observe(Map.prototype,['set','delete','clear'],mutation)
  observe(WeakMap.prototype,['set','delete'],mutation)
  return {
    begin(id,refusal){
      assert.equal(current,undefined)
      current={id,refusal,before:order(),query:0,otherQuery:0,displayInit:0,lru:0,liveLru:0,
        liveWrite:0,knownWrite:0,lruWrite:0,liveWeakKey:0,weakWrite:0,mapWrite:0}
    },
    end(id){
      const row=current
      current=undefined
      assert.equal(row.id,id)
      const after=order()
      assert(active&&caches.length)
      return {...row,after,worlds,caches:caches.length,occupied:caches.filter(c=>c.map.size).length}
    }
  }
}

async function listen(){
  const {seed,route,trace,hold,saved,rejected}=workerData
  const counts=meter(seed)
  parentPort.on('message',({id})=>counts.begin(id,rejected.includes(id)))
  // A diagnostic digest is the only thing allowed through at this point.
  // Never publish a successful command to the caller before termination.
  const send=parentPort.postMessage.bind(parentPort)
  parentPort.postMessage=function(answer,...transfer){
    if(hold&&answer.id===12){
      assert.equal(answer.generator,GENERATOR_ID)
      assert(!answer.error&&answer.data)
      const receipt=receiptOf(route,answer.data)
      assert(receipt?.entity&&receipt.planKey)
      trace.postMessage({stage:'resolved_before_post',id:answer.id,result:digest(answer.data),
        receipt:digest(receipt),counts:counts.end(answer.id)})
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,30000)
      throw Error('Station publication barrier was not stopped')
    }
    return send(answer,...transfer)
  }
  if(route==='host')await import('../tools/terrain-worker.mjs')
  else if(route==='worker'){
    globalThis.self={postMessage:(data,files)=>parentPort.postMessage(data,files)}
    await import('../src/worker.js')
    parentPort.on('message',data=>self.onmessage({data}))
  }else{
    const world=saved?(await restoreWorld(saved,{cacheScale:.06})).world:new World(seed,{cacheScale:.06})
    assert.equal(world.seed,seed)
    parentPort.on('message',({id,fixture})=>{
      try{
        let data
        if(route==='embedded')data=departures(world,fixture)
        else{
          assert.equal(route,'inspector')
          const report=inspect(world,fixture.p,undefined,fixture.roleClaim?fixture:undefined)
          const item=report.features.find(f=>f.id===fixture.id)
          assert.equal(report.seed,seed)
          assert(item?.stationRole)
          data={seed:report.seed,p:report.p,item}
        }
        parentPort.postMessage({id,data,generator:world.generatorId})
      }catch(error){
        parentPort.postMessage({id,error:error.code??error.message,field:error.field,view:error.view})
      }
    })
  }
  // All four production paths resolve a station synchronously. The observer
  // runs last so a mutation followed by an undo cannot escape the counters.
  parentPort.on('message',({id})=>trace.postMessage(counts.end(id)))
  trace.postMessage({ready:true})
}

if(!isMainThread&&workerData?.stationObservation)await listen()
