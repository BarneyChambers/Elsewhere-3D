import test from 'node:test'
import assert from 'node:assert/strict'
import {World,planJourney} from '../Elsewhere/src/index.js'
import {add,dist,facing,rect,segDist2,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {arrival,departures} from '../src/transit.js'
import {transfers} from '../tools/passenger-journeys.mjs'

// Exact doors, including the final court walk in the second city. Pin
// coordinates rather than choosing whatever station happens to work.
for(const [index,[seed,a,b]] of transfers.entries())test(seed+' · walk, board, change trains and reach the final door',()=>{
  const w=new World(seed)
  const plan=planJourney(w,a,b)
  assert.equal(plan.changes,1)
  assert.equal(plan.access,'walk')
  assert.deepEqual(plan.legs.map(l=>l.role),['access','ride','transfer','ride','egress'])
  assert.ok(dist(plan.p[0],a)<.02&&dist(plan.p.at(-1),b)<.02)
  const [first,red,change,gold,last]=plan.legs
  assert.deepEqual([red.ref,gold.ref],index===2?['T5','T9']:['M1','M5'])
  assert.ok(first.metres>100&&last.metres>65)
  assert.match(first.ways[0],/\/lot[^/]+\/access$/)
  assert.match(last.ways.at(-1),/\/(?:lot[^/]+\/access|court\/walk)$/)
  assert.ok(Math.abs(change.metres-[1750.67,1184.02,763.64][index])<1)
  assert.equal(first.ways.at(-1),red.from.access)
  assert.equal(change.ways[0],red.to.access)
  assert.equal(change.ways.at(-1),gold.from.access)
  assert.equal(last.ways[0],gold.to.access)
  let wait=0,seconds=0
  for(const [i,leg] of plan.legs.entries()){
    if(i)assert.ok(dist(plan.legs[i-1].p.at(-1),leg.p[0])<.02)
    seconds+=leg.seconds
    if(leg.role!=='ride')continue
    const schedule=departures(w,{id:leg.from.fixture,p:leg.from.p})
    assert.equal(schedule.id,leg.from.id)
    assert.equal(schedule.platform,leg.from.platform)
    assert.ok(leg.stops.length>=3)
    for(const [k,stop] of leg.stops.slice(1).entries()){
      const t=schedule.trips.find(t=>t.id===stop.id&&t.line===leg.line)
      assert.equal(t.sign,leg.sign)
      assert.equal(t.stops,k+1)
      assert.equal(t.direction,leg.direction)
      if(stop.id!==leg.to.id)continue
      assert.equal(t.minutes*60,leg.seconds-leg.wait)
      assert.equal(t.metres,Math.round(leg.metres))
      assert.deepEqual(arrival(w,t),leg.to.p)
      wait+=leg.interval/2
    }
  }
  assert.equal(wait,plan.wait)
  assert.equal(seconds,plan.seconds)
})

test('the Northwick transfer walk leaves clearance beside an angled parked car',()=>{
  const p=[2916.7921380280272,1809.9300483225045]
  const d=new Land(new World('Halcyon')).generate(...p.map(tile),0,'survival')
  const street='p0/0/0/metro/connector/22-75'
  const road=d.features.find(f=>f.id===street)
  const car=d.vehicles.find(v=>v.id===street+'/1/22/6')
  assert.ok(car,'retain the original car and boot ID')
  const hull=rect(car.p,facing(car.yaw),4.46,1.93)
  for(const corner of hull)for(let i=1;i<road.p.length;i++)
    assert.ok(segDist2(corner,road.p[i-1],road.p[i])>(.45+.05)**2)
})

test('a shared court walk ends at the usable door of its rear wing',()=>{
  const [seed,,p]=transfers[1]
  const g=new Game({seed,p,centre:p,town:seed,yaw:0},{mode:'survival'})
  const d=new Land(new World(seed)).generate(...p.map(tile),0,'survival')
  g.integrate(d)
  const door=d.doors.find(f=>f.id==='p0/0/0/ward/66~aaaba/court/wing')
  assert.ok(dist(p,door.p)<.02,'the split wall node is the exact entrance')
  const outside=add(p,door.out,1.15),inside=add(p,door.out,-.85)
  const cross=(from,dir)=>g.space.move(from,door.out.map(v=>2*dir*v),g.space.ground(from),.33,1.74,null,g)
  assert.ok(dist(cross(outside,-1),inside)>1,'closed door blocks access')
  g.space.open.add(door.id)
  assert.ok(dist(cross(outside,-1),inside)<.02)
  assert.equal(g.space.room(inside)?.id,door.id)
  assert.ok(dist(cross(inside,1),outside)<.02)
})
