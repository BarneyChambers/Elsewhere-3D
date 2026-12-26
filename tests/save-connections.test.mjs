import test from 'node:test'
import assert from 'node:assert/strict'
import {RunStore} from '../src/saves.js'

function setup(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'indexedDB',previous);else delete globalThis.indexedDB})
  t.mock.timers.enable({apis:['setTimeout']})
  const opens=[]
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open(){
    const request={}
    opens.push(request)
    return request
  }}})
  const store=new RunStore()
  function ready(request=opens.at(-1)){
    const db={transactions:0,closed:false,close(){db.closed=true},transaction(){
      if(db.closed)throw new DOMException('Connection closed','InvalidStateError')
      db.transactions++
      const txn={objectStore:()=>({getAll:()=>({result:[]}),getAllKeys:()=>({result:[]}),
        get:()=>({result:undefined}),put(){},delete(){}}),abort(){txn.onabort()}}
      queueMicrotask(()=>txn.oncomplete())
      return txn
    }}
    request.result=db
    request.onsuccess()
    return db
  }
  return {store,ready,opens}
}

test('retry after a blocked, failed or timed out database open requires no page reload',async t=>{
  const {store,ready,opens}=setup(t)
  for(const reason of ['onblocked','onerror','timeout']){
    const list=store.list(),open=opens.at(-1)
    if(reason==='timeout')t.mock.timers.tick(4001)
    else open[reason]()
    await assert.rejects(list,/unavailable/)
  }
  const waiting=[store.list(),store.list()]
  assert.equal(opens.length,4)
  const db=ready()
  assert.deepEqual(await Promise.all(waiting),[[],[]])
  assert.equal(db.transactions,2)
  const late=ready(opens[2])
  assert.ok(late.closed&&!db.closed)
  assert.deepEqual(await store.list(),[])
  assert.equal(opens.length,4)
})

test('a version change or unexpected close releases just the old connection',async t=>{
  const {store,ready,opens}=setup(t)
  const first=ready()
  await store.list()
  first.onversionchange()
  assert.ok(first.closed)
  const pending=store.list()
  assert.equal(opens.length,2)
  const second=ready()
  await pending
  first.onclose?.()
  assert.deepEqual(await store.list(),[])
  assert.equal(opens.length,2)
  second.closed=true
  second.onclose()
  const third=store.list()
  assert.equal(opens.length,3)
  ready()
  assert.deepEqual(await third,[])
})
