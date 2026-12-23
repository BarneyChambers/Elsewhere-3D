import test from 'node:test'
import assert from 'node:assert/strict'
import {normal} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {farms} from '../src/venues/farms.js'
import {buildVenue,venueSkyline} from '../src/venues/structure.js'

const mill=farms.find(m=>m.id==='mill')
const p=[-25113934.48,-12141973.39],u=[.8,-.6],v=normal(u)
const bare={...mill,draw:k=>mill.draw({...k,millSails:false})}

function outline(site){
  const vertices=[],indices=[]
  venueSkyline(site,992.23,p,(...v)=>vertices.push(v)-1,indices)
  assert(vertices.every(v=>v.every(Number.isFinite)))
  assert(indices.every(i=>i>=0&&i<vertices.length))
  return {vertices,indices}
}

test('stock mill sails meet the same four spars on narrow and full-width distant mills',()=>{
  for(const [w,d] of [[12.6,11.1],[23.8,36.7]]){
    const site={p,u,v,w,d,model:mill}
    const tile={base:new Batch(p),near:new Batch(p)}
    buildVenue(tile,site,992.23)
    const {data}=tile.base.bake()
    const {vertices,indices}=outline(site),tower=outline({...site,model:bare})
    assert.deepEqual(vertices.slice(0,tower.vertices.length),tower.vertices)
    const rotor=vertices.slice(tower.vertices.length)
    assert.equal(rotor.length,32) // Axle, two crossed spars and four cloth panels.
    assert.equal(indices.length-tower.indices.length,22*3)
    let corners=0
    for(let k=0;k<data.length;k+=STRIDE){
      if(data[k+8]!==T.cloth)continue
      const point=data.subarray(k,k+3)
      assert(rotor.some(v=>point.every((x,i)=>Math.fround(v[i])===x)))
      corners++
    }
    assert.equal(corners,16)
  }
})
