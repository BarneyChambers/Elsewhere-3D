import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {distantRoof,raisedRoof} from '../src/city-roofs.js'

test('crown trusses keep the same faces, lights and altitude when streamed',()=>{
  const p=[-12171218,3330994],origin=[-12171102,3331191],base=271.5
  const accent={region:'ar',feature:'fin',p,u:[1,0],sides:4,bands:[[0,4],[1,3,T.metal,0x413425]],
    frame({p:[x,z]},y,face,detail){
      const a=[x-2,y+1,z],b=[x-1,y+1,z],c=[x+1,y+9,z],d=[x+.5,y+9,z]
      face(a,b,c,d,0x326552,T.metal,1,3)
      face(a,c,[x,y+6,z+1],undefined,0xfff9df,T.tube)
      if(detail)face(b,a,d,c,0x475473,T.screen,1,4,true)
    }}
  const tile={base:new Batch(origin),near:new Batch(origin)}
  const wire={base:new BatchLayout(),near:new BatchLayout()}
  for(const t of [tile,wire])raisedRoof(t,accent,base)
  assert.equal(tile.near.n,4)
  for(const part of ['base','near']){
    assert.equal(tile[part].n,wire[part].n)
    assert.equal(tile[part].indices.length,wire[part].indices.length)
  }
  const {data}=tile.base.bake(),points=[],indices=[]
  distantRoof(accent,base,origin,(...q)=>points.push(q)-1,indices)
  const frame=points.slice(8)
  assert.deepEqual(frame.map(p=>p[4]),[78,78,78,78,79,79,79])
  assert.deepEqual(indices.slice(-9),[8,9,10,8,10,11,12,13,14])
  for(const [x,y,z,colour,kind] of frame){
    let matched=false
    for(let j=0;j<data.length;j+=STRIDE){
      if(data[j]===x&&data[j+1]===y&&data[j+2]===z&&data[j+9]===colour&&
        data[j+8]===(kind===79?T.tube:T.metal))matched=true
    }
    assert(matched)
  }
})
