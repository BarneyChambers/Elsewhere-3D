import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {basis,dist,lerp,tile} from '../src/geo.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {buildYard,yardSkyline} from '../src/service-yard.js'

const world=new World('Halcyon'),district=world.utilityDistrict()
const lots=district.plots.filter(p=>p.code==='waste'||p.code==='radio')
const land=new Land(world),space=new Space()
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}

test('the recovery park and relay have clear lorry loops, working solids and an open transfer aisle',()=>{
  assert.equal(lots.length,2)
  for(const lot of lots){
    for(const f of lot.parts)load(f.yard.centre)
    for(const road of lot.links)for(let i=1;i<road.p.length;i++){
      const a=road.p[i-1],b=road.p[i],count=Math.ceil(dist(a,b))
      for(let k=0;k<=count;k++){
        const p=lerp(a,b,k/count)
        load(p)
        assert.ok(!space.solid(p,lot.h,1.51,4.4),road.id)
      }
    }
    assert.ok(!space.solid(lot.start,lot.h,.35))
    for(const f of lot.parts){
      const {centre:p,u,h,type}=f.yard,q=basis(p,u)
      if(['dish','cooler','cell','operations','scale','skip','cellular'].includes(type))
        assert.ok(space.solid(p,h,.32),f.id)
      if(type==='lattice'){
        assert.ok(space.solid(q(6.6,6.6),h,.32))
        assert.ok(!space.solid(p,h,.32))
      }
      if(type==='transfer'){
        for(let z=-21;z<=21;z++)
          assert.ok(!space.solid(q(0,z),h,1.55,4.5),'open doors on both sides')
        for(const x of [-15.7,13,18.76])assert.ok(space.solid(q(x,1),h,.36))
      }
    }
  }
})

test('radio structures match the surveyed heights at ground level and on the horizon',()=>{
  for(const lot of lots){
    const base=new Batch(lot.c),near=new Batch(lot.c)
    const tile={base,near,obstacle(){},solid(){},label(){}}
    for(const f of lot.parts){
      if(f.yard.type==='road'||f.yard.type==='lot')continue
      const start=base.n
      buildYard(tile,f)
      assert.ok(base.n>start,f.id)
      if(!['lattice','cellular','dish'].includes(f.yard.type))continue
      let top=-Infinity
      const data=base.data
      for(let i=start;i<base.n;i++)top=Math.max(top,data[i*STRIDE+1])
      assert.ok(Math.abs(top-lot.h-Number(f.tags.height))<.2,f.id)
      const vertices=[],indices=[]
      yardSkyline(f,lot.c,(x,y,z)=>vertices.push([x,y,z])-1,indices)
      assert.ok(indices.length&&indices.every(i=>i>=0&&i<vertices.length))
      assert.ok(vertices.flat().every(Number.isFinite))
      assert.ok(Math.abs(Math.max(...vertices.map(p=>p[1]))-top)<.2)
    }
    for(const batch of [base,near]){
      assert.ok(batch.n<12000,'one detail band per yard')
      const baked=batch.bake()
      assert.ok(baked.indices.every(i=>i<batch.n))
      assert.ok(baked.data.every(Number.isFinite))
    }
  }
})
