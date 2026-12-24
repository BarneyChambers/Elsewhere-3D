import assert from 'node:assert/strict'
import test from 'node:test'
import {villageRelief,villageMattes} from '../src/shire-relief.js'
import {shireMaterials} from '../src/shire-materials.js'

test('village relief lives only in unused alpha and is deterministic over varied source colours',()=>{
  for(const n of [8,173]){
    const stride=n*n*4
    const a=new Uint8Array(stride*32).fill(235)
    const b=new Uint8Array(stride*32).fill(7)
    villageRelief(a,n)
    villageRelief(b,n)
    const slots=Object.values(villageMattes)
    assert.deepEqual(slots,[2,7,12,13])
    for(let i=0;i<32;i++){
      const plane=a.subarray(i*stride,(i+1)*stride)
      if(!slots.includes(i)){
        assert.ok(plane.every(v=>v===235))
        continue
      }
      assert.ok(plane.every((v,j)=>j%4===3?v===b[i*stride+j]:v===235))
      if(n>8){
        const values=plane.filter((_,j)=>j%4===3)
        assert.ok(new Set(values).size>=73)
        assert.ok(values.reduce((x,y)=>x+y,0)/values.length>78)
        assert.ok(shireMaterials.includes(','+i+'.0)).a'))
      }
    }
  }
})
