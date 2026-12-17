import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../tools/interior-samples.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {random} from '../src/geo.js'
import {fittingFrame} from '../src/fitting-tools.js'
import {writingDepth} from '../src/fitted-seats.js'
import {workstation} from '../src/workstations.js'

function proof(f){
  const m=new Batch(),entries=new Map()
  m.observe=(first,...keys)=>{
    for(const key of keys)entries.set(key,{first,end:m.n})
  }
  workstation(fittingFrame(m,{p:[0,0],u:[1,0]},0),f,
    {office:f.activity==='office',fabric:0x506070,wood:0x602012},random(123))
  const {data}=m.bake()
  const depth=writingDepth(f),seen=new Set()
  for(const [key,{first,end}] of entries){
    if(['desk','chair','officeChair'].includes(key))continue
    seen.add(key)
    assert(end-first>=4,key)
    for(let i=first*STRIDE;i<end*STRIDE;i+=STRIDE){
      const [x,y,z]=data.subarray(i,i+3)
      assert(Math.abs(x)<=f.w/2+.001&&y>=.78&&z>=-f.d/2-.001&&z<=depth-f.d/2+.001,
        key+' off desktop '+[x,y,z]+' '+f.w)
    }
  }
  return seen
}

test('the fitted office resolves purchasing year, paper load and heat into equipment within each desk',()=>{
  const all=new Set(),variants=new Set()
  let mixed=0
  for(let i=0;i<80;i++){
    const {room,batches:[mesh]}=sample('office',i),desks=room.fittings.filter(f=>f.type==='desk')
    assert(mesh.indices.length<=65000*3,room.id+' exceeds the room budget')
    const local=new Set()
    for(const f of desks){
      assert(f.stationKit,room.id+' unassigned desk')
      const {machine,left,right}=f.stationKit
      local.add(left+'-'+right)
      variants.add(machine)
      const seen=proof(f)
      for(const key of seen)all.add(key)
      if(room.brief.fittingsYear<1978)assert.equal(machine,'typewriter')
      for(const device of ['monitor','keyboard','mouse'])assert.equal(seen.has(device),machine!=='typewriter',device)
      assert.equal(seen.has('typewriter'),machine==='typewriter')
      for(const [option,key] of Object.entries({trays:'paperTray',printer:'printer',binders:'binder',
        phone:'phone',fan:'deskFan',pencils:'pencil'}))assert.equal(seen.has(key),left===option||right===option,key)
    }
    if(local.size>2)mixed++
  }
  assert.deepEqual([...variants].sort(),['crt','flat','typewriter'])
  assert(mixed>=50,'offices use independent desk arrangements')
  for(const key of ['printer','binder','paperTray','phone','pencil','deskFan'])assert(all.has(key),key)
})

test('wide music desks include a reachable recording chain, without putting a stand on a narrow table',()=>{
  for(const w of [1.52,1.9,2.24,2.63,2.918]){
    const seen=proof({activity:'music',w,d:1.42,chair:true})
    assert(seen.has('monitor')&&seen.has('speaker'))
    for(const key of ['amplifier','headphones','microphone'])assert.equal(seen.has(key),w>2.21,key)
  }
})
