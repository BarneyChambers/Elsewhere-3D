import test from 'node:test'
import assert from 'node:assert/strict'
import {roofLife,roofLifeCatalog as ids} from '../Elsewhere/src/roof-life.js'
import {drawTerrace} from '../src/aat-terraces.js'
import {Batch,T,STRIDE} from '../src/mesh.js'
import {dir,rect} from '../src/geo.js'

test('terraces retain the access strip and vary by use, covering and year',()=>{
  const origin=[4312,14891]
  const d={type:'house',roof:'flat',cover:'concrete',wear:.13,plan:'inherited'}
  const seen=new Set()
  function mesh(year,options){
    const design={...d,year,...options}
    const p=rect(origin,dir(year),4.45,6.52)
    if(year%2)p.reverse()
    const tile={base:new Batch(origin),near:new Batch(origin)}
    drawTerrace(tile,{p},design,4)
    for(const id of roofLife(design))seen.add(id)
    const materials=[]
    for(const batch of [tile.base,tile.near]){
      const {data,indices}=batch.bake()
      assert(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
      for(let i=0;i<data.length;i+=STRIDE){
        assert(Math.hypot(data[i],data[i+2])>1.22)
        materials.push(data[i+8])
      }
    }
    return materials
  }
  assert(mesh(2002).includes(T.photovoltaic))
  assert(mesh(1980).includes(T.metal))
  const garden=mesh(1911)
  for(const material of [T.clay,T.grass,T.wood])assert(garden.includes(material))
  assert(!mesh(1911,{cover:'earth'}).includes(T.grass))
  assert(!mesh(1911,{plan:'bay'}).includes(T.grass))
  assert.equal(mesh(2002,{plan:'ring'}).length,0)
  assert.equal(mesh(2002,{roof:'hipped'}).length,0)
  assert.deepEqual(seen,new Set(Object.values(ids).map(String)))
})
