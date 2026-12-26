import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {selectGun} from '../src/field-state.js'
import {action,controls} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {attachShooting} from '../src/shot-network.js'
import {firstSwipe} from '../src/swipe-contact.js'
import {head} from '../src/injury.js'
import {regionHit} from '../src/infected-hit.js'
import {parkedShell} from '../src/parking.js'
import {paneKey} from '../src/windows.js'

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

test('the host samples the reaching head on a fractional view without altering a live attacker or shot packet',()=>{
  const {server,client,z,out,frame,accept}=range()
  const side=firstSwipe(z)
  z.attack=.46
  server.time=.1
  accept(frame())
  const history=server.shots.history
  assert.equal(history.at(-1).poses.get(z).swipe,side)
  client.shots.view=1.5
  client.pitch=0
  client.aim={p:[.66-side*.255,3.4],y:1.29,axis:[0,0,-1]}
  assert.equal(regionHit(client.enemies[0],client.aim,0).part,head)
  assert.notEqual(regionHit({...z,attack:0},client.aim,0).part,head)
  client.horde.shoot()
  assert.equal(client.shotFX.down,1)
  assert(!Object.hasOwn(out[0],'swipe')&&!Object.hasOwn(out[0],'attack'))
  server.time=.2
  z.attack=0
  z.p[0]+=.3
  const current=frame()
  assert(action(server,out[0]))
  assert(z.hp<=0)
  assert.equal(z.attack,0)
  assert.equal(z.p[0],.66+.3)
  assert(!Object.hasOwn(z,'swipe'))
  accept(current)
  accept(frame())
  assert.equal(client.shots.trace.at(-1).rewindMs,150)
})

test('a second wind-up alternates the private strike sample only when a new swing starts',()=>{
  const {server,z,frame}=range()
  const first=firstSwipe(z)
  for(const [attack,expected] of [[.99,first],[.46,first],[0,first],[.86,-first],[.46,-first]]){
    server.time+=.05
    z.attack=attack
    frame()
    assert.equal(server.shots.history.at(-1).poses.get(z).swipe,expected)
  }
  assert(!Object.hasOwn(z,'swipe'))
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

test('delayed shots see vehicles on the displayed side of the lane without moving the live collision grid',()=>{
  for(const before of [0,5])for(const trailer of [false,true]){
    const {server:g,client,z,out,frame,accept}=range()
    const v={id:'crossing',model:0,p:[before,-3],u:[1,0],y:0,caravan:trailer}
    const space=g.space
    space.setDynamic([{...v,w:4.4,d:1.9,h:2,...trailer?{coach:v}:{vehicle:v}}])
    accept(frame())
    client.horde.shoot()
    g.time+=.25
    v.p[0]=5-before
    space.reposition(v)
    const faces=space.dynamic.map(s=>s.a.slice())
    const live=()=>space.project([.66,0],1.3,[.66,-6],1.3)
    assert.equal(live()===1,before===0)
    assert(action(g,out[0]))
    assert.equal(z.hp,before===0?100:22)
    assert.equal(g.shotFX.surface,before===0?'wall':'actor')
    assert.equal(live()===1,before===0)
    assert.equal(v.p[0],5-before)
    assert.deepEqual(space.dynamic.map(s=>s.a),faces)
  }
})

test('fractional views intersect the crossing vehicle, including at the muzzle alone',()=>{
  for(const muzzle of [false,true]){
    const {server:g,client,z,out,frame,accept}=range()
    const v={id:'crossing',model:0,p:[-3,muzzle?-1:-3],u:[0,-1],y:0}
    g.space.setDynamic([{...v,w:muzzle?.6:4,d:muzzle?.3:1.8,h:2,vehicle:v}])
    accept(frame())
    const first=client.shots.latest
    g.time+=.1
    v.p[0]=muzzle?3.24:4.32
    g.space.reposition(v)
    accept(frame())
    client.shots.view=first+.5
    client.horde.shoot()
    g.time+=.1
    assert(action(g,out[0]))
    assert.equal(z.hp,100)
    assert.equal(g.shotFX.surface,'wall')
    assert(g.shotFX.point.p[1]>-1.1)
    assert.equal(g.shots.results[0].event.rewindMs,150)
  }
})

test('a vehicle turning through a half circle keeps its length at the midpoint',()=>{
  const {server:g,client,z,out,frame,accept}=range()
  const v={id:'turn',model:0,p:[2,-3],u:[0,-1],y:0}
  g.space.setDynamic([{...v,w:4,d:1.6,h:2,vehicle:v}])
  accept(frame())
  const first=client.shots.latest
  g.time+=.2
  v.u=[0,1]
  g.space.reposition(v)
  accept(frame())
  client.shots.view=first+.5
  client.horde.shoot()
  assert(action(g,out[0]))
  assert.equal(z.hp,100)
  assert.equal(g.shotFX.surface,'wall')
  assert.equal(g.space.project([.66,0],1.3,[.66,-6],1.3),1)
})

test('detaching a salvage shell retains its old sides only for earlier shots',()=>{
  const {server:g,client,z,out,frame,accept}=range()
  const v={id:'wreck',model:0,p:[.66,-3],u:[1,0],y:0}
  const d=flat()
  parkedShell(d,v)
  g.integrate(d)
  accept(frame())
  client.horde.shoot()
  g.time+=.1
  g.space.detachWreck(v)
  v.wreck=true
  v.p[0]+=6
  g.wreckage[v.id]=v
  g.reindex()
  assert(action(g,out[0]))
  assert.equal(z.hp,100)
  assert.equal(g.shotFX.surface,'wall')
  assert(!d.wrecks.length)
  assert.equal(g.space.project([.66,0],1.3,[.66,-6],1.3),1)
})

test('removing or adding a barricade cannot rewrite an earlier view',()=>{
  for(const built of [false,true])for(const attached of [false,true]){
    const door={a:[-1,-3],b:[2,-3],r:.05,h:2.4,y:0,door:'hall'}
    const {server:g,client,z,out,frame,accept}=range('courier',attached?[door]:[])
    const wall={id:'camp/1',p:[0,-3],u:[1,0],y:0,...attached?{door:'hall'}:{w:2,d:.28,h:2}}
    g.space.open.add('hall')
    const build=placed=>{
      g.structures=placed?[wall]:[]
      g.space.blocked.clear()
      g.indexBarricades()
      g.reindex()
    }
    build(built)
    accept(frame())
    client.horde.shoot()
    g.time+=.1
    build(!built)
    assert(action(g,out[0]))
    assert.equal(z.hp,built?100:22)
    assert.equal(g.structures.length,+!built)
    assert.equal(g.space.blocked.has('hall'),attached&&!built)
    assert(g.space.open.has('hall'))
  }
})

test('door latches use discrete samples while a sliding panel continues easing between them',()=>{
  for(const pocket of [false,true])for(const open of [false,true]){
    const door={a:[-2,-3],b:[2,-3],r:.05,h:2.4,y:0,door:'hall',pocket}
    const {server:g,client,z,out,frame,accept}=range('courier',[door])
    if(open||pocket)g.space.open.add('hall')
    if(pocket)g.doorTimers.hall={from:0,to:1,length:.2,until:g.time+.2}
    accept(frame())
    const first=client.shots.latest
    g.time+=.2
    if(open)g.space.open.delete('hall')
    else g.space.open.add('hall')
    delete g.doorTimers.hall
    accept(frame())
    client.shots.view=first+(open?.75:.1)
    client.horde.shoot()
    assert(action(g,out[0]))
    assert.equal(z.hp,open?22:100)
    assert.equal(g.space.open.has('hall'),!open)
    assert.equal(g.doorTimers.hall,undefined)
  }
})

test('window patches block the past ray and later repairs survive a delayed shatter',()=>{
  const cut={x:2.5,w:1.8,b:.65,h:1.5}
  const wall={room:'shop',a:[-2,-3],u:[1,0],out:[0,1],wall:0,y:0,rise:3,levels:[[cut]]}
  const id=paneKey(wall,cut,0)
  for(const patched of [false,true]){
    const {server:g,client,z,out,frame,accept}=range('courier',[
      {a:wall.a,b:[2,-3],r:.05,h:3,y:0,glazing:wall}])
    g.brokenPanes[id]=true
    if(patched)g.space.patches.set(id,{pane:id})
    accept(frame())
    client.horde.shoot()
    g.time+=.2
    g.space.patches.clear()
    delete g.brokenPanes[id]
    assert(action(g,out[0]))
    assert.equal(z.hp,patched?100:22)
    assert(!g.brokenPanes[id])
    assert.equal(g.shards.length,0)
  }
})

test('physical launches, stale frames and relocated shooters use current cover',()=>{
  for(const mode of ['projectile','stale','travel']){
    const {server:g,client,z,out}=range(mode==='projectile'?'fw190':'courier')
    client.horde.shoot()
    if(mode==='stale')g.time+=.5
    if(mode==='travel'){g.p[1]-=9;z.p[1]-=9}
    g.space.setDynamic([{id:'new',p:[0,g.p[1]-3],u:[1,0],w:3,d:.18,h:2,y:0}])
    assert(action(g,out[0]))
    if(mode==='projectile'){
      assert.equal(g.shotFX.surface,'projectile')
      g.effects.update(g,.4)
    }else assert.equal(g.shotFX.surface,'wall')
    assert(g.shotFX.point.p[1]>g.p[1]-3)
    assert.equal(z.hp,100)
    assert.equal(g.shots.results[0].event.rewindMs,0)
  }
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
