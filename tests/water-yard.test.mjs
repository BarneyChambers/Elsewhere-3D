import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {basis,dist,sub,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {T,STRIDE} from '../src/mesh.js'
import {yardSkyline} from '../src/water-yard.js'

const world=new World('Halcyon')
const site=world.utilityDistrict(),land=new Land(world),space=new Space()
const plots=site.plots.filter(p=>['water','sewage','heat','glass'].includes(p.code))
const records=plots.flatMap(plot=>plot.parts)
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}

test('works have solid plant, dry pavement and a clear road under the heat rack',()=>{
  assert.equal(plots.length,4)
  for(const f of records)load(f.yard.centre)
  for(const plot of plots){
    const q=basis(plot.c,plot.u)
    function clear(p){
      load(p)
      assert.ok(Math.abs(space.height(p)-plot.h)<.11,plot.code)
      assert.ok(!space.water(p)&&!space.solid(p,plot.h,.45),plot.code+' '+p)
    }
    clear(plot.start)
    for(let z=-62;z<=80;z+=2)clear(q(0,z))
    for(const f of plot.parts){
      const {type,centre,h}=f.yard
      if(!['hall','settler','clarifier','store','reservoir','stack','aeration','outlet','vault'].includes(type))continue
      assert.ok(space.solid(centre,h),f.id)
      assert.ok(!space.water(centre),f.id)
    }
  }
})

test('both glasshouses and all ten salad tunnels can be walked end to end between planted beds',()=>{
  const houses=records.filter(f=>f.tags.man_made==='greenhouse')
  assert.equal(houses.length,12)
  for(const f of houses){
    const {centre,u,h,d,w,type}=f.yard,q=basis(centre,u)
    const a=q(0,-d/2-1),b=q(0,d/2+1)
    for(let z=-d/2-1;z<=d/2+1;z++)load(q(0,z))
    const owner=load(centre)
    assert.ok(owner.glass.data.length>0)
    for(let i=8;i<owner.glass.data.length;i+=STRIDE)assert.equal(owner.glass.data[i],T.marketGlass)
    assert.ok(dist(space.move(a,sub(b,a),h),b)<1e-5,f.id)
    assert.ok(space.solid(q(w/2,0),h),f.id)
    assert.ok(space.solid(q(type==='glasshouse'?4:2.19,d/4),h),f.id)
  }
})

test('streamed waterworks, transparent spans and the skyline keep finite indexed geometry',()=>{
  const owners=new Set(records.map(f=>load(f.yard.centre)))
  const materials=new Set()
  for(const d of owners){
    for(const {data,indices} of [d.near,d.base,d.glass]){
      assert.ok(data.every(Number.isFinite),d.key)
      assert.ok(indices.every(i=>i<data.length/STRIDE),d.key)
      for(let i=8;i<data.length;i+=STRIDE)materials.add(data[i])
    }
  }
  for(const material of [T.marketGlass,T.pool,T.hedge,T.shutter,T.enamel])assert.ok(materials.has(material))
  const mesh=[],indices=[]
  for(const f of records)yardSkyline(f,site.c,(...v)=>mesh.push(v)-1,indices)
  assert.ok(indices.length>0&&indices.every(i=>i>=0&&i<mesh.length))
  assert.ok(mesh.flat().every(Number.isFinite))
  assert.ok(Math.abs(Math.max(...mesh.map(v=>v[1]))-site.h-46)<1e-6)
})
