import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {quayDatum,floorFinish} from '../Elsewhere/src/grade.js'
import {cargoStacks} from '../Elsewhere/src/port.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {panorama} from '../src/panorama.js'
import {inspect} from '../src/inspection.js'
import {tile,add,dist,lerp,normal,HALF,SIZE,surface} from '../src/geo.js'

const w=new World('Halcyon'),port=w.containerPort(),land=new Land(w),space=new Space()
const load=p=>{
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}
const point=(d,x,y=0)=>add(add(d.root,d.u,x),d.across,y)
const shore=p=>{
  const d=load(p),x=Math.round(p[0]-d.origin[0])+HALF,z=Math.round(p[1]-d.origin[1])+HALF
  if(x<SIZE&&z<SIZE)return d.shore?.[x+SIZE*z]||0
  return shore(p.map(Math.round))
}

test('a truck clears all six loading routes and a visitor can walk into each customs office',()=>{
  for(const berth of port.terminals){
    const entry=berth.drive.p[0]
    const home=load(entry)
    assert.ok(Math.abs(surface(home.heights,home.origin,...entry)-space.height(entry))<.11)
    for(const f of [berth.office,berth.warehouse]){
      const p=f.port.centre
      load(p)
      const room=space.room(p)
      assert.equal(room.id,f.id)
      assert.equal(room.y,quayDatum+floorFinish)
      const pin=port.features.find(o=>o.entranceFor===f.id)
      assert.ok(dist(room.door,pin.p[0])<.01)
    }
    const lanes=[...port.features,...port.water].filter(f=>f.port?.deck===berth.deck.id&&f.tags.highway)
    for(const f of lanes)for(const p of f.p)load(p)
    for(const f of lanes){
      const walk=f.port.kind==='walk'
      if(walk)space.open.add(berth.office.id)
      for(let i=1;i<f.p.length;i++){
        const a=f.p[i-1],b=f.p[i],n=Math.ceil(dist(a,b))
        for(let k=0;k<=n;k++){
          const p=lerp(a,b,k/n)
          load(p)
          const y=space.ground(p)
          assert.ok(Math.abs(y-quayDatum)<.1,f.id)
          assert.equal(shore(p),0,f.id)
          assert.equal(space.water(p),false,f.id)
          assert.equal(space.solid(p,y,walk?.34:1.47,walk?1.66:4.6),false,f.id)
        }
      }
    }
    const p=berth.berth.p[0],d=load(p)
    assert.ok(d.containers.some(c=>c.id===berth.berth.id+'/kit'))
    assert.equal(d.features.find(f=>f.id===berth.berth.id).port.count,berth.count)
  }
})

test('the harbour retains water and physical walls at the exact edges of its deck, hull and stock',()=>{
  const d=port.main.deck.port
  for(const x of [198,431,645]){
    const p=point(d,x,d.half-2.6),q=point(d,x,d.half+2)
    load(p);load(q)
    assert.equal(space.height(p),quayDatum)
    assert.equal(space.water(p),false)
    assert.equal(shore(p),0)
    assert.equal(space.water(q),true)
    assert.equal(shore(q),1)
    assert.equal(space.height(q),0)
  }
  const hull=port.ship.p
  for(let i=0;i<hull.length;i++){
    const a=lerp(hull.at(i-1),hull[i],.5)
    load(a)
    assert.ok(space.solid(a,0,.48))
  }
  const stack=port.yards[0],cell=cargoStacks(stack)[0],{p,u}=cell
  const t=load(p)
  assert.ok(t.base.data.every(Number.isFinite))
  assert.ok(t.near.data.every(Number.isFinite))
  assert.ok(space.solid(p,quayDatum,.3),'a landing cannot start inside a container')
  assert.ok(space.solid(add(p,normal(u),1.26),quayDatum,.3))
  assert.ok(!space.solid(p,quayDatum+cell.tiers*2.6+.1,.3))
  const landing=space.safeSpot(p)
  assert.ok(landing&&!space.solid(landing,space.height(landing),.45))
  assert.ok(dist(p,landing)>1.22)
})

test('the inspector distinguishes vessel cargo from land stock and the distant view keeps the cranes',()=>{
  const ship=inspect(w,port.ship.port.centre).port
  assert.equal(ship.berth,port.main.deck.port.code)
  assert.equal(ship.aboard,cargoStacks(port.ship).reduce((n,c)=>n+c.tiers,0))
  assert.equal(ship.containers,port.main.count)
  const pier=inspect(w,point(port.main.deck.port,278,74.8))
  assert.equal(pier.features[0].id,port.main.deck.id)
  assert.equal(pier.port.vessel,port.ship.tags.name)
  assert.equal(pier.port.aboard,ship.aboard)
  assert.equal(inspect(w,port.terminals.find(t=>t!==port.main).berth.p[0]).port.aboard,undefined)
  assert.equal(ship.spur,port.rail.bore.port.metres)
  const stack=port.yards[0]
  assert.equal(inspect(w,stack.port.centre).port.stack,stack.port.count)
  for(const res of [0,1024]){
    const p=port.main.cranes[1].p[0],v=panorama(land,p,res)
    assert.ok(v.position.every(Number.isFinite))
    assert.ok(v.indices.every(i=>i<v.position.length/3))
    let crane=false
    for(let i=0;i<v.position.length;i+=3){
      const x=v.position[i],y=v.position[i+1],z=v.position[i+2]
      if(Math.abs(x)<14&&Math.abs(z)<14&&y>quayDatum+53)crane=true
    }
    assert.ok(crane)
  }
})
