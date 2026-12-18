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

for(const [location,bore] of [['lab',11],['bunker',8]])test(location+' starts in third person on the track outside the hidden route',()=>{
  const key='metro-'+location,c=metroVisit(key),w=new World(c.seed)
  const g=new Game(chooseSpawn(w,7,c.point),{...c,nonce:7})
  g.firstVisit=key
  const land=new Land(w)
  const [i,j]=c.point.map(tile),d=land.generate(i,j,0,c.mode)
  g.integrate(d)
  // B-07's approach crosses a sector boundary just before the doorway.
  if(location==='bunker')g.integrate(land.generate(i,j-1,0,c.mode))
  g.readyAtSpawn(false,false)
  assert.ok(enterMetro(g,key))
  assert.equal(g.walkView,false)
  const id='p0/0/0/underworld/'+bore+'/bore0'
  assert.equal(g.space.metro(g.p,g.y).id,id)
  assert.ok(d.underground.some(f=>f.branch===id+'/branch'))
  if(location==='bunker'){
    const sentries=g.enemies.filter(z=>z.metro.startsWith(id+'/')&&z.metro!==id+'/branch'&&
      Math.abs(z.floorY-g.y)<3&&dist(z.p,g.p)<55)
    assert.ok(sentries.length>=8,'Rail guards near the bunker entrance: '+sentries.length)
    assert.ok(g.enemies.some(z=>z.metro===id+'/branch'))
    assert.ok(g.enemies.every(z=>Math.hypot(dist(z.p,g.p),z.floorY-g.y)>=4))
  }else assert.equal(g.enemies.length,0)
})
