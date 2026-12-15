import test from 'node:test'
import assert from 'node:assert/strict'
import {FlightSurvey} from '../src/flight-survey.js'

function fixture(){
  const requests=[],views=[]
  const game={space:{},p:[33,-12],seed:'Salt',speed:0,velocity:[0,0],planes:new Map()}
  const worker={
    closed:0,init:async()=>{},
    ask(op,q){
      assert.equal(op,'survey')
      return new Promise((resolve,reject)=>requests.push({...q,resolve,reject}))
    },
    close(){this.closed++}
  }
  const job=new FlightSurvey(game,d=>views.push(d),worker)
  const sheet={closed:0,close(){this.closed++}}
  return {job,game,requests,views,sheet,worker}
}

test('a linked flight can prepare its horizon before the view resets, with a single full-size request',async()=>{
  const {job,game,requests,views,sheet}=fixture()
  let ready
  const setup=new Promise(resolve=>{ready=resolve})
  const result=job.request(2,setup)
  await Promise.resolve()
  assert.equal(requests.length,1)
  assert.equal(requests[0].res,2048)
  requests[0].resolve({sheet})
  await Promise.resolve()
  assert.deepEqual(views,[])
  assert.equal(job.request(2),undefined)
  ready()
  await result
  assert.equal(views[0].sheet,sheet)
  assert.equal(sheet.closed,0)
  game.ready=true;game.flight={}
  assert.equal(job.request(2),undefined)
  assert.equal(requests.length,1)
})

test('an airborne save keeps the aircraft mask, quality and latest direction across requests',async()=>{
  const {job,game,requests}=fixture()
  game.ready=true;game.pilot={airborne:true}
  game.planes.set('moved',{id:'moved',modified:true})
  game.planes.set('parked',{id:'parked'})
  const a=job.request(0)
  await Promise.resolve()
  assert.deepEqual(requests[0].moved,['moved'])
  assert.equal(requests[0].res,1024)
  game.p=[920,0];game.speed=400;game.velocity=[400,0]
  assert.equal(job.request(0),undefined)
  requests[0].resolve({})
  await a
  const b=job.request(1)
  await Promise.resolve()
  assert.equal(requests.length,2)
  assert.deepEqual(requests[1].origin,[1024,0])
  requests[1].resolve({})
  await b
})

test('a late bitmap is closed after leaving, landing or replacing the simulation space',async()=>{
  for(const leave of [
    ({job})=>job.close(),
    ({game})=>{game.ready=true;game.flight=null},
    ({game})=>{game.space={}}
  ]){
    const f=fixture(),pending=f.job.request(2)
    await Promise.resolve()
    leave(f)
    f.requests[0].resolve({sheet:f.sheet})
    await pending
    assert.equal(f.sheet.closed,1)
    assert.equal(f.views.length,0)
    assert.equal(f.job.last,null)
  }
})

test('a failed survey frees its worker and permits the regular horizon fallback',async t=>{
  t.mock.method(console,'warn',()=>{})
  const {job,requests,worker}=fixture()
  const before=job.request(2)
  await Promise.resolve()
  requests[0].reject(Error('unavailable'))
  await before
  assert(job.failed)
  assert(!job.busy)
  assert.equal(job.last,null)
  assert.equal(job.request(2),undefined)
  job.close()
  assert.equal(worker.closed,1)
})

test('a late setup cannot revive a closed flight',async()=>{
  const {job,requests,views,sheet}=fixture()
  let release
  const ready=new Promise(resolve=>{release=resolve})
  const run=job.request(2,ready)
  await Promise.resolve()
  requests[0].resolve({sheet})
  await Promise.resolve()
  job.close()
  release()
  await run
  assert.equal(views.length,0)
  assert.equal(sheet.closed,1)
})
