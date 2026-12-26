import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector2,Vector3,Vector4} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {View} from '../src/renderer.js'
import {add,dist,normal,tile,turn} from '../src/geo.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {makeCaravan} from '../src/caravan.js'
import {tickBoard,transferYaw} from '../src/boarding.js'
import {exitChoices} from '../src/vehicle-access.js'
import {approachHint,doorControls} from '../src/vehicle-access-hud.js'
import {choiceIntent,cycleChoice} from '../src/interaction-choice.js'
import {rideCandidate} from '../src/passenger-motion.js'
import {SharedState} from '../src/shared-state.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {action,keyAction,menuAction,openSource} from '../src/server-actions.js'
import {vicinity} from '../src/vicinity.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {aimAt,flat,input,world} from './fixture.mjs'

const road={mode:'explore',seed:'Unit',nonce:47}
let streets
function hollow(p){
  const seed='Hollow-18PWFT0'
  streets??=new Land(new World(seed))
  const d=streets.generate(...p.map(tile),0,'survival','full',47)
  const g=world({...road,seed},d)
  const v=Object.values(g.vehicles).find(a=>dist(a.p,p)<.001)
  g.reindex()
  return {g,v}
}
function vehicle(key='estate',d=flat()){
  const service=['carrier','troop','power','forklift'].includes(key)
  // Service bays skip a vehicle if the survivor spawns in its footprint.
  const car=service?militaryVehicle(d,[7,0],0,[0,-1],key):{...orderVehicle(buildOrder('Ridge',key,2)),p:[0,0],y:0,yaw:0}
  if(!service)d.vehicles.push(car)
  const g=world(road,d)
  g.reindex()
  const v=g.vehicles[car.id]
  v.hp=100;v.fuel=93
  return {g,v}
}
function ready(g,v){
  g.driving=v.id;v.parked=false
  g.p=v.p.slice();g.y=v.y;g.camYaw=g.yaw=v.yaw;g.speed=0
  g.updateContext()
}
function frameAt(g,n=1){
  const unit=value=>({value})
  const view=Object.assign(Object.create(View.prototype),{
    player:{root:{}},eyeBlend:0,origin:g.p.slice(),openLeaves:[],pressure:0,camDistance:3.38,
    settings:{fov:57,motion:false},cam:new PerspectiveCamera(57,16/9,.065,8200),particles:{},
    uniforms:{lampOrigin:unit(new Vector3()),lampAxis:unit(new Vector3()),beams:unit(new Vector4()),
      rearLamps:unit(new Vector4()),beamDirection:unit(new Vector3()),rain:unit(0),snow:unit(0),lightOn:unit(0)},
    screen:{focus:unit(0),portraitLens:unit(new Vector2())}
  })
  for(let i=0;i<n;i++)view.camera(g,1/60)
  return view
}

test('a parked scooter in Hollow has a walkable dismount around the rear tyre and an exact return',()=>{
  const {g,v}=hollow([-3729957.93195,8774033.13291])
  assert.equal(coachPlan(v).key,'scooter')
  ready(g,v)
  const key='boot/'+v.id
  g.cache[key]={water:2}
  g.interact(true)
  assert.equal(g.driving,null)
  assert.ok(g.board.exit&&g.board.steps.length>=3&&!v.fall)
  const b=g.board
  for(const step of b.steps){
    assert.ok(!g.space.solid(step.b,g.space.ground(step.b,v.y),.29,1.67,v.id))
    assert.ok(!g.space.water(step.b,v.y))
  }
  tickBoard(g,input,.53)
  const target=b.target.slice(),phase=b.progress
  g.updateContext()
  assert.equal(g.bootSource().vehicle,v.id)
  g.interact(false,choiceIntent(g))
  assert.equal(g.driving,v.id)
  assert.ok(!g.board.exit&&dist(target,g.board.target)<1e-8)
  assert.ok(Math.abs(phase-g.board.progress)<1e-8)
  assert.deepEqual(g.cache[key],{water:2})
})

test('a kerbside post leaves enough room to step towards a Hollow sedan and follow its sill',()=>{
  const {g,v}=hollow([-3720996.536038606,8772951.447978454])
  assert.equal(coachPlan(v).key,'sedan')
  g.p=add(v.p,normal(v.u),-2.359)
  g.y=g.space.ground(g.p,v.y)
  aimAt(g,v.p,v.y+.72)
  g.interact(false,choiceIntent(g))
  const b=g.board
  assert.equal(g.driving,v.id)
  assert.ok(b.path.length>=2&&b.side===-1)
  assert.ok(g.space.cast(b.p,b.y+.45,b.goal,g.space.ground(b.goal,v.y)+.45,.306)<.99)
  while(b.approach<1){
    tickBoard(g,input,1/60)
    const h=g.space.ground(b.walk,v.y)
    assert.ok(!g.space.solid(b.walk,h,.305,1.73))
  }
})

test('an uphill approach is navigable when each step is small, but a single high ledge still blocks the saddle',()=>{
  const {g,v}=hollow([-3730161.294611286,8774194.833080225])
  assert.equal(coachPlan(v).key,'tourer')
  g.p=add(v.p,normal(v.u),1.887)
  g.y=g.space.ground(g.p,v.y)
  assert.ok(g.y-v.y>.8)
  aimAt(g,v.p,v.y+.77)
  g.interact(false,choiceIntent(g))
  assert.ok(g.board?.bike&&g.driving===v.id)
  const {g:h,v:other}=vehicle('tourer')
  h.space.ground=q=>q[0]>1.3?.85:0
  h.p=[2.05,0];h.y=.85
  assert.ok(h.canReachCar(other))
  h.drive(other)
  assert.ok(!h.driving&&!h.board)
})

test('a low barrier or a different deck cannot be skipped by instant mounting under pressure',()=>{
  for(const key of ['citybike','superbike']){
    const fence={a:[1.32,-5],b:[1.32,5],r:.04,y:0,h:.55}
    const {g,v}=vehicle(key,flat(0,0,[fence]))
    g.p=[2.18,0];g.y=0;g.horde.pressure=3
    aimAt(g,v.p,.8)
    assert.ok(g.canReachCar(v))
    assert.match(approachHint(g,v),/No clear path/)
    g.drive(v)
    assert.ok(!g.driving&&!g.board)
    assert.deepEqual(g.p,[2.18,0])
    g.p=[-1.7,0];g.y=3.41
    assert.equal(g.canReachCar(v),false)
    assert.equal(g.bootSource(),undefined)
    g.drive(v)
    assert.ok(!g.driving)
    g.y=0;g.air=true
    g.drive(v)
    assert.ok(!g.driving)
    g.air=false
    g.drive(v)
    assert.equal(g.driving,v.id)
    assert.equal(g.board,null)
  }
})

test('turn back and reboard preserve the exact door, boots, heading and sight line across vehicle types',()=>{
  for(const key of ['estate','citybike','superbike','troop','carrier','forklift'])for(const phase of [.21,.56]){
    const {g,v}=vehicle(key),plan=coachPlan(v)
    g.p=add(add(v.p,v.u,plan.cycle?plan.seatX:plan.hip[0]),normal(v.u),plan.w+.98)
    g.y=g.space.ground(g.p,v.y)
    g.yaw=.83;g.camYaw=-1.71;g.pitch=.47
    const origin=g.p.slice(),yaw=g.camYaw
    g.drive(v)
    assert.ok(g.board,key)
    tickBoard(g,input,g.board.travel+g.board.duration*phase)
    const b=g.board,view=frameAt(g,20)
    const orient=view.cam.quaternion.clone(),head=transferYaw(b,g.camYaw)
    const sight=b.target.slice()
    assert.match(doorControls(g),/Turn back/)
    g.drive(v)
    assert.equal(g.driving,null)
    assert.ok(g.board.exit&&!v.fall)
    assert.ok(dist(origin,g.p)<1e-8)
    assert.ok(Math.abs(turn(g.camYaw,yaw))<1e-8)
    view.camera(g,1/60)
    assert.ok(orient.angleTo(view.cam.quaternion)<.001,key)
    for(const exit of [true,false]){
      if(!exit)g.drive(v)
      assert.equal(g.board.exit,exit)
      assert.ok(Math.abs(turn(transferYaw(g.board,g.camYaw),head))<1e-8)
      assert.ok(Math.abs(g.board.progress-phase)<1e-8)
      assert.ok(dist(sight,g.board.target)<1e-8)
      if(!plan.cycle)assert.ok(Math.abs(g.board.angle-b.angle)<1e-8)
      const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
      assert.equal(!!saved.driving,!exit)
      assert.ok(!saved.board&&!saved.rideBoard)
    }
    assert.equal(g.driving,v.id)
    assert.equal(g.speed,0)
    assert.equal(g.y,v.y)
  }
})

test('looking at the upper or lower pitch stop while mounting cannot push a reversal outside the wire range',()=>{
  for(const pitch of [-1.07,1.25]){
    const {g,v}=vehicle('superbike')
    g.p=[1.64,0];g.y=0;g.pitch=pitch
    g.drive(v)
    tickBoard(g,input,g.board.travel+g.board.duration*.48)
    g.pitch=pitch
    const view=frameAt(g,12),eye=view.cam.quaternion.clone()
    for(const exit of [true,false]){
      g.drive(v)
      view.camera(g,1/60)
      assert.equal(g.board.exit,exit)
      assert.ok(eye.angleTo(view.cam.quaternion)<.001)
      assert.ok(g.pitch>=-1.201&&g.pitch<=1.271)
    }
  }
})

test('a nearby car cannot steal a boot during release, while a deliberate new aim or step takes priority',()=>{
  const d=flat()
  d.vehicles.push({id:'mine',p:[0,0],y:0,yaw:0,model:1},{id:'nearer',p:[3.14,0],y:0,yaw:0,model:1})
  const g=world(road,d),{mine,nearer}=g.vehicles
  g.reindex();ready(g,mine)
  g.interact()
  assert.ok(g.board.exit&&dist(g.p,nearer.p)<dist(g.p,mine.p))
  tickBoard(g,input,.41)
  g.updateContext()
  assert.equal(g.prompt.item,mine)
  assert.equal(g.bootSource().vehicle,'mine')
  aimAt(g,nearer.p,.9)
  assert.equal(g.prompt.item,nearer)
  assert.equal(g.bootSource().vehicle,'nearer')
  g.camYaw=0;g.pitch=.147;g.p=add(g.p,mine.u,.28)
  g.updateContext()
  assert.equal(g.bootSource().vehicle,'nearer')
})

test('a stationary boot opened while leaving survives one co-op panel round trip without opening another source',()=>{
  const d=flat()
  d.vehicles.push({id:'mine',p:[0,0],y:0,yaw:0,model:1},{id:'nearer',p:[3.14,0],y:0,yaw:0,model:1})
  const g=world(road,d),room=new SharedState(road),client=world(road)
  room.bind('host',g)
  const v=g.vehicles.mine
  g.ready=true;g.reindex();ready(g,v)
  g.cache['boot/mine']={water:4};g.cache['boot/nearer']={water:4}
  assert.ok(action(g,keyAction('KeyE')))
  tickBoard(g,input,.53);g.updateContext()
  assert.ok(action(g,keyAction('KeyO')))
  const frame=JSON.parse(JSON.stringify(makeFrame(g)))
  assert.equal(frame.panel?.data.id,'boot/mine')
  assert.ok(!frame.panel.data.release)
  const events=[]
  assert.ok(applyFrame(client,frame,{panel:(_,f)=>events.push(f.id)}))
  assert.deepEqual(events,['boot/mine'])
  assert.equal(makeFrame(g).panel,undefined)
  assert.deepEqual(vicinity(g),[])
  const take=menuAction('take','water',{id:'boot/mine'})
  assert.ok(action(g,take))
  assert.ok(!action(g,menuAction('take','water',{id:'boot/nearer'})))
  tickBoard(g,input,2.3);g.updateContext()
  assert.equal(g.targetCar().id,'nearer')
  assert.equal(openSource(g).id,'boot/mine')
  assert.ok(action(g,take))
  v.lateral=.8
  assert.ok(!action(g,take))
  v.lateral=0
  const guest=world(road)
  room.bind('guest',guest)
  guest.driving=v.id
  assert.ok(!action(g,take))
  guest.driving=null
  g.p=add(g.p,v.u,.24)
  assert.ok(!action(g,take))
  assert.equal(g.cache['boot/mine'].water,2)
  assert.equal(g.cache['boot/nearer'].water,4)
})

test('a visible parked car can be selected from the side, but the shoulder ray cannot go through a divider',()=>{
  const d=flat()
  d.vehicles.push({id:'left',p:[-1.73,-2.87],y:0,yaw:0,model:1},{id:'right',p:[1.73,-2.87],y:0,yaw:0,model:1})
  const g=world(road,d)
  g.reindex();g.updateContext()
  assert.equal(g.prompt,null)
  assert.equal(g.interactionChoices.length,2)
  assert.ok(cycleChoice(g))
  const chosen=g.prompt.item
  assert.equal(g.bootSource().vehicle,chosen.id)
  g.interact(false,choiceIntent(g))
  assert.equal(g.driving,chosen.id)
  const t=flat(0,0,[{a:[.235,-.31],b:[.97,-.31],r:.05,y:0,h:2.7}])
  t.vehicles.push({id:'behind',p:[0,-3],y:0,yaw:0,model:1})
  const h=world(road,t)
  h.reindex()
  assert.ok(h.canReachCar(h.vehicles.behind))
  h.aim={p:[.61,1.34],y:1.19,axis:[0,0,-1]}
  h.updateContext()
  assert.ok(!h.prompt&&!h.interactionChoices.length)
  h.aim={p:[0,.67],y:1.19,axis:[0,0,-1]}
  h.updateContext()
  assert.equal(h.prompt.item,h.vehicles.behind)
})

test('a single side offer and the cargo shortcut use the same vehicle',()=>{
  const d=flat()
  d.vehicles.push({id:'showing',p:[1.73,-2.87],y:0,yaw:0,model:1},{id:'nearer',p:[-1.7,1.35],y:0,yaw:0,model:1})
  const g=world(road,d)
  g.reindex();g.updateContext()
  assert.equal(g.prompt,null)
  assert.equal(g.interactionChoices.length,1)
  assert.equal(g.interactionChoices[0].item.id,'showing')
  assert.equal(g.bootSource().vehicle,'showing')
  g.interact(false,choiceIntent(g))
  assert.equal(g.driving,'showing')
})

test('a live infected at a landing shifts the exit along the sill, while a different floor leaves it alone',()=>{
  const {g,v}=vehicle()
  ready(g,v)
  const old=exitChoices(g,v).right.p
  const z={id:'visitor',hp:70,p:old.slice(),floorY:3.7}
  g.enemies=[z]
  assert.deepEqual(exitChoices(g,v).right.p,old)
  z.floorY=0
  assert.match(doorControls(g),/infected/)
  g.interact()
  assert.ok(!g.driving&&g.board.exit)
  assert.ok(dist(g.p,z.p)>.66)
  assert.ok(!g.space.solid(g.p,g.y,.33,1.73))
})

test('a co-op survivor can stand beside the door without being overlapped by the driver',()=>{
  const d=flat()
  d.vehicles.push({id:'family',p:[0,0],y:0,yaw:0,model:1})
  const g=world(road,d),peer=world(road),room=new SharedState(road)
  room.bind('host',g);room.bind('guest',peer)
  g.reindex();room.sync()
  const v=g.vehicles.family
  ready(g,v)
  peer.p=exitChoices(g,v).right.p.slice()
  peer.y=g.y
  g.interact()
  assert.ok(!g.driving&&g.board?.exit)
  assert.ok(dist(g.p,peer.p)>.66)
  assert.equal(g.board.side,1)
})

test('stepping down from a tall vehicle or a tow rig preserves the chase distance and clears a parked roof',()=>{
  for(const key of ['carrier','troop','power','citybus','estate']){
    const {g,v}=vehicle(key)
    if(key==='estate'){
      const t=makeCaravan(v,'tow')
      g.caravans[t.id]=t;v.tow=t.id
    }
    if(key==='carrier'){
      const other=militaryVehicle({vehicles:[]},[7,6.44],0,[0,-1],'carrier')
      g.vehicles[other.id]={...other,u:[0,-1],type:'car',hp:90,v:0}
    }
    g.reindex();ready(g,v)
    const view=frameAt(g,70),origin=view.cam.position.clone()
    g.interact()
    assert.ok(g.board?.exit,key)
    view.camera(g,1/60)
    assert.ok(view.cam.position.distanceTo(origin)<.09,key)
    let step=0
    while(g.board){
      const eye=view.cam.position.clone()
      tickBoard(g,input,1/60)
      view.camera(g,1/60)
      step=Math.max(step,view.cam.position.distanceTo(eye))
      assert.ok(g.aim.p.every(Number.isFinite))
    }
    assert.ok(step<.84,key+' camera step '+step)
  }
})

test('looking away on dismount eases inside the parked body before the on-foot collision handoff',()=>{
  for(const key of ['estate','troop','citybike','superbike']){
    const {g,v}=vehicle(key),bike=coachPlan(v).cycle
    ready(g,v)
    g.camYaw+=(bike?-1:1)*Math.PI/2
    const view=frameAt(g,75)
    g.interact(!!bike)
    assert.ok(g.board?.exit)
    const yaw=g.camYaw
    let peak=0
    while(g.board){
      const eye=view.cam.position.clone()
      tickBoard(g,input,1/60)
      view.camera(g,1/60)
      peak=Math.max(peak,view.cam.position.distanceTo(eye))
    }
    assert.equal(g.camYaw,yaw)
    assert.ok(peak<.55,key+' sudden camera displacement '+peak)
    const clear=g.space.cast(g.p,g.y+1.23,g.aim.p,g.aim.y,.2)
    assert.ok(clear>.99,key+' camera in vehicle')
  }
})

test('two stopped drivers offer the aimed passenger seat even when the other car is nearer',()=>{
  const state=new SharedState(road)
  const seat=role=>{
    const d=flat()
    d.vehicles.push({id:'west',p:[-2.3,0],y:0,yaw:0,model:1},{id:'east',p:[1.73,0],y:0,yaw:0,model:1})
    const g=world(road,d)
    state.bind(role,g)
    g.reindex()
    return g
  }
  const first=seat('host'),second=seat('guest'),rider=seat('guest2')
  ready(first,first.vehicles.east);ready(second,second.vehicles.west)
  state.sync()
  rider.p=[0,0];rider.y=0
  aimAt(rider,rider.vehicles.west.p,.8)
  const peers=[{role:'host',car:{id:'east'}},{role:'guest',car:{id:'west'}}]
  const client=world(road)
  assert.ok(applyFrame(client,JSON.parse(JSON.stringify(makeFrame(rider))),{}))
  client.p=rider.p.slice();client.y=rider.y;client.camYaw=rider.camYaw;client.pitch=rider.pitch
  assert.equal(rideCandidate(client,peers)?.car.id,'west')
  assert.ok(rider.rideAlong())
  assert.equal(rider.passenger,'west')
  assert.equal(first.driving,'east')
  const b=rider.rideBoard
  assert.ok(b)
  b.elapsed=b.travel+b.duration*.32
  rider.update(1/60,input)
  const old=b.target.slice()
  rider.rideAlong()
  assert.ok(!rider.passenger&&rider.rideBoard.exit)
  assert.ok(dist(old,rider.rideBoard.target)<1e-8)
  assert.ok(rider.rideAlong('west'))
  assert.equal(rider.passenger,'west')
  assert.ok(dist(old,rider.rideBoard.target)<1e-8)
})
