import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {selectGun} from '../src/field-state.js'
import {action,controls} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {attachShooting} from '../src/shot-network.js'

const wire=data=>JSON.parse(JSON.stringify(data))
function range(id='courier',walls=[]){
  const server=world({mode:'explore'},flat(0,0,walls)),client=world({mode:'explore'})
  for(const g of [server,client]){
    g.readyAtSpawn()
    assert(selectGun(g,id))
    g.camYaw=0
    g.pitch=.01
  }
  client.serverReplica=true
  client.aim={p:[.66,3.4],y:1.25,axis:[0,-Math.sin(client.pitch),-Math.cos(client.pitch)]}
  const z=Object.assign(infected('target',[.66,-6],server.seedInt,true),{yaw:Math.PI,hp:100})
  server.enemies=[z]
  const out=[],tx={},rx={}
  attachShooting(client,data=>{
    out.push(wire({...data,camYaw:client.camYaw,pitch:client.pitch}))
    return true
  })
  const frame=()=>wire(makeFrame(server,tx))
  const accept=f=>applyFrame(client,f,rx)
  accept(frame())
  return {server,client,z,out,frame,accept}
}
test('the dedicated shot uses the rendered off-axis camera and the moving target as displayed',()=>{
  const {server,client,z,out,frame,accept}=range()
  const sounds=[]
  client.sound=key=>sounds.push(key)
  const ammo=client.bag.ammo
  client.horde.shoot()
  assert.equal(out.length,1)
  assert.equal(client.shotFX.hit,true)
  assert.equal(client.effects.impacts.length,1)
  assert.equal(client.enemies[0].hp,100)
  assert.equal(client.bag.ammo,ammo-1)
  assert.equal(server.bag.ammo,ammo)
  assert.equal(controls(client,{tap:true,hit:true,primary:true},false).input.hit,undefined)
  server.time+=.2
  z.p[0]+=.75
  assert(action(server,out[0]))
  assert.equal(z.hp,22)
  assert.equal(z.p[0],.66+.75)
  assert(!action(server,out[0]))
  server.cooldown=0
  server.horde.shoot() // a stale held trigger cannot double-fire
  assert.equal(server.bag.ammo,ammo-1)
  const confirmation=frame()
  accept(confirmation)
  assert(!accept(confirmation))
  assert.equal(client.shots.pending.size,0)
  assert.equal(client.shots.confirmed,1)
  assert.equal(client.shots.trace.at(-1).rewindMs,200)
  assert.equal(client.enemies[0].hp,22)
  assert.equal(client.bag.ammo,ammo-1)
  assert.deepEqual(sounds.filter(k=>k==='courier'),['courier'])
  assert.equal(client.effects.impacts.length,1)
})

test('an obstructed shot spends once and clears only the incorrect predicted contact',()=>{
  const {server,client,z,out,frame,accept}=range('warden',[{a:[-2,-3],b:[2,-3],r:.05,y:0,h:3}])
  client.horde.shoot()
  assert.equal(client.shotFX.down,1)
  assert.equal(client.stats.kills,0)
  assert(!Object.hasOwn(client.killed,z.id))
  assert(action(server,out[0]))
  accept(frame())
  assert.equal(z.hp,100)
  assert.equal(client.shots.trace.at(-1).reason,'wall')
  assert.equal(client.shotFX.hit,false)
  assert(!client.enemies[0].predictedReaction)
  assert.equal(client.shots.corrected,1)
})

test('invalid angles, impossible views, bad keys and abusive fire do not consume ammunition',()=>{
  for(const invalid of [{ray:[0,1,100,0,0,-1]},{ray:[0,1,0,0,0,-100]},{view:999},
    {ray:null},{ray:[0,1,0,0,1,NaN]},{id:'__proto__'},{id:'warden'}]){
    const {server,client,out,frame,accept}=range()
    const ammo=server.bag.ammo
    client.horde.shoot()
    assert(!action(server,{...out[0],...invalid}))
    accept(frame())
    assert.equal(server.bag.ammo,ammo)
    assert.equal(client.bag.ammo,ammo)
    assert.equal(client.shots.rejected,1)
  }
  const {server,client,out}=range()
  client.horde.shoot()
  const ammo=server.bag.ammo
  assert(action(server,out[0]))
  for(let serial=2;serial<=70;serial++)action(server,{...out[0],serial})
  assert.equal(server.bag.ammo,ammo-1)
  assert(server.shots.results.length<=16)
})

test('a stale display falls back to current geometry without moving or resurrecting the victim',()=>{
  const {server,client,z,out,frame,accept}=range()
  client.horde.shoot()
  server.time+=.55
  z.p[0]+=2
  assert(action(server,out[0]))
  accept(frame())
  assert.equal(z.hp,100)
  assert.equal(client.shots.trace.at(-1).rewindMs,0)
  assert.equal(client.shots.trace.at(-1).reason,'air')
})

test('lost confirmations recover from later frames and keep outstanding burst ammunition spent once',()=>{
  const {server,client,z,out,frame,accept}=range('burst')
  const ammo=server.bag.ammo
  client.horde.shoot()
  assert(action(server,out[0]))
  frame() // lose the first reply and its pack delta
  client.time+=.11
  client.cooldown=0
  client.horde.shoot()
  accept(frame())
  assert.equal(client.shots.confirmed,1)
  assert.equal(client.bag.ammo,ammo-2)
  assert.equal(client.loaded.burst,16)
  assert.equal(client.shots.pending.size,1)
  server.time+=.09
  server.cooldown-=.09
  assert(action(server,out[1]))
  assert.equal(server.bag.ammo,ammo-1)
  for(let i=0;i<3;i++)server.update(1/60,input)
  accept(frame())
  assert.equal(client.shots.confirmed,2)
  assert.equal(client.bag.ammo,ammo-2)
  assert.equal(server.bag.ammo,ammo-2)
  assert(z.hp<100)
})

test('a predicted projectile survives an older baseline and never grants local damage or rewards',()=>{
  const {client,server,out,frame,accept}=range('comet')
  client.mode='survival'
  client.horde.shoot()
  accept({...frame(),effects:[]})
  assert.equal(client.effects.flying.length,1)
  assert(action(server,out[0]))
  accept(frame())
  assert.equal(client.effects.flying.length,1)
  const health=client.health
  client.effects.detonate(client,{p:[0,-.4],y:1,source:'comet',fast:true})
  assert.equal(client.health,health)
  assert.equal(client.stats.kills,0)
  assert.equal(client.enemies[0].hp,100)
})

test('a physical projectile reports its final contact separately without repeating the launch',()=>{
  for(const id of ['comet','fw190']){
    const {client,server,out,frame,accept}=range(id)
    client.horde.shoot()
    assert(action(server,out[0]))
    accept(frame())
    server.effects.update(server,.4)
    accept(frame())
    accept(frame())
    assert.equal(client.shots.confirmed,1)
    assert.equal(client.effects.flying.length,0)
    const entry=client.shots.trace.at(-1)
    assert.equal(entry.reason,'projectile')
    assert.equal(entry.outcome.reason,id==='comet'?'blast':'actor')
    assert.equal(entry.outcome.count,1)
    assert.equal(entry.rewindMs,0)
  }
})

test('interpolation uses both server poses without aiming at the latest end of a crossing',()=>{
  const {client,server,z,out,frame,accept}=range()
  const old=client.shots.latest
  server.time+=.1
  z.p[0]=1.66
  accept(frame())
  client.shots.view=old+.5
  client.enemies[0].p[0]=1.16
  client.aim.p[0]=1.16
  client.horde.shoot()
  server.time+=.1
  z.p[0]=2.16
  assert(action(server,out[0]))
  accept(frame())
  assert.equal(z.hp,22)
  assert.equal(client.shots.trace.at(-1).rewindMs,150)
  assert.equal(z.p[0],2.16)
})

test('two observers firing on one shared target award one kill and converge on death',()=>{
  const a=range('warden'),b=range('warden')
  b.server.enemies=[a.z]
  b.accept(b.frame())
  for(const {client} of [a,b]){
    client.horde.shoot()
    assert(client.shotFX.down)
    assert.equal(client.stats.kills,0)
    assert(!client.snapshot().enemies.some(z=>'predictedReaction' in z))
  }
  for(const {server,out} of [a,b])assert(action(server,out[0]))
  for(const {client,frame,accept} of [a,b]){
    accept(frame())
    assert(client.enemies[0].hp<=0)
  }
  assert.equal(a.server.stats.kills+b.server.stats.kills,1)
  assert.equal(b.client.shots.corrected,1)
})

test('local hit, report, recoil and predicted ammo precede validation at 0–250 ms simulated RTT',()=>{
  for(const rtt of [0,20,50,100,150,250]){
    const {client,server,z,out,frame,accept}=range()
    const ammo=server.bag.ammo,report=[]
    client.sound=k=>report.push(k)
    client.update(1/144,{...input,hit:true,tap:true})
    assert(client.shotFX?.hit&&client.shotFX.heat>0)
    assert.equal(client.effects.impacts.length,1)
    assert.equal(client.bag.ammo,ammo-1)
    assert.equal(report.filter(k=>k==='courier').length,1)
    assert.equal(server.bag.ammo,ammo)
    // Return the shot after two one-way legs plus 70 ms of snapshot age,
    // with a 4 m/s lateral target. No client timestamp affects damage.
    server.time+=(rtt+70)/1000
    z.p[0]+=4*(rtt+70)/1000
    assert(action(server,out[0]))
    accept(frame())
    assert.equal(client.shots.trace.at(-1).rewindMs,rtt+70)
    assert.equal(client.shots.confirmed,1)
    assert.equal(client.shots.corrected,0)
    assert.equal(z.hp,22)
  }
})

test('melee contact predicts the reaction without mutating the authoritative target or inventory',()=>{
  const {client}=range()
  delete client.equip.gun
  client.enemies[0].p=[0,-.86]
  for(let i=0;i<11;i++)client.update(1/60,{...input,hit:true,tap:i===0})
  const z=client.enemies[0]
  assert(client.melee.event?.hits)
  assert(z.predictedReaction)
  assert.equal(z.hp,100)
  assert.equal(z.stagger,0)
  assert.equal(client.stats.kills,0)
  assert.equal(client.effects.impacts.length,1)
})

test('the optional inspection sample compares client and rewound capsules and dispatch time',()=>{
  const {server,client,z,out,frame,accept}=range()
  client.shots.inspect=true
  client.shots.triggerAt=performance.now()-10
  client.horde.shoot()
  assert.equal(out[0].inspect,true)
  server.time+=.18
  z.p[0]+=.51
  assert(action(server,out[0]))
  accept(frame())
  const entry=client.shots.trace[0]
  assert(entry.capsules.length>=12)
  assert(entry.predictedCapsules.length>=12)
  assert(entry.audioMs>=10)
  assert(entry.ms>=entry.audioMs)
  assert.equal(entry.targets[0][0],z.id)
  assert.equal(entry.rewindMs,180)
})
