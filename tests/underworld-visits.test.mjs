import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,tile} from '../src/geo.js'
import {metroVisit,enterMetro} from '../src/underworld-visits.js'

test('Stonview Survival places the infected before the first frame with a safe landing',()=>{
  const key='metro-siege',config=metroVisit(key),w=new World(config.seed)
  assert.equal(config.mode,'survival')
  const g=new Game(chooseSpawn(w,7,config.point),{...config,nonce:7})
  g.firstVisit=key
  const d=new Land(w).generate(...config.point.map(tile),0,'survival')
  g.integrate(d)
  g.readyAtSpawn(false,false)
  assert.ok(enterMetro(g,key))
  assert.ok(g.enemies.length>100)
  assert.ok(g.enemies.every(z=>z.metro))
  const same=g.enemies.filter(z=>Math.abs(z.floorY-g.y)<1)
  assert.ok(same.length>10)
  assert.ok(same.every(z=>dist(z.p,g.p)>=4))
  assert.equal(g.horde.count,g.enemies.length)
  assert.ok(g.space.metro(g.p,g.y))
  assert.throws(()=>enterMetro(g,'metro-modern'),/mode/)
  assert.equal(metroVisit('metro-refuge').mode,'explore')
  assert.equal(metroVisit('unknown'),undefined)
})
