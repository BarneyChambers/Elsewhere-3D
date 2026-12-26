import test from 'node:test'
import assert from 'node:assert/strict'
import {infected} from '../src/horde.js'
import {mountedImpact,mountedSight} from '../src/mount-impact.js'
import {flat,world} from './fixture.mjs'

const vehicle={id:'carrier'}
const shot={p:[0,0],y:1.1,dir:[0,-1],pitch:0,range:52,kind:'cannon'}
const wall=(depth,entity)=>({a:[-4,-depth],b:[4,-depth],y:0,h:3,r:.06,entity})
function field(count,tile=flat()){
  const g=world({mode:'explore'},tile)
  g.readyAtSpawn()
  g.enemies=Array.from({length:count},(_,i)=>Object.assign(infected('z'+i,[0,-8-i],9,true),
    {hp:98,attire:0,scale:1,yaw:Math.PI}))
  return g
}

test('the sight finds the first body without firing, then penetration falls off in depth order',()=>{
  for(const [kind,limit,kills] of [['cannon',4,3],['rotary',3,0]]){
    const g=field(6),ray={...shot,kind,range:180}
    const row=[...g.enemies],noise=g.horde.noise,fx=g.shotFX
    g.enemies.reverse()
    const preview=mountedSight(g,vehicle,ray)
    assert.equal(preview.target,row[0].id)
    assert.equal(g.horde.noise,noise)
    assert.equal(g.effects.impacts.length,0)
    assert.ok(row.every(z=>z.hp===98))
    const hit=mountedImpact(g,vehicle,ray)
    assert.deepEqual(hit,{...preview,hits:limit,kills})
    assert.equal(g.stats.kills,kills)
    assert.equal(g.shotFX,fx)
    assert.equal(g.effects.impacts.length,limit)
    assert.ok(g.horde.noise.radius>80)
    assert.deepEqual(g.horde.noise.p,ray.p)
    for(let i=0;i<limit;i++)assert.ok(row[i].hp<row[i+1].hp)
    assert.equal(row[limit].hp,98)
    for(const z of row.slice(0,kills))assert.ok(Object.hasOwn(g.killed,z.id))
  }
})

test('mounted gunfire and both explosives retain the fivefold heavy outfit protection',()=>{
  for(const kind of ['cannon','rotary','rocket','grenade']){
    const damage=attire=>{
      const g=field(1),z=g.enemies[0]
      z.attire=attire
      const result=mountedImpact(g,vehicle,{...shot,kind})
      assert.equal(result.hits,1)
      if(attire)assert.ok(z.hp>0)
      return 98-z.hp
    }
    const normal=damage(0)
    for(const attire of [48,49,60])assert.ok(Math.abs(5*damage(attire)-normal)<1e-8)
  }
})

test('the firing hull is ignored, other cover blocks penetration and splash on either side of the muzzle',()=>{
  for(const kind of ['cannon','rotary','grenade','rocket']){
    const ray={...shot,kind,p:[0,-2],pivot:{p:[0,0],y:1.1}}
    const g=field(5,flat(0,0,[wall(1,vehicle.id),wall(3,vehicle.id),wall(9.5)]))
    assert.equal(mountedImpact(g,vehicle,ray).hits,2)
    assert.ok(g.enemies.slice(2).every(z=>z.hp===98))
    for(const distance of [1,6]){
      const blocked=field(3,flat(0,0,[wall(distance,'other')]))
      const end=mountedImpact(blocked,vehicle,ray)
      assert.equal(end.surface,'wall')
      assert.ok(Math.abs(end.p[1]+distance)<.12)
      assert.equal(end.hits,0)
      assert.ok(blocked.enemies.every(z=>z.hp===98))
    }
  }
})

test('a dive into open ground bursts once and harms the nearby cluster, misses in air do not burst',()=>{
  for(const kind of ['rocket','grenade']){
    const g=field(3),ray={...shot,kind,p:[1,-9],y:18,pitch:Math.PI/2}
    const ground=mountedSight(g,vehicle,ray)
    assert.equal(ground.surface,'ground')
    assert.ok(ground.y>=0&&ground.y<.01)
    assert.ok(Math.abs(ground.distance-18)<.01)
    assert.equal(g.effects.blasts.length,0)
    const hit=mountedImpact(g,vehicle,ray)
    assert.equal(hit.hits,3)
    assert.equal(hit.kills,3)
    assert.equal(g.stats.kills,3)
    assert.equal(g.effects.blasts.length,1)
    const miss=mountedImpact(g,vehicle,{...ray,pitch:0,range:200})
    assert.equal(miss.surface,'air')
    assert.ok(miss.distance<200)
    assert.equal(miss.hits,0)
    assert.equal(g.effects.blasts.length,1)
  }
})

test('aerial fire stops on the actual roof and rockets cannot splash occupants through it',()=>{
  for(const type of ['hangar','bunker','shelter','control']){
    const d=flat()
    d.garrison={lots:[{p:[0,-8],u:[1,0],type}]}
    const g=field(3,d)
    for(const kind of ['rotary','rocket']){
      const result=mountedImpact(g,vehicle,{...shot,kind,p:[0,-8],y:16,pitch:Math.PI/2})
      assert.equal(result.surface,'wall')
      assert.ok(result.y>3&&result.y<12)
      assert.equal(result.hits,0)
      assert.ok(g.enemies.every(z=>z.hp===98))
    }
    assert.equal(mountedImpact(g,vehicle,shot).hits,3)
  }
})
