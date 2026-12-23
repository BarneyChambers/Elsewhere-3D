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

test('every corner of a solar module keeps its support on the deck beyond the near detail range',()=>{
  const origin=[8458112,3568000],y=320.7925
  const design={type:'house',roof:'flat',cover:'concrete',wear:.13,plan:'inherited',year:2002}
  class Rack extends Batch{
    posts=[]
    corners=[]
    quad(a,b,c,d,paint,tex,...args){
      if(tex===T.photovoltaic)this.corners.push(a,b,c,d)
      super.quad(a,b,c,d,paint,tex,...args)
    }
    beam(a,b,r,paint,tex,...args){
      if(tex===T.metal&&a[0]===b[0]&&a[2]===b[2])this.posts.push([a,b])
      super.beam(a,b,r,paint,tex,...args)
    }
  }
  for(const reverse of [false,true]){
    const p=rect(origin,dir(.37),9,7),base=new Rack(origin),near=new Rack(origin)
    if(reverse)p.reverse()
    drawTerrace({base,near},{p},design,y)
    assert.equal(base.corners.length,12)
    assert.equal(near.posts.length,0)
    for(const tip of base.corners){
      const [x,,z]=tip
      assert(base.posts.some(([a,b])=>a[0]===x&&a[1]===y&&a[2]===z&&b[1]===tip[1]))
    }
  }
})
