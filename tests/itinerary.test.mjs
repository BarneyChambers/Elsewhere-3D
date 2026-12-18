import test from 'node:test'
import assert from 'node:assert/strict'
import {applyRoute,atlasRoute,currentJourney,plannedTicket,journeyChange,resumeJourney,boardingGuide} from '../src/itinerary.js'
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
