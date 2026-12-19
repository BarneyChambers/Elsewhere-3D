import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {partition} from '../tools/population-grid.mjs'
import {SharedState} from '../src/shared-state.js'
import {listen} from '../src/infected-perception.js'
import {bounds,dist2,random,rect} from '../src/geo.js'
import {CoopWorld} from '../src/coop-world.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'

function room(){
  const a=world({mode:'explore'}),b=world({mode:'explore'})
  a.seatId='host';b.seatId='guest';b.p=[2,0]
  const state=new SharedState({mode:'explore',seed:'Unit',nonce:0})
  state.bind('host',a);state.bind('guest',b)
  const step=(dt=1/60)=>{
    partition([a,b])
    for(const g of [a,b]){g.time+=dt;g.horde.update(dt)}
  }
  return {a,b,step}
}

test('all nearby survivors perceive danger even when only one seat simulates the attacker',()=>{
  const {a,b,step}=room()
  const z=infected('near',[.8,0],42,true)
  z.wait=1
  a.enemies=[z]
  step()
  assert.equal(a.horde.pressure,1)
  assert.equal(b.horde.pressure,1)
  assert(b.horde.nearest<1.3)
  assert.equal(z.targetSeat,'host')
  assert.equal(z.wait,1-1/60)
})

test('a crowded partition checks residency once per observed tile and follows eviction at the seam',()=>{
  const {a,b}=room()
  const lookups=[0,0]
  for(const [i,g] of [a,b].entries()){
    g.integrate(flat(1,0))
    const get=g.space.get.bind(g.space)
    g.space.get=p=>{lookups[i]++;return get(p)}
  }
  a.enemies=Array.from({length:250},(_,i)=>infected('edge/'+i,[i%2?64:63.99,i/10],1,true))
  partition([a,b])
  assert.equal(a.enemies.length,250)
  assert.deepEqual(a.enemies,b.enemies)
  assert.deepEqual(lookups,[2,2])
  b.space.remove('1:0')
  a.enemies[0].p[0]=64
  partition([a,b])
  assert.equal(b.enemies.length,124)
  assert.equal(a.enemies.length,250)
  assert.equal(a.horde.owned.length,126)
  assert.equal(b.horde.owned.length,124)
  assert(b.enemies.every(z=>z.p[0]<64))
})

test('changing relative distances during wind-up cannot silently transfer the bite to a bystander',()=>{
  const {a,b,step}=room()
  const z=infected('bite',[.88,0],42,true)
  Object.assign(z,{wait:0,sight:0})
  a.enemies=[z]
  step()
  assert(z.attack>0)
  b.p=[1.71,0]
  step()
  assert.equal(z.targetSeat,'host')
  a.p=[-8,0]
  step()
  assert.equal(z.targetSeat,'guest')
  assert.equal(z.attack,0)
  assert(z.wait>0)
})

test('a sound from another seat wakes an unseen infected near the assigned simulator',()=>{
  const {a,b,step}=room()
  b.p=[7,0]
  const z=infected('noise',[-45,0],5)
  z.sight=0
  a.enemies=[z]
  b.horde.hear(b.p,70,2)
  for(let i=0;i<8;i++)step()
  assert.equal(z.targetSeat,'host')
  assert(z.alert>0)
  assert.deepEqual(z.memory,b.p)
})

test('crowded rooms hear the same strongest cue as exhaustive wall checks, including late ties',()=>{
  const roll=random(891),z={p:[0,0]},g={time:12,space:{}}
  let casts=0
  const blocked=p=>p[0]<0
  g.space.cast=(_,y,p)=>{casts++;return blocked(p)?.5:1}
  const sound=()=>({p:[roll(-40,40),roll(-40,40)],y:roll(-3,3),radius:roll(5,90),at:roll(9,12),
    until:roll(11,14),metro:roll()<.2,decoy:roll()<.075,motion:roll()<.24})
  for(let trial=0;trial<120;trial++){
    const list=Array.from({length:200},sound),step=sound()
    z.metro=trial%5===0
    z.see=trial%7===0
    let best=0,expected
    for(const e of [...list,step]){
      if(e.until<=g.time||e.metro!==z.metro||z.see&&!e.decoy)continue
      const d=dist2(z.p,e.p)+e.y**2*2.25
      const r=e.radius*(blocked(e.p)?e.motion?.48:.64:1)
      if(d>=r*r)continue
      const score=(e.decoy?10:0)+Math.min(8,r/(4+Math.sqrt(d)))/(1+(g.time-e.at)*.37)
      if(score>=best){best=score;expected=e}
    }
    assert.equal(listen(g,z,0,list,step),expected)
  }
  z.metro=z.see=false
  const list=Array.from({length:200},()=>({p:[2,1],y:0,radius:22,at:12,until:13}))
  const step={...list[0]}
  casts=0
  assert.equal(listen(g,z,0,list,step),step)
  assert.equal(casts,1)
})

test('distant simulation is staggered but never borrows time for an attack after closing distance',()=>{
  const {a,step}=room()
  const z=infected('distant',[-52,0],2,true)
  z.wait=4
  a.enemies=[z]
  let changes=0
  for(let i=0;i<60;i++){
    const wait=z.wait
    step()
    if(z.wait!==wait)changes++
  }
  assert(changes>=9&&changes<=16)
  assert(Math.abs(z.wait-3)<=.1)
  z.p=[.95,0]
  const before=z.wait
  step()
  assert.equal(z.wait,before-1/60)
})

test('a moving bumper still hits a shared infected whose nearest survivor is on foot',()=>{
  const {a,b,step}=room()
  const z=infected('bumper',[0,-2.36],3)
  b.p=[.6,-2.36]
  a.enemies=[z]
  a.driving='car'
  a.vehicles.car={id:'car',type:'car',model:0,yaw:0,u:[0,-1],p:[0,0],y:0,v:14,hp:100,fuel:95}
  a.speed=14
  a.reindex()
  step()
  assert(z.ragdoll)
  assert.equal(z.targetSeat,'guest')
  assert(a.vehicles.car.hp<100)
  assert.equal(a.stats.kills,1)
  assert.equal(b.stats.kills,0)
})

test('lethal damage stays terminal and yields one drop after simulation handoff',()=>{
  const {a,b,step}=room()
  const z=infected('loot',[.6,0],7)
  a.enemies=[z]
  step()
  a.horde.hurt(z,1000)
  b.horde.hurt(z,1000)
  assert.equal(a.drops.filter(d=>d.id==='drop/loot').length,1,'loot survives a disconnect before fall completes')
  a.p=[-7,0]
  for(let i=0;i<90;i++)step()
  assert.equal(z.targetSeat,'guest')
  assert.equal(a.stats.kills+b.stats.kills,1)
  assert.equal(a.drops.filter(d=>d.id==='drop/loot').length,1)
})

test('losing the original target resets the pending bite even when only one seat remains',()=>{
  const {a,b,step}=room()
  const z=infected('disconnect',[.88,0],11,true)
  Object.assign(z,{wait:0,sight:0})
  a.enemies=[z]
  step()
  assert(z.attack>0)
  b.otherSimulation=null
  b.simulatedCount=undefined
  b.horde.update(1/60)
  assert.equal(z.attack,0)
  assert.equal(z.targetSeat,'guest')
  assert(!b.horde.shared)
  assert.equal(b.horde.pressure,1)
})

test('a stale checkpoint cannot heal, resurrect or award another kill for an existing actor',()=>{
  const {a,b,step}=room()
  const z=infected('stale',[.85,0],6)
  const old=structuredClone(z)
  a.enemies=[old];b.enemies=[z]
  b.horde.hurt(z,27)
  step()
  assert.equal(a.enemies[0],z)
  assert.equal(b.enemies[0],z)
  b.horde.hurt(z,1000)
  a.horde.hurt(old,1000)
  assert.equal(a.stats.kills+b.stats.kills,1)
  a.enemies=[structuredClone(infected('stale',[1,0],6))]
  b.enemies=[]
  step()
  assert.equal(a.enemies.length+b.enemies.length,0)
})

test('an airborne observer and a player upstairs cannot capture a nearby ground contact',()=>{
  const {a,b,step}=room()
  const z=infected('outside',[.2,0],17)
  a.enemies=[z]
  a.room={id:'upstairs'}
  a.y=4
  step()
  assert.equal(z.targetSeat,'guest')
  a.y=0;a.room=null;a.flight=true
  step()
  assert.equal(z.targetSeat,'guest')
})

const guardId='line/pack0/z1'
function platform(i=0){
  const p=rect([60,0],[1,0],260,12)
  const d=flat(i)
  d.underground=[{p,box:bounds(p),id:'line',structure:{start:-16},clearance:4,tunnel:true}]
  if(!i)d.spawns.push({id:guardId,p:[32,1],y:-16,metro:'line/pack0'})
  return d
}
function station(){
  const g=world({},platform())
  g.y=-16;g.ready=true
  return g
}
test('one underground alarm survives a change of listeners and a first restore outside its sector',()=>{
  const a=station(),b=station(),config={mode:a.mode,seed:a.seed,nonce:a.nonce}
  const state=new SharedState(config)
  state.bind('host',a);state.bind('guest',b)
  a.time=b.time=39
  b.camYaw=Math.PI/2
  assert(b.use('lure'))
  const alarm=b.horde.noise
  assert(dist2(alarm.p,[15.49,0])<.01)
  assert(alarm.metro)
  partition([a,b])
  assert.deepEqual(a.horde.hearing.filter(e=>e.lure),[alarm])
  const check=(g,e)=>{
    assert.equal(listen(g,{p:[0,0],metro:'line'},-16,g.horde.hearing),e)
    assert(!listen(g,{p:[0,0]},0,g.horde.hearing))
  }
  check(a,alarm)
  state.unbind('guest')
  a.otherSimulation=null
  a.time+=2
  check(a,alarm)
  const {shared}=state.checkpoint('host')
  assert.deepEqual(shared.roomLures,[['guest',...alarm.p,-16,true,6]])
  const next=new SharedState(config,shared),far=world({},flat(8,0))
  far.p=[1024,0];far.time=15
  assert(!far.space.get(alarm.p))
  next.bind('guest2',far)
  far.time+=1
  const c=station()
  c.time=far.time
  next.bind('host',c)
  const [resumed]=c.horde.hearing
  assert.deepEqual(resumed.p,alarm.p)
  assert.equal(resumed.until,c.time+5)
  assert.equal(resumed.at,resumed.until-8)
  check(c,resumed)
  c.time=resumed.until
  assert(!listen(c,{p:[0,0],metro:'line'},-16,c.horde.hearing??c.horde.sounds.events))
  assert.deepEqual(next.checkpoint('host').shared.roomLures,[])
})
function wound(g){
  g.horde.seedArea()
  const [z]=g.enemies
  assert.equal(z.id,guardId)
  // The handoff must preserve the pursuit position, even when the
  // original spawn has room for another body.
  z.p=[42,1];z.missing=2
  g.horde.hurt(z,17)
  assert(z.hp>0)
  return z
}
function checkTransfer(g,hp){
  assert.equal(g.y,-16)
  g.horde.seedArea()
  assert.equal(g.enemies.length,1)
  const [z]=g.enemies
  assert.equal(z.id,guardId)
  assert.deepEqual(z.p,[42,1])
  assert.equal(z.floorY,-16)
  assert(z.metro,'the transferred guard remains active below ground')
  assert.equal(z.hp,hp)
  assert.equal(z.missing,2)
  validateSurvivor(structuredClone(g.snapshot()))
}

test('a promoted guest cannot duplicate a wounded guard at its old platform',()=>{
  const a=station(),b=station(),z=wound(a)
  const guest=new CoopWorld(b,{host:false,send(){}})
  const host=new CoopWorld(a,{host:true,send:packet=>guest.receive(JSON.parse(JSON.stringify(packet)))})
  guest.update(.13,{p:a.p,y:a.y})
  host.update(.13,{p:b.p,y:b.y})
  assert(guest.following)
  guest.dispose()
  host.dispose()
  checkTransfer(b,Math.ceil(z.hp))
})

test('a solo copy of a dedicated frame resumes one wounded guard at its last position',()=>{
  const a=station(),b=station()
  a.seatId='host';b.serverReplica=true
  const z=wound(a)
  assert(applyFrame(b,JSON.parse(JSON.stringify(makeFrame(a)))))
  const saved=validateSurvivor(JSON.parse(JSON.stringify(b.snapshot())))
  const solo=world({saved},platform())
  solo.readyAtSpawn(true)
  checkTransfer(solo,Math.round(z.hp*100)/100)
})

test('old relay and dedicated poses without layer flags still resolve the actual floor',()=>{
  const source=station(),relay=station(),replica=station()
  const z=wound(source)
  const guest=new CoopWorld(relay,{host:false,send(){}})
  const host=new CoopWorld(source,{host:true,send:packet=>{
    delete packet.actorMetro
    guest.receive(packet)
  }})
  guest.update(.13,{p:source.p,y:source.y})
  host.update(.13,{p:relay.p,y:relay.y})
  assert.equal(relay.enemies[0].metro,true)
  guest.dispose()
  host.dispose()
  source.seatId='host';replica.serverReplica=true
  const frame=JSON.parse(JSON.stringify(makeFrame(source)))
  for(const row of frame.hordeDelta.enter)row.length=5
  assert(applyFrame(replica,frame))
  assert.equal(replica.enemies[0].metro,true)
  assert.deepEqual(replica.enemies[0].p,z.p)
})

function stationPair(){
  const state=new SharedState({mode:'survival',seed:'Unit',nonce:0})
  const a=station(),b=station()
  a.seatId='host';b.seatId='guest'
  state.bind(a.seatId,a);state.bind(b.seatId,b)
  return [a,b]
}

test('shared travel cannot replace a pursuer still following a distant peer',()=>{
  const [a,b]=stationPair(),z=wound(a)
  a.integrate(platform(1))
  a.p=[145,0];z.p=[140,1]
  b.relocate({p:[-60,0],centre:[0,0],town:'Line',landing:-16},{shared:true})
  b.integrate(platform())
  // Arrival seeds the new sector before the travellers are repartitioned.
  b.readyAtSpawn(false,true)
  assert.equal(b.y,-16)
  assert.equal(b.enemies.length,0,'the original guard is 200 m away')
  partition([b,a])
  assert.equal(a.enemies[0],z)
  assert.deepEqual(z.p,[140,1])
})

test('leaving by train keeps a shared clearance until the last survivor leaves',()=>{
  const [a,b]=stationPair(),z=wound(a)
  a.horde.hurt(z,500)
  assert.equal(a.metroClears.length,1)
  b.relocate({p:[240,0],centre:[240,0],town:'Terminus'},{shared:true})
  b.horde.releaseClears()
  assert.equal(a.metroClears.length,1)
  a.p=[240,0]
  b.horde.releaseClears()
  assert.equal(a.metroClears.length,0)
  assert(Object.hasOwn(b.killed,guardId))
  assert(!Object.hasOwn(b.injuredInfected,guardId))
})

test('a second seat cannot return an evicted guard on top of a survivor',()=>{
  const [a,b]=stationPair(),z=wound(a)
  partition([a,b])
  a.p=[240,0];b.p=[240,0]
  partition([a,b])
  assert.equal(a.enemies.length+b.enemies.length,0)
  a.p=[32,2];b.p=[0,0]
  partition([a,b])
  a.horde.seedArea()
  b.horde.seedArea()
  partition([a,b])
  assert.equal(a.enemies.length,0,'an observer one metre away protects the spawn')
  a.p=[-16,0]
  a.time+=2;b.time+=2
  b.horde.seedArea()
  partition([a,b])
  assert.equal(a.enemies.length,1)
  assert.equal(a.enemies[0],b.enemies[0])
  assert.equal(a.enemies[0].hp,z.hp)
  assert.equal(a.enemies[0].missing,2)
})
