import assert from 'node:assert/strict'
import test from 'node:test'
import {createWorld} from '../Elsewhere/src/world.js'
import {Land,transferList} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {STRIDE} from '../src/mesh.js'

test('deferring close geometry preserves collision, addresses, break ranges and every vertex on return',()=>{
  const land=new Land(createWorld('Ember-Field'))
  const [x,y]=[1974187.31,-6197750.32].map(tile)
  const coarse=land.generate(x,y,512,'coarse')
  assert.equal(coarse.near==null,true)
  const full=land.generate(x,y,512)
  assert(full.near.data.length>1000)
  const vertices=full.near.data.length/STRIDE,indices=full.near.indices.length
  assert.deepEqual(coarse.detailLayout,[vertices,indices])
  const bytes=d=>transferList(d).reduce((s,a)=>s+a.byteLength,0)
  assert.equal(bytes(full)-bytes(coarse),full.near.data.byteLength+full.near.indices.byteLength)
  const {near,detailLayout,...a}=coarse
  const {near:b,...c}=full
  assert(!near&&detailLayout&&b)
  assert.deepEqual(a,c)
  // A worker can be replaced before the player reaches the next cell.
  const detail=new Land(createWorld('Ember-Field')).generate(x,y,0,'near')
  assert.deepEqual(detail,b)
})
