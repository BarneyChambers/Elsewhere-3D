import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {add,dist,dist2,facing,tile} from '../src/geo.js'
import {campRequest,planCamp,pennantPlan} from '../src/camp-plan.js'
import {postSite,besidePost} from '../src/relief/posts.js'
import {surveyPost,acceptSurvey} from '../src/relief/survey.js'
import {postPanel} from '../src/relief/panel.js'
import {postDesk,postAction} from '../src/relief/work.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {restoreDirections,atDestination,boardingGuide} from '../src/itinerary.js'
import {returnTrips} from '../src/map-return.js'
import {Navigation} from '../src/navigation.js'

const json=v=>JSON.parse(JSON.stringify(v))
function play(saved,solids=[]){
  const g=world({mode:'survival',saved,testKit:false},flat(0,0,solids))
  for(const i of [-1,1,2])g.integrate(flat(i,0))
  g.readyAtSpawn(!!saved)
  if(!saved){g.p=[0,0];g.y=g.camYaw=0;g.updateContext()}
  return g
}
function order(g,action){
  const offer=postDesk(g).offers.find(w=>w.action===action)
  assert.equal(offer.reason,'')
  assert.ok(postAction(g,offer.key))
}
function delivery(x=89){
  const g=play()
  order(g,'start')
  order(g,'carry')
  assert.equal(surveyPost(g),undefined)
  if(!g.space.get([x,0]))g.integrate(flat(tile(x),0))
  g.p=[x,0];g.camYaw=-Math.PI/2
  g.updateContext()
  g.marker=[1,7]
  return g
}

test('a small pennant has its own stake and full-height clearance, never a placeable kit',()=>{
  const g=play()
  g.space.ground=([x])=>x*.36
  const plan=pennantPlan(g)
  assert.equal(plan.reason,'')
  assert.match(planCamp(g,'stash').reason,/level/)
  assert.match(planCamp(g,'pennant').reason,/camp item/)
  assert.equal(campRequest(plan),null)
  g.space.ground=([x])=>x*.52
  assert.match(pennantPlan(g).reason,/level/)
  g.space.ground=()=>0
  g.space.solid=(p,y,r,h)=>h>1.4
  assert.match(pennantPlan(g).reason,/footprint/)
  g.space.solid=()=>false
  const centre=add(g.p,facing(.29),2.11)
  g.space.water=p=>dist2(p,centre)<.01
  assert.equal(postSite(g).site,undefined)
  g.space.water=()=>false
  g.space.cast=(a,y,b,h)=>h<.7?.5:1
  assert.equal(postSite(g).site,undefined)
})

test('a turn in front of a wall previews the same reachable post without spending time, stamps or a pin',()=>{
  const g=play(undefined,[{a:[-2,-1.25],b:[2,-1.25],h:2,y:0,r:.08}])
  g.marker=[5,-5]
  assert.ok(postSite(g).reason)
  const before=json(g.snapshot())
  const plan=surveyPost(g)
  assert.ok(plan&&!plan.metres&&plan.yaw!==0)
  assert.match(postPanel(g,'survey',plan),/Face this spot/)
  assert.deepEqual(json(g.snapshot()),before)
  assert.equal(acceptSurvey(g,plan,'mark'),false)
  assert.ok(acceptSurvey(g,plan,'face'))
  assert.deepEqual(g.marker,before.marker)
  assert.equal(g.clock,before.clock)
  assert.deepEqual(postSite(g).site,plan.site)
  order(g,'start')
  assert.equal(besidePost(g),g.postRun.posts[0])
  assert.equal(acceptSurvey(g,plan,'face'),false)
})

test('time, threats, the starting stance and actual terrain cannot be bypassed by an old sketch',()=>{
  const g=play(),plan=surveyPost(g)
  for(const id of ['dead','driving','seat','passenger','room','air','serverReplica','swimming','vault','placement','interaction']){
    const prev=g[id]
    g[id]=true
    assert.equal(surveyPost(g),undefined,id)
    assert.equal(acceptSurvey(g,plan,'face'),false,id)
    g[id]=prev
  }
  g.enemies.push({hp:1,p:[0,5]})
  assert.equal(surveyPost(g),undefined)
  g.enemies.pop()
  g.p=[.02,0]
  assert.equal(acceptSurvey(g,plan,'face'),false)
  g.p=[0,0]
  g.space.water=()=>true
  assert.equal(surveyPost(g),undefined)
  assert.equal(acceptSurvey(g,plan,'face'),false)
  assert.equal(g.postRun,undefined)
})

test('short delivery walks use the accepted flag, keep the prior waypoint, and never complete a handover remotely',()=>{
  const g=delivery()
  const plan=surveyPost(g),origin=g.postRun.posts[0]
  assert.ok(plan.metres>6)
  assert.ok(dist(origin.p,plan.site.p)>=100)
  assert.ok(!postDesk(g).offers.some(w=>w.action==='deliver'&&!w.reason))
  const before=json(g.snapshot())
  assert.match(postPanel(g,'survey',plan),/Guide me there/)
  assert.equal(acceptSurvey(g,plan,'face'),false)
  assert.ok(acceptSurvey(g,plan,'mark'))
  assert.deepEqual(g.route,plan.points)
  assert.deepEqual(g.marker,plan.p)
  assert.deepEqual(g.p,before.p)
  assert.deepEqual(g.postRun,before.postRun)
  assert.ok([...returnTrips(g)].some(r=>dist(r.p,before.marker)<.01))
  g.p=[plan.p[0]-1.6,plan.p[1]]
  assert.equal(atDestination(g),false)
  g.p=plan.p.slice()
  assert.equal(atDestination(g),true)
  const arrived=surveyPost(g)
  assert.ok(acceptSurvey(g,arrived,'face'))
  order(g,'deliver')
  assert.equal(g.postRun.count,1)
  assert.ok(g.postRun.distance>=100)
})

test('a trail saved in motion rebuilds on local terrain. Reject drive, transit and floor requests disguised as a walk',async()=>{
  const g=delivery()
  assert.ok(acceptSurvey(g,surveyPost(g),'mark'))
  const s=json(g.snapshot())
  assert.equal(s.navigation.ground,'post')
  assert.equal(s.route,undefined)
  for(const change of [{regional:true},{mode:'drive'},{ground:false},{ground:'house'},{floors:{startLevel:0,endLevel:0}},
    {cursor:1},{stops:['old']}]){
    assert.throws(()=>validateSurvivor(json({...s,navigation:{...s.navigation,...change}})))
  }
  const next=play(validateSurvivor(s))
  assert.ok(await restoreDirections(next,{}))
  assert.deepEqual(next.marker,g.marker)
  assert.deepEqual(next.route.at(-1),g.marker)
  next.navigator=new Navigation(next.route)
  const guide=()=>boardingGuide(next,next.navigator.guide(next.p,false))
  assert.match(guide().text,/Pennant site/)
  next.time++
  next.space.water=()=>true
  assert.ok(guide().blocked)
  const flood=play(validateSurvivor(s))
  flood.space.water=()=>true
  assert.equal(await restoreDirections(flood,{}),false)
  assert.deepEqual(flood.marker,g.marker)
  assert.equal(flood.route,null)
})

test('a flooded path between valid dry sites prevents marking without losing the active route',()=>{
  const g=delivery(),plan=surveyPost(g)
  const prior=g.marker
  g.route=[[1,2],prior]
  const mid=(plan.p[0]+g.p[0])/2
  g.space.water=([x])=>Math.abs(mid-x)<.48
  assert.equal(acceptSurvey(g,plan,'mark'),false)
  assert.equal(g.marker,prior)
  assert.equal(g.route.at(-1),prior)
})
