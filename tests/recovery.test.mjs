import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {HALF,dist,rect} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {recoveryPlan,recoverSurvivor} from '../src/recovery.js'
import {action} from '../src/server-actions.js'
import {validateSurvivor} from '../src/survivor-save.js'

function trapped(t=flat(),options={}){
  const g=world({testKit:false,...options},t)
  g.readyAtSpawn()
  g.p=[0,0];g.y=0;g.room=g.space.room(g.p,0)
  return g
}
function room(hasExit){
  const t=flat()
  const p=rect([0,0],[1,0],6,6)
  t.rooms.push({id:'hall',name:'Room',p,y:0,box:[-3,-3,3,3],u:[1,0],door:[0,-3],fittings:[]})
  for(let i=0;i<4;i++)t.solids.push({a:p[i],b:p[(i+1)%4],r:.06,y:0,h:3,...(i===0&&hasExit?{door:'hall'}:{})})
  if(hasExit)t.doors.push({id:'hall',p:[0,-3],u:[1,0],out:[0,1],w:1.5,y:0,name:'Hall'})
  return t
}
const obstruction=()=>flat(0,0,[{a:[-.2,0],b:[.2,0],r:.43,y:0,h:2.8}])

test('foot recovery moves only the trapped survivor and preserves threats, supplies, health and relay progress',()=>{
  const g=trapped(obstruction())
  g.mission.phase=2;g.mission.timer=28
  g.health=43;g.bleed=.21;g.stamina=14
  g.enemies=[infected('local',[0,-1],1,true)]
  const facts=()=>structuredClone([g.enemies,g.mission,g.bag,g.health,g.stamina,g.bleed,g.clock,g.stats,g.cache])
  const before=facts(),plan=recoveryPlan(g)
  assert.equal(plan.kind,'embedded')
  assert.deepEqual(facts(),before)
  assert.ok(recoverSurvivor(g,plan))
  assert.ok(dist(g.p,[0,0])<=4.5)
  assert.ok(dist(g.p,g.enemies[0].p)>=.92)
  assert.ok(!g.space.solid(g.p,g.y,.33,1.74))
  assert.deepEqual(facts(),before)
  assert.equal(recoverSurvivor(g),false)
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('a sealed room admits a short exit but an accessible door and a reachable board are ordinary exits',()=>{
  const g=trapped(room(false))
  assert.equal(recoveryPlan(g).kind,'sealed')
  assert.ok(recoverSurvivor(g))
  assert.equal(g.room,null)
  assert.ok(dist(g.p,[0,0])<4)
  const h=trapped(room(true))
  assert.match(recoveryPlan(h).reason,/route out/)
  h.space.blocked.add('hall')
  h.structures.push({door:'hall',p:[0,-3],type:'board',id:'camp/1',u:[1,0],y:0})
  assert.equal(recoverSurvivor(h),false)
  assert.deepEqual(h.p,[0,0])
  assert.ok(h.space.blocked.has('hall'))
})

test('unloaded terrain must have a nearby, dry, loaded landing on the same floor',()=>{
  const g=trapped()
  g.p=[HALF+1,0]
  const plan=recoveryPlan(g)
  assert.equal(plan.kind,'missing')
  assert.ok(recoverSurvivor(g))
  assert.ok(g.space.get(g.p))
  assert.equal(g.y,0)
  g.p=[HALF+1,0];g.y=4
  assert.equal(recoverSurvivor(g),false)
  assert.deepEqual(g.p,[HALF+1,0])
  g.y=0;g.p=[HALF+20,0]
  assert.match(recoveryPlan(g).reason,/sector/)
  g.p=[HALF+1,0]
  g.space.water=()=>true
  assert.equal(recoverSurvivor(g),false)
})

test('a stopped car with a blocked exit stays parked with boot and mission intact',()=>{
  const t=flat()
  t.vehicles=[{id:'ride',p:[0,0],y:0,yaw:0,model:2}]
  const g=trapped(t)
  const v=g.vehicles.ride
  v.modified=true;g.driving=v.id;g.cache['boot/ride']={water:3}
  const mission=structuredClone(g.mission)
  assert.match(recoveryPlan(g).reason,/press E/)
  // A broad impassable strip covers the door and all dismount samples.
  t.solids.push({a:[2,-10],b:[2,10],r:5.1,y:0,h:3})
  g.space.index(t,t.solids.slice(-1))
  v.v=1
  assert.equal(recoverSurvivor(g),false)
  v.v=0
  const plan=recoveryPlan(g)
  assert.equal(plan.kind,'exit')
  assert.ok(recoverSurvivor(g))
  assert.equal(g.driving,null)
  assert.equal(g.board,null)
  assert.ok(v.parked)
  assert.deepEqual(v.p,[0,0])
  assert.ok(dist(g.p,v.p)<=7)
  assert.ok(!g.space.solid(g.p,g.y,.33,1.74))
  assert.deepEqual(g.cache['boot/ride'],{water:3})
  assert.deepEqual(g.mission,mission)
})

test('a stale landing, travel, combat transitions, benchmarks and free movement cannot become a teleport',()=>{
  const g=trapped(obstruction()),plan=recoveryPlan(g)
  g.p=[.4,0]
  assert.equal(recoverSurvivor(g,plan),false)
  assert.deepEqual(g.p,[.4,0])
  for(const key of ['dead','flight','pilot','seat','evading','board','vault','trainTrip','support','passenger','benchmark']){
    const prev=g[key]
    g[key]=true
    assert.equal(recoverSurvivor(g),false,key)
    g[key]=prev
  }
  const sent={cmd:'recover',p:[130,139],height:100}
  assert.ok(action(g,sent))
  assert.ok(dist(g.p,[0,0])<5)
  const p=g.p.slice()
  assert.equal(action(g,sent),false)
  assert.deepEqual(g.p,p)
})
