import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {infected,sightSubject} from '../src/horde.js'
import {hearingEvidence} from '../src/infected-hearing.js'
import {dist,heading,sub,turn} from '../src/geo.js'
import {selectGun} from '../src/field-state.js'
import {mountedImpact} from '../src/mount-impact.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {boardAircraft} from '../src/aircraft.js'
import {nightWatch} from '../src/night-watch.js'
import {listenOut} from '../src/raider-senses.js'
import {CoopWorld} from '../src/coop-world.js'
import {pose} from '../src/peer-motion.js'
import {hearVisitor,privateSignals} from '../src/raid-signals.js'
import {partition} from '../tools/population-grid.mjs'

const rates=[20,30,60,120]
const wall=(z,extra)=>({a:[-55,z],b:[55,z],y:0,h:4,r:.08,...extra})
function street(p,walls=[],vehicle){
  const tile=flat(0,0,walls)
  if(vehicle==='carrier')militaryVehicle(tile,[0,22],0,[0,-1],'carrier')
  if(vehicle==='heli')tile.planes=[{type:'kestrel',id:'lift',paint:0,p:[0,0],u:[0,-1],yaw:0}]
  const g=world({mode:'survival',testKit:true},tile)
  g.p=p.slice()
  if(vehicle){
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(i||j)g.integrate(flat(i,j))
    g.readyAtSpawn()
  }
  g.p=p.slice();g.y=0;g.ready=true;g.clock=720;g.torch=false;g.rain=g.volume=0
  g.horde.cooldown=100;g.enemies=[]
  return g
}
function listener(g,p=[0,0],yaw=Math.PI){
  const z=Object.assign(infected('listener',p,g.seedInt),{dormant:true,yaw,sight:0,pace:2.5,pursuit:3})
  g.enemies=[z]
  return z
}
function arm(g){
  assert.ok(selectGun(g,'fw187'))
  g.aim={p:g.p.slice(),y:g.y+1.19,axis:[0,0,-1]}
}
function relay(g,b){
  const host=new CoopWorld(g,{host:true,send:p=>guest.receive(structuredClone(p))})
  const guest=new CoopWorld(b,{host:false,send:p=>host.receive(structuredClone(p))})
  function sync(){
    guest.update(.13,pose(g,false))
    host.update(.13,pose(b,false))
  }
  sync()
  return sync
}
function seat(g,vehicle){
  g.rules.population=0
  if(vehicle==='heli'){
    const v=g.planes.get('lift')
    Object.assign(v,{y:17,airborne:true,agl:17,throttle:.8})
    boardAircraft(g,v)
  }else{
    const car=Object.values(g.vehicles)[0]
    g.drive(car,false,true);car.v=30;g.speed=30;g.velocity=[0,-30]
    return car
  }
}

test('one real shot takes time to reach a distant listener and leaves a detached point',()=>{
  for(const hz of rates){
    const g=street([0,-48]),z=listener(g)
    arm(g)
    g.update(1/hz,{...input,hit:true})
    const report=g.horde.noise
    assert.equal(g.shotFX.time,report.at)
    assert.ok(!z.memory)
    g.p[0]=3
    for(let i=0;i<hz*.45&&!z.memory;i++)g.update(1/hz,input)
    assert.deepEqual(z.memory,[0,-48])
    assert.ok((g.time-report.at)*343>=48)
    assert.ok(g.time-report.at<.32)
    assert.deepEqual(hearingEvidence(z).p,report.p)
    assert.ok(!z.see&&!z.seenVelocity)
  }
})

test('a carbine burst turns nearby listeners to the muzzle and distant listeners to the struck wall or pane',()=>{
  for(const pane of [false,true])for(const gun of ['fw060','fw048'])for(const near of [true,false])for(const hz of rates){
    const depth=near?6.1:42,block=wall(-depth)
    if(pane)block.glazing={a:block.a,u:[1,0],out:[0,1],y:0,room:'shop',wall:1,rise:3.1,levels:[[{x:55,w:3,b:.4,h:2.54}]]}
    const g=street([0,0],[block]),z=listener(g,near?[2.75,-.2]:[1.25,-40.5],Math.PI/2)
    g.rules.population=0
    assert.ok(selectGun(g,gun))
    g.aim={p:g.p.slice(),y:1.37,axis:[0,0,-1]}
    let shots=0,heard=0,memory
    for(let i=0;i<Math.round(.74*hz);i++){
      const before=z.p.slice()
      g.update(1/hz,{...input,hit:true})
      if(g.shotFX?.time===g.time)shots++
      assert.ok(g.horde.sounds.events.length<=8)
      if(memory===z.memory)continue
      memory=z.memory
      const e=hearingEvidence(z)
      if(!e)continue
      assert.ok((g.time-e.at)*343+.00001>=dist(before,e.p))
      if(!heard++){
        if(near)assert.deepEqual(e.p,[0,0])
        else assert.ok(Math.abs(e.p[1]+depth)<.15)
        assert.ok(Math.abs(turn(z.notice.bearing,heading(sub(e.p,before))))<.00001)
      }
    }
    assert.ok(shots>=4&&heard>0)
    assert.equal(!!g.glassVersion,pane)
  }
})

test('the same speaker in view supersedes a report in flight, a different witness does not',()=>{
  for(const role of ['solo','dedicated','private','partner']){
    const together=role==='solo'||role==='partner'
    const gate=()=>wall(-6,{door:'gate'})
    const g=street([0,32],[gate()]),z=listener(g,[0,0],0)
    const b=together?g:street([0,-27],[gate()])
    b.p=[0,-27]
    if(role==='dedicated'){g.seatId='host';b.seatId='guest';g.p=[0,25]}
    const sync=role==='private'&&relay(g,b)
    const sense=t=>{
      g.time=b.time=t
      if(role==='dedicated')partition([g,b])
      if(sync)sync()
      g.horde.sense(z,dist(z.p,g.p),g)
    }
    arm(b);b.horde.shoot();sense(.001)
    assert.ok(!z.memory)
    b.p=[1,-14]
    if(role==='partner')g.partner={p:[0,-4],y:0,joined:true,health:70,follow:false}
    else g.space.open.add('gate')
    sense(.02)
    assert.equal(z.see?'solo':sightSubject(g,z),{private:'visitor',dedicated:'peer'}[role]||role)
    g.partner=null;g.space.open.delete('gate')
    b.p=[-2,-20];sense(.05);sense(.15)
    assert.ok(!z.see)
    assert.deepEqual(z.memory,role==='partner'?[0,-27]:[1,-14])
    b.signal();sense(.17)
    assert.notDeepEqual(z.memory,b.p)
    sense(.26)
    assert.deepEqual(z.memory,b.p)
    assert.equal(hearingEvidence(z).kind,'report')
  }
})

test('a rapid carrier and a hovering Kestrel leave reachable bearings from actual muzzle positions',()=>{
  for(const vehicle of ['carrier','heli'])for(const hz of rates){
    const airborne=vehicle==='heli'
    const g=street([3.31,airborne?0:22],[],vehicle),z=listener(g,[34,0],Math.PI/2)
    seat(g,vehicle)
    let turns=0,heard=0,seen,last=-1
    for(let i=0;i<Math.round(hz*(airborne?1.1:2.4));i++){
      const before=z.p.slice(),notice=z.notice
      g.update(1/hz,{...input,w:!airborne&&g.speed<30,mountFire:true,mountSight:false})
      assert.ok(!g.waitingTerrain&&g.horde.sounds.events.length<=8)
      if(z.notice&&z.notice!==notice)turns++
      const e=hearingEvidence(z)
      if(!e||seen===z.memory)continue
      seen=z.memory
      assert.ok(e.at>=last)
      last=e.at
      assert.ok((g.time-e.at)*343+.00001>=dist(before,e.p))
      assert.equal(z.memoryY,0)
      if(e.kind==='report'){
        const trace=g.mountTraces.find(t=>t.time===e.at)
        assert.deepEqual(trace.a,[e.p[0],e.y,e.p[1]])
        assert.ok(e.y>(airborne?12:2))
        heard++
      }
    }
    assert.ok(heard>=3)
    assert.equal(turns,1)
  }
})

test('a turret is heard from its real height without adding an extra metre above the barrel',()=>{
  for(const h of [2,2.8]){
    const g=street([0,0],[wall(3,{h})]),z=listener(g,[0,58])
    mountedImpact(g,{id:'turret',y:0},{p:[0,-1],y:2.45,dir:[0,-1],pitch:0,kind:'rotary',range:45})
    g.time=.24
    g.horde.sense(z,58,g)
    assert.equal(!!hearingEvidence(z),h<2.45)
  }
})

test('private and dedicated listeners use the same stance to hear a gun over a low sill',()=>{
  for(const role of ['solo','dedicated','private'])for(const h of [1.1,1.34])for(const crouch of [false,true])for(const focus of [false,true]){
    const lane=p=>street(p,[wall(-50,{h})])
    const g=lane([0,-36]),b=role==='solo'?g:lane([0,-54]),z=listener(g)
    b.p=[0,-54];arm(b);b.crouch=crouch;b.focus=focus
    if(role==='dedicated'){g.seatId='host';b.seatId='guest'}
    // The private intent reaches the host before the firing pose.
    const sync=role==='private'&&relay(g,b)
    b.horde.shoot()
    if(sync)sync()
    b.time=g.time=.23
    if(role==='dedicated')partition([g,b])
    g.horde.sense(z,dist(z.p,g.p),g)
    const expected=!crouch&&(h===1.1||focus)
    assert.equal(!!z.memory,expected)
    if(expected)assert.equal(hearingEvidence(z).y,focus?1.43:1.37)
  }
})

test('a private host only raises a report for a matching weapon, floor, and accepted pose',()=>{
  for(const [id,radius,y,focus,phase,expected] of [
    ['fw187',76,0,true,'shot',1.43],['fw187',72,0,true,'shot'],['fw187',76,1,true,'shot'],
    ['fw187',76,0,'true','shot'],['fw187',76,0,true,'load'],['fw074',74,0,true,'idle'],
    ['fw060',21,0,true,'idle'],['fw060',21,0,false,'shot',1.37],['other',76,0,true,'shot']
  ]){
    const g=street([0,-36])
    const peer={p:[0,-54],crouch:false,y:0,kit:[id,0,focus,phase,0]}
    hearVisitor({g,peer,visitor:peer,elapsed:.3},{noise:[0,-54,y,radius,false,false]})
    assert.equal(g.horde.sounds.events[0].height,expected)
  }
})

test('only a sustained alarm retries the muffled sound after a second partition opens',()=>{
  for(const kind of ['gun','lure','blast','horn'])for(const extra of ['one','two','join']){
    const panels=extra==='one'?[wall(-3)]:extra==='two'?[wall(-3),wall(-7,{door:'gate'})]:
      [wall(-3,{a:[0,-3]}),wall(-3,{b:[0,-3]})]
    const distance={gun:42,lure:26,blast:54,horn:62}[kind]
    const g=street([0,(kind==='lure'?15.49:0)-distance],panels),z=listener(g)
    if(kind==='gun'){arm(g);g.horde.shoot()}
    if(kind==='lure')assert.ok(g.use('lure'))
    if(kind==='blast')g.effects.detonate(g,{p:g.p.slice(),y:1,source:'fw180',fast:true,mounted:true})
    if(kind==='horn'){
      g.driving='ride';g.vehicles.ride={id:'ride',model:0,p:g.p.slice(),y:0,hp:0,fuel:0,v:0,u:[0,-1]}
      g.signal();g.driving=null
    }
    assert.deepEqual(g.horde.noise.p,[0,-distance])
    g.time=.02;g.horde.sense(z,dist(z.p,g.p),g)
    assert.ok(!z.memory)
    g.time=.27;g.horde.sense(z,dist(z.p,g.p),g)
    assert.equal(!!z.memory,extra!=='two',kind+' / '+extra)
    g.space.open.add('gate');g.navVersion++
    g.time=.35;g.horde.sense(z,dist(z.p,g.p),g)
    assert.equal(!!z.memory,kind==='lure'||extra!=='two')
  }
})

test('a carrier throw clears the occupied hull only and the private host checks the same path',()=>{
  for(const mode of ['clear','wall','other','alias','occupied']){
    function make(){
      const g=street([3.31,22],mode==='wall'?[wall(14)]:[],'carrier')
      const car=Object.values(g.vehicles)[0]
      if(mode==='other')g.vehicles.extra={...car,id:'extra',p:[0,14]}
      g.reindex()
      return {g,car}
    }
    const {g,car}=make(),{g:h,car:hostCar}=make()
    seat(g,'carrier')
    car.v=g.speed=16;g.velocity=[0,-16]
    const z=listener(g,[9,17],Math.PI/2)
    g.update(1/60,input)
    const p=g.p.slice(),count=g.bag.lure
    assert.ok(g.use('lure'))
    assert.equal(count-(g.bag.lure||0),1)
    const gap=dist(p,g.lure.p)
    if(mode==='wall')assert.ok(gap>7&&gap<7.4)
    else if(mode==='other')assert.ok(gap>4.5&&gap<5.2)
    else assert.ok(Math.abs(gap-15.49)<.00001)
    const w={g,peer:{},following:true,nearby:true,outbox:[]}
    const packet=privateSignals(w)
    packet.commit()
    assert.equal(privateSignals(w),undefined)
    if(mode==='alias'){hostCar.p=[0,14];h.reindex()}
    if(mode==='occupied')h.driving=hostCar.id
    const host={g:h,peer:{p,y:0,car:{id:car.id}},elapsed:.3}
    hearVisitor(host,packet.data)
    const e=h.horde.sounds.visitorLure
    if(mode==='alias'||mode==='occupied')assert.equal(e,undefined)
    else{
      assert.ok(dist(e.p,g.lure.p)<.01)
      assert.ok(!e.vehicle&&!h.lure&&!h.snapshot().lures)
    }
    for(let i=0;i<24;i++)g.update(1/60,input)
    assert.equal(hearingEvidence(z).kind,'lure')
    assert.deepEqual(z.memory,g.lure.p)
  }
})

test('one shot arrives once, without waiting on guards or waking a newly streamed listener much later',()=>{
  const g=street([0,-36]),z=listener(g)
  arm(g);g.horde.shoot()
  const group={id:'yard',p:[0,0],y:0,members:[{p:[0,0],y:0,hp:90}]}
  assert.deepEqual(listenOut(g,group),{p:[0,-36],y:0,kind:'noise'})
  assert.equal(listenOut(g,group),undefined)
  g.horde.sense(z,36,g)
  assert.ok(!z.memory)
  g.time=.17;g.horde.sense(z,36,g)
  const observed=z.memory
  assert.deepEqual(observed,[0,-36])
  g.time=.25;g.horde.sense(z,36,g)
  assert.equal(z.memory,observed)
  g.time=.94
  const arrival=listener(g)
  assert.ok(g.horde.noise.until>g.time)
  g.horde.sense(arrival,36,g)
  assert.ok(!arrival.alert&&!arrival.memory)
})

test('a blast still inflicts damage on contact while the report travels to a farther witness',()=>{
  const g=street([0,-45]),z=listener(g),hp=z.hp
  const other=infected('other',[0,29],g.seedInt)
  g.enemies.push(other)
  g.effects.detonate(g,{p:[0,-1],y:.63,source:'fw180',fast:true,mounted:true})
  assert.ok(z.hp<hp)
  g.horde.sense(other,74,g)
  assert.ok(!other.memory)
  g.time=.13;g.horde.sense(other,74,g)
  assert.deepEqual(other.memory,[0,-1])
})

test('the listener waits for an emitting seat’s clock and the travel time',()=>{
  const g=street([0,27]),b=street([0,-41]),z=listener(g,[0,0],0)
  g.seatId='host';b.seatId='guest'
  b.time=.18;arm(b);b.horde.shoot()
  for(const t of [.03,.17,.26,.32]){
    g.time=t;partition([g,b])
    g.horde.sense(z,27,g)
    if(t<.32)assert.ok(!z.memory)
    else assert.deepEqual(z.memory,b.p)
  }
})

test('a call made before dusk keeps its original reach while a ringing lure remains audible at night',()=>{
  for(const kind of ['day','night','lure']){
    const g=street([0,kind==='lure'?-54:-92]),z=listener(g)
    g.clock=kind==='night'?1200:720
    assert.equal(nightWatch(g).night,kind==='night')
    if(kind==='lure')assert.ok(g.use('lure'))
    else g.signal()
    g.clock=1200;g.time=.36
    g.horde.sense(z,dist(g.p,z.p),g)
    if(kind==='day')assert.ok(!z.memory)
    else assert.deepEqual(z.memory,g.horde.noise.p)
  }
})

test('an active alarm survives report pressure and restores as a ringing source on the saved deck',()=>{
  const g=street([0,-18]),z=listener(g)
  assert.ok(g.use('lure'))
  const alarm=g.horde.noise
  arm(g)
  for(let i=0;i<42;i++){
    g.time+=.081;g.cooldown=0;g.loaded.fw187=8
    g.horde.shoot()
    g.horde.sense(z,18,g)
    assert.ok(g.horde.sounds.events.length<=8)
    if(i>0)assert.deepEqual(z.memory,alarm.p)
  }
  assert.equal(g.horde.sounds.events.length,8)
  assert.ok(g.horde.sounds.events.includes(alarm))
  const saved=g.snapshot(),room=street([0,-18]),other=listener(room)
  assert.deepEqual(saved.lures,[{p:alarm.p,y:alarm.y,until:alarm.until}])
  room.horde.resumeLures(saved)
  room.horde.sense(other,18,room)
  assert.deepEqual(other.memory,alarm.p)
  assert.equal(hearingEvidence(other).kind,'lure')
})
