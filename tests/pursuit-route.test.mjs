import assert from 'node:assert/strict'
import test from 'node:test'
import {pursuitRoute} from '../tools/pursuit-route.mjs'
import {pursuitStep} from '../src/infected-steering.js'
import {infected} from '../src/horde.js'
import {floorDestination} from '../src/floor-path.js'
import {stairBarriers} from '../src/stairs.js'
import {route} from '../src/stair-frame.js'
import {bounds,dist,rect} from '../src/geo.js'
import {flat,world} from './fixture.mjs'

test('a collision correction at a rounded jamb must fit inside the actor’s remaining step',()=>{
  const {space}=world({},flat(0,0,[{a:[0,0],b:[5,0],r:.08,h:3,y:0}]))
  const p=[0,-.3715],delta=[-.15,.07],limit=Math.hypot(...delta)
  const result=pursuitStep(space,p,delta,0,limit)
  assert.ok(dist(p,result)<=limit)
  assert.ok(dist(p,result)>.9*limit)
  assert.ok(!space.solid(result,0,.291))
})

test('two nearby posts cannot squeeze a corrected capsule inside either post',()=>{
  const posts=[-.31,.31].map(x=>({a:[x,0],b:[x,0],r:.08,h:3,y:0}))
  const {space}=world({},flat(0,0,posts)),p=[0,.206]
  const result=pursuitStep(space,p,[0,-.16],0,.16)
  assert.ok(result[1]>.2&&!space.solid(result,0,.291))
  // A new obstacle overlapping the current position still pushes out.
  const overlapped=[.32,.34],clear=pursuitStep(space,overlapped,[0,.02],0,.02)
  assert.ok(space.solid(overlapped,0,.291)&&!space.solid(clear,0,.291))
})

function straightHall(direction=-1,bridge){
  const d=flat(),p=rect([0,direction*17],[1,0],11,14)
  const stairs={kind:'straight',id:'hall',y:0,levels:2,rise:3.12,run:6,length:6,half:1.51,steps:18,
    p:[0,direction*13],u:[0,direction],v:[-direction,0],seed:29,design:{frame:'timber'},windows:[[],[]],wall:0}
  const base={id:'hall',name:'Hall',type:'home',p,box:bounds(p),stairs,y:0,top:6.24,door:[0,direction*10],u:[-1,0]}
  d.rooms=[base]
  if(bridge!=null){
    const water=rect([0,direction*5],[1,0],128,6)
    d.features=[
      {kind:'area',p:water,box:bounds(water),tags:{natural:'water'}},
      {kind:'line',p:[[bridge,direction],[bridge,direction*9]],tags:{highway:'footway',bridge:'yes',width:'4.3'}}
    ]
  }
  stairBarriers({solids:d.solids,solid:(a,b,y,h,door,r)=>d.solids.push({a,b,y,h,r})},stairs)
  return {g:world({mode:'survival'},d),base}
}

test('a visible staircase across a channel still needs a dry route from either bank',()=>{
  // Reflect the channel as well as the deck. One dry shore rounds to
  // a water cell. The opposite shore can see past the edge of the deck.
  for(const direction of [-1,1])for(const side of [-1,1])for(const offset of [2,4.42]){
    const {g,base}=straightHall(direction,side*offset)
    g.p=route(base.stairs,1).at(-1);g.y=base.stairs.rise;g.room=g.space.room(g.p,g.y)
    const z=infected('bank',[-side*.24,direction*1.98],g.seedInt,true)
    z.yaw=direction===1?Math.PI:0;z.pursuit=3.25
    g.enemies=[z]
    g.bash=()=>assert.fail('the bank is not a barricade')
    for(let i=0;i<150&&direction*z.p[1]<9;i++){
      const before=z.p
      g.time+=1/30;g.horde.update(1/30)
      assert.ok(dist(before,z.p)<=z.pursuit/30+1e-6&&!g.space.water(z.p))
      if(Math.abs(z.p[1])>2&&Math.abs(z.p[1])<8)assert.ok(Math.abs(z.p[0]-side*offset)<=2.15)
    }
    assert.ok(direction*z.p[1]>=9)
  }
})

test('a shoulder past the end of the stair guard leaves the old lane and rounds the rail',()=>{
  const {g,base}=straightHall(),goal=route(base.stairs,1).at(-1)
  for(const side of [-1,1]){
    const p=[side*1.8695,-18.68],floorY=base.stairs.rise
    const z={p,floorY,flight:{id:base.id,sign:1,i:2,side}}
    const next=floorDestination(g,z,base,base,goal,floorY)
    assert.equal(z.flight,undefined)
    assert.ok(next&&next[1]<p[1])
    assert.ok(g.space.cast(p,floorY+.82,next,floorY+.82,.291)>.995)
  }
})

test('after a legal slide into either stair guard, the walk along it stays available',()=>{
  const {g,base}=straightHall()
  for(const side of [-1,1]){
    const from=[side*1.95,-13],p=pursuitStep(g.space,from,[-side*.12,0],0,.12)
    const z={p,floorY:0},goal=[p[0],-11]
    assert.ok(dist(p,from)>.05&&!g.space.solid(p,0,.291))
    assert.ok(g.space.cast(p,.82,goal,.82,.301)<.01)
    assert.deepEqual(floorDestination(g,z,base,base,goal,0),goal)
    // A few centimetres inwards actually hits the rail. Keep the sweep.
    const cut=[p[0]-.24*side,-14]
    assert.notDeepEqual(floorDestination(g,z,base,base,cut,0),cut)
    assert.deepEqual(pursuitStep(g.space,p,[0,.1],0,.1),[p[0],-12.9])
  }
})

test('a triangle of pursuers can leave the first tread without balancing around one point',()=>{
  const {g,base}=straightHall()
  for(const p of [[-.414,-12.319],[.058,-11.702],[.356,-12.42]]){
    const z={p,floorY:0}
    const toward=floorDestination(g,z,base,base,[0,-19.978],base.stairs.rise)
    assert.equal(z.flight?.sign,1)
    assert.ok(toward[1]<p[1])
  }
})

test('a pursuer on either side of a landing turns to strike past its last lane marker',()=>{
  for(const side of [-1,1]){
    const {g,base}=straightHall()
    g.p=route(base.stairs,1).at(-1);g.y=base.stairs.rise
    g.room=g.space.room(g.p,g.y)
    const z=infected('landing',[side*.83,g.p[1]+.575],g.seedInt,true)
    // Within arm's reach but still following the edge of the upper
    // flight. The route initially points over 57 degrees off target.
    Object.assign(z,{floorY:g.y,flight:{id:base.id,sign:1,i:2,side},
      wait:0,yaw:-side*1.98,see:true,sight:0,model:4,scale:.95})
    g.enemies=[z]
    let hit=false
    g.bite=attacker=>{assert.equal(attacker,z);hit=true}
    for(let i=0;i<36&&!hit;i++){
      const was=z.yaw
      g.time+=.05;g.horde.update(.05)
      assert(Math.abs(z.yaw-was)<=.29001)
    }
    assert(hit)
    assert(Math.abs(z.floorY-g.y)<.02)
    assert(dist(z.p,g.p)>.99)
  }
})

test('a packed stair landing remains passable without bodies folding into each other',()=>{
  const {g,base}=straightHall()
  g.p=[0,-19.978];g.y=base.stairs.rise;g.room=g.space.room(g.p,g.y)
  g.enemies=Array.from({length:42},(_,i)=>infected('entry/'+i,[(i%5-2)*.52,-16+Math.floor(i/5)*.61],g.seedInt,true))
  for(const z of g.enemies)z.floorY=Math.max(0,-13-z.p[1])*base.stairs.rise/base.stairs.run
  // Keep the first arrivals on the landing to maintain back pressure.
  g.bite=()=>{}
  let nearest=1,climbed=0
  for(let n=0;n<220;n++){
    g.time+=.05;g.horde.update(.05)
    for(const [i,z] of g.enemies.entries()){
      if(!z.flight)continue
      for(let j=0;j<i;j++){
        const other=g.enemies[j]
        if(other.flight&&Math.abs(other.floorY-z.floorY)<.4)nearest=Math.min(nearest,dist(z.p,other.p))
      }
    }
    climbed=Math.max(climbed,g.enemies.filter(z=>z.floorY>2.8).length)
  }
  assert.ok(nearest>.4,nearest)
  assert.ok(climbed>=6,climbed)
})

test('250 tracked pursuers can wind through a reopened gate, cross a bridge and reach the upper landing',t=>{
  const count=250
  const report=pursuitRoute(count),rows=report.actors
  const peak=key=>Math.max(...rows.map(r=>r[key]))
  t.diagnostic(JSON.stringify({ticks:report.ticks,arrived:report.arrived,peakStall:peak('stall'),
    peakStuck:peak('stuck'),first:Math.min(...rows.map(r=>r.contact??Infinity)),last:peak('contact'),
    failures:report.failures.slice(0,5),missing:rows.filter(a=>!a.contact).slice(0,2)}))
  assert.equal(new Set(rows.map(r=>r.id)).size,count)
  assert.equal(report.arrived,count)
  assert.deepEqual(report.failures,[])
  assert.deepEqual(report.events.map(e=>e.blocked),[true,false])
  assert.ok(report.events.every(e=>e.nav===e.field))
  for(const row of rows){
    const {bend,gate,bridge,stair}=row.points
    assert.ok(bend<gate&&gate<bridge&&bridge<stair&&stair<row.contact,row.id)
    assert.ok(gate>=6&&row.metres>row.initial-1.5&&row.goal<1.6,row.id)
    assert.ok(Math.abs(row.pursuit/report.rate-row.contact)<1e-6,row.id)
  }
})
