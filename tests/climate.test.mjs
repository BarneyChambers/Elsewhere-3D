import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {forecast,seedClimate,exposure} from '../src/climate.js'
import {hash,random} from '../src/geo.js'
import {rock} from '../src/talus.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {Scene,Vector2,Vector4} from 'three'
import {Traces} from '../src/traces.js'
import {flat,world} from './fixture.mjs'

test('sheltered exposure requires no stove or outdoor service lookup',()=>{
  const g=world()
  g.room={id:'hall'}
  Object.defineProperty(g,'atFire',{get(){return assert.fail('indoor exposure queried outdoor heat')}})
  assert.equal(exposure(g,.1,false),.27)
})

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

test('loose-road footsteps lift a short dust plume and follow the wind without depositing bootprints',()=>{
  const g=world()
  g.space.road=()=>({feature:{tags:{highway:'residential'},roadSurface:'gravel'},d:1})
  g.wet=0;g.packSnow=0;g.speed=3.7
  g.footfall([0,0])
  assert.equal(g.tracks.at(-1)?.type,'dust')
  const wind=new Vector2(6,-2)
  const view={player:{root:{visible:false}},quality:2,origin:[0,0],scene:new Scene(),
    uniforms:{snow:{value:0},windVelocity:{value:wind},wakes:{value:Array.from({length:9},()=>new Vector4())}}}
  const fx=new Traces(view),positions=fx.wake.geometry.attributes.position
  g.time+=.13
  fx.draw(view,g)
  assert(!fx.marks.visible&&fx.wake.visible)
  const x=positions.getX(0)
  assert(Math.abs(x)<.39&&positions.getY(0)>.01)
  fx.draw(view,g)
  assert.equal(positions.getX(0),x,'pause cannot move the plume')
  wind.x=-6
  fx.draw(view,g)
  assert(positions.getX(0)<x-.048)
  view.quality=0
  fx.draw(view,g)
  assert(!fx.wake.visible)
  view.quality=2;g.time+=1
  fx.draw(view,g)
  assert(!fx.wake.visible&&!fx.marks.visible)
  g.wet=.4;g.footfall([.25,0])
  assert.equal(g.tracks.length,1,'damp gravel stays down')
  g.wet=.82;g.footfall([.25,0])
  assert.equal(g.tracks.at(-1).type,'splash')
  g.wet=0;g.space.road=()=>({feature:{tags:{highway:'primary',surface:'asphalt'}},d:1})
  g.footfall([.25,0])
  assert.equal(g.tracks.length,2)
  g.time+=.05
  g.tracks=Array.from({length:42},()=>g.tracks.at(-1))
  fx.draw(view,g)
  assert(fx.wake.visible&&fx.marks.visible)
  assert(fx.wake.geometry.drawRange.count<=positions.count)
  assert(fx.marks.geometry.drawRange.count<=fx.marks.geometry.attributes.position.count)
  g.time+=8
  fx.draw(view,g)
  assert(!fx.wake.visible&&!fx.marks.visible)
})
