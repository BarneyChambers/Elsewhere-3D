import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world,flat} from './fixture.mjs'
import {toggleFlight,changeFlightSpeed,speedFor,eye,recall,beginFlightView} from '../src/flight.js'
import {dist,tile} from '../src/geo.js'

function start(sector=flat()){
  const g=world({mode:'explore'},sector)
  g.readyAtSpawn()
  toggleFlight(g)
  return g
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,a+' vs '+b)

test('noclip passes walls and floor without survival ticks, damage or interaction',()=>{
  const wall={a:[-6,-2],b:[6,-2],y:0,h:3,r:.11}
  const g=start(flat(0,0,[wall]))
  const before=[g.clock,g.food,g.water,g.stamina,g.health,g.tick]
  advance(g,.2,{w:true,hit:true})
  close(g.p[1],-7.6)
  advance(g,1,{sink:true})
  close(g.flight.y,eye-38)
  assert.equal(g.attack,0)
  assert.deepEqual([g.clock,g.food,g.water,g.stamina,g.health,g.tick],before)
  toggleFlight(g)
  assert.equal(g.flight,null)
  close(g.y,0)
  assert.ok(!g.air&&!g.fall)
})

test('boost stays normalized diagonally and at different frame rates',()=>{
  for(const hz of [20,30,60,144]){
    const g=start()
    for(let i=0;i<12;i++)changeFlightSpeed(g,-1)
    assert.equal(speedFor(g.flight,{run:true}),768)
    g.camYaw=.5;g.pitch=-.41
    advance(g,1,{run:true,rise:true,w:true,d:true},hz)
    close(Math.hypot(dist(g.p,[0,0]),g.y),768)
    assert.ok(g.y>0&&g.p[0]>0)
    const h=g.y
    advance(g,1,{run:true,slow:true,rise:true},hz)
    close(g.y-h,5)
    for(let i=0;i<18;i++)changeFlightSpeed(g,1)
    assert.equal(speedFor(g.flight,{}),38/8)
  }
})

test('level mode preserves altitude while looking down and Home restores takeoff',()=>{
  const g=start()
  g.pitch=1.5;g.flight.level=true
  advance(g,1,{run:true,w:true})
  close(g.y,0);close(g.p[1],-192)
  advance(g,1,{rise:true})
  close(g.y,38)
  recall(g)
  assert.deepEqual(g.p,[0,0]);close(g.pitch,0);close(g.flight.y,eye)
  assert.ok(g.flight.level)
})

test('Home restores the angled postcard view after movement and a save, even while flying level',()=>{
  for(const [yaw,pitch,alt] of [[-148,-48,393],[30,-15,286]]){
    const g=world({mode:'explore'})
    g.readyAtSpawn()
    const origin=[3,-4]
    assert.ok(beginFlightView(g,origin,{yaw,pitch,alt,level:true}))
    advance(g,.5,{w:true,rise:true})
    g.pitch=-.14;g.camYaw=1.7
    const restored=world({saved:structuredClone(g.snapshot())})
    restored.readyAtSpawn(true)
    for(const game of [g,restored]){
      assert.notDeepEqual(game.p,origin)
      recall(game)
      assert.deepEqual(game.p,origin)
      close(game.flight.y,alt)
      close(game.camYaw,yaw*Math.PI/180)
      close(game.pitch,-pitch*Math.PI/180)
      assert.ok(game.flight.level)
    }
  }
})

test('landing waits for the sector, supports cancellation and avoids solids',()=>{
  const g=start()
  advance(g,2,{run:true,d:true})
  const p=g.p.slice()
  const d=flat(tile(p[0]),tile(p[1]),[{a:p,b:p,y:9,h:6,r:.9}])
  d.heights.fill(9)
  toggleFlight(g)
  assert.ok(g.flight.pending)
  advance(g,.2,{w:true})
  assert.deepEqual(g.p,p)
  toggleFlight(g)
  assert.ok(!g.flight.pending)
  toggleFlight(g)
  g.integrate(d)
  advance(g,1/60)
  assert.equal(g.flight,null)
  close(g.y,9)
  assert.ok(dist(g.p,p)>1.27&&!g.space.solid(g.p,g.y))
  assert.ok(g.health>99)
})

test('slow ground cannot leave the pilot locked in a landing or drop them on a late reply',()=>{
  for(const fps of [24,60,144]){
    const g=start()
    advance(g,2,{run:true,d:true},fps)
    const p=g.p.slice(),life=[g.tick,g.clock,g.health,g.food]
    toggleFlight(g)
    assert.match(g.objective().title,/Loading/i)
    assert.match(g.objective().hint,/cancel.*return/i)
    advance(g,5.5,{w:true},fps)
    assert.ok(g.flight.pending)
    assert.deepEqual(g.p,p)
    advance(g,.5,{},fps)
    assert.equal(g.flight.pending,false)
    assert.match(g.objective().hint,/retry.*return/i)
    assert.deepEqual([g.tick,g.clock,g.health,g.food],life,'life simulation remains paused in flight')
    const d=flat(...p.map(tile))
    d.heights.fill(19)
    g.integrate(d)
    advance(g,.25,{d:true},fps)
    assert.ok(g.flight&&dist(g.p,p)>5)
    assert.doesNotMatch(g.objective().hint,/retry/i)
    toggleFlight(g)
    assert.equal(g.flight,null)
    close(g.y,19)
  }
})

test('a second landing request has a new wait and recall cancels all waiting',()=>{
  const g=start()
  advance(g,2,{run:true,d:true})
  toggleFlight(g)
  advance(g,5)
  toggleFlight(g)
  toggleFlight(g)
  advance(g,3)
  assert.equal(g.flight.pending,true)
  recall(g)
  assert.equal(g.flight.pending,false)
  assert.doesNotMatch(g.objective().hint,/cancel|retry/i)
  advance(g,4)
  assert.ok(g.flight)
  toggleFlight(g)
  assert.equal(g.flight,null)
})

test('save and reload preserves flight, perspective, speed and return point',()=>{
  const g=start()
  changeFlightSpeed(g,-1);g.pitch=-.7
  advance(g,.5,{w:true})
  const state=structuredClone(g.snapshot())
  const restored=world({saved:state})
  restored.readyAtSpawn(true)
  assert.deepEqual(restored.p,g.p)
  close(restored.y,g.y);close(restored.flight.y,g.flight.y)
  close(restored.pitch,g.pitch);close(restored.flight.scale,Math.SQRT2)
  recall(restored);toggleFlight(restored)
  assert.equal(restored.flight,null)
  close(restored.y,0);assert.deepEqual(restored.p,[0,0])
})

test('flight cannot interfere with benchmark runs or a dead survivor',()=>{
  for(const flag of ['benchmark','dead']){
    const g=world({mode:'explore'})
    g.readyAtSpawn()
    g[flag]=true
    toggleFlight(g)
    assert.ok(!g.flight)
  }
})

function airspace({roof,wall}={}){
  const d=flat(0,0,wall?[wall]:[])
  const p=[[-6,-4],[6,-4],[6,4],[-6,4]],box=[-6,-4,6,4]
  d.rooms.push({id:'hospital',y:0,top:10,p,box,roof,door:[0,-4],fittings:[]})
  d.underground=[-12,-32,-52].map((y,i)=>({
    id:'station/floor'+i,kind:'metro',stacked:true,p,box,structure:{start:y},clearance:i===1?7.4:3.2
  }))
  return d
}

function hover(g,h){
  g.p=[0,0];g.flight.y=h;g.y=h-eye
  toggleFlight(g)
}

test('U lands on the selected metro deck even near its high ceiling under a building',()=>{
  for(const [alt,y] of [[-10,-12],[-26,-32],[-51.3,-52]]){
    const g=start(airspace())
    hover(g,alt)
    assert.equal(g.flight,null)
    assert.equal(g.y,y)
    advance(g,.32,{d:true})
    assert.equal(g.y,y)
    assert.equal(g.room,null)
    const h=world({saved:structuredClone(g.snapshot())},airspace())
    h.readyAtSpawn(true)
    assert.equal(h.y,y)
  }
})

test('a blocked lower landing searches the same level and ignores enemies on floors above',()=>{
  const g=start(airspace({wall:{a:[-4,0],b:[4,0],y:-32,h:3,r:.28}}))
  hover(g,-30.6)
  assert.equal(g.y,-32)
  assert.ok(dist(g.p,[0,0])<1.5&&!g.space.solid(g.p,g.y,.399))
  const h=start(airspace())
  h.enemies=[{p:[0,0],hp:1,floorY:-12}]
  hover(h,-30.4)
  assert.deepEqual(h.p,[0,0])
  const blocked=start(airspace({wall:{a:[-7,0],b:[7,0],y:-32,h:4,r:6}}))
  hover(blocked,-30.4)
  assert.ok(blocked.flight,'never replace a blocked target with street level')
})

test('a rooftop holds after U, movement, jump and save restoration, while the interior stays separate',()=>{
  const g=start(airspace())
  hover(g,14)
  assert.equal(g.y,10)
  assert.equal(g.room,null)
  advance(g,.32,{d:true})
  assert.ok(g.p[0]>.2)
  advance(g,1,{jump:true})
  advance(g,1)
  close(g.y,10)
  const h=world({saved:structuredClone(g.snapshot())},airspace())
  h.readyAtSpawn(true)
  close(h.y,10)
  assert.equal(h.room,null)
  const interior=start(airspace())
  hover(interior,2.3)
  close(interior.y,0)
})

test('noclip respects the pitch of a gable and steps off its edge under gravity',()=>{
  const g=start(airspace({roof:{shape:'gabled',height:2}}))
  hover(g,15)
  close(g.y,12)
  g.camYaw=0
  advance(g,.57,{s:true})
  assert.ok(g.y>10&&g.y<11.8)
  assert.ok(Math.abs(g.y-(12-Math.abs(g.p[1])*.5))<.2)
  for(let j=0;j<120&&g.p[1]<=4;j++)advance(g,1/60,{s:true})
  assert.ok(g.air&&g.y>9)
  advance(g,2)
  close(g.y,0)
})
