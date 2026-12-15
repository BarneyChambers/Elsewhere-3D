import test from 'node:test'
import assert from 'node:assert/strict'
import {Generator} from '../src/files.js'
import {loadRing} from '../src/sector-stream.js'

function harness(t,prepare=async()=>'test'){
  t.mock.timers.enable({apis:['setTimeout']})
  const workers=[]
  const world=new Generator({prepare,deadline:30,create(){
    const worker={jobs:[],postMessage(q){this.jobs.push(q)},terminate(){this.ended=true},
      send(data,index=0){this.onmessage({data:{id:this.jobs[index].id,data}})}}
    workers.push(worker)
    return worker
  }})
  t.after(()=>world.close())
  return {world,workers}
}

test('a stalled worker unpack has a deadline and a late result cannot create a worker',async t=>{
  let done
  const {world,workers}=harness(t,()=>new Promise(resolve=>{done=resolve}))
  const result=assert.rejects(world.init(),/Preparing the world took too long/)
  t.mock.timers.tick(30)
  await result
  done('late')
  await Promise.resolve()
  assert.equal(workers.length,0)
})
for(const op of ['start','tile','route','board','departures','save']){
  test(op+' deadline clears the queue and the next request uses a new worker and the same world',async t=>{
    const {world,workers}=harness(t)
    await world.init()
    if(op!=='start'){
      const start=world.ask('start',{seed:'Faraway'})
      workers[0].send({});await start
    }
    const first=assert.rejects(world.ask(op,op==='start'?{seed:'Faraway'}:{}),/took too long/)
    const pending=assert.rejects(world.ask('field'),/took too long/)
    t.mock.timers.tick(29)
    assert.equal(world.waiting.size,2)
    t.mock.timers.tick(1)
    await Promise.all([first,pending])
    assert.equal(world.waiting.size,0)
    assert.ok(workers[0].ended)
    const next=world.ask('tile',{i:2,j:3})
    assert.equal(workers[1].jobs[0].seed,'Faraway')
    workers[0].onmessage({data:{id:workers[1].jobs[0].id,data:'old'}})
    workers[0].onerror({message:'old error'})
    workers[1].send('new')
    assert.equal(await next,'new')
    t.mock.timers.tick(100)
    assert.ok(!workers[1].ended)
  })
}
test('a late tile after a timeout never integrates and a closed session cannot restart',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  const seen=[]
  const loading=assert.rejects(loadRing(world,'X',[[1,1],[1,2]],512,d=>seen.push(d),1),/Loading terrain/)
  t.mock.timers.tick(30)
  await loading
  workers[0].send('late tile')
  assert.deepEqual(seen,[])
  const request=assert.rejects(world.ask('route'),/closed/)
  world.close()
  await request
  await assert.rejects(world.ask('start'),/closed/)
  assert.equal(workers.length,2)
})
test('failed posts, unreadable responses and failed workers clear pending calls',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  workers[0].postMessage=()=>{throw Error('bad message')}
  await assert.rejects(world.ask('details'),/bad message/)
  assert.equal(world.waiting.size,0)
  for(const method of ['onmessageerror','onerror']){
    workers.at(-1).postMessage=()=>{}
    const request=world.ask('field')
    workers.at(-1)[method]({message:'failed'})
    await assert.rejects(request,/failed/)
    assert.equal(world.waiting.size,0)
  }
})
