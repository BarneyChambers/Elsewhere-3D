import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {dist2} from '../src/geo.js'
import {canSeedPursuit} from '../src/getaway-chase.js'
import {validateSurvivor} from '../src/survivor-save.js'

function pursuit(options={}){
  const g=world(options,flat())
  const car={id:'street/16',p:[0,-34],y:0,u:[0,1],v:12,getaway:true}
  g.traffic.trail=()=>Array.from({length:9},(_,i)=>[0,-39-i*2.7])
  return {g,car}
}

test('a real, bounded pursuing group starts behind the getaway and follows its engine',()=>{
  const {g,car}=pursuit()
  const horn=[]
  g.sound=(...s)=>horn.push(s)
  g.getawayPursuit(car,true)
  assert.equal(g.raids.notice.phase,'chase')
  assert.deepEqual(horn,[['getawayHorn',car.p,1,car.y,car]])
  const ids=g.enemies.map(z=>z.id)
  assert.ok(ids.length>=18&&ids.length<=28)
  assert.equal(new Set(ids).size,ids.length)
  assert.ok(g.enemies.every(z=>z.p[1]<car.p[1]&&z.alert>0&&z.hp>0&&z.decoy&&z.group==='chase/'+car.id))
  for(const [i,z] of g.enemies.entries()){
    assert.ok(g.enemies.slice(0,i).every(o=>dist2(o.p,z.p)>.78**2))
    assert.ok(!g.space.solid(z.p,0,.33))
  }
  advance(g,.55)
  assert.ok(g.enemies.filter(z=>z.p[1]>z.home[1]+.2).length>=15)
  car.p=[4,-24]
  g.getawayPursuit(car,false)
  assert.deepEqual(g.enemies.map(z=>z.id),ids)
  assert.ok(g.enemies.every(z=>dist2(z.memory,car.p)<1))
  assert.equal(g.horde.noise.decoy,true)
  const save=JSON.parse(JSON.stringify(g.snapshot()))
  validateSurvivor(save)
  const h=pursuit({saved:save}).g
  h.getawayPursuit(car,false)
  assert.deepEqual(h.enemies.map(z=>z.id),ids)
  assert.ok(h.enemies.every(z=>z.alert>0&&z.decoy))
})

test('a busy street uses its existing population, no despawning or underground recruitment',()=>{
  const {g,car}=pursuit()
  const platform=infected('metro',[1,1],22)
  platform.metro='rail'
  g.enemies=[platform,...Array.from({length:MAX_INFECTED},(_,i)=>infected('block/'+i,[i%10-5,-40-Math.floor(i/10)*.53],2))]
  const first=g.enemies.slice()
  for(const z of first)z.group='orchard'
  g.getawayPursuit(car,true)
  assert.equal(g.enemies.length,first.length)
  assert.ok(first.every((z,i)=>g.enemies[i]===z))
  assert.ok(g.enemies.filter(z=>z.alert&&z.decoy).length>=18)
  assert.equal(platform.alert,0)
  const called=g.enemies.filter(z=>z.alert&&z.decoy)
  car.p=[7,-18];g.getawayPursuit(car,false)
  assert.ok(called.every(z=>dist2(z.memory,car.p)<1&&z.group==='orchard'))
  assert.ok(g.enemies.every(z=>z.group==='orchard'))
  const snapshot=JSON.parse(JSON.stringify(g.snapshot()))
  validateSurvivor(snapshot)
  const resumed=pursuit({saved:snapshot}).g
  car.p=[18,-9];resumed.getawayPursuit(car,false)
  assert.equal(resumed.enemies.filter(z=>z.memory&&dist2(z.memory,car.p)<1).length,called.length)
  snapshot.enemies.find(z=>z.chasing).chasing='not-a-car'
  assert.throws(()=>validateSurvivor(snapshot))
  assert.equal(platform.alert,0)
})

test('a visible stretch never fills with new actors, replicas and peaceful modes cannot seed a chase',()=>{
  for(const options of [{mode:'explore'},{mode:'horde'},{benchmark:true},{}]){
    const {g,car}=pursuit(options)
    if(!Object.keys(options).length)g.serverReplica=true
    g.getawayPursuit(car,true)
    assert.equal(g.enemies.length,0)
  }
  const {g,car}=pursuit()
  g.aim={p:g.p,y:1.5,axis:[0,0,-1]}
  g.getawayPursuit(car,true)
  assert.equal(g.enemies.length,0)
})

test('route preflight requires a real pack and never wakes or creates a single enemy',()=>{
  const {g,car}=pursuit(),trail=g.traffic.trail(car)
  assert.ok(canSeedPursuit(g,car,trail))
  assert.equal(g.enemies.length,0)
  assert.ok(!g.raids.notice)
  g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>infected('block/'+i,[50+i%10,60],7))
  assert.equal(canSeedPursuit(g,car,trail),false)
  for(const [i,z] of g.enemies.slice(0,15).entries())z.p=[i-7,-51]
  assert.equal(canSeedPursuit(g,car,trail),false)
  g.enemies[15].p=[9,-51]
  assert.equal(canSeedPursuit(g,car,trail),true)
  assert.ok(g.enemies.every(z=>!z.alert&&!z.chasing&&!z.decoy))
  assert.equal(g.enemies.length,MAX_INFECTED)
})

test('a passing car cannot overwrite the immediate order to leave or take cover',()=>{
  for(const phase of ['warn','hostile']){
    const {g,car}=pursuit()
    const n=g.raids.notice={phase,until:g.time+3}
    g.getawayPursuit(car,true)
    assert.equal(g.raids.notice,n)
    assert.ok(g.enemies.length)
  }
})

test('a listener loses a receding engine behind masonry, with no old horn left to pull it back',()=>{
  const g=world({mode:'survival'},flat(0,0,[{a:[0,-30],b:[0,30],y:0,r:.1,h:3,door:'arch'}]))
  const car={id:'street/16',p:[-14,0],y:0,u:[1,0],v:20,getaway:true}
  const z=Object.assign(infected('pack',[-30,0],g.seedInt),{chasing:'chase/'+car.id,yaw:0,sight:0})
  g.enemies=[z];g.clock=720;g.p=[38,-30];g.volume=0
  g.getawayPursuit(car,false)
  assert.deepEqual(z.memory,[-14,0])
  const first=g.horde.noise
  car.p[0]=30;g.time=.75
  g.getawayPursuit(car,false)
  assert.deepEqual(z.memory,[-14,0])
  assert.equal(first.until,g.time)
  assert.equal(g.horde.sounds.events.length,1)
  g.space.open.add('arch');g.navVersion++
  car.p[0]=38;g.time+=.75
  g.getawayPursuit(car,false)
  assert.deepEqual(z.memory,[38,0])
  car.p[0]=60;g.time+=.75
  g.getawayPursuit(car,false)
  assert.deepEqual(z.memory,[38,0])
  for(let i=0;i<45;i++){g.time+=1/60;g.horde.update(1/60)}
  assert.ok(!z.decoy)
  assert.deepEqual(z.memory,[38,0])
})
