import assert from 'node:assert/strict'
import test from 'node:test'
import {world,input,flat} from './fixture.mjs'
import {infected,sightSubject} from '../src/horde.js'
import {hearingEvidence,listen} from '../src/infected-hearing.js'
import {dist} from '../src/geo.js'
import {aircraftKey,boardAircraft} from '../src/aircraft.js'
import {paneKey} from '../src/windows.js'
import {CoopWorld} from '../src/coop-world.js'
import {pose} from '../src/peer-motion.js'
import {partition} from '../tools/population-grid.mjs'

const rates=[20,30,60,120]
const wall=(x,length=62)=>({a:[x,-length],b:[x,length],y:0,h:4,r:.08})

function street(p,walls=[],plane=false){
  const tile=flat(0,0,walls)
  if(plane)tile.planes=[{type:'kestrel',paint:0,id:'lift',p:p.slice(),u:[0,-1],yaw:0}]
  const g=world({mode:'survival',nonce:548,testKit:false},tile)
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(i||j)g.integrate(flat(i,j))
  g.p=p.slice();g.y=0;g.ready=true;g.clock=720;g.torch=false;g.rain=g.volume=0
  g.rules.population=0;g.horde.cooldown=100;g.enemies=[]
  return g
}

function listener(g,x,yaw=-Math.PI/2){
  const z=Object.assign(infected('probe',[x,0],g.seedInt),{dormant:true,yaw,sight:0,pace:2.5,pursuit:3})
  g.enemies=[z]
  return z
}

function vehicle(g,id,v){
  g.driving=id
  const car=g.vehicles[id]={id,p:g.p.slice(),y:0,u:[0,-1],yaw:0,v,modified:true,hp:100,fuel:80,type:'car',model:1,scheme:5}
  g.cache['boot/'+id]={};g.speed=v;g.velocity=[0,-v];g.reindex()
  return car
}

test('a real drive-by leaves delayed, detached bearings and one turn even after the car has passed',()=>{
  for(const hz of rates){
    const last=[]
    for(const walls of [[],[wall(6)],[wall(4),wall(8)]]){
      const g=street([0,46],walls),z=listener(g,12)
      vehicle(g,'driver',40)
      let previous,first,latest,visible=0,turns=0,samples=0
      for(let i=0;i<4.5*hz;i++){
        const before=z.p,n=z.notice
        g.update(1/hz,{...input,w:g.speed<40.2})
        assert.ok(!g.waitingTerrain)
        if(z.see)visible++
        if(z.notice&&z.notice!==n)turns++
        const e=hearingEvidence(z)
        if(!e||previous===z.memory)continue
        assert.equal(e.kind,'engine')
        assert.ok((g.time-e.at)*343>=dist(before,e.p)-.001)
        assert.notEqual(z.memory,g.p)
        if(latest)assert.ok(e.at>latest.at)
        first??=e
        previous=z.memory;latest=e;samples++
      }
      assert.equal(turns,1)
      assert.equal(visible>0,!walls.length)
      assert.ok(first.p[1]>12&&latest.p[1]<-24&&samples>=7)
      assert.ok(!z.seenVelocity&&!z.see&&z.alert>0)
      last.push(-latest.p[1])
    }
    assert.ok(last[0]>last[1]+26&&last[1]>last[2]+9,`${hz} Hz, distances ${last}`)
  }
})

test('after the driver exits, a listener checks its own wall and settles instead of running down the block',()=>{
  for(const hz of rates){
    const g=street([0,0],[wall(3.5)]),z=listener(g,7),car=vehicle(g,'idle',0)
    let searching=0
    for(let i=0;i<11*hz;i++){
      if(i===2*hz)g.drive(car)
      g.update(1/hz,input)
      if(z.search)searching++
      assert.ok(!z.see&&z.p[0]>3.8&&Math.abs(z.p[1])<5.5)
      if(i===hz)assert.equal(hearingEvidence(z)?.kind,'engine')
      if(i===4*hz)assert.equal(hearingEvidence(z)?.kind,'report')
    }
    assert.ok(!g.driving&&!g.board&&searching>4*hz)
    assert.ok(!z.alert&&!z.search&&!z.notice&&!z.memory&&!hearingEvidence(z))
  }
})

test('a way around the corner keeps the investigation moving until the driver actually comes into view',()=>{
  for(const hz of rates){
    const g=street([0,0],[wall(3.5,4)]),z=listener(g,7),car=vehicle(g,'idle',0)
    let corner=false
    for(let i=0;i<7*hz&&!z.see;i++){
      if(i===2*hz)g.drive(car)
      g.update(1/hz,input)
      assert.ok(!z.search)
      if(Math.abs(z.p[1])>4)corner=true
    }
    assert.ok(!g.driving&&corner&&z.see&&!hearingEvidence(z))
  }
})

test('a pilot overhead creates a ground investigation with the original acoustic height, never ground contact',()=>{
  for(const hz of rates)for(const height of [0,3,38,250]){
    const g=street([0,0],[],true),z=listener(g,10),v=g.planes.get('lift')
    Object.assign(v,{airborne:height>0,y:height,agl:height,throttle:.75})
    boardAircraft(g,v)
    g.horde.noise=null
    let seen=false
    for(let i=0;i<hz*6;i++){
      g.update(1/hz,input)
      assert.ok(!g.waitingTerrain)
      seen||=z.see
      if(height>3)assert.ok(!g.horde.pressure&&g.horde.nearest>=height)
    }
    assert.equal(seen,height<=3)
    if(height===38){
      const e=hearingEvidence(z)
      assert.equal(e.kind,'engine')
      assert.equal(e.y,height)
      assert.equal(z.memoryY,0)
      assert.ok(z.speed<.1&&dist(z.p,z.memory)<.6&&!z.search&&!z.seenVelocity)
    }
    if(height===250)assert.ok(!z.alert&&!z.memory&&!z.speed)
  }
})

test('a departing rotor leaves time for a local search, silence at altitude and a fresh approach on descent',()=>{
  for(const hz of rates){
    const g=street([0,0],[],true),z=listener(g,10),v=g.planes.get('lift')
    boardAircraft(g,v)
    let last,search=0,quiet=0,descent
    for(let i=0;i<49*hz;i++){
      if(i===26*hz){
        assert.ok(v.airborne&&v.agl>120&&!z.memory&&!z.alert)
        aircraftKey(g,'KeyT')
      }
      g.update(1/hz,{...input,rise:i<14*hz,w:i>4*hz&&i<6*hz})
      assert.ok(!g.waitingTerrain)
      if(g.y>12)assert.ok(!z.see)
      const e=hearingEvidence(z)
      if(i<26*hz){
        if(e?.kind==='engine')last=e
        if(z.search){
          search++
          assert.deepEqual(z.memory,last.p)
          assert.ok(dist(z.p,z.memory)<5)
        }
        if(!z.alert)quiet++
      }else if(e?.kind==='engine')descent??=e
    }
    assert.ok(last.y>60&&last.y<78&&last.p[1]<-24)
    assert.ok(search>hz&&quiet>8*hz)
    assert.ok(descent.y>53&&descent.y<69&&descent.at>26)
    assert.ok(!v.airborne&&z.see&&!hearingEvidence(z))
  }
})

test('a pulse overtaken by a sighting cannot pull the search back when the gate closes',()=>{
  const g=street([0,-31.4],[{a:[-25,-3],b:[25,-3],r:.08,y:0,h:4,door:'gate'}]),z=listener(g,0,0)
  g.driving='motor';g.space.open.add('gate')
  g.horde.sounds.contact(g,g.p,0,109,.16,g.driving)
  const visible=[0,-29.2]
  g.p=visible.slice();g.time=.05;g.horde.sense(z,29.2,g)
  assert.ok(z.see)
  g.space.open.delete('gate');g.navVersion++
  g.time=.13;g.p=[1,-26]
  g.horde.sense(z,26,g)
  assert.ok(!z.see&&!hearingEvidence(z))
  assert.deepEqual(z.memory,visible)
  g.time=.22;g.p=[4,-23]
  g.horde.sounds.contact(g,g.p,0,109,.16,g.driving)
  g.time=.33;g.horde.sense(z,23,g)
  assert.equal(hearingEvidence(z).kind,'engine')
  assert.deepEqual(z.memory,[4,-23])
})

test('a distant night listener can receive an in-flight engine sample older than the usual footfall history',()=>{
  const g=street([0,45]),z=listener(g,0,0)
  let caught=0
  for(let i=0;i<16;i++){
    g.time=i*.14
    g.horde.sounds.contact(g,[0,268-5.6*i],0,128,.14,'other')
    g.horde.sense(z,45,g,0,2.5)
    if(i<6){assert.ok(!z.alert);continue}
    const e=hearingEvidence(z)
    assert.equal(e.kind,'engine')
    assert.ok((g.time-e.at)*343>=e.p[1])
    if(i===6)assert.deepEqual(e.p,[0,268])
    assert.ok(e.p[1]>g.horde.sounds.step.p[1]+19)
    caught++
  }
  assert.equal(caught,10)
  assert.equal(g.horde.sounds.events.length,0)
})

test('streaming in late cannot replay a stopped motor while the sound is still reaching distant ears',()=>{
  const g=street([0,55])
  g.horde.sounds.contact(g,[0,0],0,128,.14,'motor')
  g.time=.84
  for(const d of [5,260,311]){
    const z=listener(g,d)
    g.horde.sense(z,Math.hypot(d,55),g,0,2.5)
    assert.equal(!!hearingEvidence(z),d===260)
  }
})

test('two intact panes muffle a motor more than one, and the cleared line carries again',()=>{
  const cut={x:20,w:1.6,b:.65,h:1.7}
  const glass=z=>{
    const a=[-20,z],glazing={a,u:[1,0],out:[0,1],y:0,room:'flat',wall:z,rise:3.1,levels:[[cut]]}
    return {a,b:[20,z],r:.08,y:0,h:3,glazing}
  }
  const walls=[glass(-4),glass(-9)],g=street([0,45],walls),z=listener(g,0,0)
  const e={p:[0,-38],at:0,until:1,y:0,radius:50,motion:true,vehicle:'van'}
  assert.equal(listen(g,z,0,[e]),undefined)
  g.brokenPanes[paneKey(walls[0].glazing,cut,0)]=true
  assert.equal(listen(g,z,0,[e]),e)
  e.p[1]=-46
  assert.equal(listen(g,z,0,[e]),undefined)
  g.brokenPanes[paneKey(walls[1].glazing,cut,0)]=true
  assert.equal(listen(g,z,0,[e]),e)
})

for(const dedicated of [true,false])test((dedicated?'dedicated':'private')+
  ' listeners switch from a nearby idle to a louder passing motor without oscillating between seats',()=>{
  for(const hz of rates){
    const make=p=>street(p,[wall(-2),wall(6)])
    const a=make([-8,0]),b=make([12,80]),z=listener(a,0,Math.PI/2)
    vehicle(a,'stationary',0);vehicle(b,'passing',40)
    let host,guest
    if(dedicated){a.seatId='host';b.seatId='guest'}
    else{
      host=new CoopWorld(a,{host:true,send:p=>guest.receive(structuredClone(p))})
      guest=new CoopWorld(b,{host:false,send:p=>host.receive(structuredClone(p))})
    }
    const choices=[]
    let previous,turns=0
    for(let i=0;i<4.8*hz;i++){
      if(dedicated)partition([a,b])
      else{host.update(1/hz,pose(b,false));guest.update(1/hz,pose(a,false))}
      const before=z.p,n=z.notice
      a.update(1/hz,input)
      b.update(1/hz,{...input,w:b.speed<40.2})
      assert.ok(!z.see&&!sightSubject(a,z))
      if(z.notice&&z.notice!==n)turns++
      const e=hearingEvidence(z)
      if(!e||previous===z.memory)continue
      assert.equal(e.kind,'engine')
      assert.ok((a.time-e.at)*343>=dist(before,e.p)-.001)
      const source=e.p[0]<0?'stationary':'passing'
      if(source!==choices.at(-1))choices.push(source)
      previous=z.memory
    }
    assert.deepEqual(choices,['stationary','passing'])
    assert.ok(turns<=2)
  }
})

test('a dedicated driver crossing a clearer street is seen between the approaching and departing sounds',()=>{
  for(const hz of [30,60,120]){
    const a=street([-4,0],[wall(-2)]),b=street([12,80],[wall(-2)]),z=listener(a,0,Math.PI/2)
    a.seatId='host';b.seatId='guest'
    vehicle(b,'passing',40)
    const sequence=[]
    for(let i=0;i<4*hz;i++){
      partition([a,b])
      a.update(1/hz,input)
      b.update(1/hz,{...input,w:b.speed<40.2})
      const eye=sightSubject(a,z)==='peer'||z.targetSeat==='guest'&&z.see
      const evidence=hearingEvidence(z)
      if(eye)assert.ok(!evidence)
      const kind=eye?'visible':evidence?.kind
      if(kind&&sequence.at(-1)!==kind)sequence.push(kind)
    }
    assert.deepEqual(sequence,['engine','visible','engine'])
    assert.ok(z.memory[1]<-45&&!z.seenVelocity)
  }
})

test('an elevated peer cannot override a lure by raw map distance',()=>{
  for(const height of [0,2.4]){
    const a=street([-2,0],[wall(-1)]),b=street([0,-3],[],true),z=listener(a,0,0)
    a.seatId='host';b.seatId='guest'
    const v=b.planes.get('lift')
    Object.assign(v,{airborne:height>0,y:height,agl:height,throttle:.75})
    boardAircraft(b,v)
    b.horde.noise=null
    a.horde.hear([7,0],47,5,true)
    partition([a,b])
    for(const g of [a,b]){g.time+=1/60;g.horde.update(1/60)}
    assert.equal(z.targetSeat,'host')
    assert.equal(z.decoy,height>0)
    assert.deepEqual(z.memory,height>0?[7,0]:[0,-3])
  }
})
