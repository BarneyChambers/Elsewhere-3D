import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {tidelands} from '../Elsewhere/src/tidelands.js'
import {surveyWater} from '../Elsewhere/src/boat-water.js'
import {add,centerBox,dist,dot,heading,lerp,sub,tile,turn,unit} from '../src/geo.js'
import {Space} from '../src/space.js'
import {Land,transferList} from '../src/tiles.js'
import {inletColumn} from '../Elsewhere/src/world-depth/coast/inlet.js'
import {boatClearance,boatWater} from '../src/boat-water.js'
import {makeBoat,advanceHull} from '../src/boats/motion.js'
import {depthAt} from '../src/swim.js'

function arrive(world,points,reverse){
  const space=new Space(),land=new Land(world),keys=new Map()
  for(const p of points){
    const [x,z,a,b]=centerBox(p,22)
    for(let i=tile(x);i<=tile(a);i++)for(let j=tile(z);j<=tile(b);j++)keys.set(i+'/'+j,[i,j])
  }
  const order=[...keys.values()]
  for(const [i,j] of reverse?order.reverse():order){
    const d=land.generate(i,j,0,'explore','coarse',0)
    const buffers=transferList(d)
    if(d.inletEstimates)assert.ok(buffers.includes(d.inletEstimates.buffer))
    space.add(structuredClone(d,{transfer:buffers}))
  }
  return space
}

function travel(space,site,enter,leave){
  const p=add(site.p,enter,-14)
  const craft=makeBoat({id:'trial/'+site.source,water:boatWater(space,p).kind,site:'mooring',
    order:{key:'dinghy',stamp:421,scheme:3},p,y:0,yaw:heading(enter)})
  const samples=new Set()
  let depth=Infinity
  function testHull(q,yaw,plan){
    const hull=boatClearance(space,q,yaw,plan)
    assert.ok(hull.ok,site.source+' '+hull.reason+' at '+JSON.stringify(q))
    assert.ok(space.water(q))
    assert.ok(depthAt(space,q)>0)
    samples.add(hull.kind)
    depth=Math.min(depth,hull.depth)
    return hull
  }
  // A turn follows both native bearings. A straight chord would cut
  // across the inside bank on a bent river. Use actual helm inputs.
  let turned=false
  for(let ticks=0;ticks<1800;ticks++){
    const delta=sub(craft.p,site.p),along=dot(delta,enter),out=dot(delta,leave)
    if(along>=-1)turned=true
    if(turned&&out>=14)break
    const aim=turned?add(site.p,leave,out+5):add(site.p,along< -5?enter:leave,along+5)
    const steer=turn(craft.yaw,heading(sub(aim,craft.p)))*3.5
    assert.ok(!advanceHull(craft,{w:true,slow:true,steer},1/60,testHull,true,space))
  }
  assert.ok(turned&&dist(craft.p,add(site.p,leave,14))<2)
  assert.ok(craft.distance>=24&&craft.distance<33)
  assert.ok(!craft.grounded&&craft.fuel<craft.plan.fuel)
  assert.ok(depth>=craft.plan.draft+.085)
  assert.deepEqual([...samples].sort(),['river','sea'])
  return {distance:craft.distance,depth,end:craft.p}
}

function cross(seed,reverse){
  const world=new World(seed,{cacheScale:.05}),site=tidelands(world)
  const upstream=world.riverProfile(site.source).points
  assert.deepEqual(upstream.at(-1).p,site.main.p[0])
  const axis=unit(sub(site.p,upstream.at(-2).p)),out=unit(sub(site.main.p[1],site.p))
  const flat=site.features.find(f=>f.waterscape.inundation)
  const mud=lerp(flat.p[2],flat.p.at(-2),.5)
  const salt=site.marshes[0].focus
  const space=arrive(world,[site.p,mud,salt],reverse)
  assert.equal(space.water(salt),false)
  assert.equal(surveyWater(world,salt),null)
  assert.equal(boatWater(space,salt),null)
  assert.equal(boatWater(space,mud),null)
  const q=add(site.p,axis,-2).map(v=>Math.floor(v)+.5)
  const estimate=inletColumn(world,site,...q),live=boatWater(space,q)
  assert.ok(estimate&&live.estimated)
  assert.equal(live.kind,estimate.water)
  assert.ok(live.depth<=estimate.depth&&live.depth>estimate.depth-.025)
  const outgoing=travel(space,site,axis,out)
  space.setWaterClock(372)
  assert.ok(space.water(mud))
  const depth=boatWater(space,mud).depth
  assert.ok(depth>0&&depth<.29+.085)
  assert.ok(!boatClearance(space,mud,0,makeBoat({order:{key:'dinghy',stamp:421,scheme:3},
    p:mud,y:0,yaw:0}).plan).ok)
  assert.equal(boatWater(space,salt),null)
  const incoming=travel(space,site,out.map(x=>-x),axis.map(x=>-x))
  space.setWaterClock(744)
  assert.equal(boatWater(space,mud),null)
  // The 744-minute tide has returned. River flow follows a separate
  // 8640-minute clock, so restore both before requiring identical travel.
  space.setWaterClock(0)
  const again=travel(space,site,axis,out)
  assert.deepEqual(again,outgoing)
  assert.ok(dist(outgoing.end,incoming.end)>=20)
  return {seed,river:site.source,mouth:site.p,outgoing,incoming,highWaterFlat:depth}
}

test('a visible river mouth carries a moving dinghy both ways without flooding real banks',t=>{
  const initial=['0','00'].map(seed=>cross(seed,false))
  for(const row of initial.slice().reverse()){
    assert.deepEqual(cross(row.seed,true),row)
    t.diagnostic('INLET_TRAVEL '+JSON.stringify(row))
  }
  assert.notEqual(initial[0].river,initial[1].river)
  assert.notDeepEqual(initial[0].mouth,initial[1].mouth)
})
