import test from 'node:test'
import assert from 'node:assert/strict'
import {readWorldSave} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {GRID,HALF,SIZE,add,dist,dot,facing,normal,sub} from '../src/geo.js'
import {boarding,tickBoard,updateBoard} from '../src/boarding.js'
import {exitChoices,entryRoute} from '../src/vehicle-access.js'
import {approachHint,departureHint,doorControls} from '../src/vehicle-access-hud.js'
import {boardingPartner} from '../src/passenger.js'
import {speak} from '../src/company.js'
import {coachPlan} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {dismount} from '../src/cycles/access.js'
import {exportRun} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {recoveryPlan,recoverSurvivor} from '../src/recovery.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {action,keyAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {visualBoard} from '../src/peer-actions.js'
import {advance,flat,input,aimAt,world} from './fixture.mjs'

const config={seed:'Unit',mode:'explore',nonce:17}
const wire=x=>JSON.parse(JSON.stringify(x))
const text=s=>s.replaceAll(/<[^>]+>/g,'')
function bay({k=0,yaw=0,grade=0,side=1,saved,state,role,custom}={}){
  const v=custom?orderVehicle(buildOrder('approach',custom)):{id:'ride',model:k}
  const d=flat(),u=facing(yaw)
  for(let z=0;z<=GRID;z++)for(let x=0;x<=GRID;x++)d.heights[x+z*(GRID+1)]=grade*SIZE*(x/GRID-.5)
  d.vehicles.push({...v,p:[0,0],y:0,yaw})
  const g=new Game({seed:config.seed,town:'Field',p:saved?.p??[0,0],centre:[0,0],yaw},{...config,saved})
  state?.bind(role,g)
  g.integrate(d)
  g.readyAtSpawn(!!saved)
  const car=g.vehicles[v.id]
  const at=(x,z)=>add(add(car.p,u,x),normal(u),z)
  const start=(x,z)=>{g.p=at(x,z);g.y=g.space.ground(g.p,0);aimAt(g,car.p,.98)}
  if(!saved)start(0,side*1.79)
  const barrier=(z,x1=-5,x2=5,h=2.2,y=0)=>{
    const wall={a:at(x1,z),b:at(x2,z),r:.055,h,y}
    d.solids.push(wall);g.space.index(d,[wall])
  }
  return {g,v:car,d,at,start,barrier}
}
function checkLanding(g,v,side){
  assert(!g.driving&&!g.passenger)
  assert.equal(Math.sign(dot(sub(g.p,v.p),normal(v.u))),side)
  assert(!g.space.solid(g.p,g.y,.32,1.72)&&!g.space.water(g.p,g.y))
  assert.equal(g.space.ground(g.p,v.y),g.y)
}
async function crossing(g){
  const {progress}=await readWorldSave(await exportRun(structuredClone(g.snapshot())))
  validateSurvivor(progress)
  assert(!progress.board&&!progress.rideBoard)
  return progress
}

test('both doors on every original body reverse the current step and hand without a jump',()=>{
  for(let k=0;k<4;k++)for(const side of [-1,1])for(const phase of ['walk','latch','step']){
    const {g,v}=bay({k,side,yaw:.17+k*.58})
    const origin=g.p.slice()
    g.interact()
    const b=g.board
    assert.equal(b.side,side)
    const elapsed=phase==='walk'?b.travel*.52:b.travel+b.duration*(phase==='latch'?.237:.54)
    advance(g,elapsed)
    const {angle,target,progress}=b
    assert.match(doorControls(g),/Turn back/)
    g.interact()
    checkLanding(g,v,side)
    assert(g.board?.exit&&dist(g.p,origin)<.001)
    assert(Math.abs(angle-g.board.angle)<1e-8)
    assert(Math.abs(progress-g.board.progress)<1e-8&&dist(target,g.board.target)<1e-8)
    advance(g,elapsed)
    assert(!g.board)
  }
})
test('a forward or sideways impact cuts the pose but retains one seat until a real stop',()=>{
  for(const side of [-1,1])for(let k=0;k<4;k++){
    const {g,v}=bay({k,side})
    g.interact()
    if(side===1)advance(g,.24,{w:true,a:true})
    else{v.lateral=1.86;tickBoard(g,input,.01)}
    assert(g.driving===v.id&&!g.board)
    g.interact()
    assert.equal(g.driving,v.id)
    v.v=v.spin=v.lateral=g.speed=0
    g.interact(side<0)
    checkLanding(g,v,side)
    assert(g.board.exit)
    advance(g,.15,{s:true})
    assert(!g.board&&!g.driving)
  }
})
test('a double wall blocks entry and exit, including a legacy seated save, until Stuck? finds clear ground',async()=>{
  const source=bay({k:1})
  source.g.interact()
  source.g.cache['boot/ride']={water:3}
  const saved=await crossing(source.g)
  assert.equal(saved.driving,'ride')
  const {g,v,barrier}=bay({k:1,saved})
  barrier(1.2);barrier(-1.23)
  assert.match(doorControls(g),/Doors blocked/)
  for(const alternate of [false,true]){
    g.interact(alternate)
    assert.equal(g.driving,v.id)
    assert.deepEqual(g.p,v.p)
  }
  const plan=recoveryPlan(g)
  assert.equal(plan.kind,'exit')
  assert(recoverSurvivor(g,plan))
  assert(!g.driving&&!g.board&&v.parked)
  assert(!g.space.solid(g.p,g.y,.33)&&dist(g.p,v.p)<7)
  assert.deepEqual(g.cache['boot/ride'],{water:3})
  const other=bay()
  other.barrier(1.2);other.barrier(-1.23);other.start(-2.94,0)
  assert(other.g.canReachCar(other.v))
  assert.match(approachHint(other.g,other.v),/No clear path/)
  other.g.interact()
  assert(!other.g.driving&&!other.g.board)
})
test('a passenger-side exit stays dry on a sloped bank and a new wall invalidates the earlier approach',()=>{
  for(let k=0;k<4;k++){
    const {g,v,d,barrier}=bay({k,grade:.125})
    g.interact()
    advance(g,.24)
    const bands=new Uint8Array(SIZE*SIZE)
    for(let z=HALF-6;z<HALF+6;z++)bands.fill(2,z*SIZE+HALF+1,z*SIZE+HALF+6)
    Object.assign(d,{shore:bands,bands,wetLimit:2,waterAccess:[],channels:[],rivers:[],falls:[]})
    const {left,right}=exitChoices(g,v)
    assert(left&&!right&&g.space.water([1.4,0],0))
    g.interact()
    checkLanding(g,v,-1)
    assert(g.y<-.1)
    assert.equal(g.board.side,-1)
    barrier(-1.18)
    assert.equal(entryRoute(g,v),null)
  }
})
test('a reachable latch on a different deck cannot be used to change floors',()=>{
  const {g,v}=bay()
  g.y+=3.15
  assert.equal(entryRoute(g,v),null)
  g.drive(v)
  assert(!g.driving&&!g.board)
})
test('a narrow aisle limits both the visible local handle and its observer copy',()=>{
  for(const side of [1,-1])for(let k=0;k<4;k++){
    const {g,v,barrier,start}=bay({k,side})
    barrier(side*1.81)
    start(0,side*1.389)
    const route=entryRoute(g,v)
    assert(route.limit<.85&&route.limit>.5)
    assert.match(approachHint(g,v),/Tight gap/)
    const b=boarding(g,v,false,route)
    b.elapsed=b.travel+b.duration*.5
    updateBoard(b,v)
    assert.equal(b.angle,side*route.limit)
    assert.equal(visualBoard(b).angle,b.angle)
  }
})
test('a gullwing checks its lifting arc against a low canopy',()=>{
  const {g,v,barrier}=bay({custom:'gt'})
  const p=coachPlan(v)
  assert(p.motion)
  assert(exitChoices(g,v).right)
  barrier(p.w+.392,p.doorB-.25,p.doorA+.25,.25,p.top+.07)
  const {right,left}=exitChoices(g,v)
  assert(left&&(!right||right.limit<left.limit))
})
test('a gate closing during the reach interrupts the leaf without releasing the seat through the gate',()=>{
  const {g,v,barrier}=bay()
  g.interact()
  advance(g,g.board.travel)
  barrier(1.21)
  advance(g,.18)
  assert(!g.board&&g.driving===v.id)
  g.interact()
  checkLanding(g,v,-1)
})
test('a bollard between the handle and hinge, or resting on one side, can close just one exit',()=>{
  const {g,v,d,at}=bay()
  const p=coachPlan(v)
  const q=at(p.doorA-.475*Math.cos(.46),p.w+.475*Math.sin(.46))
  const post={a:q,b:q,r:.034,y:0,h:1.45}
  d.solids.push(post);g.space.index(d,[post])
  const doors=exitChoices(g,v)
  assert(!doors.right&&doors.left)
  for(const side of [-1,1]){
    const rolled=bay()
    rolled.v.tumble={rest:true,angle:side*Math.PI/2}
    const {left,right}=exitChoices(rolled.g,rolled.v)
    assert.equal(!!left,side===1)
    assert.equal(!!right,side===-1)
  }
})
test('the stopped exit choice marks an exposed side without warning through buildings or across floors',()=>{
  const {g,v,at,barrier}=bay()
  g.interact();advance(g,3)
  g.enemies=[{id:'close',p:at(.1,2.82),hp:60,floorY:0},{id:'above',p:at(0,-1.7),hp:40,floorY:4}]
  assert.match(text(doorControls(g)),/Exit right · infected .*Exit left$/)
  barrier(2.45);g.time+=.4
  assert.doesNotMatch(doorControls(g),/infected/)
  barrier(-1.12)
  g.interact(true)
  checkLanding(g,v,1)
})
test('a crew member on hold cannot claim a seat while a partner order is active',()=>{
  const {g,v,at}=bay()
  g.interact()
  const a=g.partner={joined:true,follow:false,health:100,p:at(0,2.4),y:0}
  assert.equal(boardingPartner(g,a,.016),false)
  assert(!a.board&&!a.approach&&!a.ride)
  assert.equal(g.driving,v.id)
})
test('a sidecar and its rider leave on distinct, dry ground even beside a wall',()=>{
  const {g,v,barrier}=bay({custom:'sidecar'})
  const p=coachPlan(v)
  barrier(-p.left-.2)
  const driver=dismount(g,v),guest=dismount(g,v,true,null,driver)
  assert(driver&&guest&&dist(driver,guest)>.81)
  assert(!g.space.solid(driver,0)&&!g.space.solid(guest,0))
  assert(driver[0]>-p.left)
})

test('sidecar parties walk round different wheels, then climb out without a door or a duplicate passenger',()=>{
  for(const custom of ['sidecar','outfit']){
    const state=new SharedState(config)
    const {g,v,start}=bay({state,role:'host',custom})
    const guest=bay({state,role:'guest',custom})
    const b=guest.g
    start(-.17,2.03);guest.start(-.17,-1.23)
    g.drive(v)
    assert(b.rideAlong(v.id))
    assert(g.board.bike&&g.board.steps.length>=3)
    assert(b.rideBoard.sidecar&&b.rideBoard.path.length>=2)
    const client=bay({custom}).g
    assert(applyFrame(client,wire(makeFrame(b)),{}))
    assert(client.rideBoard.sidecar)
    assert.match(doorControls(b),/Turn back/)
    for(let i=0;i<250;i++){
      advance(g,1/60);state.sync();advance(b,1/60);state.sync()
      if(!b.rideBoard)continue
      const {door,walk}=b.rideBoard
      assert.equal(door,0)
      assert(!b.space.solid(walk,b.y,.28))
      if(g.board)assert(dist(g.board.walk,walk)>1)
    }
    assert(!g.board&&!b.rideBoard)
    assert.match(doorControls(b),/Leave sidecar/)
    const {personal}=state.checkpointGroup()
    assert(dist(personal.host.p,personal.guest.p)>1.2)
    g.drive(v,true)
    checkLanding(g,v,-1);checkLanding(b,v,1)
    assert(b.rideBoard.sidecar&&b.rideBoard.exit)
    assert.equal(b.rideBoard.door,0)
    advance(b,.1,{w:true})
    assert(!b.rideBoard)
  }
})

test('native saves preserve a climbing companion, then release the seat atomically before the next tick',async()=>{
  for(const custom of [false,true]){
    const source=custom?orderVehicle(buildOrder('approach','sidecar')):{id:'ride',model:1}
    const tile=()=>{
      const d=flat()
      d.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
        {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
      d.vehicles.push({...source,p:[1.95,-5],yaw:Math.PI,y:0})
      if(!custom)d.solids.push({a:[3.76,-10],b:[3.76,1],r:.055,h:2.3,y:0})
      return d
    }
    const g=world({mode:'explore'},tile());g.readyAtSpawn()
    advance(g,1.7,{w:true});advance(g,.28)
    assert(speak(g,'join'))
    const a=g.partner,v=g.vehicles[source.id]
    if(custom){
      // Approach on foot from the saddle side of the asymmetrical outfit.
      g.p=[3.23,-5];a.p=[3.28,-7]
    }
    g.drive(v)
    for(let i=0;i<360&&!a.board;i++)advance(g,1/60)
    assert(a.board&&a.ride===v.id)
    assert(custom?a.board.sidecar:a.board.limit<1.18)
    const saved=await crossing(g)
    const h=world({mode:'explore',saved},tile())
    h.readyAtSpawn(true);advance(h,2.3)
    assert(h.partner.ride===h.driving&&h.driving===v.id)
    h.drive(h.vehicles[v.id],true)
    const parked=await crossing(h)
    assert(!parked.driving&&!parked.partner.ride&&!parked.partner.approach)
    assert(dist(parked.partner.p,parked.p)>.8)
  }
})

test('one serviceable door queues two dedicated seats, reserves them once and separates the checkpoint',()=>{
  for(const blocked of [-1,1]){
    const state=new SharedState(config)
    const {g,v,barrier}=bay({state,role:'host',side:-blocked})
    const guest=bay({state,role:'guest',side:-blocked})
    const b=guest.g
    barrier(blocked*1.21);guest.barrier(blocked*1.21)
    assert(action(g,keyAction('KeyE')))
    assert(action(b,{cmd:'rideAlong',source:v.id}))
    assert.equal(b.rideBoard.side,-blocked)
    assert(b.rideBoard.elapsed<0)
    assert(g.driving===v.id&&b.passenger===v.id)
    const {personal,shared}=wire(state.checkpointGroup())
    const one=restoreState(config,personal.host,shared),two=restoreState(config,personal.guest,shared)
    assert(!one.driving&&!two.driving&&dist(one.p,two.p)>.81)
    assert(one.p[0]*blocked<0&&two.p[0]*blocked<0)
    for(let i=0;i<46;i++){advance(g,.1);state.sync();advance(b,.1);state.sync()}
    assert(!g.board&&!b.rideBoard)
    assert(action(g,keyAction('KeyE')))
    checkLanding(g,v,-blocked);checkLanding(b,v,-blocked)
    assert(dist(g.p,b.p)>.81)
    assert(g.board.exit&&b.rideBoard.exit)
    assert.equal(g.board.elapsed<0,blocked===1)
    assert.equal(b.rideBoard.elapsed<0,blocked===-1)
    assert.match(departureHint(blocked===1?g:b),blocked===1?/Passenger first/:/Driver first/)
    for(let i=0;i<47;i++){
      advance(g,.1);state.sync();advance(b,.1);state.sync()
      assert(!g.board?.door||!b.rideBoard?.door)
    }
    assert(!g.board&&!b.rideBoard&&!state.driverOf(v.id))
  }
})
test('a disappearing peer car releases a rider near the last stop instead of the distant origin',()=>{
  const state=new SharedState(config)
  const {g,v}=bay({state,role:'host'})
  const guest=bay({state,role:'guest',side:-1}).g
  g.drive(v);assert(guest.rideAlong(v.id))
  v.p=[34,-11]
  state.sync()
  assert.deepEqual(guest.p,v.p)
  delete g.vehicles[v.id]
  state.sync()
  assert(!guest.passenger&&!guest.rideBoard)
  assert(dist(guest.p,v.p)<5)
})
test('authoritative alternate exit, capped hinges and invalid observer motion survive wire round trips',()=>{
  const state=new SharedState(config)
  const {g,v,barrier}=bay({state,role:'host'})
  const receiver=bay().g
  barrier(-1.81)
  assert(action(g,keyAction('KeyE')))
  advance(g,2.3)
  assert(action(g,keyAction('KeyE',true)))
  checkLanding(g,v,-1)
  const frame=wire(makeFrame(g))
  assert(applyFrame(receiver,frame,{}))
  assert.equal(receiver.board.limit,g.board.limit)
  const invalid=wire(makeFrame(g))
  const cabin=Object.values(invalid).find(row=>row?.board)?.board
  assert(cabin)
  cabin.limit=25
  assert.throws(()=>applyFrame(receiver,invalid,{}))
})
