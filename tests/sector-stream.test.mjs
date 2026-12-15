import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as turn} from 'node:timers/promises'
import {nextSector,loadRing,sectorWorkers} from '../src/sector-stream.js'
import {add,dist2,random,SIZE,tile,tileKey} from '../src/geo.js'

const tiles=Array.from({length:9},(_,i)=>[i,-14])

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
