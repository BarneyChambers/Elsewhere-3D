import test from 'node:test'
import assert from 'node:assert/strict'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {dist,heading,sub} from '../src/geo.js'
import {world,flat,advance} from './fixture.mjs'

const enemy=(p,id='test')=>infected(id,p,3)
function blocked(solid){
  const t=flat()
  t.solids.push({a:[-3,-3],b:[3,-3],r:.07,y:0,h:2.8,...solid})
  return world({mode:'horde'},t)
}
test('250 distinct actors pursue the survivor and share a navigation field',()=>{
  const g=world({mode:'horde',benchmark:true})
  g.readyAtSpawn()
  assert.equal(g.horde.wave(310),MAX_INFECTED)
  assert.equal(new Set(g.enemies.map(z=>z.id)).size,250)
  const range=()=>g.enemies.reduce((n,z)=>n+dist(z.p,g.p),0)/g.enemies.length
  const start=range()
  advance(g,4,{},45)
  assert.equal(g.horde.count,250)
  assert.equal(g.horde.alerted,250)
  assert(range()<start-6)
  assert(g.horde.nearest>0)
  assert(g.enemies.every(z=>z.p.every(Number.isFinite)&&z.hp>0))
})
test('an infected rounds a corner without passing through the wall',()=>{
  const g=blocked()
  const z=enemy([0,-8])
  g.enemies=[z];z.force=true
  let around=false
  for(let j=0;j<360;j++){
    advance(g,1/60)
    assert(!g.space.solid(z.p,0,.24))
    if(Math.abs(z.p[0])>3.15)around=true
  }
  assert(around)
  assert(dist(z.p,g.p)<1.7)
})
test('a lure redirects attention and expires, even for a forced chase',()=>{
  const g=world({mode:'horde'})
  const z=enemy([5,-8])
  z.force=true;z.yaw=heading(sub(g.p,z.p))
  g.enemies=[z]
  g.horde.hear([16,-7],35,2,true)
  advance(g,1)
  assert(z.decoy&&z.p[0]>6)
  advance(g,1.8)
  assert(!z.decoy)
  assert(z.p[0]<11)
})
test('closed and boarded doors block sight, melee and ranged hits',()=>{
  const g=blocked({door:'gate'})
  const z=enemy([0,-4])
  g.p=[0,-2];g.enemies=[z]
  g.horde.sense(z,2,g)
  assert(!z.see)
  const hp=z.hp
  g.horde.shoot()
  assert.equal(z.hp,hp)
  g.horde.strike();g.horde.impact()
  assert.equal(z.hp,hp)
  g.space.open.add('gate');g.space.blocked.add('gate')
  assert(g.space.cast(g.p,1,z.p,1)<1)
  g.space.blocked.clear()
  g.attack=g.cooldown=0
  g.horde.shoot()
  assert(z.hp<=0);assert.equal(g.stats.kills,1)
})
test('the Warden consumes one ammo unit, respects recovery and has no chain effect',()=>{
  const g=world({mode:'horde'})
  g.enemies=[[0,-8],[1,-9],[2,-8],[2.5,-10],[11,-10]].map((p,i)=>enemy(p,String(i)))
  const start=g.bag.ammo
  const hp=g.enemies.map(z=>z.hp)
  g.horde.shoot();g.horde.shoot()
  assert.equal(start-g.bag.ammo,1)
  assert.equal(g.shotFX.id,'warden');assert.equal(g.shotFX.hit,true)
  assert.equal(g.enemies.filter((z,i)=>z.hp<hp[i]).length,1)
  assert.equal(g.enemies.at(-1).hp,hp.at(-1))
  assert.equal(g.stats.kills,g.enemies.filter(z=>z.hp<=0).length)
})
test('movement and vision only pass through open gates',()=>{
  const g=blocked({door:'gate'})
  const z=enemy([0,-5])
  z.yaw=Math.PI
  g.horde.sense(z,5,g);assert(!z.see)
  g.space.open.add('gate')
  g.horde.sense(z,5,g)
  assert(z.see)
  assert.equal(g.space.cast(g.p,1,z.p,1),1)
})

