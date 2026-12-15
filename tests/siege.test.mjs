import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist2,facing,tile} from '../src/geo.js'
import {MAX_INFECTED} from '../src/horde.js'
import {world,advance} from './fixture.mjs'

const p=[-3721058.57574,8773134.6031]
const start={seed:'Hollow-18PWFT0',p,yaw:0,centre:p,town:'Wrenwall'}

test('a pinned siege offers a real window, a closed door, and 250 outdoor pursuers',()=>{
  const data=new Land(new World(start.seed)).generate(...p.map(tile),0)
  const g=new Game(start,{mode:'horde',siege:true})
  g.integrate(data);g.readyAtSpawn()
  const s=g.space
  assert.ok(g.room)
  assert.equal(g.y,g.room.y)
  assert.ok(!s.solid(g.p,g.y,.44))
  assert.ok(!s.open.has(g.room.id))
  const view=add(g.p,facing(g.camYaw),4.1)
  assert.ok(!s.room(view))
  assert.equal(s.project(g.p,g.y+1.41,view,g.y+1.32),1)
  assert.ok(s.cast(g.p,g.y+1.41,view,g.y+1.32)<.65)
  assert.equal(g.round.size,MAX_INFECTED)
  assert.ok(!g.needsRally)
  assert.ok(g.enemies.every(z=>!s.room(z.p)&&!s.water(z.p)&&dist2(g.p,z.p)>3**2))
  assert.ok(g.enemies.filter(z=>dist2(z.p,g.p)<100).length>=8)
  const sounds=[]
  g.sound=cue=>sounds.push(cue)
  advance(g,3.95,{},45)
  assert.ok(g.enemies.some(z=>z.press?.reach>0))
  assert.ok(sounds.includes('windowKnock'))
  assert.ok(g.glassVersion>0)
  assert.equal(sounds.filter(c=>c==='shatter').length,g.glassVersion)
  assert.equal(g.health,100)

  // Reopening a save must not reselect the window or reset the wave.
  g.p=add(g.p,facing(g.camYaw),.21)
  g.camYaw+=.41
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const resumed=new Game(start,{saved})
  resumed.integrate(data);resumed.readyAtSpawn(true)
  assert.deepEqual(resumed.p,g.p)
  assert.equal(resumed.camYaw,g.camYaw)
  assert.equal(resumed.glassVersion,g.glassVersion)
  assert.equal(resumed.wave,g.wave)
  assert.deepEqual(resumed.enemies.map(z=>z.id),g.enemies.map(z=>z.id))

  resumed.round.cleared=true
  for(const z of resumed.enemies)z.hp=0
  resumed.nextRound()
  assert.deepEqual(resumed.p,g.p)
  assert.equal(resumed.round.size,MAX_INFECTED)
  assert.equal(resumed.round.number,2)
  assert.equal(resumed.round.siege,true)
  assert.ok(resumed.enemies.every(z=>!resumed.space.room(z.p)))
})

test('open terrain has the ordinary street start and benchmarks ignore the optional siege',()=>{
  const g=world({mode:'horde',siege:true})
  g.readyAtSpawn()
  assert.equal(g.room,null)
  assert.equal(g.round.size,MAX_INFECTED)
  assert.ok(g.enemies.every(z=>dist2(z.p,g.p)>19**2))
  for(const opts of [{mode:'horde',benchmark:true},{mode:'explore'},{mode:'survival'}]){
    assert.ok(!world({...opts,siege:true}).round.siege)
  }
})
