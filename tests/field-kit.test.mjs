import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {gunIds,quickCode,switchGun} from '../src/field-kit.js'
import {propMesh} from '../src/field-props.js'
import {infected} from '../src/horde.js'
import {contents} from '../src/items.js'

test('a new test survivor owns the whole rack, opting out leaves Survival unchanged and benchmarking stays hands-only',()=>{
  for(const mode of ['survival','explore','horde']){
    const g=world({mode})
    assert(gunIds.every(id=>g.bag[id]===1))
    assert(g.load<=g.capacity)
    assert.equal(g.bag.ammo,mode==='horde'?540:360)
  }
  const normal=world({testKit:false})
  assert(!gunIds.some(id=>normal.bag[id]))
  assert(!normal.bag.ammo)
  const h=world({mode:'horde',benchmark:true})
  assert(!h.equip.gun&&!h.testKit&&!h.bag.courier)
})
test('test gear is granted once, switching is reversible and older saves migrate nested container contents',()=>{
  const g=world()
  switchGun(g,'Digit6');switchGun(g,'Digit8')
  assert.equal(g.equip.gun,'grouse')
  g.drop('warden')
  assert.equal(g.equip.gun,'grouse')
  switchGun(g,'KeyX')
  assert(!g.equip.gun)
  g.give('ammo',-47)
  const h=world({saved:structuredClone(g.snapshot())})
  switchGun(h,'KeyX')
  assert.equal(h.equip.gun,'grouse')
  assert(!h.bag.warden)
  assert.equal(h.bag.ammo,313)
  const saved={...structuredClone(g.snapshot()),bag:{pulse:1,spark:5},equip:{pulse:'pulse'},cache:{cupboard:{pulse:1,spark:34}}}
  const k=world({saved})
  assert.deepEqual(k.bag,{warden:1,ammo:5})
  assert.deepEqual(k.equip,{gun:'warden'})
  assert.deepEqual(k.cache.cupboard,{warden:1,ammo:34})
})
test('each vintage prop has a distinct single-draw silhouette and deterministic world loot',()=>{
  const samples=new Set()
  const seen=new Set()
  for(const id of gunIds){
    const m=propMesh(id)
    m.computeBoundingBox()
    assert(m.boundingBox.max.z>0)
    samples.add(m.boundingBox.max.z)
    m.dispose()
  }
  for(let i=0;i<260;++i)for(const id of Object.keys(contents(String(i),'crate',180)))seen.add(id)
  assert.equal(samples.size,gunIds.length)
  assert(gunIds.every(id=>seen.has(id)))
})
test('arcade hits stay bounded in a crowd and never activate from vehicles, flight or water',()=>{
  for(const id of gunIds.filter(id=>id!=='comet')){
    const g=world()
    switchGun(g,quickCode[id])
    g.enemies=[0,.53,-.74,1,-1,6].map((x,i)=>infected('t'+i,[x,-7],22))
    const hp=g.enemies.map(z=>z.hp)
    for(const flag of ['driving','flight','swimming','seat','vault','board']){
      g[flag]=true;g.horde.shoot();g[flag]=false
      assert.equal(g.bag.ammo,360)
    }
    g.horde.shoot();g.horde.shoot()
    assert.equal(g.bag.ammo,359)
    assert.equal(g.enemies.filter((z,j)=>z.hp<hp[j]).length,id==='grouse'?3:1)
    g.cooldown=0;delete g.bag.ammo;g.horde.shoot()
    assert(!g.equip.gun)
  }
})
