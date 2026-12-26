import test from 'node:test'
import assert from 'node:assert/strict'
import {infected} from '../src/horde.js'
import {gathering} from '../src/outbreak.js'
import {dist,heading,sub} from '../src/geo.js'
import {world,flat,advance} from './fixture.mjs'

function river(crossing=true){
  const t=flat()
  t.features=[{kind:'area',p:[[-64,-8],[64,-8],[64,-4],[-64,-4]],tags:{natural:'water'},box:[-64,-8,64,-4]}]
  if(crossing)t.features.push({kind:'line',p:[[8,-13],[8,0]],tags:{bridge:'yes',highway:'residential',width:5}})
  const g=world({mode:'horde',benchmark:true},t)
  const z=infected('far bank',[0,-12],9,true)
  z.yaw=heading(sub(g.p,z.p))
  g.enemies.push(z)
  return {g,z}
}

test('infected follow a bridge even with direct line of sight across the water',()=>{
  const {g,z}=river()
  let crossed=false
  for(let i=0;i<720;i++){
    advance(g,1/60)
    assert(!g.space.water(z.p),'entered the river at '+z.p)
    if(z.p[1]>-8&&z.p[1]<-4)crossed=true
  }
  assert(crossed,'never reached the crossing, stopped at '+z.p)
  assert(dist(g.p,z.p)<1.65)
})
test('a missing crossing strands a pursuer on the opposite bank',()=>{
  const {g,z}=river(false)
  advance(g,7)
  assert(!g.space.water(z.p)&&z.p[1]<=-8)
})
test('outbreaks are seeded from busy places, respect spawn safety and stay cleared',()=>{
  const t=flat()
  t.seed=51
  t.features=[{id:'a',kind:'point',p:[[41,4]],tags:{railway:'station',name:'South Platform'}}]
  t.cluster=gathering(t)
  assert.deepEqual(t.cluster,gathering(t))
  const g=world({},t)
  g.readyAtSpawn()
  assert.equal(g.enemies.length,20)
  g.clock=1260
  g.horde.seedArea()
  assert.equal(g.enemies.length,200)
  assert(g.enemies.every(z=>dist(g.p,z.p)>26))
  assert.equal(g.horde.reports()[0]?.name,'South Platform')
  const [dead]=g.enemies
  g.horde.hurt(dead,300)
  g.enemies=g.enemies.slice(1)
  t.spawned.clear()
  g.horde.seedArea(t)
  assert(!g.enemies.some(z=>z.id===dead.id))
  assert.equal(new Set(g.enemies.map(z=>z.id)).size,g.enemies.length)
  const explorer=world({mode:'explore'},t)
  explorer.readyAtSpawn()
  assert.equal(explorer.enemies.length,0)
})
test('only a first-hand sighting warns neighbours and the report expires',()=>{
  const g=world()
  const scout=infected('scout',[0,-14],5)
  const neighbour=infected('neighbour',[0,-21],5)
  const far=infected('far',[0,-27],5)
  scout.yaw=Math.PI
  neighbour.yaw=far.yaw=0
  g.enemies=[scout,neighbour,far]
  g.horde.organize()
  g.horde.sense(scout,14,g)
  assert(scout.see&&neighbour.alert>0)
  assert.deepEqual(neighbour.memory,scout.p)
  assert.notDeepEqual(neighbour.memory,g.p)
  assert(!far.alert)
  g.p=[0,43]
  advance(g,4.7)
  assert(!neighbour.alert&&!far.alert)
})

test('fleeing a horde preserves living individuals and a clear offers another round',()=>{
  const g=world({mode:'horde'})
  const panels=[]
  g.onPanel=id=>panels.push(id)
  g.readyAtSpawn()
  const z=g.enemies[0]
  const hp=z.hp=24
  z.p=[166,-15]
  g.horde.prune()
  assert(g.enemies.includes(z))
  assert.equal(z.hp,hp)
  assert(dist(g.p,z.p)>=52&&dist(g.p,z.p)<91)
  assert.equal(g.enemies.length,250)
  for(const z of g.enemies)g.horde.hurt(z,101)
  advance(g,1.6)
  assert.deepEqual(panels,['victory'])
  assert.equal(g.stats.kills,250)
  assert(g.round.cleared)
  g.nextRound()
  assert.equal(g.round.number,2)
  assert.equal(g.horde.count,250)
  assert(!g.enemies.some(z=>g.killed[z.id]))
  assert(g.drops.every(d=>d.kind!=='infected'))
  assert(!g.round.cleared)
})
test('death invalidates the checkpoint immediately and plays the fall before debrief',()=>{
  const g=world()
  const events=[]
  g.onDead=()=>events.push('dead')
  g.onPanel=id=>events.push(id)
  g.health=0;g.bleed=1
  advance(g,.5)
  assert.deepEqual(events,['dead'])
  advance(g,2)
  assert.deepEqual(events,['dead','death'])
})

