import test from 'node:test'
import assert from 'node:assert/strict'
import {parked,runningGear} from '../src/vehicle-surface.js'
import {roadSamples} from '../src/road-grip.js'
import {carPair} from '../src/car-pair.js'
import {handling} from '../src/tuning.js'
import {bodyContact,looseStep} from '../src/car-impact.js'
import {advance,flat,world,input} from './fixture.mjs'
import {add,facing,rect,dist,normal} from '../src/geo.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {restAngle} from '../src/cycles/balance.js'
import {replayDrive} from '../src/vehicle-replay.js'
import {crashes} from '../src/crash/record.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {makeCaravan,hitch,socket} from '../src/caravan.js'
import {infected} from '../src/horde.js'

function stage(speed=22,offset=0,model=1,yaw=0,g=world({mode:'explore'})){
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  const b=g.vehicles.p={...a,id:'p',p:[offset,-10],yaw,u:facing(yaw),model,v:0}
  g.driving='v';g.reindex()
  return {g,a,b}
}
function run(g,t,hz=60,keys=input){
  for(let i=0;i<Math.round(t*hz);i++){g.time+=1/hz;g.tick++;g.motor(keys,1/hz)}
}

function cycleHit({key='citybike',off=0,yaw=0,speed=22,down=false,wall}={}){
  const order=buildOrder('Bike probe',key),tile=flat(0,0,wall?[wall]:[])
  const bike={...orderVehicle(order,'bike/'+order.stamp),p:[off,speed<0?10:-10],yaw,y:0}
  if(down)bike.tip=restAngle(coachPlan(bike),1)
  tile.cycles=[bike]
  const g=world({mode:'explore'},tile)
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  g.driving=a.id;g.reindex()
  return {g,a,b:g.vehicles[bike.id],tile}
}

test('a light frame gives way on the bumper, falls, slides and settles at its new pitch',()=>{
  for(const hz of [15,60,144]){
    const {g,a,b}=cycleHit()
    const original=b.p.slice()
    advance(g,.6,{},hz)
    assert(a.v>19&&a.hp===100&&!g.carImpact)
    assert(b.modified&&b.rolling&&b.fall&&b.hp<100&&!g.canReachCar(b))
    assert(b.p[1]<-14&&Math.abs(b.tip)>.4)
    const hp=b.hp
    advance(g,2,{},hz)
    assert(!g.rolling.size&&!g.fallingBikes.size&&!b.fall&&!b.pushedBy)
    assert.equal(b.hp,hp)
    assert(Math.abs(b.tip)>1&&dist(original,b.p)>10)
    assert(!g.space.each(original,1,s=>s.entity===b.id))
    assert(g.space.solid(b.p,0,.3))
    assert.equal(g.space.decks.get(b.id).d,footprint(b).d)
  }
})

test('a glancing strike spins the bike outwards and reversing can move a fallen bicycle',()=>{
  for(const sign of [-1,1]){
    const {g,b}=cycleHit({off:sign*.88,yaw:Math.PI/2})
    advance(g,.6)
    assert(sign*b.p[0]>1.4&&sign*b.spin>1)
  }
  const {g,a,b}=cycleHit({down:true,speed:-11})
  const tip=b.tip
  advance(g,1.2)
  assert(b.p[1]>12&&a.v< -7&&b.tip===tip)
})

test('motorbike mass takes progressively more speed out of the bumper and limits the slide',()=>{
  for(const hz of [30,60,120]){
    let previous
    for(const key of ['citybike','scooter','superbike','roadking']){
      const {g,a,b}=cycleHit({key})
      const start=b.p.slice(),mass=coachPlan(b).kg
      advance(g,.6,{},hz)
      assert(b.rolling&&b.fall&&b.hp<100&&a.v>15&&a.hp>95)
      const speed=a.v,hp=b.hp
      advance(g,2,{},hz)
      const slide=dist(start,b.p)
      assert(slide>7&&Math.abs(b.tip)>1&&!g.rolling.size&&!g.fallingBikes.size)
      assert.equal(b.hp,hp)
      if(previous)assert(mass>previous.mass&&speed<previous.speed&&slide<previous.slide)
      previous={mass,speed,slide}
    }
  }
})

test('grazes use the entering bumper across substep phases and leave parallel clear passes alone',()=>{
  for(const hz of [30,60,120])for(const [speed,overlap,gap,sign] of [
    [31,.133,10,1],[31,.133,10.02,1],[22,.085,10.14,-1],[-16,.045,10,-1],
    [31,-.02,10,1],[31,-.15,10.02,-1]
  ]){
    const {g,a,b}=cycleHit({key:'superbike',speed})
    const start=b.p=[sign*(handling(a).halfWidth+footprint(b).d/2-overlap),-Math.sign(speed)*gap]
    g.reindex()
    run(g,1.38,hz)
    if(overlap>0){
      assert(b.modified&&b.hp<100&&dist(b.p,start)>2&&Math.abs(b.tip)>1)
      assert.equal(crashes(g).length,1)
    }else{
      assert(!b.rolling&&!b.tip&&b.hp===100&&dist(b.p,start)===0)
      assert.equal(crashes(g).length,0)
    }
  }
})

test('a wedged frame rests against a wall but can fall over a kerb even when the tyres are stuck',()=>{
  for(const h of [.119,1.4]){
    const {g,b,tile}=cycleHit({key:'superbike',speed:15})
    const gap=footprint(b).d*.5+.116
    const walls=[-gap,gap].map(x=>({a:[x,h>1?-10:-8.7],b:[x,-23],r:.04,h,y:0}))
    if(h>1)walls.push({a:[-2,-12],b:[2,-12],r:.04,h,y:0})
    tile.solids.push(...walls)
    g.space.index(tile,walls)
    run(g,.92)
    run(g,2,60,{...input,jump:true})
    const [cut]=crashes(g)
    assert.equal(cut.ended,'At rest')
    assert(!b.fall&&!b.rolling&&!g.fallingBikes.size&&!g.rolling.size)
    assert.equal(b.bank,b.tip)
    assert.equal(cut.frames.at(-1).bike.bank,b.tip)
    assert.equal(!!cut.landing,h<1)
    assert(h>1?Math.abs(b.tip)>.05&&Math.abs(b.tip)<.6:Math.abs(b.tip)>1)
    assert.equal(g.space.decks.get(b.id).d,footprint(b).d)
  }
})

test('a reversing car displaces a fallen motorcycle without righting it or recapturing it',()=>{
  const {g,a,b}=cycleHit({key:'tourer',yaw:Math.PI/2,off:-.2,speed:-11,down:true})
  const before=b.tip
  advance(g,1.2)
  assert(b.modified&&b.p[1]>11&&a.v< -6&&b.hp<100)
  advance(g,1.2)
  assert(!b.rolling&&!b.pushedBy&&!b.fall)
  assert.equal(b.tip,before)
  assert.equal(g.space.decks.get(b.id).d,footprint(b).d)
})

test('the bumper sheds both square and oblique strikes before the frame reaches the middle of the chassis',()=>{
  for(const key of ['citybike','superbike','roadking']){
    for(const [angle,off] of [[0,0],[61,0],[90,0],[125,.4],[180,0]]){
      const {g,a,b}=cycleHit({key,off,yaw:angle*Math.PI/180})
      const tune=handling(a)
      let maxDepth=0,contact=0,passed=false
      for(let i=0;i<128;i++){
        run(g,1/60)
        if(b.rolling)contact++
        const x=(b.p[0]-a.p[0])*a.u[0]+(b.p[1]-a.p[1])*a.u[1]
        if(Math.abs(x)<1.9){
          const hit=carPair(a,g.space.decks.get(b.id),tune)
          maxDepth=Math.max(maxDepth,hit?.depth||0)
        }
        if(!passed&&x< -2.2){
          // Measure at clearance. Off-centre hits also change the
          // heading for the rest of the unsteered coast.
          assert(Math.abs(a.p[0])<1)
          passed=true
        }
      }
      assert(contact>10&&passed&&Math.abs(b.tip)>1)
      assert(maxDepth<.3,[key,angle,maxDepth].join('/'))
      assert(a.v>10&&a.hp>95)
    }
  }
})

test('one tyre can climb a stack of loose frames without changing the slope, grip or other wheels',()=>{
  const lift=key=>{
    const {g,a,b}=cycleHit({key,down:true})
    const fit=runningGear(a),sample=()=>roadSamples(g,a,fit)
    const base=sample(),p=coachPlan(b)
    // Put the centre of the folded frame directly under the front left.
    const centre=add(base.xy[2],b.u,-(p.front+p.rear)*.5)
    b.p=add(centre,normal(b.u),-Math.sin(b.tip)*p.seat*.62)
    g.space.reposition(b)
    b.rolling=true;g.rolling.set(b.id,b)
    assert.deepEqual(sample(),base)
    b.pushedBy=a.id;b.y=3
    assert.deepEqual(sample(),base)
    b.y=0
    const raised=sample()
    for(const field of ['ground','bank','pitch','grip','friction','surface','drag','rough'])assert.equal(raised[field],base[field])
    for(const i of [0,1,3])assert.equal(raised.height[i],base.height[i])
    assert(raised.rideGround>base.rideGround&&raised.ridePitch>base.ridePitch)
    assert(raised.rideBank>base.rideBank)
    g.rolling.set('extra',{...b,id:'extra'})
    g.space.decks.set('extra',{plan:p})
    assert.deepEqual(sample(),raised)
    g.rolling.clear()
    assert.deepEqual(sample(),base)
    return raised.height[2]-base.height[2]
  }
  const pedal=lift('citybike'),sport=lift('superbike'),tour=lift('roadking')
  assert(pedal>0&&pedal<sport&&sport<tour&&tour<=.18)
})

test('a sidecar can be pushed but holds a bumper off a wall without repeated impact damage',()=>{
  const wall={a:[-8,-11.9],b:[8,-11.9],h:2,r:.05,y:0}
  for(const key of ['sidecar','outfit']){
    const {g,a,b}=cycleHit({key,wall,off:-.52})
    const {g:road,b:free}=cycleHit({key,off:-.52})
    advance(road,.6)
    assert(free.rolling&&free.p[1]<-13&&!free.tip)
    advance(g,2)
    assert(a.p[1]>-8&&Math.abs(a.v)<.1&&b.p[1]<-10&&b.p[1]>-11.9)
    assert(!b.tip&&!b.rolling&&!b.fall&&b.hp<100)
    assert.equal(b.hp,free.hp)
  }
})

test('a passenger or pickup in progress prevents the car from claiming a parked motorbike',()=>{
  for(const protect of ['passengerOf','board','partner']){
    const {g,b}=cycleHit({key:'superbike'})
    if(protect==='passengerOf')g.passengerOf=id=>id===b.id?'guest':null
    else if(protect==='board')g.board={id:b.id,pickup:true}
    else g.partner={ride:b.id}
    run(g,.65)
    assert(!b.rolling&&!b.fall&&!g.fallingBikes.has(b))
    assert.deepEqual(b.p,[0,-10])
  }
})

test('a loose motorbike digs into gravel and slides farther on wet or snowy pavement',()=>{
  function coast(roadSurface,wet=0,snow=0){
    const {g,b}=cycleHit({key:'superbike',down:true})
    const d=g.space.get(b.p)
    d.roads.push({kind:'line',tags:{highway:'primary'},roadSurface,p:[[0,-55],[0,55]]})
    g.wet=wet;g.packSnow=snow
    Object.assign(b,{v:14,lateral:0,spin:0,rolling:true})
    g.rolling.set(b.id,b)
    for(let i=0;i<480&&b.rolling;i++)looseStep(g,1/120)
    assert(!b.rolling)
    return -10-b.p[1]
  }
  const dry=coast('asphalt'),rain=coast('asphalt',1),snow=coast('asphalt',1,1)
  assert(coast('gravel')<dry&&dry<rain&&rain<snow)
})

test('a sliding motorbike passes momentum down a row without waking an occupied machine',()=>{
  for(const occupied of [false,true]){
    const {g,a,b}=cycleHit({key:'roadking',down:true})
    g.driving=null
    delete g.vehicles[a.id]
    const addFrame=(key,z)=>{
      const v={...orderVehicle(buildOrder('Bike probe',key),'row'),p:[0,z],yaw:0,y:0,
        u:facing(0),v:0,hp:100,fuel:50}
      g.vehicles[v.id]=v
      return v
    }
    const middle=addFrame('superbike',-12.8),end=addFrame('citybike',-15.35)
    if(occupied)g.driverOf=id=>id===middle.id?'other':null
    Object.assign(b,{v:18,lateral:0,spin:0,rolling:true})
    g.rolling.set(b.id,b)
    g.reindex()
    for(let i=0;i<360&&g.rolling.size;i++){
      g.time+=1/120
      looseStep(g,1/120)
    }
    assert(!g.rolling.size&&!g.fallingBikes.size)
    if(occupied){
      assert(!middle.tip&&!end.tip&&middle.hp===100&&end.hp===100)
      assert.deepEqual(middle.p,[0,-12.8])
    }else{
      assert(middle.hp<100&&Math.abs(middle.tip)>1)
      assert(end.p[1]<-15.65&&Math.abs(end.tip)>1)
    }
  }
})

test('a ridden bike or sidecar pushes the unattended bicycle with the mass of its riders',()=>{
  function hit(key,passenger=false){
    const {g,a,b}=cycleHit({speed:12})
    delete g.vehicles[a.id]
    Object.assign(a,orderVehicle(buildOrder('Crossing',key),'rider'))
    g.driving=a.id;g.vehicles[a.id]=a
    if(passenger)g.passengerOf=id=>id===a.id?'guest':null
    g.reindex()
    advance(g,1.1)
    assert(a.v>8&&a.hp===100&&b.p[1]<-12&&b.hp<100)
    assert(!a.fall&&!a.rolling&&Math.abs(b.tip)>.3)
    const speed=a.v
    advance(g,2)
    assert(!g.rolling.size&&!g.fallingBikes.size&&Math.abs(b.tip)>1)
    return speed
  }
  hit('citybike')
  hit('superbike')
  assert(hit('sidecar',true)>hit('sidecar'))
})

test('reversing a caravan shunts a bicycle and keeps the hitch joined',()=>{
  const {g,a,b}=cycleHit({speed:-8})
  a.tow='t'
  const t=g.caravans.t=makeCaravan(a,'t')
  g.reindex()
  advance(g,.65)
  assert(a.v< -5&&a.hp===100&&b.p[1]>11&&b.rolling)
  assert.equal(b.pushedBy,t.id)
  assert(dist(hitch(a),socket(t))<.00001)
  advance(g,2.2)
  assert(!g.rolling.size&&Math.abs(b.tip)>1)
})

test('one impact against a pinned bike leaves the wall solid and the frame clear of it',()=>{
  const wall={a:[-8,-11],b:[8,-11],h:2,r:.05,y:0}
  const pinned=cycleHit({wall,yaw:Math.PI/2}),free=cycleHit({yaw:Math.PI/2})
  for(const hit of [pinned,free])advance(hit.g,2)
  const {a,b}=pinned
  assert(a.p[1]>-9&&a.hp<90&&free.a.hp===100)
  assert.equal(b.hp,free.b.hp)
  const f=footprint(b)
  assert(b.p[1]>-11&&!bodyContact(add(b.p,normal(b.u),f.offset),b.u,wall,f.w/2,f.d/2))
})

for(const key of ['cargo','tourer'])test(key+' keeps its load and recoil across a sliding save and a tile reload',()=>{
  const opts={key,off:.72,yaw:1.52}
  const {g,a,b}=cycleHit(opts),empty=cycleHit(opts)
  const boot='boot/'+b.id
  g.cache[boot]={water:6}
  advance(g,.55);advance(empty.g,.55)
  assert(a.v<empty.a.v&&b.rolling&&b.fall)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const copy=world({saved},cycleHit(opts).tile)
  assert(copy.rolling.has(b.id)&&copy.fallingBikes.has(copy.vehicles[b.id]))
  for(const game of [g,copy])advance(game,2,{jump:true})
  copy.unload('0:0')
  copy.integrate(cycleHit(opts).tile)
  const other=copy.vehicles[b.id]
  assert.deepEqual(other.p,b.p)
  assert.equal(other.yaw,b.yaw)
  assert.equal(other.tip,b.tip)
  assert.equal(copy.cache[boot].water,6)
  assert.equal(copy.space.dynamic.filter(w=>w.entity===b.id).length,4)
})

for(const key of ['citybike','superbike'])test(key+' prediction moves only its private copy and respects another rider',()=>{
  const {g,a,b}=cycleHit({key,off:.6,yaw:Math.PI/2})
  const before=structuredClone(b)
  const commands=Array.from({length:33},()=>({input,dt:1/60}))
  const {sim,car}=replayDrive(g,{car:a},0,commands)
  assert.deepEqual(b,before)
  assert(!g.rolling.size&&!g.fallingBikes.size)
  advance(g,.55)
  assert(dist(sim.vehicles[b.id].p,b.p)<.01&&Math.abs(car.v-a.v)<.01)
  const owned=cycleHit({key})
  owned.g.driverOf=id=>id===owned.b.id?'guest':null
  run(owned.g,.55)
  assert(!owned.b.fall&&!owned.b.rolling&&!owned.g.rolling.size)
  assert.deepEqual(owned.b.p,[0,-10])
})

function wreckTile(x=0){
  const t=flat()
  const w={id:'wreck',p:[x,-10],u:facing(0),y:0,model:0}
  t.wrecks=[w]
  t.containers=[{p:add(w.p,w.u,-2.02),y:.9,id:w.id,kind:'car',name:'Car boot'}]
  const ps=rect(w.p,w.u,4.41,1.87)
  for(let i=0;i<4;i++)t.solids.push({a:ps[i],b:ps[(i+1)%4],entity:w.id,h:1.46,r:.04,y:0})
  return t
}
function shunt(speed=22,off=0,mode='explore'){
  const t=wreckTile(off),g=world({mode},t)
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  g.driving='v';g.reindex()
  return {g,a,t}
}

test('bumper overlap determines spin and parked mass determines stopping distance',()=>{
  for(const hz of [15,60,144]){
    const rear=stage(),side=stage(22,.5),van=stage(22,0,2)
    for(const {g,b} of [rear,side,van]){
      run(g,.6,hz)
      assert.ok(b.rolling&&b.modified&&!parked(g.space.decks.get(b.id),g.driving))
      assert.ok(!g.canReachCar(b))
      run(g,3,hz,{jump:true})
      assert.ok(parked(g.space.decks.get(b.id),g.driving))
      assert.equal(g.rolling.size,0)
    }
    assert.ok(Math.abs(rear.b.p[1]+19)<.06)
    assert.equal(rear.b.yaw,0)
    assert.ok(side.b.yaw>.64&&side.b.yaw<.71)
    assert.ok(van.b.p[1]>rear.b.p[1]+2)
  }
})

test('a parking tap does not wake a car, and a hard hit can travel down a queue',()=>{
  const tap=stage(1.2)
  tap.a.p=[0,-5.52]
  run(tap.g,.24)
  assert.equal(tap.g.rolling.size,0)
  assert.equal(tap.b.hp,100)
  assert.deepEqual(tap.b.p,[0,-10])
  const {g,a,b}=stage(30)
  const c=g.vehicles.c={...b,id:'c',p:[0,-18]}
  g.reindex()
  run(g,1)
  assert.ok(c.p[1]<-20&&c.hp<99&&c.rolling)
  assert.ok(dist(c.p,b.p)>4.4&&dist(b.p,a.p)>4.4)
})

test('a displaced wreck replaces its generated walls, roof and boot exactly once even across saves and tile reloads',()=>{
  const {g,t}=shunt(25,.7)
  g.mission={phase:0,cache:'wreck',cachePos:t.containers[0].p,tower:[25,25]}
  g.marker=g.mission.cachePos.slice()
  g.cache.wreck={coins:3}
  g.drops=[{id:'luggage',p:[.7,-10],support:'wreck',y:1.72,kind:'crate'}]
  run(g,.6)
  const b=g.wreckage.wreck
  assert.ok(b.rolling&&b.yaw>.35)
  assert.equal(g.drops[0].support,undefined)
  assert.ok(!t.wrecks.length&&!t.solids.length&&!t.containers.length)
  const copy=world({saved:JSON.parse(JSON.stringify(g.snapshot()))},wreckTile(.7))
  assert.ok(copy.rolling.has('wreck'))
  for(const item of [g,copy])run(item,3,60,{jump:true})
  assert.deepEqual(copy.wreckage.wreck.p,b.p)
  assert.equal(copy.wreckage.wreck.yaw,b.yaw)
  copy.unload('0:0')
  copy.integrate(wreckTile(.7))
  const deck=copy.space.decks.get('wreck')
  assert.equal(deck.v,copy.wreckage.wreck)
  assert.ok(deck.k===4&&parked(deck,copy.driving))
  const [boot,...others]=copy.space.nearby(b.p,'containers',55)
  assert.ok(!others.length&&boot.id==='wreck'&&boot.kind==='car')
  assert.deepEqual(boot.p,add(b.p,b.u,-2.02))
  assert.deepEqual(copy.mission.cachePos,boot.p)
  assert.deepEqual(copy.marker,boot.p)
  assert.equal(copy.cache[boot.id].coins,3)
  assert.equal(copy.space.dynamic.filter(w=>w.entity==='wreck').length,4)
  assert.ok(copy.space.solid(b.p,0,.5,1.7))
  assert.ok(!copy.space.each([.7,-10],1,s=>s.entity==='wreck'))
})

test('the secondary impact stops against a wall without charging the driver twice',()=>{
  const t=wreckTile()
  const wall={a:[-8,-17],b:[8,-17],h:2,r:.05,y:0}
  t.solids.push(wall)
  const g=world({mode:'explore'},t)
  g.vehicles.driver={id:'driver',model:0,p:[0,0],u:facing(0),yaw:0,y:0,v:31,hp:100,fuel:50}
  g.driving='driver';g.reindex()
  run(g,.26)
  const b=g.wreckage.wreck,car=g.vehicles.driver
  const health=car.hp
  assert.ok(b.rolling)
  car.v=0;car.p=[0,-1];g.reindex()
  run(g,.5,60,{jump:true})
  assert.ok(!bodyContact(b.p,b.u,wall)&&b.p[1]>-14.8)
  assert.equal(g.carImpact.id,'driver')
  assert.equal(car.hp,health)
  assert.ok(b.bump)
})

test('a moving wreck itself can hit the infected before the driver reaches them',()=>{
  const {g,a}=shunt(26,0,'horde')
  const z=infected('target',[0,-15],3)
  Object.assign(z,{hp:98,scale:1,model:2,yaw:Math.PI,wait:1,sight:100,wander:5})
  g.enemies=[z]
  for(let i=0;i<37&&!z.ragdoll;i++)g.update(1/60,input)
  assert.equal(z.ragdoll?.carId,'wreck')
  assert.ok(z.hp<20&&dist(z.p,a.p)>5)
})
