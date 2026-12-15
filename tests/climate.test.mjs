import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {forecast,seedClimate,exposure} from '../src/climate.js'
import {hash,random} from '../src/geo.js'
import {rock} from '../src/talus.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {flat,world} from './fixture.mjs'

test('seeded precipitation falls as rain at the port and snow on the ridge',()=>{
  const w=new World('Ember-Field')
  const where=p=>forecast(hash(w.seed),485,p,w.terrainAt(...p))
  const port=[212480,-146300],ridge=[136000,1576000]
  assert.deepEqual(where(port),where(port))
  assert.equal(where(port).sky,'Rain')
  assert.equal(where(ridge).sky,'Snow')
  assert(where(ridge).degrees<0)
  assert.equal(where([856000,-1736000]).frozen,1)
})
test('the coat and shelter change exposure, snow fades in heat and boot marks are bounded',()=>{
  const t=flat()
  t.env={biome:'ice',temperature:.16,moisture:.6}
  const g=world({},t)
  seedClimate(g)
  assert.equal(g.packSnow,1)
  const unprotected=exposure(g,1)
  assert(unprotected<0)
  g.equip.body='coat'
  assert(exposure(g,1)>unprotected)
  g.room={y:0}
  assert(exposure(g,1)>0)
  g.room=null
  for(let i=0;i<60;i++)g.footfall([i*.062,0],i%2?1:-1)
  assert.equal(g.tracks.length,42)
  assert(g.tracks.every(t=>t.type==='snow'&&t.y===0))
  const warm=flat(1,0)
  warm.env={temperature:.93,moisture:.1,biome:'desert'}
  g.integrate(warm);g.p=[128,0];g.snow=0
  const water=g.water
  g.advance(100)
  assert.equal(g.packSnow,0)
  assert(water-g.water>1.1&&water-g.water<2.2)
})
test('rock faces have valid relief, normals and triangle indices',()=>{
  const p=[-4899105,7623491],r=random(283274)
  const base=new Batch(p),near=new Batch(p)
  const tile={base,near,h:()=>2200,seed:7342,shadows:[],solid(){}}
  rock(tile,p,r,1.45)
  for(const m of [base.bake(),near.bake()]){
    assert(m.data.every(Number.isFinite))
    assert(m.indices.every(i=>i<m.data.length/STRIDE))
    for(let i=0;i<m.data.length;i+=STRIDE){
      assert.equal(m.data[i+8],T.stone)
      assert(Math.abs(Math.hypot(...m.data.subarray(i+3,i+6))-1)<.0001)
    }
  }
})

