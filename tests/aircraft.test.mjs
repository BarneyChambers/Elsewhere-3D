import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector2,Vector3} from 'three'
import {aircraftCamera} from '../src/aircraft-view.js'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {findAirfield} from '../src/airfield-plan.js'
import {airframes,fixedWing} from '../src/airframes.js'
import {FlightYoke} from '../src/air-input.js'
import {aircraftHud,drawFlightStick} from '../src/aircraft-hud.js'
import {aircraftKey,aircraftStep,movedPlanes} from '../src/aircraft.js'
import {toggleFlight} from '../src/flight.js'
import {add,dist,tile,tileKey} from '../src/geo.js'
import {aimAt,advance,world,flat} from './fixture.mjs'

test('keyboard cruise trim matches the wheel in flight and stays idle during taxi',()=>{
  const g={pilot:{airborne:false}},stick=new FlightYoke()
  aircraftKey(g,'Equal',stick)
  assert.equal(stick.power,.5)
  g.pilot.airborne=true
  for(const code of ['Equal','NumpadAdd'])aircraftKey(g,code,stick)
  assert.equal(stick.power,.7)
  for(const code of ['Minus','NumpadSubtract'])aircraftKey(g,code,stick)
  assert.equal(stick.power,.5)
  for(let i=0;i<10;i++)aircraftKey(g,'Equal',stick)
  assert.equal(stick.power,1)
})

const seed='Sable-KBECPX',location=[-16287446.8,-11107917.4]
const atlas=new World(seed),place=findAirfield(atlas,location)
const land=new Land(atlas),start={seed,p:place.approach,yaw:place.yaw,centre:place.p,town:place.name}
function stream(g){
  const [a,b]=g.p.map(tile)
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    if(!g.space.sectors.has(tileKey(i,j)))g.integrate(land.generate(i,j,64))
  }
}
function arrive(saved){
  const g=new Game(start,{mode:'explore',testKit:false,saved})
  stream(g);g.readyAtSpawn(!!saved)
  return g
}
function board(g){
  const plane=g.planes.get(place.id)
  aimAt(g,plane.p,plane.y+airframes[plane.type].axis)
  assert.equal(g.prompt?.action,'pilot')
  g.interact()
  assert.equal(g.pilot,plane)
  return plane
}
function run(g,input,limit,done){
  for(let i=0;i<limit*20&&!done();i++){
    if(i%10===0||g.pilot.waiting)stream(g)
    g.time+=.05
    aircraftStep(g,input,.05)
  }
  assert.ok(done(),'Flight phase timed out')
}

const mouse={flightMouse:1,sensitivity:1}

test('mouse controls are bounded, noise tolerant, reversible and independent of event rate',()=>{
  const v={airborne:true},a=new FlightYoke(),b=new FlightYoke()
  assert.equal(a.move(v,-5,5,false,mouse),true)
  assert.equal(a.bank,0);assert.equal(a.pitch,0)
  a.center()
  a.move(v,73,-90,false,mouse)
  for(let n=0;n<10;n++)b.move(v,7.3,-9,false,mouse)
  assert.ok(a.bank>0&&a.bank<.5&&a.pitch>a.bank)
  assert.ok(Math.abs(a.bank-b.bank)<1e-12&&Math.abs(a.pitch-b.pitch)<1e-12)
  a.move(v,500,-500,false,mouse)
  assert.equal(a.bank,1);assert.equal(a.pitch,1)
  a.center()
  assert.ok(!a.move(v,-150,150,false,{...mouse,flightMouse:0}))
  assert.equal(a.bank,0);assert.equal(a.pitch,0)
  a.move(v,-85,85,false,{sensitivity:2,flightMouse:-1})
  assert.equal(a.bank,-1);assert.equal(a.pitch,1)
  a.look=true
  assert.ok(!a.move(v,400,-400,false,mouse))
  assert.equal(a.pitch,1);assert.equal(a.bank,-1)
  for(let j=0;j<20;j++)a.trimPower(1)
  assert.equal(a.power,1)
  for(let j=0;j<20;j++)a.trimPower(-1)
  assert.equal(a.power,0)
})

test('mouse takeoff and landing at Foz, no steering during taxi or leftover inputs after landing',()=>{
  const g=arrive(),v=board(g),yoke=new FlightYoke()
  assert.ok(!yoke.move(v,82,-140,false,mouse))
  aircraftKey(g,'KeyT',yoke)
  assert.ok(!yoke.move(v,200,200,false,mouse))
  run(g,{yoke},40,()=>!v.taxi)
  const heading=v.yaw
  assert.ok(yoke.move(v,210,-145,true,mouse))
  assert.equal(yoke.bank,0)
  run(g,{yoke,w:true},16,()=>v.agl>15)
  assert.equal(v.yaw,heading)
  assert.ok(v.pitch>0&&v.climb>0)
  aircraftKey(g,'KeyR',yoke)
  assert.equal(yoke.pitch,0)
  assert.ok(yoke.move(v,0,145,false,mouse))
  run(g,{s:true,yoke},28,()=>!v.airborne&&v.v===0)
  assert.ok(g.messages.some(m=>m.text.startsWith('Touchdown')))
  assert.equal(yoke.pitch,0)
  assert.ok(!('yoke' in g.snapshot().planes[0]))
})

test('fixed-wing aircraft bank with mouse, keyboard takes over per axis and the camera tracks each turn immediately',()=>{
  for(const type of Object.keys(fixedWing)){
    const spec=airframes[type],p=[0,0],u=[0,-1],sector=flat()
    sector.planes=[{id:type,type,paint:0,p,u,yaw:0}]
    const g=world({mode:'explore'},sector)
    g.p=add(p,[1,0],spec.body*.5+1.7)
    aimAt(g,p,spec.axis);g.interact()
    const v=g.pilot,yoke=new FlightYoke()
    v.v=spec.rotate+.5
    yoke.move(v,120,-132,true,mouse)
    aircraftStep(g,{w:true,yoke},.02)
    assert.ok(v.airborne&&v.bank===0)
    v.agl=v.y=42
    yoke.move(v,114,0,true,mouse)
    for(const nose of [false,true]){
      if(nose)aircraftKey(g,'KeyV',yoke)
      const old=v.yaw
      aircraftStep(g,{yoke},.02)
      assert.ok(v.yaw>old&&v.bank>0)
      assert.equal(g.camYaw,v.yaw)
      assert.equal(g.pitch,nose?.044-v.pitch:.224-v.pitch*.49)
      g.camYaw+=.61;g.pitch-=.25
      aircraftStep(g,{yoke,looking:true},.02)
      assert.ok(Math.abs(g.camYaw-v.yaw-.61)<1e-12)
      assert.ok(Math.abs(g.pitch+.25-(nose?.044-v.pitch:.224-v.pitch*.49))<1e-12)
      aircraftStep(g,{yoke},.02)
      assert.ok(g.camYaw>v.yaw&&g.camYaw-v.yaw<.61)
      aircraftKey(g,'KeyR',yoke)
      assert.equal(g.camYaw,v.yaw);assert.equal(yoke.bank,0);assert.equal(yoke.pitch,0)
      yoke.move(v,110,-105,false,mouse)
    }
    aircraftStep(g,{yoke,a:true},.02)
    assert.equal(yoke.bank,0);assert.ok(yoke.pitch>0)
    aircraftStep(g,{yoke,sink:true},.02)
    assert.equal(yoke.pitch,0)
    yoke.trimPower(1)
    const before=v.throttle
    aircraftStep(g,{yoke},.02)
    assert.ok(v.throttle>before)
  }
})

test('nose view skips chase probes and switching back restores terrain and obstacle checks',()=>{
  const v={type:'lark',p:[10,20],u:[0,-1],y:9,pitch:0,bank:0,yaw:0}
  const view={cam:new PerspectiveCamera(),settings:{fov:64},screen:{focus:{},portraitLens:{value:new Vector2()}},
    particles:{},uniforms:{lampOrigin:{value:new Vector3()},lampAxis:{value:new Vector3()},lightOn:{},rain:{value:0},snow:{value:0}},
    pos(p,y,target){target.set(p[0],y,p[1])}}
  let heights=0,casts=0,clear=1
  const g={pilot:v,space:{height(){heights++;return 9},cast(){casts++;return clear}}}
  aircraftKey(g,'KeyV')
  aircraftCamera(view,g)
  assert.deepEqual([heights,casts],[0,0])
  assert.equal(g.aim.p[1],20-airframes.lark.length*.511)
  assert.equal(g.aim.fov,72)
  aircraftKey(g,'KeyV')
  aircraftCamera(view,g)
  assert.deepEqual([heights,casts],[1,1])
  assert.ok(g.aim.p[1]>20)
  assert.equal(g.aim.fov,64)
  clear=.05
  aircraftCamera(view,g)
  assert.equal(g.aim.p[1],20-airframes.lark.length*.511)
  assert.equal(g.aim.fov,72)
  v.airborne=true;v.agl=50
  aircraftCamera(view,g)
  assert.deepEqual([heights,casts],[3,2])
  assert.ok(g.aim.p[1]>20)
})

test('a level horizon leaves pitch, bank, direction and stall cues available in either flight camera',()=>{
  const view={cam:new PerspectiveCamera(),settings:{motion:false,fov:64},screen:{focus:{},portraitLens:{value:new Vector2()}},
    particles:{},uniforms:{lampOrigin:{value:new Vector3()},lampAxis:{value:new Vector3()},lightOn:{},rain:{value:0},snow:{value:0}},
    pos(p,y,target){target.set(p[0],y,p[1])}}
  for(const nose of [false,true])for(const bank of [-.61,0,.61]){
    const v={type:'lark',p:[10,20],u:[0,-1],y:100,pitch:.08,bank,yaw:0,airborne:true,agl:90,nose,v:3,climb:-1,throttle:.2}
    const g={pilot:v,space:{height:()=>0},camYaw:.07,pitch:.1}
    aircraftCamera(view,g)
    assert.equal(view.cam.rotation.z,0)
    assert.equal(view.cam.rotation.x,-.1)
    assert.equal(view.cam.rotation.y,-.07)
    assert.equal(g.pilot.bank,bank)
    const ui=aircraftHud(v,1,false)
    assert.match(ui.gauge,/Stall/)
    assert.match(ui.hint,bank===0?/Wings level/:bank<0?/Bank 35° left/:/Bank 35° right/)
  }
})

test('stick and help follow the selected flight mode, view and free look',()=>{
  const v={type:Object.keys(fixedWing)[0],airborne:true,agl:50,v:100,climb:0,throttle:.75,nose:false}
  const i={yoke:new FlightYoke()},el={hidden:true,firstElementChild:{lastElementChild:{setAttribute:(k,val)=>{el[k]=val}}}}
  assert.match(aircraftHud(v,-1).hint,/pull back/)
  assert.doesNotMatch(aircraftHud(v,0).hints,/RMB/)
  drawFlightStick(el,v,i,mouse)
  assert.ok(!el.hidden)
  i.yoke.move(v,145,-145,false,mouse)
  drawFlightStick(el,v,i,mouse)
  assert.equal(el.transform,'translate(50 -50)')
  v.nose=true
  drawFlightStick(el,v,i,mouse)
  assert.equal(el.className,'nose')
  drawFlightStick(el,v,{...i,looking:true},mouse)
  assert.ok(el.hidden)
  drawFlightStick(el,v,i,{flightMouse:0})
  assert.ok(el.hidden)
  drawFlightStick(el,null,i,mouse)
  assert.ok(el.hidden)
})

test('airport finder places the player in sight and reach of a real parked plane',()=>{
  assert.equal(place.code,'E-1S0WKET')
  assert.equal(place.plane,'Lark 4')
  const g=arrive(),plane=g.planes.get(place.id)
  assert.ok(plane)
  assert.equal(g.snapshot().planes,undefined)
  assert.ok(g.space.dynamic.some(s=>s.entity===place.id))
  g.camYaw=place.yaw+Math.PI;g.updateContext()
  assert.notEqual(g.prompt?.action,'pilot')
  board(g)
  assert.ok(!g.space.dynamic.some(s=>s.entity===place.id))
  assert.equal(g.prompt,null)
  toggleFlight(g)
  assert.ok(!g.flight&&g.pilot)
  assert.notEqual(findAirfield(atlas,location,false,movedPlanes(g,true)).id,place.id)
  g.interact()
  assert.ok(!g.pilot)
  assert.ok(g.space.dynamic.some(s=>s.entity===place.id))
  assert.equal(movedPlanes(g,true).length,0)
})

test('assisted taxi follows the mapped spur, brakes for pause, streams and resumes after save',()=>{
  const g=arrive(),plane=board(g)
  aircraftKey(g,'KeyT')
  advance(g,2)
  assert.ok(plane.taxi&&dist(plane.p,place.p)>3)
  aircraftKey(g,'KeyT')
  advance(g,2)
  assert.equal(plane.v,0)
  assert.ok(plane.taxiPaused)
  const snapshot=g.snapshot()
  assert.equal(snapshot.planes.length,1)
  const fresh=arrive(snapshot),pilot=fresh.pilot
  assert.deepEqual(pilot.p,plane.p)
  assert.ok(pilot.taxiPaused)
  aircraftKey(fresh,'KeyT')
  run(fresh,{},32,()=>!pilot.taxi)
  assert.equal(pilot.v,0)
  assert.ok(dist(pilot.p,plane.p)>40)
  assert.equal(fresh.space.road(fresh.p)?.feature.tags?.aeroway,'runway')
  assert.ok(snapshot.planes[0].taxiPaused&&snapshot.planes[0].taxi.length>1)
})

test('takeoff, midair restore, camera switch, landing and exit retain one moved aircraft',()=>{
  const g=arrive(),plane=board(g)
  aircraftKey(g,'KeyT')
  run(g,{},32,()=>!plane.taxi)
  run(g,{w:true,rise:true},16,()=>plane.agl>14)
  g.interact()
  assert.equal(g.pilot,plane)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const next=arrive(saved),pilot=next.pilot
  assert.equal(pilot.id,place.id)
  assert.ok(pilot.airborne)
  assert.equal(next.y,plane.y)
  assert.equal(next.y,next.pilot.y)
  aircraftKey(next,'KeyV')
  assert.ok(pilot.nose)
  aircraftKey(next,'KeyV')
  run(next,{s:true,sink:true},28,()=>!pilot.airborne&&pilot.v===0)
  assert.equal(next.y,next.space.ground(pilot.p))
  assert.ok(next.messages.some(m=>m.text.startsWith('Touchdown')))
  aircraftKey(next,'KeyE')
  assert.ok(!next.pilot&&dist(next.p,pilot.p)>1.6)
  assert.ok(!next.space.solid(next.p,next.y))
  assert.ok(dist(pilot.p,place.p)>120)
  const parked=next.snapshot()
  const restore=arrive(parked)
  assert.ok(!restore.pilot)
  assert.deepEqual(restore.planes.get(place.id).p,pilot.p)
  assert.equal(restore.snapshot().planes.length,1)
})

test('taxiway lookahead stops at braking distance and respects the end of reverse travel',()=>{
  const g=world({mode:'explore'})
  let reads=0
  const path=[[0,-32],[0,-42]]
  Object.defineProperty(path,1,{get(){reads++;return [0,-42]}})
  const v=g.pilot={id:'test',type:'solstice',p:[0,0],u:[0,-1],y:0,yaw:0,
    bank:0,pitch:0,v:16,throttle:0,climb:0,reverseSteps:0,taxi:path}
  aircraftStep(g,{},.05)
  assert.equal(v.v,16)
  assert.equal(reads,0)
  v.p=[0,-30]
  aircraftStep(g,{},.05)
  assert.equal(reads,1)
  assert.equal(v.v,16-airframes.solstice.brake*.05)
  v.p=[0,-31];v.v=-6;v.reverseSteps=1
  aircraftStep(g,{},.05)
  assert.equal(reads,1)
  assert.equal(v.v,-6+airframes.solstice.brake*.05)
})

test('missing terrain cannot consume waypoints or send a plane down to sea level',()=>{
  const sector=flat(),p=[4,-63.96]
  const v={id:'test',type:'lark',paint:0,p,u:[0,-1],yaw:0,route:{ref:'36',points:[[4,-64.01],[6,-66]],end:[7,-91]}}
  sector.planes=[v]
  sector.heights.fill(211)
  const g=world({mode:'explore'},sector)
  g.p=[6,-63];g.y=211;g.ready=true
  aimAt(g,p,212.4);g.interact()
  const plane=g.pilot
  assert.ok(plane)
  plane.v=5
  plane.taxi=[[4,-64.01],[4,-66]]
  const before=structuredClone(plane.taxi)
  aircraftStep(g,{},.05)
  assert.ok(plane.waiting)
  assert.deepEqual(plane.taxi,before)
  assert.deepEqual(plane.p,p)
  assert.equal(g.y,211)
  const tile=flat(0,-1)
  tile.heights.fill(211);g.integrate(tile)
  aircraftStep(g,{},.05)
  assert.equal(plane.taxi.length,1)
  assert.ok(!plane.waiting&&plane.p[1]<-64)
})

function edgePlane(type,p){
  const spec=airframes[type],sector=flat()
  sector.planes=[{id:'edge',type,paint:0,p,u:[0,-1],yaw:0}]
  const g=world({mode:'explore'},sector)
  g.p=add(p,[-1,0],spec.body*.5+1.7)
  aimAt(g,p,spec.axis)
  g.interact()
  assert.ok(g.pilot)
  return g
}

test('the nose and a reversing tail wait for their own sector before crossing at taxi speed',()=>{
  for(const type of Object.keys(fixedWing))for(const direction of [1,-1]){
    const spec=airframes[type],z=-direction*(64-spec.length*.478-.06)
    const g=edgePlane(type,[0,z]),v=g.pilot,p=v.p.slice()
    v.v=direction*3
    const keys=direction===1?{w:true}:{slow:true}
    aircraftStep(g,keys,.05)
    assert.equal(v.waiting,true,type)
    assert.deepEqual(g.waitingTerrain.map(tile),[0,-direction])
    assert.deepEqual(v.p,p)
    assert.equal(v.v,3*direction)
    g.integrate(flat(0,-direction))
    aircraftStep(g,keys,.05)
    assert.equal(v.waiting,false)
    assert.ok((p[1]-v.p[1])*direction>0)
  }
})

test('a wing waits for streamed obstacles even when the fuselage remains over known terrain',()=>{
  const g=edgePlane('solstice',[48,0]),v=g.pilot
  aircraftStep(g,{},.05)
  assert.ok(!v.waiting,'stationary aircraft should not trigger a streaming notice')
  v.v=6
  v.taxi=[[48,-.02],[48,-36]]
  const taxi=structuredClone(v.taxi)
  aircraftStep(g,{},.05)
  assert.equal(v.waiting,true)
  assert.deepEqual(g.waitingTerrain.map(tile),[1,0])
  assert.deepEqual(v.p,[48,0])
  assert.deepEqual(v.taxi,taxi)
  g.integrate(flat(1,0,[{a:[64.15,-2],b:[64.15,2],h:6,y:0,r:.1}]))
  aircraftStep(g,{},.05)
  assert.ok(!v.waiting)
  assert.deepEqual(v.p,[48,0],'a streamed wall stops the wing')
  assert.equal(v.v,0)
})

test('an empty corner of the swept bounds cannot stall a taxiing aircraft',()=>{
  const g=edgePlane('solstice',[55,-54]),v=g.pilot
  g.integrate(flat(0,-1))
  g.integrate(flat(1,0))
  v.v=6
  aircraftStep(g,{w:true},.05)
  assert.ok(!v.waiting&&v.p[1]<-54,'both contact paths have support')
  assert.ok(!g.space.get([65,-65]),'the diagonal sector stays unloaded')
})

test('high overflight keeps moving without low-altitude wing and runway contact',()=>{
  const g=edgePlane('solstice',[55,0]),v=g.pilot
  Object.assign(v,{airborne:true,v:120,y:900,agl:900})
  aircraftStep(g,{w:true},.05)
  assert.ok(!v.waiting&&v.p[1]<-5)
  assert.equal(v.airborne,true)
})

test('on short final the ground and landing state are held until a wing has clearance',()=>{
  const g=edgePlane('tern',[55,0]),v=g.pilot
  Object.assign(v,{v:32,y:.07,agl:.07,climb:-2,airborne:true})
  aircraftStep(g,{sink:true,s:true},.05)
  assert.equal(v.waiting,true)
  assert.equal(v.airborne,true)
  assert.equal(v.y,.07)
  assert.equal(v.climb,-2)
  assert.deepEqual(v.p,[55,0])
  assert.ok(!g.messages.some(m=>m.text.startsWith('Touchdown')))
  g.integrate(flat(1,0))
  aircraftStep(g,{sink:true,s:true},.05)
  assert.equal(v.airborne,false)
  assert.ok(g.messages.some(m=>m.text.startsWith('Touchdown')))
})

test('all four frames taxi, bank in the air and shed lift below their own stall speeds',()=>{
  for(const type of Object.keys(fixedWing)){
    const spec=airframes[type],p=[0,0],u=[0,-1]
    const sector=flat()
    sector.planes=[{id:type,type,paint:0,p,u,yaw:0}]
    const g=world({mode:'explore'},sector)
    g.p=add(p,[1,0],spec.body*.5+1.7)
    aimAt(g,p,spec.axis);g.interact()
    assert.equal(g.pilot?.type,type)
    const v=g.pilot
    aircraftStep(g,{w:true,rise:true},.05)
    assert.ok(v.v>0&&!v.airborne)
    v.v=spec.rotate+.5
    aircraftStep(g,{w:true,rise:true},.05)
    assert.ok(v.airborne)
    v.y=v.agl=38
    for(let i=0;i<10;i++)aircraftStep(g,{d:true},.05)
    assert.ok(v.bank>0&&v.yaw>0)
    v.v=spec.rotate*.56
    for(let i=0;i<8;i++)aircraftStep(g,{s:true},.05)
    assert.ok(v.climb<0)
  }
})
