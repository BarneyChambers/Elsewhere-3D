import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as turn} from 'node:timers/promises'
import {nextSector,loadRing,pruneSectors,sectorWorkers,SectorStream} from '../src/sector-stream.js'
import {flat,world} from './fixture.mjs'
import {add,dist2,random,SIZE,tile,tileKey} from '../src/geo.js'

const tiles=Array.from({length:9},(_,i)=>[i,-14])

function moving(){
  const g=world({mode:'explore'}),calls=[],active=[]
  g.speed=36;g.velocity=[36,0];g.driving='demo';g.p=[55,0]
  const worker={async ask(op,{i,j}){calls.push([i,j]);return flat(i,j)}}
  const view={addTile(d){active.push(d.key)},removeTile(){}}
  const queue=new SectorStream(worker,g)
  return {g,queue,view,calls,active,worker}
}
test('streaming pipelines up to two sectors, activates one per frame and discards abandoned trips',async()=>{
  const {g,queue,view,calls,active}=moving()
  queue.advance(view,1024)
  await turn()
  assert.equal(calls.length,2)
  assert.equal(active.length,0)
  assert.notDeepEqual(calls[0],calls[1])
  queue.advance(view,1024)
  assert.equal(active.length,1)
  await turn()
  assert.equal(calls.length,3)
  g.space=world().space
  queue.advance(view,1024)
  assert.equal(active.length,1)
})
test('the leading tile stays out of simulation until crossing a boundary',async()=>{
  for(const forward of [true,false]){
    const {g,queue,view,calls,active}=moving()
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i||j)g.integrate(flat(i,j))
    assert(queue.advance(view,512))
    await turn()
    assert.deepEqual(calls,[[3,0]])
    queue.advance(view,512)
    assert(!g.space.sectors.has('3:0'))
    g.velocity=forward?[36,0]:[-36,0]
    g.p=forward?[65,0]:[42,0]
    queue.advance(view,512)
    assert.deepEqual(active,forward?['3:0']:[])
    assert(g.space.sectors.size<=25)
  }
})
test('movement blocked by an unloaded tile beats prediction and does not enqueue duplicates',async()=>{
  const {g,queue,view,calls,active}=moving()
  g.waitingTerrain=[-65,0]
  assert.deepEqual(nextSector(g,0,0,2),[-1,0])
  assert.deepEqual(nextSector(g,0,0,2,[-1,0]),[1,0])
  g.waitingTerrain=null
  queue.advance(view,1024)
  // Before the first reply, the trailing end reaches a different sector.
  g.waitingTerrain=[-65,0]
  await turn()
  assert.deepEqual(calls,[[1,0],[-1,0]])
  queue.advance(view,1024)
  assert.deepEqual(active,['-1:0'])
  assert.equal(queue.ready.length,1)
  assert.deepEqual(nextSector(g,0,0,2),[1,0])
  g.waitingTerrain=[5000,0]
  assert.deepEqual(nextSector(g,0,0,2),[1,0])
})
test('boost covers the next gap before a closer flank without skipping a waiting bumper',async()=>{
  const {g,queue,view,calls}=moving()
  g.driving=null;g.flight={};g.p=[0,0];g.speed=192;g.velocity=[192,0]
  g.integrate(flat(1,0))
  queue.lead=.9
  assert.deepEqual(nextSector(g,0,0,2),[1,-1])
  queue.advance(view,1024)
  assert.deepEqual(calls,[[2,0]])
  g.waitingTerrain=[-65,0]
  await turn()
  assert.deepEqual(calls,[[2,0],[-1,0]])
  assert.equal(queue.readyDistance(),0)
  g.waitingTerrain=null
  assert.equal(queue.readyDistance(),192)
  queue.advance(view,1024)
  assert.equal(queue.readyDistance(),320)
  queue.close()
})
test('a sharp camera turn protects nearby flanks until travel stabilises',()=>{
  for(const mode of ['snap','arc','resumed','landing','aircraft']){
    const {g,queue,view,calls}=moving()
    g.driving=null;g.p=[0,0];g.speed=192;g.time=0
    if(mode==='aircraft')g.pilot={airborne:true}
    else g.flight={pending:mode==='landing'}
    g.integrate(flat(1,0))
    queue.now=()=>360
    queue.measure(0)
    g.velocity=mode==='arc'?[191,13]:[0,192]
    queue.observeTurn()
    g.time=.01;g.velocity=[192,0]
    queue.observeTurn()
    if(mode==='resumed')g.time+=3
    // The cell 192 m away is beyond two and a half replies, inside
    // the usual prediction window.
    queue.advance(view,512)
    assert.deepEqual(calls,[mode==='snap'?[1,-1]:[2,0]],mode)
    queue.close()
  }
})
test('a free camera can catch a moving gap without delaying a landing or a real aircraft',()=>{
  for(const mode of ['camera','landing','aircraft']){
    const {g,queue,view,worker}=moving()
    g.driving=null;g.p=[189,0]
    if(mode==='aircraft')g.pilot={airborne:true}
    else g.flight={pending:mode==='landing'}
    g.speed=192;g.velocity=[192,0]
    queue.now=()=>320
    queue.measure(0)
    const jobs=[]
    worker.ask=(op,{i,j})=>new Promise(()=>jobs.push([op,i,j]))
    queue.advance(view,512)
    // The camera leaves 1:0 in 16 ms. Repeatedly asking for the cell
    // below it with a 320 ms delivery time never catches up.
    assert.deepEqual(jobs,[['tile',mode==='camera'?2:1,0]])
    assert.equal(queue.readyDistance(),0)
    queue.close()
  }
})
test('a stationary corner landing requests its own cell ahead of scenery and detail',async()=>{
  const {g,queue,view,worker}=moving()
  g.driving=null;g.flight={pending:true};g.p=[64,64];g.speed=0;g.velocity=[0,0]
  g.space.sectors.get('0:0').detailLayout=[1,1]
  const jobs=[]
  worker.ask=(op,{i,j})=>new Promise(done=>jobs.push({op,i,j,done}))
  queue.advance(view,1024)
  assert.deepEqual(jobs.map(({op,i,j})=>[op,i,j]),[['tile',1,1]])
  assert.equal(queue.readyDistance(),0)
  jobs[0].done(flat(1,1))
  await turn()
  queue.advance(view,1024)
  assert.equal(queue.readyDistance(),null)
  assert(jobs.some(job=>job.op==='near'))
  queue.close()
})
test('high-speed vertical movement still promotes the detail immediately underneath',()=>{
  const {g,queue,view,worker}=moving()
  g.driving=null;g.flight={};g.speed=192;g.velocity=[0,0]
  g.space.sectors.get('0:0').detailLayout=[1,1]
  const jobs=[]
  worker.ask=op=>new Promise(()=>jobs.push(op))
  queue.advance(view,1024)
  assert.equal(queue.readyDistance(),null)
  assert.equal(jobs[0],'near')
  queue.close()
})
test('normal streaming errors surface on the next tick',async()=>{
  const {queue,view,worker}=moving()
  worker.ask=async()=>{throw Error('terrain unavailable')}
  queue.advance(view,512)
  await turn()
  assert.throws(()=>queue.advance(view,512),/terrain unavailable/)
})

test('one diagonal crossing retires nine sectors and rebuilds dynamic obstacles only once',()=>{
  const g=world({mode:'explore'}),removed=[]
  const view={removeTile:k=>removed.push(k)}
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    if(!i&&!j)continue
    const d=flat(i,j)
    d.vehicles.push({id:d.key,p:d.origin,yaw:0,model:0,y:0})
    g.integrate(d)
  }
  const v=g.navVersion
  g.vehicles['-2:-2'].modified=true
  pruneSectors(g,view,0,0,2)
  assert.equal(g.navVersion,v)
  pruneSectors(g,view,1,1,2)
  assert.equal(g.navVersion,v+1)
  assert.equal(new Set(removed).size,9)
  assert.equal(g.space.sectors.size,16)
  assert.equal(Object.keys(g.vehicles).length,16)
  assert.ok(g.vehicles['-2:-2'])
  assert.equal(g.space.dynamic.length,60)
  for(const s of g.space.dynamic)assert.ok(g.space.sectors.has(s.entity))
})

test('unloading one side of a cell preserves the other side in order and invalidates cached bounds',()=>{
  const wall=x=>({a:[x,2],b:[x,3],y:0,h:2,r:.09})
  const a=wall(64),b=wall(64.03),c=wall(64.07)
  const g=world({},flat(0,0,[a]))
  g.integrate(flat(1,0,[b,c]))
  const shared=[...g.space.cells.values()].find(cell=>cell.includes(a)&&cell.includes(b))
  shared.boxes=new Float64Array(12)
  g.unload('0:0')
  assert.deepEqual([...shared],[b,c])
  assert.equal(shared.boxes,null)
  g.unload('1:0')
  assert.equal(g.space.cells.size,0)
})

test('sector priority keeps stable ties and looks ahead in flight, on roads and aboard the shuttle',()=>{
  const rng=random(942)
  for(let n=0;n<1024;n++){
    const p=n%4?[rng()*2e7-1e7,rng()*2e7-1e7]:[(n%7-3)*SIZE+64,64]
    const i=tile(p[0]),j=tile(p[1]),sectors=new Map(),slots=[]
    const g={p,space:{sectors},speed:n%3?rng()*333:0,velocity:[rng()*224-112,rng()*224-112]}
    g[['flight','driving','pilot','walking','trainTrip'][n%5]]=true
    for(let x=i-2;x<=i+2;x++)for(let z=j-2;z<=j+2;z++){
      slots.push([x,z])
      if(n%19===0||rng()<.74)sectors.set(tileKey(x,z),true)
    }
    const score=([x,z],q)=>dist2([x*SIZE,z*SIZE],q)
    slots.sort((a,b)=>score(a,p)-score(b,p))
    if((g.flight||g.driving||g.pilot||g.trainTrip)&&g.speed){
      const next=add(p,g.velocity,Math.min(.78,185/g.speed))
      const cost=t=>t[0]===i&&t[1]===j?-1:score(t,next)*.53+score(t,p)*.47
      slots.sort((a,b)=>cost(a)-cost(b))
    }
    assert.deepEqual(nextSector(g,i,j,2),slots.find(([x,z])=>!sectors.has(tileKey(x,z))))
  }
})

test('cap generator count for low memory and unknown devices',()=>{
  assert.equal(sectorWorkers({}),1)
  assert.equal(sectorWorkers({hardwareConcurrency:16}),1)
  for(const [cores,memory,expected] of [[4,8,1],[16,4,1],[8,8,2],[32,8,3]])
    assert.equal(sectorWorkers({hardwareConcurrency:cores,deviceMemory:memory}),expected)
})

test('out-of-order replies apply exactly once in original distance order',async()=>{
  for(const lanes of [1,2,3]){
    const seen=[],arrivals=[],closed=[]
    let waiting=0,peak=0
    const make=helper=>({
      async init(){},
      async ask(op,req){
        assert.equal(op,'tile')
        assert.deepEqual(req,{i:req.i,j:-14,detail:1024,...(helper?{seed:'Oak'}:{})})
        peak=Math.max(++waiting,peak)
        if(!helper)await turn()
        waiting--;arrivals.push(req.i)
        return req.i
      },
      close(){closed.push(helper)}
    })
    await loadRing(make(false),'Oak',tiles,1024,(d,n)=>{assert.equal(d,n);seen.push(n)},lanes,()=>make(true))
    assert.deepEqual(seen,tiles.map(t=>t[0]))
    assert(peak<=lanes)
    if(lanes>1)assert.notEqual(arrivals[0],0)
    assert.deepEqual(closed,Array(lanes-1).fill(true))
  }
})

test('a denied or failed helper retries on the primary once and stays disabled',async()=>{
  for(const fail of ['constructor','init','tile']){
    let attempts=0,closed=0
    const seen=[]
    const create=()=>{
      attempts++
      if(fail==='constructor')throw Error('Worker blocked')
      return {
        async init(){if(fail==='init')throw Error('Import failed')},
        async ask(){throw Error('Worker closed')},
        close(){closed++}
      }
    }
    const primary={ask:(op,r)=>{assert.equal(r.seed,undefined);return r.i}}
    await loadRing(primary,'Oak',tiles,512,n=>seen.push(n),2,create)
    assert.deepEqual(seen,tiles.map(t=>t[0]))
    assert.equal(attempts,1)
    assert.equal(closed,fail==='constructor'?0:1)
  }
})

test('stopping a load closes its helpers and any unpresented sector bitmaps',async()=>{
  const abort=new AbortController()
  let finish,closed=0,bitmaps=0
  const bitmap=()=>({sheet:{close(){bitmaps++}}})
  const world={ask:()=>new Promise(resolve=>{finish=resolve})}
  let warm
  const ready=new Promise(resolve=>{warm=resolve})
  const create=()=>({
    async init(){},
    async ask(){warm();return bitmap()},
    close(){closed++}
  })
  const load=loadRing(world,'Oak',tiles,512,assert.fail,2,create,'explore',abort.signal)
  await ready
  abort.abort()
  await assert.rejects(load,{name:'AbortError'})
  assert.equal(closed,1)
  finish(bitmap())
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(bitmaps,2)
  await assert.rejects(loadRing(world,'Elm',tiles,512,assert.fail,2,assert.fail,'explore',abort.signal),{name:'AbortError'})
})

test('primary failure stops the job without resubmitting cancelled requests',async()=>{
  let count=0,closed=0
  const primary={ask(){count++;throw Error('Primary failed')}}
  function create(){
    let abort
    return {
      async init(){},
      ask(){return new Promise((resolve,reject)=>{abort=reject})},
      close(){closed++;abort?.(Error('Aborted'))}
    }
  }
  await assert.rejects(loadRing(primary,'Oak',tiles,512,assert.fail,3,create),/Primary failed/)
  await turn()
  assert.equal(count,1)
  assert.equal(closed,2)
})

test('late detail cannot overwrite a replacement sector and never reseeds the world',async()=>{
  const g=world({mode:'explore'})
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i||j)g.integrate(flat(i,j))
  const d=g.space.sectors.get('2:0')
  d.detailLayout=[4,6]
  const jobs=[],added=[]
  const stream=new SectorStream({ask(op,{i,j}){
    return new Promise(resolve=>jobs.push({op,i,j,resolve}))
  }},g)
  const view={addDetail(tile,data){added.push([tile,data])}}
  stream.advance(view,1024)
  assert.equal(jobs.length,0)
  g.p=[63,0];g.speed=5;g.velocity=[5,0]
  stream.advance(view,1024)
  assert.equal(jobs.length,1)
  assert.deepEqual([jobs[0].op,jobs[0].i,jobs[0].j],['near',2,0])
  g.unload(d.key)
  const replacement=flat(2,0)
  replacement.detailLayout=[4,6]
  g.integrate(replacement)
  jobs[0].resolve({id:1})
  await turn()
  stream.advance(view,1024)
  assert.equal(added.length,0)
  jobs[1].resolve({id:2})
  await turn()
  stream.advance(view,1024)
  assert.deepEqual(added,[[replacement,{id:2}]])
  assert.equal(g.space.sectors.size,25)
})

test('coarse requests avoid distant mesh work and keep restored broken geometry together',async()=>{
  const g=world({mode:'explore'}),jobs=[]
  const stream=new SectorStream({ask(op,req){jobs.push(req);return Promise.resolve(flat(req.i,req.j))}},g)
  g.breaks.set('2:0/lamp/test',[1])
  const view={addTile(){},removeTile(){}}
  for(let n=0;n<29;n++){stream.advance(view,1024);await turn()}
  const find=(i,j)=>jobs.find(r=>r.i===i&&r.j===j)
  assert.equal(find(2,2).coarse,true)
  assert(!find(2,0).coarse)
  assert(!find(1,1).coarse)
})

test('turning away frees a speculative bitmap once and never closes an accepted tile',async()=>{
  for(const keep of [false,true]){
    const {g,queue,view,worker,active}=moving()
    let closed=0
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i||j)g.integrate(flat(i,j))
    worker.ask=async(op,{i,j})=>({...flat(i,j),sheet:{close(){closed++}}})
    queue.advance(view,512)
    await turn()
    assert.equal(queue.ready.length,1)
    queue.advance(view,512)
    assert.equal(closed,0)
    g.p=keep?[66,0]:[12,0]
    g.speed=0;g.velocity=[0,0]
    queue.advance(view,512)
    assert.equal(closed,keep?0:1)
    assert.deepEqual(active,keep?['3:0']:[])
    queue.close()
    queue.close()
    assert.equal(closed,keep?0:1)
    await turn()
  }
})

test('replacing a space frees both waiting bitmaps at the first stream update',async()=>{
  const {g,queue,view,worker}=moving()
  const closed=[]
  worker.ask=async(op,{i,j})=>({...flat(i,j),sheet:{close(){closed.push([i,j])}}})
  queue.advance(view,1024)
  await turn()
  assert.equal(queue.ready.length,2)
  g.space=world().space
  assert.equal(queue.advance(view,1024),false)
  assert.equal(queue.ready.length,0)
  queue.close()
  assert.equal(closed.length,2)
})

test('ready distance stops at the first hole along actual motion, including reverse and exact corners',()=>{
  const {g,queue}=moving()
  assert.equal(queue.readyDistance(),9)
  g.integrate(flat(2,0))
  assert.equal(queue.readyDistance(),9)
  g.integrate(flat(1,0))
  assert.equal(queue.readyDistance(),265)
  g.velocity=[-3,0];g.p=[64,0]
  assert.equal(queue.readyDistance(),128)
  g.p=[-64,0]
  assert.equal(queue.readyDistance(),0)
  g.velocity=[0,0]
  assert.equal(queue.readyDistance(),null)
  g.waitingTerrain=[-67,0]
  assert.equal(queue.readyDistance(),0)
  g.waitingTerrain=null
  g.velocity=[-4,4];g.p=[0,0]
  g.integrate(flat(-1,1))
  assert(Math.abs(queue.readyDistance()-192*Math.SQRT2)<1e-8)
  g.velocity=[-3.9,4]
  assert(Math.abs(queue.readyDistance()-16*Math.hypot(3.9,4))<1e-8)
  g.p=[-1e7,1e7]
  assert.equal(queue.readyDistance(),0)
  queue.close()
  assert.equal(queue.readyDistance(),null)
})
