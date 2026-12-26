import assert from 'node:assert/strict'
import test from 'node:test'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {bounds,rect} from '../src/geo.js'
import {CoopWorld} from '../src/coop-world.js'
import {PursuitTrace} from '../tools/pursuit-trace.mjs'
import {partition} from '../tools/population-grid.mjs'

const gate=()=>({a:[-15,-1.5],b:[15,-1.5],y:0,h:3,r:.08,door:'gate'})
function scene(tile=flat()){
  const g=world({mode:'survival'},tile)
  const z=Object.assign(infected('observer',[0,0],g.seedInt),{sight:0,yaw:0,dormant:true,pace:2.5,pursuit:3})
  g.p=[0,24];g.y=0;g.ready=true;g.clock=720;g.torch=false;g.rain=g.volume=0
  g.enemies=[z];g.horde.cooldown=10
  const trace=new PursuitTrace(z.id)
  function run(ticks=1){
    for(let i=0;i<ticks;i++){
      g.time+=1/60
      g.horde.update(1/60)
    }
    return trace.sample(g)
  }
  return {g,z,run}
}

test('a nearby observer never borrows a survivor, guest or companion pose between eye checks',()=>{
  for(const kind of ['sight','visitor','partner']){
    const paths=[]
    for(const side of [-1,1]){
      const {g,z,run}=scene(flat(0,0,[gate()]))
      g.space.open.add('gate')
      const p=[0,-3.2]
      const other={p,y:0,speed:0,joined:true,health:75}
      if(kind==='visitor')new CoopWorld(g,{host:true,send(){}}).update(.13,other)
      if(kind==='partner')g.partner=other
      if(kind==='sight')g.p=p
      const row=run()
      assert.equal(row.target.kind,kind)
      assert.deepEqual(row.target.p,[0,-3.2])
      g.space.open.delete('gate');g.navVersion++
      p[0]=side*1.25;p[1]=-2.8
      const between=run(4)
      assert.equal(between.target.kind,kind)
      assert.deepEqual(between.target.p,[0,-3.2])
      const hidden=run(12)
      assert.equal(hidden.target.kind,'memory')
      assert.deepEqual(hidden.target.p,[0,-3.2])
      assert.deepEqual(row.target.p,[0,-3.2])
      assert.ok(!z.see&&!z.decoy)
      paths.push([z.p,z.yaw,z.memory,z.alert])
    }
    assert.deepEqual(...paths)
  }
})

test('a visible companion can draw the pack past a nearer hidden survivor, a seated or downed one cannot',()=>{
  for(const mode of ['standing','down','riding','waiting','rear']){
    const {g,z,run}=scene(flat(0,0,[{a:[-1,-6],b:[-1,6],r:.1,y:0,h:3}]))
    g.p=[-2,0]
    const report=Object.assign(infected('report',[4,0],g.seedInt),{sight:2,yaw:Math.PI,dormant:true})
    g.enemies.push(report)
    const a=g.partner={p:[0,mode==='rear'?6:-6],y:0,health:mode==='down'?0:70,
      ride:mode==='riding'?'van':null,joined:mode!=='waiting'}
    const first=run()
    if(mode==='standing'){
      assert.equal(first.target.kind,'partner')
      assert.deepEqual(z.memory,a.p)
      assert.deepEqual(report.memory,z.home)
      assert.notDeepEqual(report.memory,a.p)
      assert.ok(report.alert>0&&!report.see)
      a.p[0]=8
      assert.deepEqual(report.memory,[0,0])
    }else{
      assert.equal(first.target.kind,'idle')
      assert.equal(report.alert,0)
    }
  }
})

test('a private guest uses the same rear blind spot, smoke and torch as the local survivor',()=>{
  const {g,z,run}=scene()
  const w=new CoopWorld(g,{host:true,send(){}})
  w.update(.13,{p:[0,8],y:0})
  assert.equal(run().target.kind,'idle')
  g.effects.obscured=()=>true
  w.update(.13,{p:[0,-10],y:0});z.sight=0
  assert.equal(run().target.kind,'idle')
  g.effects.obscured=()=>false
  w.update(.13,{p:[0,-20],y:0,crouch:true});z.sight=0
  assert.equal(run().target.kind,'idle')
  w.receive({kind:'intent',seq:1,commands:[],signals:{light:true}})
  z.sight=0
  assert.equal(run().target.kind,'visitor')
  assert.deepEqual(z.memory,[0,-20])
})

test('two visible people trading half a step keep the chase stable until one really closes',()=>{
  const {g,z,run}=scene()
  const w=new CoopWorld(g,{host:true,send(){}})
  g.p=[.62,-8]
  const look=(distance,kind)=>{
    w.update(.13,{p:[-.62,-distance],y:0})
    z.sight=0
    const {target}=run()
    assert.equal(target.kind,kind)
    assert.equal(w.pursued.has(z),kind==='visitor')
    assert.deepEqual(target.p,kind==='sight'?g.p:[-.62,-distance])
  }
  look(8.6,'sight')
  for(let i=0;i<10;i++)look(8+(i%2?.24:-.24),'sight')
  look(4,'visitor')
  g.p=[.62,-4]
  for(let i=0;i<10;i++)look(4+(i%2?.21:-.21),'visitor')
  g.p=[z.p[0]+.05,z.p[1]-1.13]
  look(3.5,'sight')
})

test('a moving guest supplies a heading only between plausible sightings of the same person',()=>{
  const {g,z,run}=scene()
  const w=new CoopWorld(g,{host:true,send(){}})
  function report(x){
    w.update(.13,{p:[x,-7],y:0})
    z.sight=0
    assert.equal(run().target.kind,'visitor')
  }
  report(0)
  assert.equal(z.seenVelocity,undefined)
  run(5)
  report(.36)
  assert.ok(Math.abs(z.seenVelocity[0]-3.6)<.01)
  run(5)
  report(3.2)
  assert.equal(z.seenVelocity,undefined)
  g.p=[2.2,-3.1];z.sight=0
  assert.equal(run().target.kind,'sight')
  assert.deepEqual(z.seenVelocity,[0,0])
})

test('the closest dedicated simulator can see another seat and keep only its last observed point',()=>{
  const factory=()=>flat(0,0,[{a:[-1,-5],b:[-1,5],y:0,r:.09,h:3},gate()])
  const {g:a,z}=scene(factory()),{g:b}=scene(factory())
  a.seatId='host';b.seatId='guest';a.p=[-2,0];b.p=[0,-8];b.enemies=[]
  for(const g of [a,b])g.space.open.add('gate')
  const trace=new PursuitTrace(z.id)
  function step(){
    partition([a,b])
    for(const g of [a,b]){g.time+=1/30;g.horde.update(1/30)}
    return trace.sample(a)
  }
  assert.equal(step().target.kind,'peer')
  assert.equal(z.targetSeat,'host')
  assert.deepEqual(z.memory,[0,-8])
  for(const g of [a,b]){g.space.open.delete('gate');g.navVersion++}
  b.p[0]=5
  for(let i=0;i<12;i++)step()
  assert.equal(step().target.kind,'memory')
  assert.deepEqual(z.memory,[0,-8])
})

test('a private guest in a station can wake a shared guard, with neither a replay nor a street leak',()=>{
  function platform(){
    const tile=flat(),p=rect([0,0],[1,0],86,62)
    tile.underground=[{p,box:bounds(p),id:'deck',structure:{start:-16},clearance:4}]
    return tile
  }
  const {g:a,z,run}=scene(platform()),{g:b}=scene(platform())
  Object.assign(z,{metro:'deck',floorY:-16})
  a.y=b.y=-16;b.p=[0,8]
  let packet
  const host=new CoopWorld(a,{host:true,send:p=>guest.receive(structuredClone(p))})
  const guest=new CoopWorld(b,{host:false,send:p=>{packet=structuredClone(p);host.receive(packet)}})
  const sync=()=>{
    guest.update(.13,{p:a.p,y:a.y})
    host.update(.13,{p:b.p,y:b.y})
  }
  sync()
  assert.ok(guest.following&&guest.followedMetro&&!b.raids.remote)
  b.signal()
  sync()
  assert.equal(a.horde.sounds.events.length,1)
  assert.ok(a.horde.sounds.events[0].metro)
  const first=run(4)
  assert.deepEqual(first.target.p,[0,8])
  assert.equal(first.target.y,-16)
  assert.equal(first.heard.kind,'report')
  assert.equal(first.heard.radius,74)
  host.receive(packet)
  assert.equal(a.horde.sounds.events.length,1)
  b.y=0;sync()
  assert.ok(!guest.following)
  host.receive({kind:'intent',seq:host.seen+1,commands:[],signals:{noise:[0,8,0,74,false,false]}})
  assert.equal(a.horde.sounds.events.length,1)
  assert.ok(!z.see)
})

test('a defender is a sighting, and closing the gate freezes the last observation on both escape paths',()=>{
  const paths=[]
  for(const sign of [-1,1]){
    const {g,z,run}=scene(flat(0,0,[gate()]))
    g.p=[0,46]
    const guard={id:'guard',p:[0,-6],y:0,hp:80}
    g.raids.actors.set(guard.id,guard)
    g.space.open.add('gate')
    run(38)
    z.sight=0
    assert.equal(run().target.kind,'guard')
    assert.ok(!z.decoy)
    g.space.open.delete('gate');g.navVersion++
    guard.p[0]=3*sign
    const path=[]
    for(let i=0;i<25;i++){
      const row=run()
      assert.deepEqual(row.target.p,[0,-6])
      if(i>10)assert.equal(row.target.kind,'memory')
      path.push(z.p)
    }
    paths.push(path)
  }
  assert.deepEqual(...paths)
})

test('clear and muffled calls give only the caller’s position and cannot recruit a second room',()=>{
  const door=(x,id)=>({a:[x,-12],b:[x,12],h:3,y:0,r:.09,door:id})
  for(const open of [false,true]){
    const {g,z,run}=scene(flat(0,0,[door(2,'first'),door(4,'second')]))
    g.p=[0,-9]
    const [a,b]=[3.4,5.7].map(x=>Object.assign(infected('next/'+x,[x,0],g.seedInt),
      {dormant:true,sight:2,yaw:Math.PI}))
    g.enemies.push(a,b)
    if(open)g.space.open.add('first')
    const row=run()
    assert.equal(row.target.kind,'sight')
    assert.ok(a.alert>0&&a.notice&&!a.see)
    assert.deepEqual(a.memory,z.home)
    assert.notDeepEqual(a.memory,g.p)
    assert.ok(!b.alert&&!b.memory)
    g.p[0]=-4
    z.p[0]=.5
    run(12)
    assert.deepEqual(a.memory,[0,0])
    assert.ok(!b.alert&&!b.memory)
  }
})

test('the trace keeps a detached source while searching and clears it on a fresh sighting',()=>{
  const {g,z,run}=scene()
  g.p=[0,46]
  const source=g.horde.hear([1,0],15,.4)
  const first=run()
  assert.equal(first.heard.kind,'report')
  assert.deepEqual(first.heard.p,[1,0])
  source.p[0]=12
  const search=run(120)
  assert.equal(search.target.kind,'search')
  assert.deepEqual(search.heard.p,[1,0])
  assert.notDeepEqual(search.target.p,search.heard.p)
  z.memory[0]=6
  assert.deepEqual(first.heard.p,[1,0])
  assert.deepEqual(search.heard.p,[1,0])
  g.p=[0,-3];z.yaw=z.sight=0
  const seen=run()
  assert.equal(seen.target.kind,'sight')
  assert.ok(!seen.heard)
})
