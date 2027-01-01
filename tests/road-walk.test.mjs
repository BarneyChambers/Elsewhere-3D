import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance,fillPockets} from './fixture.mjs'
import {dist,heading,sub} from '../src/geo.js'
import {roadAction,roadPanel} from '../src/road-recovery-panel.js'
import {rescueTools} from '../src/road-rescue-panel.js'
import {markRoadCar,startRoadWork} from '../src/road-recovery.js'
import {recoveryNeeds,recoveryWalk,startRecovery} from '../src/road-rescue.js'
import {parkWalk,roadArrival} from '../src/road-trail.js'
import {mapPlaces} from '../src/map-places.js'
import {FieldMap} from '../src/map.js'
import {applyRoute,restoreDirections} from '../src/itinerary.js'
import {markSurvey,returnTrips} from '../src/map-return.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {followSketch} from '../tools/supply/ground.mjs'
import {counterOrder} from '../src/road-counter.js'
import {car,forecourt} from './forecourt-fixture.mjs'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {spawnCar} from '../src/exploration-cars.js'

const json=o=>JSON.parse(JSON.stringify(o))
function place(saved){
  const d=flat()
  d.containers=[{id:'wreck',p:[10,2.02],y:.9,kind:'car'}]
  d.wrecks=[{id:'wreck',p:[10,0],u:[0,-1],y:0,model:1}]
  const g=world({mode:'explore',testKit:false,saved},d)
  if(!saved){
    const car=g.vehicles.car={id:'car',model:0,hp:0,fuel:0,yaw:0,u:[0,-1],p:[2,0],v:0,y:0}
    g.vehicles.a={...car,id:'a',p:[18,0],fuel:90,hp:72,modified:true}
    g.vehicles.b={...car,id:'b',p:[40,0],fuel:90,hp:72,modified:true}
    g.bag={};g.equip={};g.cache['boot/car']={}
  }
  g.reindex();g.updateContext()
  return {g,home:g.vehicles.car,f:g.bootSource(),donor:g.vehicles.a}
}
const stops=q=>q.legs.map(l=>l.road.id)
const here=g=>{
  const path=g.routePlan
  assert.ok(followSketch(g,{points:path.p,p:path.p.at(-1)}))
  assert.equal(g.marker,null)
  g.camYaw=heading(sub(path.aim,g.p));g.pitch=.19;g.updateContext()
  return path
}
function salvage(g){
  const f=g.prompt?.item
  assert.equal(f?.id,'wreck')
  g.interact();advance(g,2)
  assert.ok(startRoadWork(g,f,'strip'))
  advance(g,4.9)
}

test('recovery prices the walk to a wreck, a distinct petrol car and back without inspecting new cargo',()=>{
  const {g,f,donor,home}=place()
  markSurvey(g,[71,30],'Shop')
  const before=json(g.snapshot()),plan=recoveryWalk(g,f)
  assert.deepEqual(stops(plan),['wreck','a','car'])
  assert.equal(plan.noise,48)
  assert.ok(plan.legs[1].load>plan.legs[0].load)
  assert.ok(plan.metres>30&&plan.seconds>=plan.metres*.75+13.7)
  const alt=recoveryWalk(g,f,{job:'donor',p:donor.p})
  assert.deepEqual(stops(alt),['wreck','b','car'])
  assert.deepEqual(json(g.snapshot()),before)
  assert.equal(g.cache['boot/a'],undefined)
  const first=startRecovery(g,f,plan)
  assert.deepEqual(g.marker,first.p.at(-1))
  assert.match(new FieldMap({game:g}).routeStatus(),/Roadside.*on foot/)
  assert.equal(first.road.tail,undefined)
  assert.equal(g.roadReturn.id,home.id)
  assert.ok([...returnTrips(g)].some(t=>t.name==='Shop'))
})

test('a saved plate walks to a clear spot beside the right vehicle and survives reloading without claiming it',async()=>{
  const {g,f,donor}=place()
  assert.ok(markRoadCar(g,f))
  donor.parked=true
  donor.tripTime=0
  const chosen=mapPlaces(g,g.p,{},[{vehicle:true,p:donor.p,text:'Duplicate'}],'','vehicles').filter(v=>v.p[0]===18)
  assert.equal(chosen.length,1)
  const {name,p,parked}=chosen[0].trip
  const plan=parkWalk(g,parked,p)
  assert.ok(plan?.metres>0)
  assert.ok(dist(plan.p.at(-1),donor.p)>0)
  assert.equal(g.cache['boot/a'],undefined)
  markSurvey(g,plan.p.at(-1),name)
  applyRoute(g,plan)
  assert.match(new FieldMap({game:g}).routeStatus(),/Parked vehicle.*on foot/)
  const s=validateSurvivor(json(g.snapshot()))
  assert.deepEqual(s.navigation.road,{job:'park',id:donor.id})
  const next=place(json(s)).g
  assert.ok(await restoreDirections(next,{}))
  const paid=here(next)
  assert.match(roadArrival(next,paid),/Parked vehicle/)
  assert.equal(next.bootSource().vehicle,donor.id)
  assert.equal(next.roadReturn.id,'car')
  donor.rolling=true
  assert.equal(parkWalk(g,parked,p),undefined)
  delete donor.rolling
  g.driverOf=()=>true
  assert.equal(parkWalk(g,parked,p),undefined)
  delete g.driverOf
  donor.p=[33,18]
  assert.equal(parkWalk(g,parked,p),undefined)
  const moved=place(json(s)).g
  moved.vehicles.a.p=[32,0]
  assert.equal(await restoreDirections(moved,{}),false)
  assert.deepEqual(moved.marker,s.marker)
})

test('quotes count stored tools, the scrap cost of a tin and the space needed before returning',()=>{
  const {g,home,f}=place()
  g.bag={scrap:2,wire:1}
  assert.equal(recoveryNeeds(g,home).strip,true)
  g.cache[f.id]={scrap:1}
  assert.deepEqual(stops(recoveryWalk(g,f)),['a','car'])
  g.bag={wrench:1}
  assert.ok(recoveryNeeds(g,home).strip)
  g.cache[f.id]={service:1,scrap:1}
  assert.ok(recoveryNeeds(g,home).take)
  assert.deepEqual(stops(recoveryWalk(g,f)),['car'])
  g.cache[f.id].roadTin=1
  assert.equal(recoveryNeeds(g,home).draw,false)
  home.sealed=true
  assert.ok(recoveryNeeds(g,home).strip)
  home.sealed=false
  g.cache[f.id]={};g.bag={water:3}
  fillPockets(g,1)
  const full=recoveryWalk(g,f)
  assert.equal(full.blocked,'wreck')
  assert.match(full.pack,/Weight|Pockets/)
  assert.deepEqual(full.legs,[])
})

test('water, a newly stripped shell, a moved donor and a changed mark invalidate a preview without transferring supplies',()=>{
  for(const change of ['flood','depleted','moved','mark','seat','server']){
    const {g,f,donor}=place()
    const trip=recoveryWalk(g,f)
    if(change==='flood')g.space.water=()=>true
    if(change==='depleted')g.salvaged={wreck:'parts'}
    if(change==='moved')donor.p=[21,0]
    if(change==='mark')g.roadReturn={id:donor.id,p:donor.p}
    if(change==='seat')g.board={pickup:true}
    if(change==='server')g.serverReplica=true
    const before=json({bag:g.bag,marker:g.marker,id:g.roadReturn,amount:donor.fuel})
    assert.equal(startRecovery(g,f,trip,true),undefined,change)
    assert.deepEqual(json({bag:g.bag,marker:g.marker,id:g.roadReturn,amount:donor.fuel}),before)
  }
})

test('linked walking advances only after real salvage, then draws a litre, and reaches the original boot',()=>{
  const {g,f,home}=place()
  startRecovery(g,f,recoveryWalk(g,f),true)
  const wreck=here(g)
  assert.match(roadArrival(g,wreck),/search/)
  assert.equal(g.bag.scrap,undefined)
  salvage(g)
  assert.equal(g.bag.scrap,3)
  assert.equal(g.routePlan.road.id,'a')
  here(g)
  const source=g.boot()
  assert.equal(source.vehicle,'a')
  assert.ok(startRoadWork(g,source,'quiet-draw'))
  advance(g,6)
  assert.equal(g.bag.roadTin,1)
  assert.equal(g.bag.scrap,2)
  assert.equal(g.routePlan.road.id,'car')
  here(g)
  assert.equal(g.boot().vehicle,home.id)
  assert.equal(home.hp,0)
  assert.equal(home.fuel,0)
})

test('changing the pin, losing a lead or cancelling stops a linked walk without rerouting',()=>{
  for(const event of ['other','empty','cancel']){
    const {g,f,donor}=place()
    startRecovery(g,f,recoveryWalk(g,f),true)
    here(g)
    if(event==='other')markSurvey(g,[37,39],'Bakery')
    if(event==='empty')donor.fuel=0
    if(event==='cancel'){
      const source=g.prompt.item
      g.interact();advance(g,2)
      assert.ok(startRoadWork(g,source,'strip'))
      advance(g,.2,{w:true})
      assert.equal(g.bag.scrap,undefined)
    }else salvage(g)
    assert.deepEqual(g.marker,event==='other'?[37,39]:null)
    assert.notEqual(g.routePlan?.road?.id,'b')
  }
})

test('saved walks rebuild from the local collision scene and reject invented or repeated stages',async()=>{
  const {g,f}=place()
  startRecovery(g,f,recoveryWalk(g,f),true)
  const s=json(g.snapshot()),q=s.navigation.road
  assert.deepEqual(q,{id:'wreck',job:'wreck',tail:['a','car']})
  assert.equal(s.route,undefined)
  for(const r of [{...q,id:'constructor'},{...q,tail:['a','a']},{...q,tail:[]},{...q,tail:['a','b','car']},
    {...q,job:'back'},{...q,x:1},{...q,tail:['constructor']},{...q,tail:['wreck']},{id:'a',job:'select'},null])
    assert.throws(()=>validateSurvivor({...s,navigation:{...s.navigation,road:r}}))
  const next=place(validateSurvivor(json(s))).g
  assert.ok(await restoreDirections(next,{}))
  assert.ok(dist(next.route.at(-1),g.marker)<.01)
  assert.deepEqual(next.routePlan.road,q)
  const lost=place(validateSurvivor(json(s))).g
  lost.salvaged={wreck:true}
  assert.equal(await restoreDirections(lost,{}),false)
  assert.deepEqual(lost.marker,g.marker)
  assert.equal(lost.route,null)
})

test('the boot and Cars journal share a preview, with stale actions and co-op restrictions rechecked',()=>{
  const {g,f}=place()
  let saved=0,played=0
  const app={game:g,panelId:'loot',data:f,save:()=>saved++,resume:()=>played++}
  const ask=key=>roadAction(app,'road',key,()=>{})
  const page=()=>roadPanel(app,f)
  const cmd=()=>page().match(/road:(follow-\d+)/)?.[1]
  assert.match(page(),/Plan recovery walk/)
  ask('plan')
  assert.match(page(),/Guide all 3 stops/i)
  const old=cmd()
  ask('fold');ask('plan');ask(old)
  assert.equal(saved,0)
  assert.equal(played,0)
  assert.ok(cmd())
  ask(cmd())
  assert.equal(saved,1)
  assert.equal(played,1)
  app.panelId='journal';app.group='Cars';app.data={}
  ask('plan')
  assert.match(rescueTools(app),/Recovery walk/)
  app.online={dedicated:false}
  assert.equal(rescueTools(app),'')
  app.online={dedicated:true}
  g.serverReplica=true
  assert.doesNotMatch(rescueTools(app),/Guide all/)
  assert.equal(markRoadCar(g,f),false)
})

test('a reachable counter can cover both a dry tank and a disabled engine. A sale on the other face voids that offer',()=>{
  const {g,a}=forecourt({bag:{cloth:1}})
  const v=car(g,[14,0])
  v.hp=v.fuel=0
  g.p=[12,0];g.updateContext()
  const f=g.bootSource()
  const visit=()=>recoveryWalk(g,f,{job:'counter'})
  const quote=visit()
  assert.equal(quote.legs[0].order.items,'lash.can')
  assert.deepEqual(quote.legs.map(l=>l.road.job),['counter','back'])
  assert.deepEqual(quote.needs.use,['Patch with 2 scrap + 1 wire','Fuel can'])
  assert.deepEqual(g.bag,{cloth:1})
  assert.deepEqual(g.garages,{})
  const stock=g.garages[a.station]={repairs:0,fuel:80,paint:1}
  assert.equal(startRecovery(g,f,quote),undefined)
  assert.equal(visit().blocked,'counter')
  stock.repairs=1;stock.fuel=43
  assert.equal(visit().blocked,'counter')
  stock.fuel=44
  const plan=startRecovery(g,f,quote)
  assert.equal(plan.road.job,'counter')
  assert.equal(v.hp,0)
  assert.equal(stock.repairs,1)
  assert.equal(stock.fuel,44)
  assert.equal(g.bag.fuel,undefined)
  assert.equal(g.roadReturn.id,v.id)
})

test('electric-bike orders reserve the patch wire separately from a battery and never quote petrol',()=>{
  const {g,a}=forecourt({bag:{cloth:1,parts:1}})
  const spec=buildOrder('Light rain','electric')
  const {v}=spawnCar(g,spec.variant,spec.scheme,orderCode(spec),'stand')
  v.hp=v.fuel=0
  const order=()=>counterOrder(g,v,a)
  assert.equal(order(),undefined)
  g.bag.wire=1
  const stock=g.garages[a.station]={repairs:1,fuel:0,paint:0}
  assert.equal(order(),undefined)
  stock.repairs=2
  assert.equal(order().items,'lash.cell')
  assert.deepEqual(order().after.use,['Patch with 2 scrap + 1 wire','Fit battery'])
  assert.equal(g.bag.wire,1)
  assert.equal(stock.repairs,2)
  g.serverReplica=true
  assert.equal(order(),undefined)
  g.pumpReadings=new Set([a.station])
  assert.equal(order().repairs,2)
})

test('a flooded destination is rejected before any route expansion',()=>{
  const {g,f}=place()
  g.space.water=([x])=>x>=6
  g.space.move=()=>assert.fail('Expanded a route to an underwater destination')
  assert.equal(recoveryWalk(g,f).blocked,'wreck')
})
