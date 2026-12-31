import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input,advance,heavyCargo} from './fixture.mjs'
import {workPlan,startRoadWork,markRoadCar,nearbyRoad,roadTarget,pourReserve,stepRoadWork} from '../src/road-recovery.js'
import {remainingLitres} from '../src/petrol.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Game} from '../src/game.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {action,keyAction,menuAction} from '../src/server-actions.js'
import {roadPanel,roadAction} from '../src/road-recovery-panel.js'
import {mapPlaces} from '../src/map-places.js'
import {salvageWheel} from '../src/motor-service.js'
import {validateFrame} from '../src/frame-contract.js'
import {validWorldRequest} from '../src/worker-contract.js'
import {World} from '../Elsewhere/src/world.js'
import {nearestMotor} from '../src/motor-sites.js'

function yard(opts={}){
  const d=flat()
  layWreck(d)
  const g=world({mode:'explore',testKit:false,...opts},d)
  const car=g.vehicles.car={id:'car',model:0,hp:0,fuel:0,yaw:0,u:[0,-1],p:[2,0],v:0,y:0}
  const donor=g.vehicles.donor={...car,id:'donor',model:2,p:[18,0],hp:60,fuel:40}
  g.bag={};g.equip={};g.reindex();g.updateContext()
  g.cache['boot/car']={};g.cache['boot/donor']={}
  const open=x=>{
    g.p=[x-2,0]
    g.updateContext()
    return g.boot()
  }
  return {g,car,donor,open}
}
function layWreck(d){
  d.containers=[{id:'wreckQ',p:[10,2.02],y:.9,kind:'car'}]
  d.wrecks=[{id:'wreckQ',p:[10,0],u:[0,-1],y:0,model:1}]
}
function inspect(g){
  g.p=[10,3.3];g.camYaw=g.yaw=0;g.updateContext()
  const f=g.prompt?.item
  g.interact();advance(g,2)
  return f
}
function team(){
  const config={mode:'explore',seed:'Unit',nonce:17},state=new SharedState(config)
  const start={seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0}
  const actor=role=>{
    const g=new Game(start,{...config,testKit:false})
    state.bind(role,g)
    const d=flat()
    d.vehicles.push({id:'ride',p:[0,-2.7],y:0,yaw:0,model:1})
    layWreck(d)
    g.integrate(d);g.readyAtSpawn()
    g.bag={scrap:1};g.equip={}
    g.cache['boot/ride']={}
    g.camYaw=0;g.updateContext()
    return g
  }
  const host=actor('host'),guest=actor('guest')
  return {host,guest,state,v:host.vehicles.ride}
}
const serialized=x=>JSON.parse(JSON.stringify(x))
const boot=(g)=>{action(g,keyAction('KeyO'));return serialized(makeFrame(g)).panel?.data}

test('on foot a single wreck pays for one emergency repair and one litre, with live work at every rate',()=>{
  for(const hz of [30,60,120]){
    const {g,car,donor,open}=yard({mode:'survival'})
    const hear=[]
    g.horde.hear=(p,radius)=>hear.push(radius)
    const home=open(2)
    assert.ok(markRoadCar(g,home))
    assert.equal(nearbyRoad(g,'wreck',car.id).id,'wreckQ')
    assert.equal(nearbyRoad(g,'donor',car.id).id,donor.id)
    const shell=inspect(g)
    assert.equal(shell.id,'wreckQ')
    const before=g.time
    assert.ok(startRoadWork(g,shell,'strip'))
    assert.equal(g.gesture.name,'Fixing_Kneeling')
    advance(g,4.8-1/hz,{},hz)
    assert.deepEqual(g.bag,{})
    assert.match(g.messages.at(-1).text,/1 s left/)
    g.update(1/hz,input)
    assert.deepEqual(g.bag,{scrap:3,wire:1})
    assert.equal(g.salvaged.wreckQ,'parts')
    assert.equal(startRoadWork(g,shell,'strip'),false)
    assert.equal(nearbyRoad(g,'wreck'),undefined)
    assert.ok(startRoadWork(g,open(18),'draw'))
    advance(g,3.6,{},hz)
    assert.equal(remainingLitres(donor),29)
    assert.deepEqual(g.bag,{scrap:2,wire:1,roadTin:1})
    assert.ok(startRoadWork(g,open(2),'patch'))
    advance(g,5.4,{},hz)
    assert.ok(Math.abs(g.time-before-13.8)<1e-6)
    assert.deepEqual(hear,[48,18,36])
    assert.equal(car.hp,12)
    assert.ok(g.serviceVehicle('roadTin',home))
    assert.equal(remainingLitres(car),1)
    assert.deepEqual(g.bag,{})
    assert.equal(g.serviceVehicle('roadTin',home),false)
    assert.equal(startRoadWork(g,home,'patch'),false)
    g.drive(car)
    assert.equal(g.driving,car.id)
    assert.equal(g.roadReturn,undefined)
  }
})

test('a spare wheel and stripped parts are competing salvage claims, including a claim mid-job',()=>{
  for(const first of ['wheel','parts','race']){
    const {g}=yard(),f=inspect(g)
    g.bag.jack=1
    assert.equal(workPlan(g,{kind:'car'},'strip'),undefined)
    if(first!=='wheel')assert.ok(startRoadWork(g,f,'strip'))
    if(first==='parts')advance(g,5)
    assert.equal(salvageWheel(g,f.id),first!=='parts')
    assert.equal(startRoadWork(g,f,'strip'),false)
    advance(g,5)
    assert.equal(g.bag.spare,first==='parts'?undefined:1)
    assert.equal(g.bag.scrap,first==='parts'?3:undefined)
    assert.equal(!!g.roadWork,false)
  }
})

test('quiet work is a longer live commitment with a smaller hearing radius and identical stock costs',()=>{
  const {g,car,donor,open}=yard()
  const shell=inspect(g),events=[]
  g.horde.hear=(p,noise,seconds)=>events.push({noise,seconds})
  const app={game:g}
  for(const [kind,get,seconds,noise] of [
    ['strip',()=>shell,7.7,20],['draw',()=>open(18),5.8,8],['patch',()=>open(2),8.6,15]
  ]){
    const f=get(),quiet='quiet-'+kind,normal=workPlan(g,f,kind)
    const html=roadPanel(app,f)
    assert.ok(html.includes('roadWork:'+quiet+'"'))
    assert.ok(html.includes(seconds+' s · '+noise+' m noise'))
    assert.ok(startRoadWork(g,f,quiet))
    assert.deepEqual(events.at(-1),{noise,seconds})
    const first=g.gesture,before={...g.bag}
    advance(g,normal.seconds)
    assert.ok(g.roadWork&&g.gesture?.road&&g.gesture!==first)
    assert.deepEqual(g.bag,before)
    advance(g,seconds-normal.seconds)
    assert.ok(!g.roadWork&&!g.gesture?.road&&g.handBusy<=g.time)
  }
  assert.equal(car.hp,12)
  assert.equal(remainingLitres(donor),29)
  assert.deepEqual(g.bag,{roadTin:1})
  assert.equal(startRoadWork(g,shell,'quiet-quiet-strip'),false)
})

test('the range check accounts for measured fuel economy and nearby pressure without assuming a safe route',()=>{
  const {g,car,open}=yard()
  const f=open(2),app={game:g}
  car.hp=100;car.fuel=100/55
  g.marker=[3500,0]
  car.fuelLog={metres:99,litres:.2}
  assert.doesNotMatch(roadPanel(app,f),/at your average/)
  car.fuelLog={metres:1000,litres:.5}
  g.horde.pressure=1
  const html=roadPanel(app,f)
  assert.match(html,/2.0 km at your average · Pin beyond your average range/)
  assert.doesNotMatch(html,/Pin beyond rated range/)
  car.hp=0
  assert.match(roadPanel(app,f),/Infected close/)
})

test('the second donor lead is a different stop and leaves both cars and the saved destination untouched',()=>{
  const {g,car,donor,open}=yard(),f=open(2)
  const sameRow=g.vehicles.row={...donor,id:'row',p:[22,0]}
  const south=g.vehicles.backup={...donor,id:'backup',p:[0,32]}
  g.reindex()
  const pins=[]
  const app={game:g,panelId:'loot',data:f,save(){},show(){},map:{pin:p=>pins.push(p)}}
  assert.match(roadPanel(app,f),/Other donor/)
  roadAction(app,'road','other',()=>{},menuAction)
  assert.deepEqual(pins,[south.p])
  assert.deepEqual(g.roadReturn,{id:car.id,p:car.p})
  assert.equal(g.cache['boot/backup'],undefined)
  assert.equal(g.cache['boot/row'],undefined)
  assert.equal(remainingLitres(sameRow),30)
  south.sealed=true
  assert.doesNotMatch(roadPanel(app,f),/Other donor/)
  roadAction(app,'road','other',()=>{},menuAction)
  assert.equal(pins.length,1)
})

test('no deposit, pending award or detached gesture survives interruption or a contested work site',()=>{
  for(const reason of ['walk','jump','damage','drift','sealed','weight','attack','board','loot','gone','reload']){
    const {g,donor,open}=yard()
    const f=open(18)
    g.bag.scrap=1
    assert.ok(startRoadWork(g,f,'draw'),reason)
    advance(g,1)
    const saved=validateSurvivor(serialized(g.snapshot()))
    assert.equal(saved.roadWork,undefined)
    assert.equal(saved.bag.scrap,1)
    assert.equal(remainingLitres(saved.vehicles.donor),30)
    if(reason==='damage')g.health--
    if(reason==='drift')donor.p[1]+=.3
    if(reason==='sealed')donor.sealed=true
    if(reason==='weight')Object.assign(g.bag,heavyCargo)
    if(reason==='attack')g.attack={}
    if(reason==='board')g.board={id:donor.id}
    if(reason==='loot')g.cache[f.id].scrap=1
    if(reason==='gone')delete g.vehicles.donor
    if(reason==='reload')g.reload={}
    stepRoadWork(g,4,{...input,w:reason==='walk',jump:reason==='jump'})
    assert.ok(!g.roadWork&&!g.gesture?.road,reason)
    assert.equal(g.bag.scrap,1,reason)
    assert.equal(g.bag.roadTin,undefined,reason)
    assert.equal(remainingLitres(donor),30,reason)
  }
})

test('boot stock, pack capacity, donor reserve and a real nearby crew member are checked before and after work',()=>{
  const {g,open,car,donor}=yard()
  const f=open(2)
  assert.equal(workPlan(g,f,'patch').error,'Need 2 scrap + 1 wire')
  g.bag={scrap:2,wire:1}
  g.cache[f.id]={scrap:1}
  assert.ok(startRoadWork(g,f,'patch'))
  advance(g,5.4)
  assert.deepEqual(g.bag,{scrap:1})
  assert.deepEqual(g.cache[f.id],{})
  assert.equal(car.hp,12)
  const source=open(18)
  donor.fuel=1.99
  assert.match(workPlan(g,source,'draw').error,/0.5 L/)
  donor.fuel=2
  g.bag={...heavyCargo,scrap:1}
  assert.ok(workPlan(g,source,'draw').error)
  g.bag={scrap:1}
  g.partner={health:50,follow:true,joined:true,outfit:'female-mechanic',p:[15,0],y:0}
  const plan=workPlan(g,source,'draw')
  assert.ok(plan.helper&&plan.noise===13&&plan.seconds<3)
  assert.ok(startRoadWork(g,source,'draw'))
  g.partner.follow=false
  stepRoadWork(g,3,input)
  assert.equal(remainingLitres(donor),1.5)
  assert.equal(g.bag.scrap,1)
  g.partner=null
  assert.ok(startRoadWork(g,source,'draw'))
  advance(g,3.6)
  assert.equal(remainingLitres(donor),.5)
  assert.equal(g.bag.roadTin,1)
  assert.equal(startRoadWork(g,source,'draw'),false)
  car.fuel=99.99
  assert.equal(pourReserve(g,open(2)),false)
  assert.equal(g.bag.roadTin,1)
  car.fuel=0
  g.use('roadTin')
  assert.equal(g.bag.roadTin,undefined)
  assert.equal(remainingLitres(car),1)
})

test('a motorbike litre cannot multiply in a larger tank or go into a pedal or electric bike',()=>{
  for(const [key,scheme] of [['scooter',20],['citybike',34],['electric',20]]){
    const {g,car,donor,open}=yard()
    Object.assign(donor,{model:9,variant:9,scheme,source:'bike/qa~EB1-'+key+'-2609ebdc589d8bbb-'+scheme,fuel:100})
    donor.id=donor.source
    delete g.vehicles.donor
    g.vehicles[donor.id]=donor
    g.cache['boot/'+donor.id]={}
    g.reindex()
    const source=open(18)
    g.bag.scrap=1
    if(key!=='scooter'){
      assert.equal(startRoadWork(g,source,'draw'),false,key)
      donor.fuel=0;g.bag.roadTin=1
      assert.equal(pourReserve(g,source),false,key)
      assert.equal(g.bag.roadTin,1)
      continue
    }
    const before=remainingLitres(donor)
    assert.ok(before<10)
    assert.ok(startRoadWork(g,source,'draw'))
    advance(g,3.6)
    assert.ok(Math.abs(remainingLitres(donor)-before+1)<1e-8)
    Object.assign(car,{military:'troop',model:3,id:'mx/troop/yard'})
    delete g.vehicles.car
    g.vehicles[car.id]=car
    g.cache['boot/'+car.id]={}
    g.reindex()
    assert.ok(pourReserve(g,open(2)))
    assert.ok(Math.abs(remainingLitres(car)-1)<1e-8&&car.fuel<1)
  }
})

test('a roadside lead keeps a separate return to an untried car through reload, navigation and a changed pin',()=>{
  const {g,car,donor,open}=yard(),f=open(2)
  g.marker=[40000,0]
  const display=roadPanel({game:g},f)
  assert.match(display,/Disabled · Empty tank/)
  assert.match(display,/2 scrap \+ 1 wire · 5.4 s · 36 m noise/)
  assert.match(display,/Pin beyond rated range/)
  assert.match(display,/Fuel donor · 18 m/)
  assert.match(display,/Wreck · 10 m/)
  assert.match(display,/Find a stocked pump/)
  const pins=[]
  const app={game:g,panelId:'loot',data:f,show(){},save(){},resume(){},map:{pin:(p,name)=>pins.push({p,name})}}
  roadAction(app,'road','wreck',()=>{},menuAction)
  assert.deepEqual(pins[0],{p:[10,0],name:'Wreck'})
  assert.equal(g.roadReturn.id,car.id)
  assert.equal(car.tripTime,undefined)
  app.data=inspect(g)
  const html=roadPanel(app,app.data)
  assert.match(html,/Uses the spare · 1.15 kg · 4.8 s · 48 m noise/)
  assert.match(html,/Need petrol/)
  roadAction(app,'road','donor',()=>{},menuAction)
  assert.deepEqual(pins[1],{p:donor.p,name:'Fuel donor'})
  app.data=open(18)
  assert.match(roadPanel(app,app.data),/1 scrap \+ 1 L from tank · 3.6 s · 18 m noise/)
  roadAction(app,'road','back',()=>{},menuAction)
  assert.deepEqual(pins[2].p,car.p)
  const saved=validateSurvivor(serialized(g.snapshot()))
  const reloaded=world({mode:'explore',saved})
  assert.deepEqual(roadTarget(reloaded).p,car.p)
  const places=mapPlaces(reloaded,g.p,null,[],null,'vehicles')
  assert.equal(places.filter(p=>p.name.startsWith('Roadside return')).length,1)
  const moved=reloaded.vehicles.car.p=[5,21]
  assert.deepEqual(roadTarget(reloaded).p,moved)
  for(const roadReturn of [{...saved.roadReturn,id:'gone'},{...saved.roadReturn,p:[NaN,0]},{...saved.roadReturn,fuel:1}])
    assert.throws(()=>validateSurvivor({...saved,roadReturn}))
  delete saved.roadReturn
  assert.ok(validateSurvivor(saved))
})

test('dedicated work uses the live open source, one clock, an exclusive work site and no predicted fuel',()=>{
  const {host,guest,state,v}=team(),f=boot(host),other=boot(guest)
  const draw=menuAction('roadWork','draw',f),before=remainingLitres(v)
  assert.equal(action(host,{...draw,source:'boot/absent'}),false)
  assert.equal(action(host,{...draw,k:'cheat'}),false)
  assert.ok(action(host,menuAction('roadWork','mark',f)))
  const tx={},rx={},frame=serialized(makeFrame(host,tx))
  assert.equal(frame.roadPose,undefined)
  assert.ok(action(host,draw))
  assert.equal(action(guest,menuAction('roadWork','draw',other)),false)
  const group=state.checkpointGroup()
  const restored=restoreState(state.settings,group.personal.host,group.shared)
  assert.deepEqual(restored.roadReturn,{id:v.id,p:v.p})
  assert.equal(group.personal.guest.roadReturn,undefined)
  assert.equal(restored.roadWork,undefined)
  assert.equal(restored.bag.scrap,1)
  assert.equal(remainingLitres(restored.vehicles.ride),before)
  const client=world({mode:'explore',nonce:17,testKit:false})
  client.readyAtSpawn()
  client.roadSeat='host'
  client.serverReplica=true
  assert.ok(applyFrame(client,frame,rx))
  assert.deepEqual(client.roadReturn,host.roadReturn)
  assert.equal(startRoadWork(client,f,'draw'),false)
  assert.equal(pourReserve(client,f),false)
  assert.throws(()=>validateFrame({...frame,roadReturn:{id:'x',p:[0,0],cost:0}},client))
  const sent=[]
  let resumed=false
  const app={game:client,panelId:'loot',data:f,resume(){resumed=true},online:{dedicated:true,
    command:m=>sent.push(m)}}
  roadAction(app,'roadWork','draw',()=>{},menuAction)
  assert.ok(resumed)
  assert.deepEqual(sent,[draw])
  assert.equal(remainingLitres(client.vehicles.ride),before)
  const active=serialized(makeFrame(host,tx))
  assert.ok(active.roadPose>0&&active.roadPose<=1.48)
  for(const roadPose of [NaN,-1,0,'1',1.5,{}])assert.throws(()=>validateFrame({...active,roadPose},client))
  assert.ok(applyFrame(client,active,rx))
  assert.equal(client.gesture.name,'Fixing_Kneeling')
  assert.equal(client.roadWork,undefined)
  assert.equal(client.snapshot().roadPose,undefined)
  roadAction(app,'roadWork','draw',()=>{},menuAction)
  assert.deepEqual(sent,[draw])
  const start=host.clock
  advance(host,3.6)
  advance(guest,3.6)
  assert.ok(applyFrame(client,serialized(makeFrame(host,tx)),rx))
  assert.ok(!client.roadPose&&!client.gesture?.road)
  assert.equal(client.bag.roadTin,1)
  assert.ok(host.clock>start)
  assert.equal(host.clock,guest.clock)
  assert.equal(host.time,guest.time)
  assert.ok(Math.abs(before-remainingLitres(v)-1)<1e-8)
  assert.equal(host.bag.roadTin,1)
  assert.equal(guest.bag.roadTin,undefined)
  assert.equal(action(host,draw),false)
  assert.ok(action(host,menuAction('service','roadTin',f)))
  assert.equal(host.bag.roadTin,undefined)
  assert.ok(Math.abs(remainingLitres(v)-before)<1e-8)
})

test('a dedicated wreck has one physical parts claim even with two open search panels',()=>{
  const {host,guest,state}=team()
  function search(g){
    boot(g)
    inspect(g)
    return menuAction('roadWork','strip',makeFrame(g).panel?.data)
  }
  const first=search(host),second=search(guest)
  assert.ok(action(host,first))
  assert.equal(action(guest,second),false)
  advance(host,4.8)
  assert.deepEqual(host.bag,{scrap:4,wire:1})
  assert.deepEqual(guest.bag,{scrap:1})
  assert.equal(action(guest,second),false)
  assert.equal(guest.salvaged.wreckQ,'parts')
  assert.equal(state.checkpointGroup().shared.salvaged.wreckQ,'parts')
})

test('dedicated quiet work is timed and priced by the host and a stale source cannot replace it',()=>{
  const {host,guest,v}=team(),f=boot(host)
  const command=menuAction('roadWork','quiet-draw',f)
  assert.equal(action(host,{...command,k:'quiet-quiet-draw'}),false)
  const before=remainingLitres(v)
  assert.ok(action(host,{...command,seconds:.01,noise:0,litres:100}))
  assert.equal(host.roadWork.plan.noise,8)
  assert.equal(host.roadWork.plan.seconds,5.8)
  advance(host,4)
  assert.equal(remainingLitres(v),before)
  assert.equal(action(guest,menuAction('roadWork','draw',boot(guest))),false)
  advance(host,1.8)
  assert.ok(Math.abs(before-remainingLitres(v)-1)<1e-8)
  assert.deepEqual(host.bag,{roadTin:1})
  host.p=[18,18]
  assert.equal(action(host,command),false)
  assert.equal(action(host,menuAction('service','roadTin',f)),false)
  assert.deepEqual(host.bag,{roadTin:1})
})

test('occupancy and the first dedicated driver protect a car across stops, a second driver and checkpoints',()=>{
  const {host,guest,state,v}=team(),other=boot(guest)
  const draw=menuAction('roadWork','draw',other)
  assert.ok(action(guest,draw))
  host.drive(v)
  assert.equal(v.roadKeeper,'host')
  assert.equal(action(guest,draw),false)
  advance(guest,4)
  assert.equal(guest.bag.scrap,1)
  advance(host,2)
  host.drive(v)
  advance(host,2)
  guest.bag.roadTin=1
  const f=boot(guest)
  assert.match(workPlan(guest,f,'draw').error,/Another driver/)
  assert.equal(action(guest,menuAction('service','roadTin',f)),false)
  assert.equal(action(guest,menuAction('roadWork','mark',f)),false)
  assert.equal(guest.bag.roadTin,1)
  assert.doesNotMatch(roadPanel({game:guest},f),/data-do="roadWork:mark"/)
  guest.drive(v)
  assert.equal(guest.driving,v.id)
  advance(guest,2)
  guest.drive(v)
  advance(guest,2)
  assert.equal(v.roadKeeper,'host')
  const group=state.checkpointGroup()
  const saved=restoreState(state.settings,group.personal.guest,group.shared)
  assert.equal(saved.vehicles.ride.roadKeeper,'host')
  saved.vehicles.ride.roadKeeper='not-a-seat'
  assert.throws(()=>validateSurvivor(saved))
  const frame=serialized(makeFrame(host))
  frame.transport.cars.find(x=>x.id===v.id).roadKeeper='unrecognised'
  assert.throws(()=>validateFrame(frame,host))
})

test('dedicated work leaves private, already driven, drifting and occupied vehicles alone and relay never mutates',()=>{
  for(const change of [{homeGarage:true},{military:'troop'},{parked:true},{tripTime:0},{metres:1},
    {nick:'Mine'},{generated:false},{getaway:true},{tow:'other'},{v:1},{spin:.03},{airborne:true}]){
    const {host,v}=team(),f=boot(host)
    Object.assign(v,change)
    assert.ok(workPlan(host,f,'draw').error)
    assert.equal(startRoadWork(host,f,'draw'),false)
    assert.equal(host.bag.scrap,1)
  }
  const {host,guest,v}=team(),f=boot(host)
  guest.partner={ride:v.id}
  assert.equal(action(host,menuAction('roadWork','draw',f)),false)
  guest.partner=null;guest.passenger=v.id
  assert.equal(action(host,menuAction('roadWork','draw',f)),false)
  const {g,open}=yard()
  const d=open(18)
  g.coopWorld={}
  g.bag={scrap:1,roadTin:1}
  assert.equal(startRoadWork(g,d,'draw'),false)
  assert.equal(markRoadCar(g,d),false)
  assert.equal(pourReserve(g,d),false)
  assert.doesNotMatch(roadPanel({game:g},d),/data-do="roadWork:/)
})

test('a stranded player without an intact shell gets specific supply leads',()=>{
  const {g,open}=yard()
  g.salvaged={wreckQ:true}
  const f=open(2),app={game:g}
  const html=roadPanel(app,f)
  assert.match(html,/findGoods:scrap/)
  assert.match(html,/findGoods:wire/)
  g.cache[f.id]={wire:1,scrap:2}
  assert.doesNotMatch(roadPanel(app,f),/findGoods:(wire|scrap)/)
})

test('a depleted forecourt can be skipped for the next real fuel stop with bounded worker exclusions',()=>{
  const world=new World('Briar-AFCQWT'),p=[11945503.376,6504345.685]
  const first=nearestMotor(world,p)
  const q={op:'garage',id:7,p,excluded:[first.id]}
  const second=nearestMotor(world,p,q.excluded)
  assert.equal(first.name,'Petrel Motor Service')
  assert.notEqual(second.id,first.id)
  assert.ok(validWorldRequest(q))
  for(const excluded of [[''],[42],['a'.repeat(257)],Array(129).fill('x')])
    assert.equal(validWorldRequest({...q,excluded}),false)
})

test('crossing 1% and losing power each give a single recovery cue while the car still coasts',()=>{
  const {g,car}=yard()
  const cues=[]
  g.message=(text,seconds,group)=>{if(group==='road')cues.push(text)}
  Object.assign(car,{hp:100,fuel:1.000001,v:12})
  g.driving=car.id;g.p=car.p.slice()
  g.motor(input,1/30)
  assert.match(cues[0],/Below 1%/)
  car.fuel=.000001
  for(let i=0;i<10;i++)g.motor(input,1/30)
  assert.equal(car.fuel,0)
  assert.ok(car.v>0)
  assert.equal(cues.length,2)
  assert.match(cues[1],/Tank empty.*storage/)
})
