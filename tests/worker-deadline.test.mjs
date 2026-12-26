import test from 'node:test'
import assert from 'node:assert/strict'
import {Generator} from '../src/files.js'
import {loadRing} from '../src/sector-stream.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {GRID,SIZE} from '../src/geo.js'

const spawn=seed=>({seed,generator:GENERATOR_ID,p:[0,0],centre:[0,0],town:'Field',yaw:0})
function tile(i,j){
  const mesh={data:new Float32Array(),indices:new Uint16Array()}
  return {key:i+':'+j,origin:[i*SIZE,j*SIZE],heights:new Float32Array((GRID+1)**2),
    rooms:[],doors:[],fixtures:[],vehicles:[],containers:[],spawns:[],solids:[],base:mesh,glass:mesh}
}

function harness(t,prepare=async()=>'test'){
  t.mock.timers.enable({apis:['setTimeout']})
  const workers=[]
  const world=new Generator({prepare,deadline:30,create(){
    const worker={jobs:[],postMessage(q){this.jobs.push(q)},terminate(){this.ended=true},
      send(data,index=0,generator=GENERATOR_ID){this.onmessage({data:{id:this.jobs[index].id,generator,data}})}}
    workers.push(worker)
    return worker
  }})
  t.after(()=>world.close())
  return {world,workers}
}

test('regional Command results are checked against the position at request time',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  const p=[8221257.9,-12566063.7],sites=[{id:'military',name:'Çamköy',p:[8285440,-12605824]}]
  const found=world.ask('commands',{p})
  p[0]=0
  workers[0].send(sites)
  assert.deepEqual(await found,sites)
  const far=assert.rejects(world.ask('commands',{p}),/unexpected data/)
  workers[0].send(sites,1)
  await far
})

test('a mismatched generator cannot start a game or supply a replacement worker sector',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  for(const generator of [undefined,'different']){
    const start=assert.rejects(world.ask('start',{seed:'Trip'}),/generator/)
    const queued=assert.rejects(world.ask('field'),/generator/)
    workers.at(-1).send({generator})
    await Promise.all([start,queued])
    assert.equal(workers.at(-1).ended,true)
    assert.equal(world.waiting.size,0)
  }
  const tile=assert.rejects(world.ask('tile',{i:0,j:0}),/generator/)
  workers.at(-1).send({key:'0:0'},0,'different')
  await tile
  const start=world.ask('start',{seed:'Trip'})
  workers.at(-1).send(spawn('Trip'))
  assert.equal((await start).generator,GENERATOR_ID)
})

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
      workers[0].send(spawn('Faraway'));await start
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
    const fresh=tile(2,3)
    workers[1].send(fresh)
    assert.equal(await next,fresh)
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

test('sector timings are bounded, avoid world contents and distinguish construction from main-thread unpacking',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  for(let n=0;n<50;n++){
    const job=world.ask('tile',{i:8,j:-2})
    const w=workers[0]
    w.onmessage({data:{id:w.jobs[n].id,generator:GENERATOR_ID,data:{...tile(8,-2),privateData:'resident'},cost:[14,3]}})
    await job
  }
  assert(world.messages.length>0&&world.messages.length<=32)
  const latest=world.messages.at(-1)
  assert.equal(latest.build,14)
  assert.equal(latest.pack,3)
  assert.equal(latest.op,'tile')
  assert(latest.decode>=0&&latest.elapsed>=latest.decode)
  assert(!JSON.stringify(latest).includes('resident'))
})

test('wrong sector, malformed transfer and invalid timings never enter a waiting client',async t=>{
  const {world,workers}=harness(t)
  await world.init()
  const w=workers[0]
  const wrong=assert.rejects(world.ask('tile',{i:1,j:2}),/unexpected data/)
  const broken=assert.rejects(world.ask('tile',{i:1,j:3}),/sector/)
  const good=world.ask('tile',{i:1,j:4})
  const current=tile(1,4)
  w.send(current,2)
  w.send({...tile(1,3),solids:{boxes:new Float64Array(0),rows:['missing']}},1)
  w.send(tile(0,2),0)
  await Promise.all([wrong,broken])
  assert.equal(await good,current)
  const pending=assert.rejects(world.ask('tile',{i:1,j:4}),/Invalid reply/)
  let closed=0
  w.onmessage({data:{id:w.jobs[3].id,generator:GENERATOR_ID,data:{sheet:{close(){closed++}}},cost:[-1,4]}})
  await pending
  assert.equal(closed,1)
  assert.equal(world.messages.length,0)
  assert.equal(world.waiting.size,0)
  assert.ok(w.ended)
  assert.doesNotThrow(()=>w.onmessage({data:{data:{sheet:{close:false}}}}))
})
