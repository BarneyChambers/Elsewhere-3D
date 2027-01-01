import test from 'node:test'
import {CoopSession} from '../src/coop-session.js'
import {carPair} from '../src/car-pair.js'
import {resolveContact,looseStep} from '../src/car-impact.js'
import {add,normal,lerp} from '../src/geo.js'
import {carSpec} from '../src/range.js'
import {recallNote} from '../src/field-log.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {fits,slotLimit,stackSize} from '../src/packing.js'
import {spawnCar} from '../src/exploration-cars.js'
import {handling} from '../src/tuning.js'
import {setHome} from '../src/finds.js'
import {setWeather} from '../src/climate.js'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {gameFormat} from '../src/saves.js'
import {surveyMotelGuest} from '../src/world-depth/id/client/motel-guest.js'
import {motelGuest,validMotel} from '../src/motel-guest.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {dist,heading,sub} from '../src/geo.js'
import {exportRun} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
import {choiceKey} from '../src/interaction-choice.js'
import {input,aimAt,advance} from './fixture.mjs'


// Only the second Motor Pool body initiates the impact. The traveller's
// original car stays where it was parked, independently of the guest.
function strike(g,target,b,speed){
  const tune=carSpec(b)
  const start=structuredClone(b)
  const deck=g.space.decks.get(target.id)
  const rear=add(target.p,target.u,-((deck.w||4.46)*.5+(tune.halfLength||2.164)-.04))
  Object.assign(b,{p:add(rear,normal(target.u),-.48),yaw:target.yaw,u:target.u.slice(),y:target.y,
    v:speed,lateral:0,spin:0})
  g.space.reposition(b)
  const hit=carPair(b,deck,tune)
  assert.equal(hit?.other,target)
  resolveContact(g,b,hit,tune)
  assert.ok(target.rolling)
  assert.ok(g.motelJob||!motelGuest(g))
  for(let i=0;target.rolling&&i<200;i++)looseStep(g,1/60)
  assert.ok(!target.rolling)
  Object.assign(b,{p:start.p,u:start.u,yaw:start.yaw,y:start.y,v:0,spin:0,lateral:0})
  g.space.reposition(b)
  assert.ok(target.hp>0&&target.hp<100)
}

const homePair=Object.freeze({game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID})
const options={cacheScale:.08}
function closeDrive(g,car,site){
 const {p,y}=car
 car.p=lerp(site.walk,site.path,.5)
 car.y=g.space.ground(car.p,y)
 assert.ok(dist(car.p,site.approach)>7)
 g.space.reposition(car)
 assert.ok(g.space.solid(car.p,car.y,.35,1.74))
 return ()=>{car.p=p;car.y=y;g.space.reposition(car)}
}

function start(w,site,saved,session){
 const {walk,approach}=site
 const spawn=chooseSpawn(w,0,saved?.p??walk)
 const g=new Game({...spawn,seed:w.seed,yaw:saved?.yaw??heading(sub(approach,walk))},
  {mode:'explore',nonce:0,testKit:false,saved})
 session?.prepare(g)
 const land=new Land(w)
 g.integrateRing((saved?site.keys.toReversed():site.keys).map(key=>land.generate(...key.split(':').map(Number),0,'explore','full',0)))
 g.readyAtSpawn(Boolean(saved))
 g.updateContext()
 return g
}
function go(g,p){
 const at=g.p.slice()
 const walk={...input,w:true,slow:true}
 for(let i=0;i<800&&dist(g.p,p)>.095;i++){
   g.camYaw=heading(sub(p,g.p))
   g.update(1/30,walk)
   assert.ok(!g.swimming&&!g.air&&!g.dead&&!g.driving&&!g.vault)
 }
 advance(g,.22)
 g.updateContext()
 assert.ok(dist(g.p,p)<.20,JSON.stringify({at,to:p,stopped:g.p,room:g.room?.id,dist:dist(g.p,p)}))
}
const take=(g,c)=>g.interact(false,'pick/'+choiceKey(c))
async function reopen(w,g,site){
 const text=await exportRun(g.snapshot())
 const read=await readBackup(new Blob([text]),()=>true)
 assert.ok(read.saved,read.problem)
 return start(w,site,read.saved)
}


function aim(g,action='quietTalk'){
 const person=motelGuest(g)
 if(!person)return
 aimAt(g,person.p,person.y+1.12)
 return g.interactionChoices.find(c=>c.action===action)
}
async function journey(seed){
 const w=new World(seed,options),state={planKey:viewWorldKey(seed),revision:0}
 assert.equal(surveyMotelGuest(w,state,{...homePair,pin:'stale'}).reason,'version_conflict')
 const result=surveyMotelGuest(w,state,homePair)
 assert.ok(result.ok,result.reason)
 const {plan,site}=result.receipt
 const readings=plan.bindings.map(b=>{
  const base=b.aliasOf?plan.bindings.find(r=>r.role===b.aliasOf):b
  const input={planKey:state.planKey,schema:1,role:b.role,entity:base.id,level:base.level,slot:base.slot,source:base.source}
  return readResolveRole(state,input,{plan,world:w,pair:homePair,lookup})
 })
 for(const read of readings)assert.ok(read.ok,read.reason)
 const positions=[site.guest,site.approach]
 for(const [i,read] of readings.entries()){
  const p=positions[Math.floor(i/2)]
  assert.deepEqual([read.receipt.at[0],read.receipt.at[2]],p)
  if(i%2)assert.equal(read.receipt.entity,readings[i-1].receipt.entity)
 }
 const joining=start(w,site,null,new CoopSession({}))
 assert.equal(joining.vehicles[site.car.id],undefined)
 assert.equal(motelGuest(joining),undefined)
 let g=start(w,site)
 const {walk,path,approach}=site
 const entry=g.p.slice()
 assert.ok(dist(entry,approach)>8)
 assert.equal(setWeather(g,{minute:735,sky:'Clear'}),true)

 g.camYaw=heading(sub(walk,path))
 const {v:fleet,error}=spawnCar(g,0,0)
 assert.ok(fleet,error)
 g=await reopen(new World(seed,options),g,site)
 const bumped=g.vehicles[site.car.id],baseline=structuredClone(g.vehicles[fleet.id])
 g.camYaw=heading(sub(walk,path))
 const driver=spawnCar(g,1,0)
 assert.ok(driver.v,driver.error)
 const other=driver.v.id
 strike(g,bumped,driver.v,4.6)
 assert.ok(dist(bumped.p,site.car.p)>.1&&bumped.yaw!==site.car.yaw)
 assert.equal(motelGuest(g),undefined)
 const hit=structuredClone(bumped)
 // A driver can park in the gap behind the bumped car. Its original
 // berth is no longer available, even after a cold load.
 const waiting=structuredClone(g.snapshot()),blocker=waiting.vehicles[other]
 blocker.p=add(site.car.p,bumped.u,-4.35)
 blocker.yaw=bumped.yaw;blocker.u=bumped.u.slice()
 const blocked=start(w,site,waiting)
 assert.deepEqual(blocked.vehicles[bumped.id].p,hit.p)
 assert.deepEqual(blocked.vehicles[other].p,blocker.p)
 assert.equal(motelGuest(blocked),undefined)
 g=await reopen(new World(seed,options),g,site)
 const own=g.vehicles[fleet.id]
 const car=g.vehicles[site.car.id],before=structuredClone(own),stock=structuredClone(car)
 assert.ok(car&&car.motel&&!g.canReachCar(car))
 assert.deepEqual(car.p,site.car.p)
 assert.equal(car.yaw,site.car.yaw)
 assert.equal(car.hp,hit.hp)
 assert.deepEqual(car.dents,hit.dents)
 assert.deepEqual(own,baseline)
 const initial=g.bag.coins||0,skill=g.skills.craft||0
 const launch=handling(car).launch
 // A traveller already carrying a compass can mark a new home.
 assert.equal(g.give('compass'),true)
 assert.equal(setHome(g),true)
 go(g,path)
 go(g,approach)
 const stale=aim(g)
 assert.ok(stale)
 assert.equal(setWeather(g,{sky:'Storm'}),true)
 assert.equal(aim(g),undefined)
 assert.equal(take(g,stale),false)
 assert.equal(setWeather(g,{sky:'Clear'}),true)
 g.coopLive=true
 assert.equal(take(g,stale),false)
 g.coopLive=false
 assert.equal(take(g,aim(g,'quietLeave')),true)
 assert.equal(aim(g),undefined)
 assert.equal(setWeather(g,{minute:810}),true)
 const ask=aim(g)
 assert.ok(ask,site.name)
 assert.equal(take(g,ask),true)
 assert.equal(take(g,ask),false)
 assert.equal(take(g,aim(g,'quiet0')),true)
 assert.equal(take(g,aim(g,'quietLeave')),true)
 assert.deepEqual(car,stock)
 assert.equal(take(g,aim(g)),true)
 const adjust=aim(g,'quiet0')
 go(g,path)
 assert.equal(take(g,adjust),false)
 go(g,approach)
 assert.equal(aim(g,'quiet0'),undefined)
 assert.deepEqual(car,stock)
 assert.equal(g.motelJob,undefined)
 assert.equal(take(g,aim(g)),true)
 const gauges=[]
 for(let i=0;i<3;i++){
  const action='quiet'+i
  let offer=aim(g,action)
  for(let n=0;n<3;n++){
   const m=offer.label.match(/(-?\d+) \/ (-?\d+)/)
   if(m[1]===m[2])break
   assert.equal(take(g,offer),true)
   assert.equal(take(g,offer),false)
   offer=aim(g,action)
  }
  gauges.push(offer.label)
 }
 const fit=aim(g,'quietFit')
 assert.ok(fit,JSON.stringify(gauges))
 const clear=closeDrive(g,g.vehicles[other],site)
 assert.equal(take(g,fit),false)
 assert.equal(g.motelJob,undefined)
 assert.deepEqual(car,stock)
 clear()
 assert.equal(take(g,fit),true)
 assert.equal(take(g,fit),false)
 assert.ok(handling(car).launch<launch)
 assert.equal(g.skills.craft,skill+1)
 assert.deepEqual(own,before)
 const steps=car.setup.slice(),job={...g.motelJob}
 assert.ok(validMotel(g))
 assert.equal(job.paid,null)
 assert.equal(job.order.state,'reserve')
 const appointment=structuredClone(g.fieldNotes.at(-1))
 assert.deepEqual(appointment.p,approach)
 assert.ok(appointment.text.includes(site.name)&&appointment.text.includes('09:00'))
 const bad=structuredClone(g.snapshot())
 bad.motelJob.order.quantity++
 assert.throws(()=>validateSurvivor(bad),/motel job/)
 delete bad.motelJob.order
 assert.throws(()=>validateSurvivor(bad),/motel job/)
 assert.equal(g.bag.coins||0,initial)
 go(g,path)
 assert.equal(setHome(g),true)
 const home=g.homePin.p.slice()
 assert.ok(dist(walk,home)>10)
 go(g,walk)
 strike(g,car,g.vehicles[other],4.6)
 assert.ok(dist(car.p,site.car.p)>.1&&car.yaw!==site.car.yaw)
 const moved=structuredClone(car)
 g=await reopen(new World(seed,options),g,site)
 assert.deepEqual(g.vehicles[site.car.id].p,moved.p)
 assert.equal(g.vehicles[site.car.id].hp,moved.hp)
 assert.deepEqual(g.motelJob,job)
 assert.deepEqual(g.homePin.p,home)
 assert.deepEqual(g.fieldNotes.at(-1),appointment)
 assert.equal(recallNote(g,g.fieldNotes.length-1),true)
 assert.deepEqual(g.marker,approach)
 assert.deepEqual(g.homePin.p,home)
 assert.deepEqual(g.vehicles[site.car.id].setup,steps)
 assert.deepEqual(g.vehicles[own.id],before)
 assert.equal(setWeather(g,{minute:1439.9,rate:60,sky:'Clear'}),true)
 advance(g,.25)
 assert.ok(Math.floor(g.clock/1440)>Math.floor(job.at/1440))
 assert.equal(setWeather(g,{minute:539,rate:0,sky:'Clear'}),true)
 go(g,path)
 go(g,approach)
 const early=aim(g)
 assert.ok(early,JSON.stringify([site.name,g.p,g.clock,!!motelGuest(g),g.vehicles[site.car.id]]))
 assert.equal(take(g,early),true)
 assert.equal(g.bag.coins||0,initial)
 assert.equal(g.motelJob.paid,null)
 // Keep a second branch from the 08:59 checkpoint. The customer car
 // has left and another driver has the space. Nobody is respawned.
 const away=structuredClone(g.snapshot())
 delete away.vehicles[site.car.id]
 const tenant=away.vehicles[other]
 Object.assign(tenant,{p:site.car.p.slice(),y:site.car.y,yaw:site.car.yaw,u:stock.u.slice()})
 const departure=await readBackup(new Blob([await exportRun(away)]),()=>true)
 assert.ok(departure.saved,departure.problem)
 const later=start(new World(seed,options),site,departure.saved)
 assert.equal(later.vehicles[site.car.id],undefined)
 assert.equal(setWeather(later,{minute:540,sky:'Clear'}),true)
 const neighbour=later.vehicles[other],parked=structuredClone(neighbour),due=aim(later)
 assert.ok(due)
 neighbour.p=site.guest.slice()
 later.space.reposition(neighbour)
 assert.equal(aim(later),undefined)
 assert.equal(take(later,due),false)
 assert.deepEqual(later.motelJob,job)
 neighbour.p=parked.p.slice()
 later.space.reposition(neighbour)
 assert.equal(take(later,aim(later)),true)
 assert.equal(later.bag.coins,initial+20)
 assert.equal(take(later,due),false)
 assert.deepEqual(later.vehicles[fleet.id],before)
 assert.deepEqual(neighbour.p,parked.p)
 assert.equal(neighbour.yaw,parked.yaw)
 assert.equal(neighbour.hp,parked.hp)
 assert.equal(neighbour.setup,undefined)
 assert.equal(setWeather(g,{minute:540,sky:'Clear'}),true)
 assert.equal(take(g,early),false)
 // Only the old inbound drive is blocked. The guest is still in reach.
 const reopenDrive=closeDrive(g,g.vehicles[site.car.id],site)
 const collect=aim(g)
 assert.ok(collect)
 // A full legal pack must never consume a scheduled transfer.
 const bound=(slotLimit(g.equip)+1)*stackSize('coins')
 const room=fits(g,'coins',bound)
 assert.ok(room>=20&&room<bound)
 assert.equal(g.give('coins',room),true)
 assert.equal(take(g,collect),true)
 assert.equal(g.bag.coins,initial+room)
 assert.deepEqual(g.motelJob,job)
 assert.equal(g.give('coins',-room),true)
 const pending=g.snapshot()
 assert.equal(take(g,collect),true)
 assert.equal(pending.bag.coins||0,initial)
 assert.deepEqual(pending.motelJob,job)
 assert.deepEqual(g.motelJob,later.motelJob)
 assert.equal(take(g,collect),false)
 assert.equal(g.bag.coins,initial+20)
 const paid=g.motelJob.paid
 assert.equal(paid,1980)
 assert.equal(g.motelJob.order.state,'commit')
 assert.equal(g.motelJob.order.request,job.order.request)
 reopenDrive()
 const stripped=structuredClone(g.snapshot())
 stripped.motelJob.paid=null
 assert.throws(()=>validateSurvivor(stripped),/motel job/)
 go(g,path)
 go(g,walk)
 g=await reopen(new World(seed,options),g,site)
 go(g,path)
 go(g,approach)
 const thanks=aim(g)
 assert.ok(thanks)
 assert.equal(take(g,thanks),true)
 assert.equal(g.motelJob.paid,paid)
 assert.equal(g.bag.coins,initial+20)
 assert.equal(g.skills.craft,skill+1)
 assert.deepEqual(g.vehicles[own.id],before)
 assert.deepEqual(g.vehicles[site.car.id].setup,steps)
 assert.equal(g.fieldNotes.filter(n=>n.text===appointment.text).length,1)
 return {seed,plan,readings,site,entry,home,before,stock,steps,appointment,launch,tuned:handling(car).launch,
  hit,moved,away:later.motelJob,initial,skill,gauges,job,paid:g.motelJob,craft:g.skills.craft,coins:g.bag.coins,
  labels:[ask,fit,early,collect,thanks].map(c=>c.label)}
}

for(const seed of ['0','00'])test('Quiet hours at a real motel, with one next-day payment on '+seed,async()=>{
 await journey(seed)
})
