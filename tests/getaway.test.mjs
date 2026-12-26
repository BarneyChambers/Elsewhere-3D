import test from 'node:test'
import assert from 'node:assert/strict'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,dist,dot,hits,line,normal,pad,sub,tileAt} from '../src/geo.js'
import {Game} from '../src/game.js'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {driverMount} from '../src/coach/plan.js'
import {canCarjack,carjack,driverExit,getawayDriver,hitGetaway,recoverGetaway} from '../src/getaway.js'
import {looseStep} from '../src/car-impact.js'
import {trafficMix} from '../src/audio-space.js'
import {RoadLife} from '../src/road-life.js'
import {relayStages} from '../src/mission-rules.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat} from './fixture.mjs'

const start={seed:'Escape',town:'Docks',centre:[0,0],p:[0,4],yaw:0}
function street(options={},barriers=[],lines,adjust){
  const g=new Game(start,{nonce:7,...options})
  const ways=lines??[
    line('escape',[[-320,0],[320,0]],{highway:'primary',maxspeed:'60'}),
    line('return',[[-320,24],[320,24]],{highway:'residential'}),
    line('walk',[[-320,8],[320,8]],{highway:'footway'})]
  for(let i=-2;i<=2;i++){
    const d=flat(i,0,i?[]:barriers)
    d.streets=streetPatch(ways,centerBox(d.origin,64))
    d.streets.residents=910
    adjust?.(d)
    g.integrate(d)
  }
  g.readyAtSpawn(!!options.saved)
  return g
}
function tick(g,n=1,step=.05){
  for(let i=0;i<n;i++){
    g.time+=step
    g.traffic.update(g,step)
  }
}
function car(g){
  assert.equal(g.traffic.people.size,0)
  assert.equal(g.traffic.cars.size,1)
  return [...g.traffic.cars.values()][0]
}

test('ordinary game modes have neither ambient cars nor a pavement crowd, even on a commuter street',()=>{
  for(const options of [{},{mode:'explore'},{mode:'horde'},{benchmark:true}]){
    const g=street(options)
    tick(g,50*20)
    assert.equal(g.traffic.people.size,0)
    assert.equal(g.traffic.cars.size,0)
    if(g.mode!=='survival'||g.benchmark){
      assert.equal(g.traffic.requestGetaway(g),false)
      tick(g,180*20)
      assert.equal(g.traffic.cars.size,0)
    }
  }
})

test('the first chance is seeded, only runs outdoors, and is followed by a long saved cooldown',()=>{
  const g=street(),h=street()
  const due=g.traffic.snapshot().getawayDue
  assert.ok(due>=80&&due<=1500)
  assert.equal(due,h.traffic.snapshot().getawayDue)
  g.room={id:'warehouse'}
  tick(g,60*20)
  g.room=null
  g.firstVisit='metro-outbreak'
  tick(g,60*20)
  g.firstVisit=null
  const mission=g.mission
  g.mission={phase:relayStages.defend}
  tick(g,60*20)
  g.mission=mission
  assert.equal(g.traffic.snapshot().getawayDue,due)
  tick(g,Math.ceil(due*20)+1)
  tick(h,Math.ceil(due*20)+1)
  assert.deepEqual(car(g).p,car(h).p)
  assert.equal(car(g).id,car(h).id)
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  assert.ok(saved.roadLife.getawayDue>=899&&saved.roadLife.getawayDue<=1500)
  assert.equal(street({saved}).traffic.snapshot().getawayDue,saved.roadLife.getawayDue)
})

test('a scheduled getaway waits for a community instead of conjuring a pack on a forest road',()=>{
  const g=street({},[],undefined,d=>{
    d.streets.residents=0
    d.env={biome:'forest'}
  })
  g.clock=1300
  g.horde.seedArea()
  const visitors=g.enemies.slice()
  assert(0<visitors.length&&visitors.length<=3)
  g.traffic.due=.01
  tick(g,120)
  assert(!g.traffic.escape)
  assert.deepEqual(g.enemies,visitors)
  assert.equal(g.traffic.sim.attempt,0)
  assert.equal(g.traffic.snapshot().getawayDue,0)
  g.space.get(g.p).streets.residents=72
  tick(g,48)
  assert(g.traffic.escape)
  assert(g.enemies.length>=18)
  assert(visitors.every(z=>g.enemies.includes(z)))
})

test('early sightings are exceptional across runs and even a requested chase waits out an active defence',()=>{
  const g=street(),first=[]
  for(let nonce=0;nonce<1000;nonce++){
    const roads=new RoadLife({seedInt:g.seedInt,mode:'survival',nonce,vehicles:{}})
    first.push(roads.snapshot().getawayDue)
  }
  assert.ok(first.every(t=>t>=80&&t<=1500))
  const early=first.filter(t=>t<=120).length
  assert.ok(early>=10&&early<=50,early+' early encounters in 1000 runs')
  assert.ok(first.filter(t=>t>=1200).length>150)
  g.mission={phase:relayStages.defend}
  assert(g.traffic.requestGetaway(g))
  tick(g,30*20)
  assert.equal(g.traffic.cars.size,0)
  g.mission.phase=relayStages.answer
  tick(g)
  assert.ok(car(g).getaway)
})

test('one fast car approaches along loaded lane seams, brakes beside the survivor and pulls away',()=>{
  const g=street(),calls=[],sounds=[]
  g.p=[-22,4]
  g.getawayPursuit=(v,first)=>{
    assert.equal(g.space.decks.get(v.id)?.v,v)
    calls.push({first,t:g.time,trail:g.traffic.trail(v)})
  }
  g.sound=(...args)=>sounds.push(args)
  assert.equal(g.traffic.requestGetaway(g),true)
  const v=car(g),x=v.p.slice()
  assert(v.getaway&&v.traffic&&v.driverHP===100&&v.v>=14)
  assert.equal(g.traffic.requestGetaway(g),false)
  assert.equal(g.vehicles[v.id],undefined)
  assert(dist(v.p,g.p)>=49&&dist(v.p,g.p)<=60)
  assert(dot(sub(g.p,v.p),v.u)>0)
  assert.equal(calls.length,1)
  assert.equal(calls[0].first,true)
  assert.ok(calls[0].trail.length>=8)
  for(const [i,p] of calls[0].trail.entries()){
    assert(g.space.get(p))
    assert(dot(sub(p,x),v.u)<-4)
    if(i)assert(dist(calls[0].trail[i-1],p)<4)
  }
  const seams=new Set([tileAt(x)])
  let slow=0,escaped=false,side=0
  for(let i=1;i<=500;i++){
    tick(g)
    assert.equal(g.traffic.cars.get(v.id),v)
    seams.add(tileAt(v.p))
    side=Math.max(side,Math.abs(v.p[1]-x[1]))
    if(v.v<=4&&dist(v.p,g.p)<8)slow++
    if(slow&&v.v>14&&dot(sub(v.p,g.p),v.u)>16){escaped=true;break}
  }
  assert(side>.23,'the driver steers across the lane')
  assert(slow>=40,'a real chance to reach the door')
  assert(escaped)
  assert.ok(seams.size>=2)
  assert.equal(calls.filter(c=>c.first).length,1)
  assert.ok(calls.length>=7)
  assert.equal(sounds.filter(([id,,,,car])=>id==='getawayHorn'&&car===v).length,1)
})

test('at capacity a chase waits for enough local pursuers without spending a plate or a cooldown',()=>{
  const g=street({},[],[line('east',[[-320,0],[320,0]],{highway:'primary',oneway:'yes'})])
  const pool=g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>
    infected('far/'+i,[140+i%16,35+Math.floor(i/16)],i))
  for(let i=0;i<15;i++)pool[i].p=[-73-i%8*1.2,1+Math.floor(i/8)]
  let checks=0
  Object.defineProperty(pool.at(-1),'resident',{get(){checks++;return false}})
  const roads=g.traffic
  roads.due=.01
  tick(g)
  assert.ok(checks>0&&checks<=6)
  const first=checks
  tick(g,160)
  assert.equal(checks,first,'no repeated horde survey while the approach is deferred')
  assert.equal(roads.cars.size,0)
  assert.equal(roads.sim.serial,0)
  assert.equal(roads.sim.attempt,0)
  assert.equal(roads.snapshot().getawayDue,0)
  assert(!g.raids.notice)
  assert(!pool.some(z=>z.chasing))
  pool[15].p=[-82,3]
  for(let i=0;i<50&&!roads.escape;i++)tick(g)
  const v=car(g)
  assert.equal(v.id,'street/1')
  assert.equal(roads.sim.travellers[0].metres,0)
  assert.ok(dist(v.p,g.p)>=49&&dist(v.p,g.p)<=60)
  assert.equal(g.enemies,pool)
  assert.equal(pool.length,MAX_INFECTED)
  assert.deepEqual(pool.filter(z=>z.chasing==='chase/'+v.id),pool.slice(0,16))
  assert.equal(g.raids.notice.phase,'chase')
  assert(roads.snapshot().getawayDue>=900)
})

test('restoring a pre-overhaul street retires the commuter roster and reserves its registration numbers',()=>{
  const old=street(),sim=old.traffic.sim
  for(const walk of [false,true]){
    const edge=[...old.traffic.net.edges.values()].find(e=>e.walk===walk)
    sim.enter(edge,12)
  }
  const saved=old.snapshot()
  saved.roadLife=sim.snapshot()
  assert.ok(validStreetSnapshot(saved.roadLife))
  const resumed=street({saved:validateSurvivor(structuredClone(saved))})
  assert.equal(resumed.traffic.people.size+resumed.traffic.cars.size,0)
  assert(resumed.traffic.requestGetaway(resumed))
  assert.equal(car(resumed).id,'street/3')
})

async function portable(g){
  const progress=validateSurvivor(structuredClone(g.snapshot()))
  const archive=await saveWorld(new World(g.seed),{progress})
  const saved=await readWorldSave(archive)
  return validateSurvivor(saved.progress,saved.seed)
}

test('an injured fleeing driver and the precise speeding route survive a file save, then coast after a lethal shot',async()=>{
  const g=street()
  g.traffic.requestGetaway(g)
  tick(g,4)
  const v=car(g)
  assert.ok(v.v>g.traffic.sim.travellers[0].edge.limit)
  assert(!hitGetaway(g,{...v},99))
  assert(!hitGetaway(g,v,NaN))
  assert(hitGetaway(g,v,38))
  assert.equal(v.driverHP,62)
  const saved=await portable(g)
  const h=street({saved}),w=car(h)
  assert.equal(w.id,v.id)
  assert.equal(w.driverHP,62)
  assert.equal(w.v,v.v)
  assert.deepEqual(w.p,v.p)
  assert.deepEqual(h.traffic.trail(w),g.traffic.trail(v))
  tick(g,8)
  tick(h,8)
  assert.deepEqual(w.p,v.p)
  const out=[]
  h.getawayDriverOut=(car,pose,kind,hp,visitor)=>{
    assert.equal(h.space.decks.get(car.id).v,car)
    assert.equal(h.vehicles[car.id],car)
    out.push({pose,kind,hp,visitor})
  }
  const initial=w.p.slice()
  assert(hitGetaway(h,w,100,true))
  assert(!hitGetaway(h,w,100))
  assert(!carjack(h,w))
  assert(!h.traffic.cars.has(w.id)&&!h.traffic.sim.travellers.length)
  assert(!w.traffic&&!w.getaway&&!w.driverHP&&!w.incident&&w.modified)
  assert.equal(w.hp,100)
  assert.equal(out.length,1)
  assert.equal(out[0].kind,'dead')
  assert.equal(out[0].hp,62)
  assert.equal(out[0].visitor,true)
  const {p,y}=out[0].pose
  assert.ok(dist(initial,p)>1&&!h.space.solid(p,y,.33))
  assert.equal(h.rolling.get(w.id),w)
  const resumed=street({saved:await portable(h)}),rolling=resumed.vehicles[w.id]
  assert.equal(resumed.rolling.get(w.id),rolling)
  assert.equal(rolling.v,w.v)
  assert.equal(resumed.traffic.cars.size,0)
  for(let i=0;i<160;i++){
    looseStep(h,.05)
    looseStep(resumed,.05)
  }
  assert.deepEqual(rolling.p,w.p)
  assert.ok(dist(initial,w.p)>5)
  assert.equal(w.v,0)
  assert(!w.rolling)
  const again=street({saved:await portable(h)})
  assert.equal(again.traffic.cars.size,0)
  assert.deepEqual(again.vehicles[w.id].p,w.p)
  assert.equal(again.space.decks.get(w.id).v,again.vehicles[w.id])
  assert(again.traffic.requestGetaway(again))
  assert.notEqual(car(again).id,w.id)
})

function byDoor(v,sign=1){
  const [x,,z]=driverMount(v)
  return add(add(v.p,v.u,x),normal(v.u),Math.sign(z)*sign*1.65)
}

test('brake lights, hazards and revs signal the opening, then clear on a restart or a theft',()=>{
  const g=street()
  g.traffic.requestGetaway(g)
  const v=car(g)
  assert.notEqual(v.signal,2)
  tick(g,150)
  assert.ok(v.v<4&&v.brake&&v.signal===2)
  const start=v.signalStart,now=g.time
  const rates=Array.from({length:40},(_,i)=>{
    g.time=now+i*.05
    const mix=trafficMix(g)
    assert.equal(mix.length,1)
    return mix[0].rate
  })
  g.time=now
  assert.ok(Math.max(...rates)-Math.min(...rates)>.14)
  tick(g,6)
  assert.equal(v.signalStart,start)
  const h=street({saved:validateSurvivor(structuredClone(g.snapshot()))})
  tick(h,2)
  const w=car(h)
  assert.equal(w.signal,2)
  h.p=byDoor(w)
  assert.ok(carjack(h,w))
  assert.equal(w.signal,0)
  assert.equal(trafficMix(h).length,0)
  tick(g,120)
  assert.ok(v.v>5)
  assert.notEqual(v.signal,2)
})

test('carjacking requires a reachable driver door, slow speed and an unobstructed landing',async()=>{
  const g=street()
  g.traffic.requestGetaway(g)
  const v=car(g),p=g.p
  g.p=byDoor(v)
  assert(!canCarjack(g,v))
  g.p=p
  tick(g,150)
  assert.ok(v.v>0&&v.v<4)
  g.p=byDoor(v,-1)
  assert(!canCarjack(g,v))
  g.p=byDoor(v)
  g.y=4
  assert(!canCarjack(g,v))
  g.y=v.y
  const solid=g.space.solid
  g.space.solid=()=>true
  assert(!driverExit(g,v))
  assert(!carjack(g,v))
  assert(!recoverGetaway(g,v,'flee'))
  assert(!g.traffic.recover(g,v,'collision'))
  assert.equal(car(g),v)
  g.space.solid=solid
  assert.ok(canCarjack(g,v))
  assert(!canCarjack(g,{...v}))
  const exit=driverExit(g,v),out=[]
  g.getawayDriverOut=(v,pose,kind,hp)=>out.push({id:v.id,pose,kind,hp})
  assert(hitGetaway(g,v,27))
  assert(carjack(g,v))
  assert(!carjack(g,v))
  assert.notEqual(v.traffic,true)
  assert.equal(g.driving,v.id)
  assert.equal(g.vehicles[v.id],v)
  assert.equal(g.space.decks.get(v.id).v,v)
  assert.deepEqual(out,[{id:v.id,pose:exit,kind:'carjack',hp:73}])
  assert.equal(g.rolling.size,0)
  const saved=await portable(g)
  assert.deepEqual(saved.roadLife.agents,[])
  const restored=street({saved})
  assert.equal(restored.driving,v.id)
  assert.equal(restored.traffic.cars.size,0)
  assert.equal(restored.vehicles[v.id].variant,v.variant)
})

test('a blocked body drop still retires a dead driver, never a living one',()=>{
  const g=street(),out=[]
  g.traffic.requestGetaway(g)
  const v=car(g)
  g.space.solid=()=>true
  g.getawayDriverOut=(v,pose,kind)=>out.push({pose,kind})
  assert(hitGetaway(g,v,100))
  assert.deepEqual(out,[{pose:undefined,kind:'dead'}])
  assert.equal(g.vehicles[v.id],v)
})

test('the car takes throttle immediately while the former driver catches their step and runs clear',()=>{
  for(const rate of [30,120]){
    const g=street()
    assert(g.traffic.requestGetaway(g,{showcase:true}))
    const v=car(g)
    tick(g,114)
    g.updateContext()
    assert.equal(g.prompt?.action,'carjack')
    g.interact()
    const a=g.raids.actors.get('driver/'+v.id),start=a.p.slice()
    assert.equal(g.driving,v.id)
    assert.equal(a.speed,0)
    assert(a.pitch>.7)
    for(let i=0;i<rate;i++){
      g.update(1/rate,{w:true})
      assert.equal(g.driving,v.id)
      assert(!g.space.solid(a.p,a.y,.335,1.77),'live car clearance at step '+i)
      assert.equal(a.y,g.space.ground(a.p,a.y))
      assert(a.hp>0)
      if(i<rate*.3)assert(a.speed<2)
      if(i===Math.ceil(rate*.3))assert(v.v>.1)
    }
    assert(v.v>1)
    assert(a.speed>4.7)
    assert.equal(a.pitch,0)
    assert(dist(a.p,start)>2&&dist(a.p,start)<3)
  }
})

test('a driver ejected from a stolen car keeps their identity and wounds after a checkpoint',async()=>{
  const g=street()
  assert(g.traffic.requestGetaway(g,{showcase:true}))
  const v=car(g),driver='driver/'+v.id
  assert(hitGetaway(g,v,18))
  tick(g,114)
  const threatened=driverExit(g,v)
  const infected={hp:90,p:threatened.p,floorY:threatened.y}
  g.enemies.push(infected)
  assert(dist(driverExit(g,v).p,threatened.p)>.72)
  g.enemies.pop()
  g.updateContext()
  assert.equal(g.prompt?.action,'carjack')
  g.interact()
  const person=g.raids.actors.get(driver)
  assert.equal(g.driving,v.id)
  assert.equal(person.hp,82)
  assert.equal(person.state,'flee')
  g.raids.update(.27)
  const resumed=street({saved:await portable(g)})
  assert.equal(resumed.traffic.cars.size,0)
  assert.equal(resumed.driving,v.id)
  assert.equal(resumed.raids.actors.get(driver).hp,82)
  assert.equal(resumed.raids.actors.get(driver).state,'flee')
  resumed.raids.update(.03)
  assert(Math.abs(resumed.raids.actors.get(driver).pitch-(person.pitch-.03))<1e-6)
  assert.equal(resumed.stats.carjacks,1)
})

test('a long pursuit stays live at speed beside a spectator and retires beyond the last viewer',()=>{
  const g=street(),calls=[]
  g.getawayPursuit=(v,first)=>calls.push(first)
  assert(g.traffic.requestGetaway(g))
  const v=car(g)
  g.traffic.escape.age=119.9
  tick(g)
  assert.ok(v.v>12&&v.getaway)
  g.p=[220,4]
  g.metroParty=new Map([['host',g],['guest',{p:[-44,12],y:0}]])
  tick(g,32)
  assert.equal(car(g),v)
  assert.deepEqual(calls,[true,false,false])
  g.metroParty.delete('guest')
  tick(g)
  assert.equal(g.traffic.cars.size,0)
  assert.equal(g.traffic.snapshot().agents.length,0)
  assert.equal(g.vehicles[v.id],undefined)
  assert.equal(g.space.decks.has(v.id),false)
})

test('the seated driver hit volume uses the same suspension and right-side mount as the visual',()=>{
  const g=street()
  g.traffic.requestGetaway(g)
  const v=car(g),[x,y,z]=driverMount(v)
  Object.assign(v,{bank:0,pitch:0,ride:.12})
  const target=getawayDriver(v)
  assert.equal(target.id,v.id)
  assert.equal(target.radius,.17)
  assert.ok(dist(target.p,add(add(v.p,v.u,x+.055),normal(v.u),z))<1e-8)
  assert.ok(Math.abs(target.base-v.y-.12-y)<1e-8)
  assert.ok(Math.abs(target.y-target.base-.61)<1e-8)
  v.bank=.18;v.pitch=.1
  const rolled=getawayDriver(v)
  assert(rolled.y>rolled.base+.55)
  assert(dist(target.p,rolled.p)>.1)
})

test('bad pursuit metadata cannot hide inside an otherwise valid street snapshot',()=>{
  const g=street()
  g.traffic.requestGetaway(g)
  const saved=g.snapshot()
  for(const change of [
    (a,r)=>r.getawayDue=-1,(a,r)=>r.getawayDue=1501,
    a=>a.getaway.hp=0,a=>a.getaway.hp=1.25,a=>a.getaway.age=121,a=>a.getaway.goal=1e8,
    a=>a.getaway.pause=NaN,a=>a.walk=true,a=>a.incident='breakdown',
    (a,r)=>{r.serial++;r.agents.push({...a,id:'street/2'})}
  ]){
    const s=structuredClone(saved),r=s.roadLife
    change(r.agents[0],r)
    assert.throws(()=>validateSurvivor(s))
  }
})

test('the chase waits for the survivor to leave cover and look away from an exposed road',()=>{
  const g=street({},[],[line('east',[[-320,0],[320,0]],{highway:'primary',oneway:'yes'})])
  g.room={id:'warehouse'}
  assert(g.traffic.requestGetaway(g))
  tick(g,3)
  assert.equal(g.traffic.cars.size,0)
  g.room=null
  g.aim={p:g.p,y:g.y+1.45,axis:[-1,0,0]}
  tick(g)
  assert.equal(g.traffic.cars.size,0)
  g.aim.axis=[1,0,0]
  tick(g,42)
  const v=car(g)
  assert.ok(dist(v.p,g.p)>48)
  assert(dot(v.u,sub(g.p,v.p))>0)
  assert.equal(v.getaway,true)
  const h=street({rules:{population:0}})
  tick(h,180*20)
  assert.equal(h.traffic.cars.size,0)
})

test('only an offline launch before the first camera can stage an approaching car close by',async()=>{
  const g=street()
  assert(g.traffic.requestGetaway(g,{showcase:true}))
  const v=car(g)
  assert.ok(dist(g.p,v.p)>30&&dist(g.p,v.p)<34)
  assert.ok(v.v>15&&v.v<17)
  tick(g,28)
  assert(hitGetaway(g,v,11))
  const h=street({saved:await portable(g)})
  assert.deepEqual(car(h).p,v.p)
  assert.equal(car(h).driverHP,89)
  tick(h,90)
  assert(canCarjack(h,car(h)))
  for(const flags of [{aim:{p:[0,4],y:1.5,axis:[1,0,0]}},{tick:1},{metroParty:new Map()}]){
    const live=Object.assign(street(),flags)
    assert(live.traffic.requestGetaway(live,{showcase:true}))
    assert(dist(live.p,car(live).p)>=48)
  }
})

test('a blocked driver respects solid walls, stops and flees through a clear door',()=>{
  const g=street({},[{a:[-24,-8],b:[-24,8],r:.2,y:0,h:2.5}])
  const out=[]
  g.getawayDriverOut=(v,pose,kind,hp)=>out.push({pose,kind,hp})
  assert(g.traffic.requestGetaway(g))
  const v=car(g)
  assert(v.p[0]<-45)
  for(let i=0;i<1250&&v.getaway;i++){
    tick(g)
    assert(v.p[0]<-26.35,'the front of the body must stay behind the barrier')
  }
  assert.equal(out.length,1)
  assert.equal(out[0].kind,'flee')
  assert.ok(out[0].pose?.p[0]<-24)
  assert.equal(out[0].hp,100)
  assert.equal(g.vehicles[v.id],v)
  assert(!g.traffic.cars.has(v.id))
  assert.equal(v.v,0)
})

test('a getaway runs lights on its own route without changing the street map or its collision rules',()=>{
  const signal={phase:'red'},patches=[]
  const g=street({},[],undefined,d=>{
    patches.push(d.streets)
    for(const l of d.streets.lanes)l.forward=signal
  })
  assert(patches.every(p=>p.lanes.every(l=>l.forward===signal)))
  assert([...g.traffic.net.edges.values()].every(e=>!e.signal))
  g.traffic.requestGetaway(g)
  tick(g,160)
  assert(canCarjack(g,car(g)))
})

test('collision ownership and interrupted streaming cannot duplicate a driver or spend the same car twice',()=>{
  const g=street(),out=[]
  g.getawayDriverOut=(v,pose,kind,hp)=>out.push([v.id,kind,hp,pose])
  g.traffic.requestGetaway(g)
  const v=car(g)
  hitGetaway(g,v,19)
  const saved=structuredClone(g.snapshot())
  assert(g.traffic.recover(g,v,'collision'))
  assert(!g.traffic.recover(g,v,'collision'))
  assert.equal(out.length,1)
  assert.deepEqual(out[0].slice(0,3),[v.id,'flee',81])
  assert.equal(v.incident,'collision')
  assert.equal(g.vehicles[v.id],v)
  assert.equal(g.traffic.snapshot().agents.length,0)
  const r=saved.roadLife
  r.agents[0].edge='different/sector'
  const h=street({saved:validateSurvivor(saved)})
  assert.equal(h.traffic.cars.size,0)
  assert.equal(h.traffic.snapshot().agents[0].getaway.hp,81)
  tick(h,9*20)
  assert.equal(h.traffic.snapshot().agents.length,0)
  assert(h.traffic.requestGetaway(h))
  assert.notEqual(car(h).id,v.id)
})

test('the real Marham Road visit brings the horde and driver door into reach at the same location',()=>{
  // Generate the actual street topology for this approach only, without
  // regenerating every building, interior and parked car in the district.
  const seed='Halcyon',p=[-20.96,-30.02],yaw=-.4633
  const features=new World(seed).query(centerBox([-64,-64],176),19)
  const g=new Game({seed,p,yaw,centre:[0,0],town:'Northwick'})
  for(const [i,j] of [[0,0],[0,-1],[-1,-1]]){
    const d=flat(i,j),area=centerBox(d.origin,64),clip=pad(area,48)
    d.streets=streetPatch(features.filter(f=>hits(clip,f.box)),area)
    g.integrate(d)
  }
  // Keep the emergency starter vehicle away from the tested lane.
  g.vehicles.parked={id:'parked',type:'car',model:1,p:[38,-15],u:[1,0],yaw:Math.PI/2,y:0,v:0,hp:100,fuel:30}
  g.readyAtSpawn()
  assert(g.traffic.requestGetaway(g,{showcase:true}))
  const v=car(g)
  assert.equal(g.traffic.sim.travellers[0].edge.name,'Marham Road')
  assert.equal(tileAt(v.p),'0:0')
  assert.ok(dist(g.p,v.p)>30&&dist(g.p,v.p)<34)
  assert(g.traffic.trail(v).some(p=>tileAt(p)==='0:-1'))
  assert(g.traffic.trail(v).every(p=>g.space.get(p)))
  assert.ok(g.enemies.filter(z=>z.group==='chase/'+v.id).length>=18)
  tick(g,115)
  assert.equal(tileAt(v.p),'0:0')
  g.updateContext()
  assert.equal(g.prompt?.action,'carjack')
  assert.ok(canCarjack(g,v))
  g.interact()
  assert.equal(g.driving,v.id)
})

test('retiring a frozen local event on sector unload preserves a projected same-plate driver',()=>{
  const g=street(),roads=g.traffic
  roads.requestGetaway(g)
  const own=car(g),hidden=roads.cars
  assert(hitGetaway(g,own,32))
  const replica={...own,driverHP:12}
  roads.cars=new Map([[replica.id,replica]])
  g.trafficReplica=true
  assert.equal(roads.snapshot().agents[0].getaway.hp,68)
  assert.equal(roads.retireGetaway('street/999'),false)
  roads.detach(tileAt(own.p))
  assert.equal(hidden.size,0)
  assert.equal(roads.escape,null)
  assert.equal(roads.snapshot().agents.length,0)
  assert.equal(roads.cars.get(own.id),replica)
  assert.equal(replica.driverHP,12)
})
