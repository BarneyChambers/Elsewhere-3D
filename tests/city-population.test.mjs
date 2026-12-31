import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {dist2} from '../src/geo.js'
import {spawnExposed} from '../src/population.js'
import {coveringLight} from '../src/camp-light.js'
import {standardRules} from '../src/world-rules.js'
import {nightWatch} from '../src/night-watch.js'
import {validateSurvivor} from '../src/survivor-save.js'

function block(i,j){
  const d=flat(i,j),[x,z]=d.origin
  d.census={town:517,language:'en'}
  d.seed=33
  d.streets={residents:160,lanes:[]}
  for(const offset of [-51,-25,0,28,54]){
    d.streets.lanes.push({a:[x-64,z+offset],b:[x+64,z+offset],way:'east/'+(z+offset),width:7})
    d.streets.lanes.push({a:[x+offset,z-64],b:[x+offset,z+64],way:'north/'+(x+offset),width:9})
  }
  return d
}
function district(options={}){
  const g=world(options,block(0,0))
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i||j)g.integrate(block(i,j))
  g.clock=720
  g.horde.seedArea()
  return g
}

const living=g=>g.enemies.filter(z=>z.hp>0&&!z.metro&&!z.resident)
test('a walk across several city blocks keeps populated streets ahead without placing anyone in view',()=>{
  const g=district()
  assert.equal(living(g).length,200)
  for(let n=1;n<=12;n++){
    const old=new Set(g.enemies)
    g.p=[n*32,0]
    g.velocity=[4,0];g.speed=4;g.camYaw=Math.PI/2
    g.aim={p:g.p.slice(),axis:[1,0,0],y:1.6,fov:65,aspect:2.4}
    g.time+=8
    if(n%4===2)for(let j=-2;j<=2;j++)g.integrate(block(3+Math.floor(n/4),j))
    g.horde.prune()
    g.horde.seedArea()
    assert.equal(living(g).length,200)
    assert.equal(new Set(g.enemies.map(z=>z.id)).size,200)
    for(const z of g.enemies)if(!old.has(z))assert(!spawnExposed(g,z.p),'appeared in view on step '+n)
    const ahead=living(g).filter(z=>z.p[0]>g.p[0]&&dist2(z.p,g.p)<120**2)
    assert.ok(ahead.length>=24,'only '+ahead.length+' infected ahead after '+g.p[0]+' m')
  }
})

test('arriving street crowds leave room for authored encounters in the next block',()=>{
  const g=district()
  const d=g.space.get(g.p)
  d.spawns.push({id:'supply/guard',p:[30,30]})
  g.horde.seedArea()
  assert.equal(living(g).length,200)
  g.horde.hurt(g.enemies[0],500)
  g.horde.seedArea()
  assert.ok(g.enemies.some(z=>z.id==='supply/guard'))
  assert.equal(living(g).length,200)
})

test('a full city observes the local presence setting and reserves both relay waves',()=>{
  for(const population of [0,.25,.5,.75,1]){
    const g=district({rules:{...standardRules,population}})
    assert.equal(living(g).length,200*population)
    g.clock=1300
    g.horde.seedArea()
    assert.equal(living(g).length,200*population)
    g.relayWave();g.relayWave()
    assert.equal(living(g).length,200*population+2*Math.round(22*population))
  }
  for(const mode of ['horde','explore'])assert.equal(district({mode}).enemies.length,0)
})

test('old city saves get the missing crowd out of sight without duplicating kills or wounds',()=>{
  const g=district()
  const [dead,injured]=g.enemies
  g.horde.hurt(dead,400)
  g.horde.hurt(injured,15)
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  save.enemies=save.enemies.slice(0,20)
  const copy=world({saved:save},block(0,0))
  copy.aim={p:[0,0],axis:[1,0,0],y:1.6,fov:67,aspect:2.1}
  copy.structures.push({type:'lantern',p:[-51,0],y:0})
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)if(i||j)copy.integrate(block(i,j))
  const prior=new Set(copy.enemies)
  copy.horde.seedArea()
  assert.equal(living(copy).length,200)
  for(const z of living(copy))if(!prior.has(z)){
    assert(!spawnExposed(copy,z.p))
    assert(!coveringLight(copy,z.p,0))
    assert.notEqual(z.id,dead.id)
  }
  const before=living(copy)
  assert.equal(before.find(z=>z.id===injured.id).hp,injured.hp)
  copy.clock=nightWatch(copy).end
  copy.horde.seedArea()
  copy.clock=nightWatch(copy).end
  copy.horde.prune();copy.horde.seedArea()
  assert.equal(living(copy).length,200)
  assert.ok(before.every(z=>copy.enemies.includes(z)))
})
