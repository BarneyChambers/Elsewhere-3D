import test from 'node:test'
import assert from 'node:assert/strict'
import {packObstacles,unpackObstacles} from '../src/sector-packet.js'

function block(n,h){
  const x=11945503.376+n,z=-11107917.4+n
  const shape=[[x,z],[x+.04,z-.001],[x+.04,z+.31],[x,z+.311]]
  return shape.map((a,j)=>({
    a,b:shape[(j+1)&3],y:n?311.369:-0,h,door:null,r:.055,entity:'furniture/'+n,
    ...(h<=1.25?{shape}:{})
  }))
}
const batch=()=>Array.from({length:20},(_,i)=>block(i,i%2?1.25:1.250001)).flat()

test('compact sector obstacles retain exact coordinates, side order and shared low-object shapes',()=>{
  const source=batch(),transfer=[]
  const packet=packObstacles(source,transfer)
  assert.equal(packet.rows.length,20)
  assert.equal(packet.boxes.length,200)
  assert.deepEqual(transfer,[packet.boxes.buffer])
  const next=unpackObstacles(structuredClone(packet,{transfer}))
  assert.equal(packet.boxes.byteLength,0)
  assert.deepEqual(next,source)
  for(let i=0;i<next.length;i+=4)for(let j=0;j<4;j++){
    const s=next[i+j]
    assert.equal(s.b,next[i+((j+1)&3)].a)
    if(s.shape){
      assert.equal(s.shape,next[i].shape)
      assert.equal(s.shape[j],s.a)
    }
  }
})

test('doors and extended, tagged or incomplete walls keep their original object graph',()=>{
  const source=batch(),special=[]
  for(const change of [
    s=>s.garden=true,s=>s.loose={id:'cafe'},s=>s.r=.12,s=>s.door='entrance',
    s=>s.entity='other',s=>s.a=s.a.slice(),s=>s.y=0,s=>s.shape=[...s.shape]
  ]){
    const sides=block(0,1)
    change(sides[2])
    source.splice(4,0,...sides)
    special.push(...sides)
  }
  const door={a:[2,3],b:[2,4],y:0,h:2,door:'entry',r:.055}
  source.unshift(door)
  source.push(...block(22,3).slice(0,3))
  const transfer=[]
  const solids=packObstacles(source,transfer)
  assert.equal(solids.boxes.length,200)
  const next=structuredClone({solids,special,door},{transfer})
  const result=unpackObstacles(next.solids)
  assert.deepEqual(result,source)
  assert.equal(result[0],next.door)
  for(const s of next.special)assert.ok(result.includes(s))
})

test('sparse and unmodified packets need no additional transfer',()=>{
  for(const solids of [[],block(0,1),Array(70).fill({door:'a'}),batch().map(s=>({...s,garden:true}))]){
    const transfer=[]
    assert.equal(packObstacles(solids,transfer),solids)
    assert.equal(transfer.length,0)
  }
})
