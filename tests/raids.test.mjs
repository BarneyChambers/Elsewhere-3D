import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flat,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist2} from '../src/geo.js'

function occupied(options={},tile=house()){
  const g=world(options,tile)
  g.raids.update(0)
  return g
}
const members=g=>[...g.raids.actors.values()]
const copy=g=>JSON.parse(JSON.stringify(g.snapshot()))

test('survival alone populates the furnished home and displaces ambient infected residents',()=>{
  for(const options of [{mode:'explore'},{mode:'horde'},{benchmark:true}]){
    const g=occupied(options)
    assert.equal(g.raids.actors.size,0)
    assert.equal(g.snapshot().raids,undefined)
  }
  const g=occupied()
  assert.equal(g.raids.groups.size,1)
  assert.equal(members(g).length,4)
  const room=g.space.sectors.get('0:0').rooms[0]
  assert.ok(members(g).every(a=>g.space.room(a.p,a.y)===room&&a.state==='guard'))
  g.space.get(g.p).spawns=[{id:room.id+'/resident',p:[1,-21],room:room.id}]
  g.horde.seedArea()
  assert.equal(g.enemies.length,0)
  assert.ok(!g.raids.notice)
})

test('approach gets a warning, a fair grace period and a safe retreat before escalation',()=>{
  const g=occupied(),sounds=[]
  g.sound=(name,p)=>sounds.push({name,p})
  g.p=[0,-10]
  advance(g,.35)
  const notice=g.raids.notice
  assert.equal(notice.phase,'warn')
  assert.match(notice.text,/leave|back|away|out/i)
  assert.ok(notice.end-g.time>3.5)
  assert.ok(sounds.some(s=>s.name==='raidWarning'&&s.p))
  advance(g,2.2)
  assert.ok(members(g).every(a=>a.shotAt===undefined))
  assert.equal(g.health,100)
  assert.equal(g.space.open.size,0)
  g.p=[0,0]
  advance(g,.55)
  assert.equal(g.raids.notice.phase,'safe')
  advance(g,8)
  assert.equal(g.health,100)
  assert.equal(g.space.open.size,0)
  assert.ok(!g.raids.danger())
  assert.ok(members(g).every(a=>a.shotAt===undefined))
})

test('ignoring the warning draws staggered fire through the opened door and attracts infected',()=>{
  const g=occupied(),sounds=[]
  g.sound=(...args)=>sounds.push(args)
  g.p=[0,-11]
  advance(g,.41)
  const end=g.raids.notice.end
  advance(g,end-g.time-.16)
  assert.equal(g.health,100)
  assert.ok(members(g).every(a=>a.shotAt===undefined))
  advance(g,4.75)
  assert.equal(g.raids.notice.phase,'hostile')
  assert.deepEqual(sounds.filter(([id])=>id==='raidWarning'||id==='raidHostile')
    .map(([id,,,y])=>[id,y]),[['raidWarning',g.y],['raidHostile',g.y]])
  assert(sounds.some(([id,,,y,a])=>a?.gun===id&&a.y===y))
  assert.ok(g.space.open.has('willow/5'))
  assert.ok(g.health<100&&g.health>0)
  assert.equal(g.infection,0)
  assert.ok(g.horde.noise)
  assert.ok(g.raids.danger())
  assert.equal(g.sleep(30),0)
  for(const a of members(g)){
    if(a.shotAt!=null)assert.ok(a.shotAt>end)
    assert.ok(!g.space.solid(a.p,a.y,.31))
    assert.ok(g.space.room(a.p))
  }
  g.p=[-7,-20] // solid side wall
  g.bleed=0 // isolate fresh hits from an existing wound
  const volley=members(g).map(a=>a.shots)
  const health=g.health
  advance(g,3)
  assert.ok(g.health>=health) // passive recovery continues
  assert.deepEqual(members(g).map(a=>a.shots),volley)
  // Stay out of sight behind the building. Walking back into the open
  // street here exposes us to the two guards now pursuing the last sighting.
  g.crouch=true
  g.p=[0,-44]
  advance(g,24)
  assert.ok(g.health>=health)
  assert.equal([...g.raids.groups.values()][0].phase,'idle')
  assert.ok(members(g).every(a=>a.p[1]<-16))
  assert.ok(!g.raids.danger())
})

test('an intact barricade and a different elevation both block fire',()=>{
  const g=occupied()
  g.space.blocked.add('willow/5')
  g.p=[0,-12]
  advance(g,10)
  assert.equal(g.health,100)
  assert.ok(members(g).every(a=>!a.shotAt))
  const a=members(g)[0]
  assert.equal(g.raids.receive(a,15),false)
  g.space.blocked.clear()
  g.space.open.add('willow/5')
  g.y=15
  assert.equal(g.raids.receive(a,15),false)
  assert.equal(g.health,100)
})

test('a wounded guard and a looted chief stay that way after saving and streaming out',()=>{
  const g=occupied(),[chief,guard]=members(g)
  assert.ok(g.raids.hurt(guard,31))
  const hp=guard.hp
  assert.ok(g.raids.hurt(chief,500))
  assert.equal(g.raids.hurt(chief,500),false)
  assert.equal(g.stats.raiders,1)
  assert.equal(g.stats.kills,0)
  assert.equal(g.drops.length,1)
  const drop=g.drops[0]
  assert.equal(drop.id,'drop/'+chief.id)
  assert.equal(g.cache[drop.id][chief.gun],1)
  assert.ok(Object.hasOwn(g.killed,chief.id))
  assert.equal(g.renderObjects().some(o=>o.id===drop.id),false)
  delete g.cache[drop.id][chief.gun]
  const saved=copy(g)
  validateSurvivor(saved)
  const resumed=occupied({saved})
  assert.equal(resumed.raids.actors.get(guard.id).hp,hp)
  assert.ok(!resumed.raids.actors.has(chief.id))
  assert.equal(resumed.raids.groups.get(chief.group).phase,'hostile')
  assert.equal(resumed.cache[drop.id][chief.gun],undefined)
  assert.ok(resumed.renderObjects().some(o=>o.id===drop.id))
  resumed.p=[610,200]
  resumed.raids.update(2)
  assert.equal(resumed.raids.actors.size,0)
  resumed.unload('0:0')
  const away=copy(resumed)
  validateSurvivor(away)
  const back=occupied({saved:{...away,p:[0,0]}})
  assert.equal(back.raids.actors.get(guard.id).hp,hp)
  assert.equal(back.raids.actors.size,3)
  assert.equal(back.drops.length,1)
  assert.ok(!back.raids.actors.has(chief.id))
})

test('clearing a group grants one claim per body and never spawns replacement raiders',()=>{
  const g=occupied()
  for(const a of members(g))g.raids.hurt(a,200)
  assert.equal(g.raids.notice.phase,'clear')
  assert.equal(g.stats.holdouts,1)
  assert.equal(g.drops.length,4)
  const resumed=occupied({saved:copy(g)})
  advance(resumed,1)
  assert.equal(resumed.raids.actors.size,0)
  assert.equal(resumed.drops.length,4)
  assert.equal(new Set(resumed.drops.map(f=>f.id)).size,4)
  assert.ok(resumed.drops.every(f=>dist2(f.p,[0,-16])<100))
})

test('checkpoint validation rejects malformed identities, duplicate actors and forged poses',()=>{
  const s=copy(occupied())
  for(const change of [
    r=>{r.groups[0].id='foreign'},
    r=>{r.groups.push(r.groups[0])},
    r=>{r.groups[0].members.push(r.groups[0].members[0])},
    r=>{r.groups[0].members[0].p=[1e9,1e9]},
    r=>{r.groups[0].members[0].hp=-2},
    r=>{r.groups[0].remaining=1e9},
    r=>{r.scars=[['rogue',30]]}
  ]){
    const state=structuredClone(s)
    change(state.raids)
    assert.throws(()=>validateSurvivor(state),/raider/i)
  }
  delete s.raids
  assert.doesNotThrow(()=>validateSurvivor(s))
})

test('a driver remains tangible when followed beyond the former retirement time and distance',()=>{
  const g=world()
  g.raids.driverOut({id:'street/3',p:[0,1],u:[0,1]},{p:[2,1],y:0},'carjack',74)
  const a=members(g)[0],group=g.raids.groups.get(a.group)
  group.remaining=.01
  // The next road tile was entered with the driver still in sight.
  g.integrate(flat(1,0))
  g.p=[126,3];a.p=[132,3]
  g.raids.update(.16)
  assert.ok(g.raids.actors.has(a.id))
  assert.equal(a.hp,74)
  validateSurvivor(copy(g))
  const loaded=world({saved:copy(g)})
  loaded.integrate(flat(1,0))
  loaded.raids.update(.01)
  assert.equal(loaded.raids.actors.get(a.id).hp,74)
  loaded.p=[-75,-75]
  loaded.raids.update(.9)
  assert.equal(loaded.raids.actors.size,0)
  assert.equal(loaded.drops.length,0)
})

test('an impossible post is reconsidered when the room changes, not on each scan',()=>{
  const g=world({},house())
  const solid=g.space.solid.bind(g.space)
  let count=0
  g.space.solid=()=>{count++;return true}
  g.raids.update(0)
  assert.ok(count>0)
  const once=count
  g.raids.update(.85)
  assert.equal(count,once)
  assert.equal(g.raids.actors.size,0)
  g.space.solid=solid
  g.navVersion++
  g.raids.update(.85)
  assert.equal(g.raids.actors.size,4)
})

test('a smoke screen stops aimed fire without silencing the warning or clearing hostility',()=>{
  const g=occupied(),sounds=[]
  g.sound=id=>sounds.push(id)
  g.p=[0,-10]
  g.space.open.add('willow/5')
  g.effects.flying.push({source:'fw158',p:g.p.slice(),v:[0,0],stage:'zone',y:g.y+.1,rise:0,fast:false,age:1})
  advance(g,9)
  assert.ok(sounds.includes('raidWarning'))
  assert.equal(g.raids.notice.phase,'hostile')
  assert.equal(g.health,100)
  assert.ok(members(g).every(a=>!a.shots))
  advance(g,5)
  assert.ok(members(g).some(a=>a.shots>0))
  assert.equal(sounds.filter(id=>id==='raidWarning').length,1)
})

test('the final guard cannot shout an attack order after a lethal first hit',()=>{
  const g=occupied(),[chief,...rest]=members(g),sounds=[]
  g.sound=id=>sounds.push(id)
  for(const a of rest)g.raids.hurt(a,500,{infected:true})
  g.raids.hurt(chief,500)
  assert.equal(g.raids.notice.phase,'clear')
  assert.equal(g.stats.holdouts,1)
  assert.equal(sounds.includes('raidHostile'),false)
})

test('a new ambush after the crew loses contact gets a fresh order and its own deadline',()=>{
  const g=occupied(),sounds=[]
  g.sound=id=>sounds.push(id)
  const [chief]=members(g)
  g.p=[5,3]
  g.raids.hurt(chief,10)
  assert.equal(g.raids.notice.phase,'hostile')
  const end=g.raids.notice.until
  advance(g,13)
  assert.equal(g.raids.groups.get(chief.group).phase,'idle')
  g.raids.hurt(chief,10)
  assert.equal(g.raids.notice?.phase,'hostile')
  assert.ok(g.raids.notice.until>end+10)
  assert.equal(sounds.filter(id=>id==='raidHostile').length,2)
})
