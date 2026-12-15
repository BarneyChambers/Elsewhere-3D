import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {crowdRange,crowdPresence,lastVisible,spawnExposed} from '../src/population.js'
import {dist} from '../src/geo.js'

function drive(){
  const g=world()
  for(let j=-2;j<3;j++)for(let i=-2;i<3;i++)if(i||j)g.integrate(flat(i,j))
  g.driving='car';g.velocity=[0,-42];g.speed=42
  g.vehicles.car={id:'car',p:g.p,y:0,yaw:0,u:[0,-1],model:0,v:42,hp:100,fuel:50}
  g.aim={p:[0,5],axis:[0,0,-1],y:2.5,fov:78,aspect:2.7}
  return g
}

test('a watched road stays empty when a whole group streams in late, then repopulates off screen',()=>{
  const g=drive(),t=g.space.get([0,-80])
  const spots=Array.from({length:20},(_,i)=>({p:[(i%5-2)*1.9,-81+Math.floor(i/5)*1.85],id:'spot'+i,angle:0}))
  t.cluster={id:'lane',name:'Bus stop',spots}
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0)
  assert.equal(t.spawned.size,0)
  g.aim.axis=[0,0,1]
  g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0,'the car is still moving towards the site')
  g.velocity=[0,0];g.speed=0
  g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,20)
  assert.equal(g.horde.reports()[0].size,20)
  g.aim.axis=[0,0,-1]
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,20)
})

test('driving preloads a group past draw distance and reveals it gradually at all three qualities',()=>{
  const g=drive(),tile=g.space.get([0,-185])
  tile.spawns=[{id:'far',p:[0,-185]}]
  g.horde.update(1/60)
  assert.equal(g.enemies.length,0)
  g.p=[0,-12];g.aim.p=[0,-7];g.vehicles.car.p=g.p
  g.horde.update(1/60)
  const z=g.enemies.find(z=>z.id==='far')
  assert(z&&dist(z.p,g.p)>lastVisible)
  const ranges=new Set()
  for(let q=0;q<crowdRange.length;q++){
    let previous=0
    for(let d=174;d>=30;d--){
      const amount=crowdPresence(d,q,.5)
      assert(amount>=previous&&amount-previous<.05)
      previous=amount
    }
    assert.equal(previous,1)
    assert.equal(crowdPresence(lastVisible,q,0),0)
    assert(crowdPresence(crowdRange[q]-20,q,.9)<crowdPresence(crowdRange[q]-20,q,.1))
    ranges.add(crowdRange[q])
  }
  assert.equal(ranges.size,3)
})

test('driver camera, ultrawide edges, look-back, wave spawns and returning pursuers respect the view',()=>{
  const g=drive()
  assert(spawnExposed(g,[92,-42]))
  assert(spawnExposed(g,[0,-109]))
  assert(!spawnExposed(g,[0,84]))
  g.aim.axis=[0,0,1]
  assert(spawnExposed(g,[0,84]))
  assert(spawnExposed(g,[0,-72]))
  assert(!spawnExposed(g,[0,-140]))
  g.velocity=[0,0];g.speed=0
  g.horde.wave(20)
  assert.equal(g.enemies.length,20)
  for(const z of g.enemies)assert(!spawnExposed(g,z.p))
  const z=infected('return',[0,-185],g.seedInt,true)
  assert(g.horde.returnPursuer(z))
  assert(!spawnExposed(g,z.p))
  assert(z.p[1]<0)
})
