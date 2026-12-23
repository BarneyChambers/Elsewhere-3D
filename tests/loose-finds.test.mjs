import test from 'node:test'
import assert from 'node:assert/strict'
import {items} from '../src/items.js'
import {recordings} from '../src/recordings.js'
import {papers} from '../src/papers.js'
import {looseGeometry,objectBatch} from '../src/drop-models.js'
import {STRIDE,T} from '../src/mesh.js'

// Reordering vertices or changing the dye alone cannot satisfy these
// comparisons. The model has to carry its own shape or printed details.
function shape(id){
  const mesh=looseGeometry(id)
  assert.ok(mesh?.index?.count>0,id)
  const p=mesh.attributes.position
  const points=new Set()
  for(let i=0;i<p.count;i++)points.add([p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1000)).join(','))
  mesh.dispose()
  return [...points].sort().join('|')
}

test('printed papers, tape editions, keepsakes, salvage and trading goods have separate floor models',()=>{
  const shown=new Map()
  for(const {id,group} of Object.values(items)){
    if(group!=='Finds'&&group!=='Salvage')continue
    const key=shape(id)
    assert.ok(!shown.has(key),id+' is indistinguishable from '+shown.get(key))
    shown.set(key,id)
    const m=objectBatch(id)
    assert.ok(m.data.every(Number.isFinite),id)
    assert.ok(m.indices.length>0&&m.indices.length<=3000,id)
    for(let i=8;i<m.data.length;i+=STRIDE)assert.notEqual(m.data[i],T.light,id)
  }
  assert.ok(shown.size>=236)
})

test('every new clue and music sleeve sits face up on the ground',()=>{
  for(const id of [...Object.keys(papers),...recordings.map(r=>r.id)]){
    const mesh=looseGeometry(id)
    const {min,max}=mesh.boundingBox
    assert.ok(max.y<.073&&max.x>.04&&max.z>.04,id)
    assert.ok(Math.abs(min.y-.006)<1e-5,id)
    mesh.dispose()
  }
})
