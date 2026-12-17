import {test} from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input,advance} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {checkpoint,restoreCheckpoint} from '../src/coop-save.js'
import {pose,PeerMotion} from '../src/coop-session.js'
import {PeerView} from '../src/peer-view.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {importOptions} from '../src/run-session.js'
import {tickBoard} from '../src/boarding.js'
import {Game} from '../src/game.js'
import {buildOrder,orderCode,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {cycles,isBike,isPedal} from '../src/cycles/catalogue.js'
import {cycleSample} from '../src/cycles/sound.js'
import {toggleTelemetry} from '../src/motor-service.js'
import {driveReadout,restoreRuns} from '../src/road-tests.js'
import {bikeInstruments,bikeKeys,rideDisplay} from '../src/cycles/hud.js'
import {reserveCycle,parkCycles} from '../src/cycles/street.js'
import {spawnCar} from '../src/exploration-cars.js'
import {shiftGear} from '../src/gearbox.js'
import {luggageLimit,estimate} from '../src/garage.js'
import {motorPanel,motorInput,motorAction} from '../src/motor-panel.js'
import {dist,normal,add,facing} from '../src/geo.js'
import {parked} from '../src/vehicle-surface.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {hitchGuide,vacantHitch} from '../src/tow.js'
import {carName} from '../src/motor-record.js'

function ride(key='citybike',tiles=1,seed='10',solids=[]){
  const g=world({mode:'explore'},flat(0,0,solids)),order=buildOrder(seed,key)
  for(let i=0;i<tiles;i++)g.integrate(flat(0,-1-i))
  const lane={p:[[0,64],[0,-128*tiles-62]],tags:{highway:'motorway',width:'114'}}
  for(const d of g.space.sectors.values())d.roads.push(lane)
  const {v,error}=spawnCar(g,order.variant,order.scheme,orderCode(order),'stand')
  assert(!error,error)
  const p=coachPlan(v)
  assert.equal(p.key,key)
  assert.equal(isBike(v),true)
  assert.equal(isPedal(v),p.pedal)
  g.updateContext()
  assert.equal(g.prompt?.item,v,key)
  assert.match(g.prompt.label,/Ride/)
  assert(!parked(g.space.decks.get(v.id),null))
  g.interact()
  assert.equal(g.driving,v.id)
  assert(g.board?.bike)
  tickBoard(g,input,3)
  assert.equal(g.board,null)
  const go=(s,cmd={},rate=60)=>{
    for(let i=0;i<Math.round(s*rate);i++){
      g.time+=1/rate;g.tick++
      g.motor({...input,...cmd},1/rate)
    }
  }
  return {g,v,p,go}
}

test('every catalogue bike mounts, moves on its real axles, leans, brakes and parks',()=>{
  for(const {key,name,pedal} of cycles){
    const {g,v,p,go}=ride(key)
    assert.equal(carName(v),name)
    assert.deepEqual(footprint(v),g.space.decks.get(v.id).offset?
      {w:p.L,d:p.w+p.left,h:p.top,offset:p.offset}:{w:p.L,d:p.w*2,h:p.top})
    assert.equal(luggageLimit(v),p.capacity)
    assert.equal(vacantHitch(g,v),false)
    assert(!hitchGuide(g,v))
    assert(g.carRestWarning)
    go(1.4,{w:true})
    assert(g.speed>1&&v.metres>1&&v.travel>1&&v.gear>0,key)
    assert.equal(v.fuel===100,pedal)
    assert.equal(dist(g.p,v.p),0)
    g.interact()
    assert.equal(g.driving,v.id)
    go(.25,{d:true,w:true})
    assert(v.yaw>0&&v.wheelAngle>0,key)
    assert.equal(v.bank>0,!p.sidecar)
    assert(v.p[0]>0)
    assert(v.v*3.6<=p.max*1.1)
    const ui=bikeInstruments(g,v)+bikeKeys(g,v)
    assert.match(ui,pedal?/Pedal/:/Throttle/)
    assert(!/NaN|undefined|Handbrake/.test(ui))
    go(2.65,{jump:true})
    assert.equal(v.v,0)
    assert(Math.abs(v.bank)<.002)
    g.interact()
    assert.equal(g.driving,null,key)
    assert(v.parked&&v.modified&&!v.headlights)
    assert(!g.space.solid(g.p,g.y))
    assert(!g.space.water(g.p,g.y))
    assert(g.space.solid(v.p,v.y))
  }
})
test('cruising, sprinting, coasting and gear selection are distinct for pedals and engines',()=>{
  for(const key of ['citybike','mountain','roadcycle','cargo']){
    const {g,v,go,p}=ride(key,3)
    go(14,{w:true})
    const cruise=v.v,start=g.stamina
    assert(cruise>4.75&&v.rpm>60&&v.pedalling&&v.gear>1,key)
    go(5,{w:true,run:true})
    assert(v.sprinting&&g.stamina<start-20&&v.v>cruise*1.1)
    const phase=v.crank,d=v.travel,reserve=g.stamina
    go(.8)
    assert.equal(v.crank,phase)
    assert(v.travel>d&&g.stamina>reserve&&!v.sprinting&&!v.pedalling)
    assert.equal(v.fuel,100);assert.equal(v.fuelLog,undefined)
    assert(g.stats.cycled>0&&!g.stats.driven)
    assert(shiftGear(g))
    const gear=v.manual
    assert(shiftGear(g,-1))
    go(.16,{w:true})
    assert.equal(v.gear,gear-1);assert(shiftGear(g));assert.equal(v.manual,0)
    assert(!g.serviceVehicle('fuel'))
    assert.equal(estimate(g,{v,stock:{},boot:{}},'fill').error,'Unavailable for this bike')
    assert.equal(g.bootSource(),undefined)
    assert.equal(p.pedal,true)
  }
  for(const key of ['fixed','trackcycle','bmx','electric','scooter']){
    const {g,v,p,go}=ride(key)
    assert(!shiftGear(g))
    go(2,{w:true});const before=v.crank;go(.3)
    assert.equal(v.crank!==before,p.fixed)
    assert(!p.electric||!v.fuelLog)
  }
  const {go,v,g}=ride('superbike',8)
  go(6,{w:true})
  assert(g.speed>33&&v.rpm>6000&&v.gear>2&&v.fuelLog.litres>0)
  assert(shiftGear(g))
  const top=v.manual
  assert(!shiftGear(g,-1))
  assert.equal(v.manual,top)
  go(6,{jump:true})
  v.fuel=0
  go(2,{w:true})
  assert.equal(v.v,0)
  go(1,{s:true})
  assert(v.pushing&&v.v<0)
})
test('electric bikes recover part of a stop and can take a spare battery on the road',()=>{
  for(const key of ['electric','escooter']){
    const {g,v,go}=ride(key,6)
    v.fuel=76
    go(4,{w:true})
    const before=v.fuel
    assert(before<76&&v.regen===0)
    go(.3,{jump:true})
    assert(v.regen>0&&v.fuel>before,key)
    assert.match(bikeInstruments(g,v),/Regen/)
    go(5,{jump:true})
    assert(v.fuel<76&&v.fuel>before&&v.regen===0)
    const stopped=v.fuel
    go(1,{jump:true})
    assert.equal(v.fuel,stopped)
    const hold={vehicle:v.id},bin=g.cache['boot/'+v.id]={cell:1}
    delete g.bag.cell
    v.fuel=0
    go(1,{w:true})
    assert.equal(v.v,0)
    assert(!g.serviceVehicle('fuel',hold))
    assert(g.serviceVehicle('cell',hold))
    assert(!bin.cell)
    assert.equal(v.fuel,100)
    g.bag.cell=1
    assert(!g.serviceVehicle('cell'))
    assert.equal(g.bag.cell,1)
    assert.equal(v.fuelLog,undefined)
  }
  for(const key of ['citybike','chopper']){
    const {g,v}=ride(key)
    g.bag.cell=1
    v.fuel=38;v.hp=37
    assert(!g.serviceVehicle('cell'))
    assert.equal(v.hp,37)
    assert.equal(v.fuel,38)
    assert.equal(g.bag.cell,1)
  }
})
test('pedalling against a grade costs stamina, downshifts and releases on the descent',()=>{
  const flat=ride('roadcycle',3),up=ride('roadcycle',3),down=ride('roadcycle',3)
  const start=flat.v.p[1]
  for(const [t,g] of [[up,.14],[down,-.14]]){
    t.g.space.height=q=>(start-q[1])*g
    t.go(8,{w:true})
  }
  flat.go(8,{w:true})
  assert(up.v.pitch>.13&&down.v.pitch<-.13)
  assert(up.v.v<flat.v.v&&flat.v.v<down.v.v)
  assert(up.v.gear<flat.v.gear)
  assert(up.g.stamina<flat.g.stamina-19)
  const previous=down.v.v
  down.go(1)
  assert(down.v.v>previous&&!down.v.pedalling)
  up.go(11,{w:true,run:true})
  assert(up.g.exhausted&&!up.v.sprinting)
  up.go(3.2)
  assert(!up.g.exhausted&&up.g.stamina>21)
})
test('bicycle cadence, acceleration and steering agree at 30, 60 and 144 Hz',()=>{
  for(const key of ['roadcycle','mountain','bmx','superbike','outfit']){
    const runs=[]
    for(const rate of [30,60,144]){
      const {v,go}=ride(key,3)
      go(3,{w:true},rate)
      go(.5,{w:true,d:true},rate)
      go(.5,{},rate)
      runs.push({p:v.p,bank:v.bank,yaw:v.yaw,travel:v.travel})
    }
    for(const v of runs.slice(1)){
      assert(dist(runs[0].p,v.p)<.47,key)
      assert(Math.abs(v.bank-runs[0].bank)<.012)
      assert(Math.abs(v.yaw-runs[0].yaw)<.017)
    }
  }
})
test('hard stops do not tunnel through thin walls, enter water or leave streamed terrain',()=>{
  const wall={a:[-6,-19],b:[6,-19],y:0,h:2.1,r:.014}
  const {v,p,go}=ride('superbike',0,'wall',[wall])
  v.v=68;go(.5,{w:true},30)
  assert(v.p[1]>-19+p.F-.05&&v.hp<100)
  const before=v.p.slice()
  go(1.1,{s:true})
  assert(v.p[1]>before[1]+.3)
  const wet=ride('mountain',0)
  wet.g.space.water=q=>q[1]<-6
  wet.go(4,{w:true,run:true},30)
  assert(wet.v.p[1]>-6+wet.p.front)
  const edge=ride('superbike',0)
  edge.go(6,{w:true},30)
  assert(edge.g.waitingTerrain&&edge.v.p[1]>-64)
})
test('cycle and motorcycle timers store the correct launches, standing starts and stops',()=>{
  for(const [key,duration,limit,distance] of [['citybike',18,20,100],['superbike',11,50,400]]){
    const {g,v}=ride(key,10)
    const previous=g.telemetry
    assert(toggleTelemetry(g))
    assert(g.bikeTelemetry)
    assert.equal(g.telemetry,previous)
    advance(g,.4,{w:true,run:true},30)
    assert(driveReadout(g.roadClock).includes('0–'+limit+' km/h'))
    const markup=rideDisplay(v,g.roadClock)
    assert(markup.includes('Gradient')&&!/NaN|undefined/.test(markup))
    advance(g,duration,{w:true,run:true},30)
    assert(v.runs.launch.value>0&&v.runs.launch.value<v.runs.sprint.value)
    assert(!v.runs.drift)
    const points=v.runs.sprint.line
    assert(points.length<=64&&Math.abs(dist(points[0],points.at(-1))-distance)<.02)
    assert(driveReadout(g.roadClock).includes(distance+' m sprint'))
    advance(g,6,{jump:true},30)
    assert(v.runs.braking.value>1)
    const saved={...v,runs:structuredClone(v.runs)}
    restoreRuns(saved)
    assert.deepEqual(Object.keys(saved.runs).sort(),['braking','launch','sprint'])
    assert.equal(saved.runs.sprint.value,v.runs.sprint.value)
    assert(toggleTelemetry(g))
    assert(!g.bikeTelemetry)
  }
})
test('profile, pedal phase, lean and open luggage survive saving mid-ride and parking',()=>{
  const {g,v,p}=ride()
  v.fuel=0
  const bag=g.boot()
  assert.equal(bag.capacity,p.capacity)
  assert(bag.name.includes('basket'))
  g.give('water',1)
  assert(g.transfer(bag,'water',1,true))
  advance(g,1.12,{w:true})
  advance(g,.27,{w:true,d:true})
  assert(g.driving&&v.v>1&&v.bank>.03&&v.crank)
  assert.equal(g.roadClock.v,v)
  assert(g.roadClock.sprint&&!g.roadClock.drift)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const copy=world({saved})
  copy.readyAtSpawn(true)
  const b=copy.vehicles[copy.driving]
  assert.equal(b.id,v.id)
  assert.equal(b.crank,v.crank)
  assert.equal(b.bank,v.bank)
  assert.deepEqual(coachPlan(b).kit,p.kit)
  advance(copy,.18,{w:true})
  assert(b.travel>v.travel)
  advance(copy,2,{jump:true})
  assert.equal(copy.cache[copy.boot().id].water,1)
  copy.interact()
  assert.equal(copy.driving,null)
  assert(copy.snapshot().vehicles[v.id])
})
test('world export, checkpoint and peer pose keep an active rider and the crank angle',async()=>{
  for(const key of ['cargo','superbike','outfit']){
    const {g,v,p}=ride(key)
    advance(g,1.62,{w:true,run:true})
    const progress=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    const field=p.pedal?'cycled':'motorcycled'
    assert(progress.stats[field]>1)
    assert.throws(()=>validateSurvivor({...progress,stats:{...progress.stats,[field]:-2}}),/statistics/)
    const file=await saveWorld(new World(g.seed),{progress,camera:{x:g.p[0],y:g.p[1],z:17}})
    const {saved,problem}=importOptions(await readWorldSave(file))
    assert(saved,problem)
    const {personal,shared}=checkpoint(g,true)
    for(const copy of [saved,restoreCheckpoint(g,personal,shared)]){
      assert.equal(copy.stats[field],progress.stats[field])
      assert.equal(copy.driving,v.id)
      const car=copy.vehicles[v.id]
      assert.equal(car.crank,v.crank)
      assert.equal(coachPlan(car).key,key)
    }
    progress.vehicles[v.id].crank=100
    assert.throws(()=>validateSurvivor(progress),/pedal angle/)
    const remote=new PeerMotion(),view=new PeerView()
    v.crank=6.21
    remote.add({...pose(g,false),seq:1},0)
    v.crank=.073
    remote.add({...pose(g,false),seq:2},80)
    const car=view.vehicle(remote.sample(145))
    assert.equal(coachPlan(car).key,key)
    assert.equal(car.pedalling,p.pedal)
    assert.equal(car.sprinting,p.pedal)
    assert(Math.abs(2*Math.PI-car.crank)<.001)
    assert(Math.abs(car.v-v.v)<.001)
    assert.equal(coachPlan(view.vehicle({...pose(g,false),car:{...pose(g,false).car,id:'sedan',model:0,variant:0}})).cycle,undefined)
  }
})
test('street pitches use stable seeds, keep old basket contents and never duplicate a parked bike',()=>{
  const make=()=>{
    const d=flat(),t={...d,seed:89,owns:()=>true,h:()=>0,scenery:[]}
    reserveCycle(t,'old-basket',[0,-2.4],facing(0),true)
    reserveCycle(t,'new-pitch',[12,4],facing(.59),false)
    parkCycles(t,d)
    return d
  }
  const d=make()
  assert.deepEqual(d.cycles,make().cycles)
  assert.equal(d.cycles.length,2)
  const g=new Game({seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0})
  g.cache['old-basket']={berries:1}
  g.storedExpiry['old-basket']={berries:g.clock+111}
  g.integrate(d);g.updateContext()
  const source=g.boot()
  assert.equal(g.cache[source.id].berries,1)
  assert.equal(g.storedExpiry[source.id].berries,g.clock+111)
  assert(!Object.hasOwn(g.cache,'old-basket'))
  const v=g.vehicles[source.vehicle]
  g.drive(v)
  if(g.board?.pickup)advance(g,6)
  assert(isPedal(v)&&g.driving)
  v.p=add(v.p,normal(v.u),14);g.p=v.p.slice()
  g.drive(v)
  g.unload(d.key)
  g.integrate(make())
  assert.equal(g.vehicles[v.id].p[0],14)
  assert.equal(Object.values(g.vehicles).length,2)
})
test('a sidecar adds passenger mass once and only sweeps the occupied side',()=>{
  for(const key of ['sidecar','outfit']){
    const {g,v,p,go}=ride(key)
    const step=new VehicleHull(v,null,1/60)
    assert(Math.abs(step.width+p.offset-p.w)<.0001)
    const sense=z=>step.sweep({p:add(v.p,normal(v.u),z),id:'passing'},v.y)
    assert(!sense(-p.left-.43))
    assert(sense(-p.left+.06)&&sense(p.sideZ+.14))
    assert(!sense(p.w+.43))
    go(2,{w:true})
    const loaded=isPeer=>{
      const other=ride(key)
      if(isPeer)other.g.passengerOf=id=>id===other.v.id?'guest':null
      else other.g.partner={ride:other.v.id}
      other.go(2,{w:true})
      return other.v.v
    }
    const withPartner=loaded(false)
    assert(withPartner>0&&withPartner<v.v)
    assert.equal(loaded(true),withPartner)
    assert.equal(g.driving,v.id)
  }
})
test('street pitches mix both fall directions with upright bikes, preserving space to lift',()=>{
  const park=(i,posts=[])=>{
    const d=flat(),t={...d,seed:193,owns:()=>true,h:()=>0,scenery:[]}
    for(const x of posts)t.solids.push({a:[x,0],b:[x,0],r:.078,y:0,h:1.6})
    reserveCycle(t,'street-'+i,[0,0],facing(0),false)
    parkCycles(t,d)
    return d.cycles[0]
  }
  const count=[0,0,0]
  for(let i=0;i<100;i++){
    const v=park(i),sign=Math.sign(v.tip||0)
    count[1+sign]++
    if(!sign)continue
    assert.deepEqual(park(i),v)
    const other=park(i,[sign*.929])
    assert.equal(Math.sign(other.tip),-sign)
    const tight=park(i,[-.929,.929])
    assert(!tight.tip)
    assert.equal(tight.id,v.id)
  }
  assert(count.every(n=>n>6))
})

test('both sidecars fit a clear verge and leave the solo bike when the chair would obstruct a path',()=>{
  const place=(i,options={})=>{
    const d=flat(),t={...d,seed:1258,owns:()=>true,h:()=>0,scenery:[]}
    if(options.post)t.solids.push({a:[1.38,.35],b:[1.38,.35],r:.13,y:0,h:1.6})
    if(options.bumper)t.vehicles.push({p:[0,3],yaw:0,model:1})
    reserveCycle(t,'pitch-'+i,[0,0],facing(0),false,true,()=>!options.path)
    parkCycles(t,d)
    return d.cycles?.[0]
  }
  const styles=new Set()
  for(let i=0;i<360&&styles.size<2;i++){
    const v=place(i),p=coachPlan(v)
    if(!p.sidecar)continue
    styles.add(p.key)
    assert.deepEqual(place(i),v)
    const fallback=place(i,{path:true})
    assert(!coachPlan(fallback).sidecar&&!isPedal(fallback))
    assert.deepEqual(place(i,{post:true}),fallback)
    assert.equal(place(i,{bumper:true}),undefined)
  }
  assert.deepEqual([...styles].sort(),['outfit','sidecar'])
})
test('Motor Book search, build codes and Exploration share a bike without adding a car achievement',()=>{
  const g=world({mode:'explore'})
  const app={game:g,panelId:'journal',motors:{model:5,catalog:true},group:'Cars',save(){},resume(){}}
  const render=()=>motorPanel(app,g)
  const select=k=>motorAction(app,k,render)
  render();select('kind/bicycle')
  assert.match(render(),/30 styles/)
  assert.match(render(),/City bicycle/)
  const order=buildOrder('milk route','cargo')
  motorInput(app,{id:'motorCode',value:orderCode(order)},render)
  select('apply')
  assert.equal(app.motors.code,orderCode(order))
  assert.match(render(),/36 kg/)
  select('kind/motorbike')
  assert.match(render(),/60 styles/)
  assert.match(render(),/Superbike/)
  select('kind/car')
  assert.match(render(),/300 chassis/)
  const bike=buildOrder('eight','bmx')
  app.motors.pending=orderCode(bike);select('apply');select('spawn')
  const v=g.vehicles[g.arrival.id]
  assert.equal(carName(v),'Freestyle BMX')
  g.drive(v)
  if(g.board?.pickup)advance(g,6)
  app.motors.catalog=false
  const log=render()
  assert(!/undefined/.test(log))
  assert.equal(app.motorCount,0)
  assert.equal(app.riddenCount,1)
  select('guide')
  assert.equal(app.motors.kind,'bicycle')
  assert.equal(app.motors.code,orderCode(bike))
  const target=orderVehicle(bike)
  assert.equal(coachPlan(target).L,coachPlan(v).L)
})
test('a named bike can return to the studio with its original seed after saving',()=>{
  const g=world({mode:'explore'})
  const app={game:g,panelId:'journal',motors:{model:5,catalog:true},group:'Cars',save(){},resume(){}}
  const render=()=>motorPanel(app,g)
  const select=key=>motorAction(app,key,render)
  const label='Towpath / 7 + 田 & #1'
  render();select('kind/bicycle')
  motorInput(app,{id:'motorCode',value:label},render);select('apply')
  const exact=app.motors.code
  select('spawn')
  const v=g.vehicles[g.arrival.id]
  assert.equal(v.motorSeed,label)
  g.drive(v)
  if(g.board?.pickup)advance(g,6)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const loaded=world({saved})
  const html=motorPanel({game:loaded,panelId:'journal'},loaded)
  const link=html.match(/Motor%20Pool.html#([^"]+)/)[1].replaceAll('&amp;','&')
  const params=new URLSearchParams(link)
  assert.equal(params.get('build'),exact)
  assert.equal(params.get('seed'),label)
  saved.vehicles[v.id].motorSeed='another bike'
  assert.throws(()=>validateSurvivor(saved),/vehicle seed/)
})
test('generated motor, electric and freewheel loops are bounded, distinct and reused',()=>{
  const ctx={createBuffer(n,length,rate){
    const data=new Float32Array(length)
    return {duration:length/rate,getChannelData:()=>data}
  }}
  const samples=new Set()
  for(const unit of ['single','swing','twin','flat','vee','four','battery','freewheel']){
    const voice=cycleSample(ctx,unit)
    assert.equal(cycleSample(ctx,unit),voice)
    const data=voice.audio.getChannelData(0)
    assert(data.every(n=>Number.isFinite(n)&&Math.abs(n)<1))
    assert(Math.abs(data[0]-data.at(-1))<.21)
    samples.add(data.slice(40,800).join(','))
  }
  assert.equal(samples.size,8)
})
