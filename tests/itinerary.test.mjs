import test from 'node:test'
import assert from 'node:assert/strict'
import {applyRoute,atlasRoute,currentJourney,plannedTicket,journeyChange,resumeJourney,boardingGuide} from '../src/itinerary.js'
import {atDestination,confirmLift,followLift,plannedLift,restoreDirections} from '../src/itinerary.js'
import {FieldMap} from '../src/map.js'
import {Game} from '../src/game.js'

const section=(role,p,metres)=>({role,p,metres,mode:'walk',seconds:metres})
function train(ref,from,to){
  const a={id:ref+' west',name:'West',platform:'2',fixture:ref+'/west/platform2',p:from}
  const b={id:ref+' east',name:'East',platform:'1',fixture:ref+'/east/platform',p:to}
  return {role:'ride',mode:'rail',p:[from,to],metres:1000,seconds:480,wait:300,interval:600,
    from:a,to:b,stops:[a,b],line:'line/'+ref,ref,direction:b.name,sign:1}
}
const p=[[0,0],[100,0],[1100,0],[1100,50],[2100,50],[2150,50]]
const one=train('R1',p[1],p[2]),two=train('R2',p[3],p[4])
const legs=[section('access',p.slice(0,2),100),one,section('transfer',p.slice(2,4),50),two,
  section('egress',p.slice(4,6),50)]
const plan={p,legs,metres:2200,seconds:1160,wait:600,changes:1,access:'walk',mode:'transit'}
const ticket=ride=>({id:ride.to.id,line:ride.line,sign:ride.sign,platform:ride.from.platform})
const fixture=ride=>({id:ride.from.fixture})
const game=()=>({p:p[0],marker:p.at(-1),vehicles:{}})

function liftGuide(){
  const lobby=[4,1],from={level:0,p:lobby,y:14,label:'Plaza'},to={level:1,p:lobby,y:379,label:'Deck'}
  const before={...section('approach',[lobby],0),level:0}
  const after={...section('exit',[lobby],0),level:1}
  const lift={role:'lift',fixture:'tower/lift',id:'tower/lift/floor/0/1',code:'A',p:[lobby,lobby],
    from,to,seconds:194.5,metres:365}
  const trip={mode:'indoor',legs:[before,lift,after],startLevel:0,endLevel:1,p:[lobby],snap:[0,0],access:'walk'}
  const g={p:lobby,y:14,time:1,space:{publicFloor:(p,y)=>y===379?{kind:'observation'}:undefined}}
  const fixture={id:lift.fixture,level:0}
  atlasRoute(g,{journey:trip.p,plan:trip,mode:'walk'})
  return {g,fixture,lift}
}

test('a lift occupying one point in plan never completes on the ground',()=>{
  const {g,fixture}=liftGuide()
  assert.equal(atDestination(g),false)
  assert.equal(currentJourney(g).cursor,0)
  assert.equal(followLift(g,fixture,1),false)
  assert.equal(plannedLift(g,{...fixture,id:'next tower'},1),false)
  assert.equal(plannedLift(g,{...fixture,level:-1},1),false)
  assert.equal(plannedLift(g,fixture,0),false)
  Game.prototype.updateGuidance.call(g)
  assert.match(g.directions.text,/Lift A · Deck/)
  assert.match(new FieldMap({game:g}).routeStatus(),/365 m up/)
  g.y=379
  assert.equal(atDestination(g),false)
  assert.ok(followLift(g,fixture,1))
  assert.ok(atDestination(g))
  g.y=14
  assert.equal(atDestination(g),false)
  assert.match(boardingGuide(g,null).text,/another floor/)
})

test('field directions name the next landing and signed descent without counting the same lift twice',()=>{
  const {g,lift}=liftGuide()
  const [first,,last]=currentJourney(g).legs
  const down={...lift,from:lift.to,to:lift.from}
  g.y=down.from.y
  applyRoute(g,{...currentJourney(g),legs:[{...first,level:1},down,{...last,level:0}],startLevel:1,endLevel:0})
  const map=new FieldMap({game:g}),status=map.routeStatus()
  assert.match(status,/Lift A .*Plaza.*365 m down/)
  assert.equal(status.split('Lift A').length,2)
  assert.match(map.itinerary().details,/From .*Deck/)
})

test('a dedicated client waits for an accepted landing before switching passages',()=>{
  const {g,fixture}=liftGuide()
  g.serverReplica=true
  g.y=379
  assert.equal(followLift(g,fixture,1),false)
  assert.match(boardingGuide(g,null).text,/Waiting/)
  const frame={p:g.p,y:379,time:1.1}
  assert.equal(confirmLift(g,{...frame,y:14}),false)
  assert.equal(confirmLift(g,{...frame,p:[400,400]}),false)
  assert.equal(currentJourney(g).cursor,0)
  assert.ok(!atDestination(g))
  assert.ok(confirmLift(g,frame))
  assert.equal(currentJourney(g).cursor,2)
  assert.ok(atDestination(g))
  assert.equal(confirmLift(g,frame),false)
  for(const invalid of [{time:10},{dead:true}]){
    const next=liftGuide().g
    next.serverReplica=true
    next.y=379
    followLift(next,fixture,1)
    assert.equal(confirmLift(next,{...frame,...invalid}),false)
    assert.equal(confirmLift(next,frame),false)
    assert.equal(currentJourney(next).cursor,0)
  }
})

test('the navigator follows only the current walk and continues after each scheduled ride',()=>{
  const g=game()
  applyRoute(g,plan)
  const map=new FieldMap({game:g})
  assert.equal(map.mode,'transit')
  assert.match(map.routeControl(),/value="transit" selected>Transit/)
  assert.match(map.routeControl(),/value="stepTransit">Transit · step-free paths/)
  assert.match(map.routeStatus(),/R1.*R2/)
  assert.match(map.routeStatus(),/1 change/)
  assert.match(map.routeStatus(),/Walk 100 m to West/)
  assert.equal(g.route,legs[0].p)
  assert.equal(currentJourney(g).cursor,0)
  g.navigator={path:g.route}
  g.directions={remaining:18}
  assert.match(map.routeStatus(),/Walk 18 m to West/)
  for(const [i,ride] of [one,two].entries()){
    const t=ticket(ride),source=fixture(ride)
    assert.ok(plannedTicket(g,source,t))
    assert.equal(plannedTicket(g,{id:'opposite'},t),false)
    assert.equal(plannedTicket(g,source,{...t,sign:-1}),false)
    assert.equal(plannedTicket(g,source,{...t,line:'another'}),false)
    assert.equal(plannedTicket(g,source,{...t,id:ride.from.id}),false)
    assert.equal(journeyChange(g,source,{...t,platform:'1'}),null)
    const normal={title:'Left',remaining:84,text:'Left · 40 m'}
    assert.equal(boardingGuide(g,normal),normal)
    const approach=boardingGuide(g,{...normal,title:'Destination',metres:20})
    assert.match(approach.text,/Board R.*platform 2/)
    const change=journeyChange(g,source,t)
    // Simulate loading the arrival sector and resetting ordinary guidance.
    g.marker=g.route=g.routePlan=null
    g.p=ride.to.p
    assert.ok(resumeJourney(g,change))
    assert.equal(g.route,legs[i*2+2].p)
    assert.equal(g.marker,p.at(-1))
    assert.equal(currentJourney(g).cursor,i*2+2)
    assert.equal(plannedTicket(g,source,t),false)
  }
  assert.match(map.routeStatus(),/Walk 50 m to destination/)
  assert.equal(boardingGuide(g,null),null)
  map.setRoute(null)
  assert.equal(currentJourney(g),null)
  assert.equal(g.route,null)
})

test('an old journey, a mismatched landing and ordinary pins do not restore stale directions',()=>{
  const g=game()
  const q={x:7,y:9,journey:p,plan,mode:'transit'}
  atlasRoute(g,q)
  assert.equal(g.marker,p.at(-1))
  assert.equal(g.route,legs[0].p)
  const c=journeyChange(g,fixture(one),ticket(one))
  g.route=null
  assert.equal(currentJourney(g),null)
  assert.equal(journeyChange(g,fixture(one),ticket(one)),null)
  assert.equal(resumeJourney(g,c),false)
  assert.equal(g.route,null)
  atlasRoute(g,{journey:p,mode:'walk'})
  assert.equal(g.route,p)
  assert.equal(currentJourney(g),null)
  atlasRoute(g,{x:7,y:9})
  assert.deepEqual(g.marker,[7,9])
  assert.equal(g.route,null)
})

test('starting at a terminal gives a boarding instruction without a walk along the tracks',()=>{
  const g=game()
  g.p=one.from.p
  applyRoute(g,{...plan,access:'wheelchair',legs:[section('access',[g.p],0),...legs.slice(1)]})
  assert.equal(new FieldMap({game:g}).mode,'stepTransit')
  const cue=boardingGuide(g,null)
  assert.equal(cue.remaining,0)
  assert.deepEqual(cue.next,g.p)
  assert.match(cue.text,/Board R1/)
  assert.equal(g.route.length,1)
})

test('saving retains the destination without mistaking an approach for a complete walking route',()=>{
  const g=new Game({seed:'City',p:p[0],town:'City',centre:p[0],yaw:0},{mode:'survival'})
  g.marker=p.at(-1)
  applyRoute(g,plan)
  const saved=g.snapshot()
  assert.deepEqual(saved.marker,p.at(-1))
  assert.equal(saved.route,undefined)
  assert.equal(g.route,legs[0].p)
  applyRoute(g,{...plan,cursor:4})
  assert.deepEqual(g.snapshot().route,legs[4].p)
})

test('walking guidance includes a final bearing beyond the path, including after loading a save',()=>{
  const path=[[0,0],[0,-45],[72,-45]],marker=[72,-63]
  const g={p:path[0],marker,tick:0,message:text=>g.notice=text}
  const map=new FieldMap({game:g})
  const at=p=>{g.p=p;Game.prototype.updateGuidance.call(g);return g.directions}
  for(const mode of ['walk','wheelchair',null]){
    if(mode)applyRoute(g,{p:path,metres:117,seconds:90},mode)
    else{applyRoute(g,null);g.route=path} // Saved single-leg routes restore points and the pin.
    assert.match(map.status(),/135 m/)
    const first=at(path[0])
    assert.equal(first.title,'Right')
    assert.equal(first.preview,true)
    assert.equal(first.remaining,135)
    assert.equal(at([40,-45]).text,'Path end · 32 m')
    const off=at([65,-58])
    assert.ok(off.bearing)
    assert.equal(off.next,marker)
    assert.equal(off.text,'Waypoint · 9 m')
    assert.equal(off.remaining,off.metres)
    assert.match(map.status(),/9 m/)
    const close=at([72,-59])
    assert.equal(close.text,'Waypoint · 4 m')
    assert.equal(close.remaining,4)
    assert.equal(at(path.at(-1)).text,'Waypoint · 18 m')
    assert.equal(g.marker,marker)
    assert.equal(g.route,path)
    assert.equal(g.route.length,3)
    assert.equal(at([72,30]).title,'Rejoin route')
  }
  assert.equal(at([72,-61]),null)
  assert.equal(g.route,null)
  assert.equal(g.marker,null)
  assert.equal(g.notice,'Waypoint reached')
})

test('a pin beyond a bend cannot shortcut a turn, dismount or exit',()=>{
  const path=[[0,0],[0,-35],[20,-35],[20,0]],marker=[5,0]
  const g={p:path[0],marker,tick:0}
  applyRoute(g,{p:path,metres:90,seconds:80},'walk')
  const at=p=>{g.p=p;Game.prototype.updateGuidance.call(g);return g.directions}
  assert.equal(at(path[0]).title,'Right')
  g.driving='car'
  assert.equal(at([20,-8]).remaining,8)
  assert.deepEqual(g.directions.next,path.at(-1))
  g.driving=null
  assert.equal(at([20,-1]).next,marker)
  g.room={door:[19,-4],id:'shop'}
  g.space={room:()=>null}
  const exit=at([20,-1])
  assert.match(exit.text,/Exit/)
  assert.equal(exit.next,g.room.door)
  assert.ok(!exit.preview&&!exit.bearing)
})

test('a transfer survives JSON reload and a changed stop never inherits the old cursor',async()=>{
  const start={seed:'City',p:p[2],town:'City',centre:p[0],yaw:0}
  const g=new Game(start,{mode:'explore'})
  g.marker=p.at(-1)
  applyRoute(g,{...plan,cursor:2})
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  assert.equal(saved.route,undefined)
  assert.equal(saved.navigation.cursor,2)
  const next=new Game(start,{saved})
  next.resumeRoute.cursor=1
  assert.equal(await restoreDirections(next,{ask:()=>structuredClone(plan)}),false)
  assert.equal(currentJourney(next),null)
  next.resumeRoute.cursor=2
  const changed=structuredClone(plan)
  changed.legs[1].line='changed'
  assert.equal(await restoreDirections(next,{ask:()=>changed}),false)
  assert.equal(currentJourney(next),null)
  assert.equal(await restoreDirections(next,{ask:()=>structuredClone(plan)}),true)
  assert.equal(currentJourney(next).cursor,2)
  assert.deepEqual(next.route,legs[2].p)
})

test('a failed regional rebuild keeps the pin and request without following its stale street trace',async()=>{
  const start={seed:'City',p:p[0],town:'City',centre:p[0],yaw:0}
  const g=new Game(start,{mode:'explore'})
  atlasRoute(g,{journey:p,plan:{p},mode:'wheelchair'})
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  assert.deepEqual(saved.route,p)
  const next=new Game(start,{saved})
  let request
  assert.equal(await restoreDirections(next,{ask(op,q){request={op,...q};return null}}),false)
  assert.deepEqual(request,{op:'route',a:p[0],b:p.at(-1),mode:'wheelchair',regional:true})
  assert.deepEqual(next.marker,p.at(-1))
  assert.equal(next.route,null)
  assert.deepEqual(next.snapshot().navigation,saved.navigation)
  assert.equal(await restoreDirections(next,{ask:()=>({p})}),true)
  assert.equal(next.route,p)
  assert.equal(next.resumeRoute,null)
  const legacy=new Game(start,{saved:{...saved,navigation:undefined}})
  assert.equal(await restoreDirections(legacy,{ask:assert.fail}),false)
  assert.deepEqual(legacy.route,p)
})

test('a late saved route cannot replace a new journey or report an obsolete failure',async()=>{
  const start={seed:'City',p:p[0],town:'City',centre:p[0],yaw:0}
  const g=new Game(start,{mode:'explore'})
  g.marker=p.at(-1)
  applyRoute(g,plan)
  const saved=g.snapshot()
  for(const response of [plan,null]){
    const next=new Game(start,{saved}),late=Promise.withResolvers()
    next.message=assert.fail
    const pending=restoreDirections(next,{ask:()=>late.promise})
    const destination=[3,9],route=[p[0],destination]
    next.marker=destination
    applyRoute(next,{p:route},'walk')
    late.resolve(response)
    assert.equal(await pending,false)
    assert.equal(next.route,route)
    assert.equal(next.marker,destination)
  }
})
