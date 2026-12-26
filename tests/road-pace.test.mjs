import test from 'node:test'
import assert from 'node:assert/strict'
import {world,input,flat} from './fixture.mjs'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {driveControls} from '../src/drive-input.js'
import {KeyBindings,bindings} from '../src/key-bindings.js'
import {Effort} from '../src/effort.js'
import {Navigation} from '../src/navigation.js'
import {workshopTrailer} from '../src/tow.js'
import {shiftGear} from '../src/gearbox.js'
import {petrolSpec,remainingLitres} from '../src/petrol.js'
import {controls,readControls} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {paceInput,paceState,selectPace,togglePace,toggleArrival} from '../src/road-pace.js'
import {paceBand,pacePanel} from '../src/road-pace-panel.js'
import {roadAction,roadPanel} from '../src/road-recovery-panel.js'

const near=(n,target,tol)=>assert(Math.abs(n-target)<tol,n+' vs '+target)
function road(key=0,options={}){
  const g=world({mode:'explore',testKit:false})
  for(let i=1;i<=4;i++)g.integrate(flat(0,-i))
  const order=typeof key==='string'?orderVehicle(buildOrder('Pace',key),'qa'):{model:key,id:'car'}
  const v={...order,p:[0,0],type:'car',yaw:0,v:0,u:[0,-1],y:0,hp:100,fuel:60,modified:true,...options}
  g.vehicles[v.id]=v;g.driving=v.id;g.speed=Math.abs(v.v);g.marker=[0,-315]
  g.cache['boot/'+v.id]={};g.reindex()
  return {g,v}
}

function drive({g,v},seconds,hz=60,keys={w:true}){
  for(let j=0;j<Math.round(hz*seconds);j++){
    const next={...input,...keys}
    paceInput(g,next,1/hz)
    g.time+=1/hz;g.tick++
    g.motor(next,1/hz)
  }
  return v.v*3.6
}

test('road pace is off by default, owns no gearbox key and explains remapped or latched controls',()=>{
  const k=new KeyBindings(),saved=bindings.save()
  assert.equal(k.resolve('car',{code:'KeyX'}).id,'gearbox')
  assert.equal(k.resolve('car',{code:'KeyX',shiftKey:true}).id,'pace')
  const {g,v}=road(),settings={toggleForward:true}
  assert.equal(paceBand(g),'')
  const held={...input,w:true}
  paceInput(g,held,1/60)
  assert.deepEqual(held,{...input,w:true})
  try{
    assert(bindings.assign('gas',0,'Numpad8').ok)
    assert(bindings.assign('pace',0,'Shift+Numpad9').ok)
    assert(togglePace(g,settings))
    assert.match(g.messages.at(-1).text,/Tap Num 8.*Lift means tap again.*Shift \+ Num 9/)
    assert.match(paceBand(g),/Tap Num 8/)
    assert.match(pacePanel(g,v),/Shift \+ Num 9/)
    const effort=new Effort()
    const tap=key=>{
      effort.press(g,key,settings)
      const frame={...input}
      effort.apply(g,frame,settings,()=>false)
      paceInput(g,frame,1/60,settings)
      return driveControls(frame).gas
    }
    assert(tap('KeyW')>0)
    assert.equal(tap('KeyW'),0)
    assert(tap('KeyW')>0)
    assert.equal(tap('KeyS'),0)
    assert(togglePace(g,settings))
    assert.equal(paceState(g),undefined)
  }finally{bindings.load(saved)}
})

test('only positive throttle can be trimmed. Opposed pedals, steering, reverse, burnout, brakes and creep stay manual',()=>{
  const {g,v}=road(1,{v:25})
  selectPace(g,'eco')
  for(const keys of [{s:true},{jump:true,w:true},{w:true,s:true},{slow:true,w:true},{pad:{gas:-.27}},
    {pad:{gas:.8,opposed:true}},{pad:{gas:.8,lock:true}},{pad:{gas:.8,slow:true}},{}]){
    const next={...input,...keys},before=structuredClone(next)
    paceInput(g,next,1/30)
    assert.deepEqual(next,before)
  }
  const pad={gas:.42,steer:-.35,yaw:.1,rear:true},next={...input,pad}
  paceInput(g,next,1/60)
  assert.deepEqual(next.pad,{...pad,gas:0,opposed:false})
  assert.equal(pad.gas,.42)
  assert.match(paceBand(g),/Brake/)
  v.v=-.8
  const stop={...input,w:true}
  paceInput(g,stop,1/60)
  assert.equal(driveControls(stop).gas,1)
  v.v=0
  assert(shiftGear(g,0))
  assert(v.manual)
  for(let i=0;i<240;i++){
    const c={...input,pad}
    paceInput(g,c,1/60)
    const wheel=driveControls(c)
    assert(wheel.gas>=0&&wheel.gas<=pad.gas)
    assert.equal(wheel.steer,pad.steer)
    assert.equal(wheel.lock,false)
    assert.equal(v.manual,1)
  }
  const release={...input}
  paceInput(g,release,1/60)
  assert.equal(driveControls(release).gas,0)
  assert.equal(paceState(g).pedal,0)
})

test('power, driver seat and profile are required, while handovers, death, broken motors and fresh games clear pace',()=>{
  assert(!togglePace(road('citybike').g))
  for(const change of [{dead:true},{board:{id:'car'}},{driving:'other'},{passenger:'car'},{benchmark:true},{flight:{}}]){
    const {g}=road()
    assert(togglePace(g));assert(toggleArrival(g))
    Object.assign(g,change)
    assert(!paceState(g))
  }
  for(const change of [{tumble:{rest:true}},{fuel:0},{hp:0}]){
    const {g,v}=road()
    selectPace(g,'eco')
    Object.assign(v,change)
    assert(!paceState(g))
    assert.equal(pacePanel(g,v),'')
    assert(!selectPace(g,'open'))
  }
  const pair=road()
  assert(!selectPace(pair.g,'unbounded'))
  selectPace(pair.g,'town');toggleArrival(pair.g);drive(pair,16)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(pair.g.snapshot())))
  const restored=world({mode:'explore',saved})
  assert.equal(restored.driving,pair.v.id)
  assert.equal(restored.vehicles[pair.v.id].fuel,pair.v.fuel)
  assert.deepEqual(restored.vehicles[pair.v.id].fuelLog,pair.v.fuelLog)
  assert(!paceState(restored))
  assert(!Object.hasOwn(saved.vehicles[pair.v.id],'pace'))
})

test('stopped drivers can choose a pace and opt into one pin locally, including on dedicated clients',()=>{
  const {g,v}=road(0,{fuel:.08}),f=g.bootSource()
  const app={game:g,panelId:'loot',data:f,online:{dedicated:true,command(){assert.fail('local settings')}}}
  const action=key=>roadAction(app,'road','pace-'+key,()=>{})
  assert.match(roadPanel(app,f),/road:pace-town/)
  action('pin')
  assert(!paceState(g))
  action('eco')
  assert.match(roadPanel(app,f),/road:pace-pin" aria-pressed="false"/)
  assert.match(roadPanel(app,f),/44 mL left/)
  action('pin')
  assert.match(roadPanel(app,f),/road:pace-pin" aria-pressed="true"/)
  action('town')
  assert.deepEqual(paceState(g).pin,g.marker)
  action('pin')
  assert(!paceState(g).pin)
  v.v=4
  action('open')
  assert.equal(paceState(g).profile.id,'town')
  v.v=0
  app.data={...f,id:'boot/other'}
  action('off')
  assert(paceState(g))
  app.data=f
  action('off')
  assert(!paceState(g))
})

test('actual road cars, sidecars, electric bikes and superbikes settle at the same cap across update rates',()=>{
  for(const key of [0,'sidecar','superbike','electric']){
    const metres=[]
    for(const hz of [30,60,120]){
      const pair=road(key),{g,v}=pair
      assert(selectPace(g,'eco'))
      near(drive(pair,16,hz),64,.25)
      assert.equal(v.hp,100)
      assert.equal(v.brake,false)
      metres.push(v.metres)
      assert(paceState(g).trip.measured)
    }
    assert(Math.max(...metres)-Math.min(...metres)<1)
  }
})

test('a low tank lasts longer because of real engine load, without changing the amount charged',()=>{
  const trip=profile=>{
    const pair=road(0,{fuel:.1}),{g,v}=pair
    if(profile)selectPace(g,profile)
    const initial=remainingLitres(v)
    let peak=0
    for(let j=0;j<2600&&v.fuel&&!(v.metres>315);j++){
      drive(pair,1/60)
      peak=Math.max(peak,g.volume)
    }
    near(remainingLitres(v)+v.fuelLog.litres,initial,1e-8)
    return {peak,v}
  }
  const flat=trip(),town=trip('town'),eco=trip('eco'),open=trip('open')
  assert.equal(flat.v.fuel,0)
  assert(flat.v.metres<240)
  assert([town,eco,open].every(t=>t.v.metres>=315&&t.v.fuel>0))
  assert(town.v.fuel>eco.v.fuel&&eco.v.fuel>open.v.fuel)
  assert(town.peak<eco.peak&&eco.peak<open.peak&&open.peak<flat.peak)
})

test('recent burn uses a bounded distance window, compares profiles and differentiates the direct pin from a route',()=>{
  const pair=road(0,{fuel:.15}),{g,v}=pair
  g.marker=[0,-1500];g.route=[[0,0],[400,-240],[0,-1500]]
  selectPace(g,'eco')
  const s=paceState(g)
  assert.equal(s.trip.range,remainingLitres(v)/petrolSpec(v).perMetre)
  assert(!s.trip.measured)
  drive(pair,20)
  const t=s.trip
  assert.equal(s.samples.length,24)
  assert(t.distance>=230&&t.distance<255)
  assert(t.measured&&t.short&&t.reserve<0)
  near(t.range,t.left/t.rate*100000,1e-7)
  near(t.reserve,t.left-t.pin*t.rate/100000,1e-7)
  assert.match(paceBand(g),/Pin beyond range/)
  assert.match(pacePanel(g,v),/L\/100 km.*Pin .* direct .* short/)
  selectPace(g,'eco')
  assert.equal(paceState(g),s)
  selectPace(g,'town')
  assert(!paceState(g).trip.measured)
  assert.match(pacePanel(g,v),/Previous Eco .*L\/100 km over/)
})

test('a charging descent is never projected into a negative or infinite range',()=>{
  const pair=road('electric',{v:34}),{g,v}=pair
  assert(selectPace(g,'eco'))
  assert.equal(paceState(g).trip.range,null)
  drive(pair,4,60,{})
  assert(v.fuel>60)
  assert.equal(paceState(g).trip.range,null)
  assert.match(pacePanel(g,v),/Net charge over/)
  assert.doesNotMatch(pacePanel(g,v),/Measuring|NaN|Infinity|L\/100/)
  const car=road(0,{v:32})
  selectPace(car.g,'eco')
  drive(car,4,60,{})
  assert.equal(paceState(car.g).trip.range,null)
  assert.match(pacePanel(car.g,car.v),/Mostly coasting/)
})

test('a winding drive can exceed the recent range even with the pin close by. A stale route cannot',()=>{
  const pair=road(0,{fuel:.1}),{g,v}=pair
  g.route=[[0,0],[0,-200],[260,-200],[260,-315],[0,-315]]
  g.routePlan={mode:'drive',p:g.route}
  g.navigator=new Navigation(g.route)
  selectPace(g,'eco')
  drive(pair,11)
  g.directions=g.navigator.guide(g.p,g.driving,v.u)
  drive(pair,.25)
  assert.equal(paceState(g).trip.pin,g.directions.remaining)
  assert.match(paceBand(g),/Route beyond range/)
  assert.match(pacePanel(g,v),/Route .* remaining.*mL short.*Plan a fuel stop/)
  g.marker=[0,-300]
  drive(pair,.25)
  assert(!paceState(g).trip.routed)
  assert.match(pacePanel(g,v),/Pin .* direct .*mL to spare/)
  g.marker=[0,-315];g.routePlan.mode='walk'
  drive(pair,.25)
  assert(!paceState(g).trip.routed)
})

test('a packed trailer, pressure loss and chains retain real loads and recover after the initial throttle trim',()=>{
  for(const hz of [20,144]){
    const convoy=road(1)
    const trailer=workshopTrailer(convoy.g,convoy.v,'Pace')
    convoy.g.cache[trailer.id]={scrap:50}
    selectPace(convoy.g,'open')
    near(drive(convoy,17,hz),52,.15)
    assert.equal(convoy.v.tow,trailer.id)
    assert.equal(convoy.g.cache[trailer.id].scrap,50)
    const low=road(1,{flats:[0,.53,0,0]})
    selectPace(low.g,'open')
    assert.match(paceBand(low.g),/RR low/)
    near(drive(low,9,hz),18,.15)
    assert.match(paceBand(low.g),/RR flat/)
    assert.equal(low.v.flats[1],1)
    const chained=road(1,{chains:true})
    chained.g.packSnow=1
    selectPace(chained.g,'open')
    near(drive(chained,12,hz),44,.15)
    assert.match(paceBand(chained.g),/Snow/)
  }
})

test('real wheel offsets, steep grades and upcoming conditions constrain the throttle in travel order',()=>{
  const check=(key,options,setup)=>{
    const {g,v}=road(key,options)
    setup?.(g,v)
    selectPace(g,'open')
    return paceState(g)
  }
  assert.equal(check(0,{},g=>{g.wet=1}).road.cap,52)
  assert.equal(check(0,{},g=>{g.packSnow=1}).road.cap,31)
  assert.equal(check(0,{chains:true},g=>{g.packSnow=1}).road.cap,44)
  assert.equal(check(0,{hp:18}).road.cap,38)
  assert.equal(check(0,{tow:'trailer'}).road.cap,52)
  assert.equal(check('sidecar',{},g=>{g.space.water=p=>p[0]>1}).road.reason,'Water')
  const hill=check(0,{v:19},g=>{g.space.height=p=>p[1]*.12})
  assert.equal(hill.road.reason,'Descent')
  assert.equal(hill.cue,'Brake')
  const puddle=g=>{g.space.water=p=>p[1]<-21}
  const ahead=check(0,{v:16},puddle)
  assert.equal(ahead.road.reason,'Water')
  assert(ahead.ahead>18&&ahead.ahead<28)
  const soft=check(0,{v:7,flats:[0,0,.98,0]},puddle)
  assert.equal(soft.window.limits.at(-1).reason,'Water')
  assert.equal(soft.road.reason,'FL flat')
  near(soft.target,5,.01)
  const blind=check(0,{v:18},g=>{
    const get=g.space.get.bind(g.space)
    g.space.get=p=>p[1]<-15?undefined:get(p)
    g.space.water=p=>{assert(p[1]>=-15);return false}
  })
  assert.equal(blind.road.cap,80)
})

test('pin taper ignores other levels, detours, turn-away arcs, unloaded gaps and pins across or behind the driver',()=>{
  const aim=setup=>{
    const {g,v}=road()
    g.marker=[0,-25]
    setup(g,v)
    selectPace(g,'eco');assert(toggleArrival(g))
    v.v=10
    paceInput(g,{...input,w:true},1/60)
    return {s:paceState(g),g,v}
  }
  for(const change of [
    g=>{g.marker=[0,20]},
    g=>{g.marker=[-9,-3]},
    (g,v)=>{v.spin=.45},
    g=>{g.routePlan={mode:'indoor',endLevel:1}},
    g=>{g.route=[[0,0],[100,0],[0,-25]];g.directions={remaining:211}},
    g=>{g.space.height=(p,y)=>y==null&&p[1]<-20?7:0},
    g=>{
      const get=g.space.get.bind(g.space)
      g.space.get=p=>p[1]<-8&&p[1]>-19?undefined:get(p)
    }
  ])assert.notEqual(aim(change).s.road.reason,'Pin')
  const {g,s}=aim(()=>{})
  assert.equal(s.road.reason,'Pin')
  assert.equal(s.cue,'Lift')
  assert.equal(aim((g,v)=>{v.grip=.45}).s.cue,'Brake')
  assert.equal(aim((g,v)=>{v.tow='trailer'}).s.cue,'Brake')
  g.marker[1]=-31
  paceInput(g,{...input,w:true},1/60)
  assert(!s.pin)
  assert.notEqual(s.road.reason,'Pin')
})

test('the held pedal tapers on the last approach without automatic braking or a surge when the game clears the pin',()=>{
  for(const key of [0,'sidecar'])for(const hz of [30,60,120]){
    const {g,v}=road(key)
    g.marker=[0,-300]
    assert(selectPace(g,'eco'))
    assert(!paceState(g).pin)
    assert(toggleArrival(g))
    let lift=false,brake=false
    for(let j=0;j<hz*40;j++){
      const c={...input,w:true}
      paceInput(g,c,1/hz)
      const s=paceState(g),wheel=driveControls(c)
      assert(!wheel.lock&&!wheel.opposed&&wheel.gas>=0)
      if(s.road.reason==='Pin'){
        if(s.cue==='Lift')lift=true
        if(s.cue==='Brake'){brake=true;assert.equal(wheel.gas,0)}
      }
      g.update(1/hz,c)
      if(s.release){assert.equal(wheel.gas,0);break}
    }
    assert(lift&&brake)
    assert(!g.marker)
    assert(v.metres>297&&v.metres<298)
    assert.match(paceBand(g),/Lift to resume/)
    const release={...input}
    paceInput(g,release,1/hz)
    assert(!paceState(g).release)
    assert.equal(driveControls(release).gas,0)
    const again={...input,w:true}
    paceInput(g,again,1/hz)
    assert(driveControls(again).gas>0)
  }
})

function returnTrip(key=0,y=0){
  const {g,v}=road(key)
  const target={id:'saved',p:[0,-70],type:'car',yaw:0,v:0,u:[0,-1],y,hp:100,fuel:0,modified:true,model:1}
  g.marker=target.p.slice()
  g.roadReturn={id:target.id,p:target.p.slice()}
  g.vehicles.saved=target;g.cache['boot/saved']={};g.bag.roadTin=1
  g.reindex()
  selectPace(g,'eco');assert(toggleArrival(g))
  return {g,v,target,s:paceState(g)}
}

test('a saved return on another deck or moving away cannot guide the throttle to a stale vehicle position',()=>{
  const raised=returnTrip(0,5)
  assert(!raised.s.sameDeck)
  assert.notEqual(raised.s.road.reason,'Return')
  const {g,target,s}=returnTrip()
  assert(s.sameDeck)
  assert.equal(s.returnId,target.id)
  target.p[0]+=1
  paceInput(g,{...input,w:true},1/60)
  assert(!s.pin)
  assert.notEqual(s.road.reason,'Return')
  assert.deepEqual(g.marker,[0,-70])
})

test('a direct Roadside return leaves working space for the driver to carry a real litre to the empty car',()=>{
  for(const key of [0,'sidecar']){
    const {g,v,target,s}=returnTrip(key)
    const clearance=s.clearance
    let warning=0
    for(let j=0;j<1200;j++){
      const c={...input,w:true}
      paceInput(g,c,1/60)
      if(!warning&&s.road.reason==='Return'&&s.cue==='Brake')warning=70+v.p[1]
      g.update(1/60,c)
      if(j>60&&v.v<.01)break
    }
    assert(warning>clearance)
    assert(s.release)
    near(70+v.p[1],clearance,.7)
    assert.deepEqual(target.p,[0,-70])
    assert.equal(target.hp,100)
    assert.equal(target.fuel,0)
    assert.equal(v.hp,100)
    assert.equal(g.bag.roadTin,1)
    if(key===0){
      g.drive(v)
      for(let j=0;j<120;j++)g.update(1/60,input)
      assert(!g.driving)
      assert(!paceState(g))
      for(let j=0;j<120&&g.bootSource()?.vehicle!==target.id;j++){
        g.camYaw=v.yaw
        g.update(1/60,{...input,w:true})
      }
      const f=g.bootSource()
      assert.equal(f?.vehicle,target.id)
      g.serviceVehicle('roadTin',f)
      assert.equal(remainingLitres(target),1)
      assert(!g.bag.roadTin)
    }
  }
})

test('only validated trigger requests cross the wire. Host frames preserve local pace without sharing pins',()=>{
  const client=road().g,host=road().g,tx={},rx={ack:0}
  client.serverReplica=true
  const refresh=()=>{
    const frame=JSON.parse(JSON.stringify(makeFrame(host,tx)))
    assert(!frame.transport?.cars?.some(v=>'pace' in v))
    applyFrame(client,frame,rx)
  }
  refresh()
  client.marker=[0,-100]
  assert(selectPace(client,'eco'));assert(toggleArrival(client))
  for(let tick=0;tick<=480;tick++){
    const i={...input,w:true}
    paceInput(client,i,1/60)
    const message=controls(client,i,false),c=readControls(message).input
    assert(!Object.hasOwn(c,'pace'))
    const throttle=driveControls(c).gas
    assert(throttle>=0&&throttle<=1)
    host.time+=1/60;host.tick++
    host.motor(c,1/60)
    if(tick%3===0)refresh()
  }
  assert.equal(paceState(client).road.reason,'Pin')
  assert.equal(host.vehicles.car.v,client.vehicles.car.v)
  assert.equal(host.vehicles.car.fuel,client.vehicles.car.fuel)
  assert.notDeepEqual(client.marker,host.marker)
  assert(!paceState(host))
  const bad=controls(client,{...input,pad:{gas:1.2}},false)
  assert(!readControls(bad))
})
