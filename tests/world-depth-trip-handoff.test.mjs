import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {departures,arrival,canTravel} from '../src/transit.js'
import {startTrainTrip,advanceTrainTrip} from '../src/train-trip.js'
import {commitTravel} from '../src/travel-load.js'
import {chooseSpawn} from '../src/spawn.js'
import {items} from '../src/items.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {settleJourney as transition} from '../src/world-depth/trip/contract.js'
import {settleJourney as issueJourney} from '../src/world-depth/trip/owner/index.js'
import {receiveSettleJourney} from '../src/world-depth/trip/client/receive.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {tile,dist,heading,sub,tileKey} from '../src/geo.js'
import {action,openSource} from '../src/server-actions.js'
import {walkingRoute} from '../src/walking-route.js'
import {input} from './fixture.mjs'
import {canTalk} from '../src/company.js'
import {runId,exportRun} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
function boardings(w,reverse){
 const features=w.cityLevels()
 const stops=features.filter(s=>s.transit?.kind==='station')
 const points=stops.slice(0,3).map(station=>{
  const lift=features.find(f=>f.transit?.kind==='lift'&&f.stationId===station.id&&f.tags.wheelchair==='yes')
  return {id:lift.id,p:lift.p[0].slice(),station:station.id,entry:station.transit.entry.slice()}
 })
 for(const p of reverse?[...points].reverse():points){
  p.board=departures(w,{id:p.id,p:p.p},'host')
  assert.equal(p.board.stationRole.canonicalRole,p.station)
  assert.equal(p.board.stationRole.role,p.id)
 }
 return points
}
function load(g,land,reverse){
 const [x,z]=g.p,sectors=[]
 // Stream only the native sectors within local walking range of each stop.
 for(let i=tile(x-38);i<=tile(x+38);i++)for(let j=tile(z-38);j<=tile(z+38);j++)if(!g.space.sectors.has(tileKey(i,j)))sectors.push([i,j])
 if(reverse)sectors.reverse()
 for(const [i,j] of sectors)g.integrate(land.generate(i,j,0,'explore','coarse',g.nonce))
}
function stepTo(g,p,arrived){
 let n=0
 function step(w){
  g.update(1/30,{...input,w});n++
  assert.ok(!g.dead&&!g.swimming&&!g.waitingTerrain)
 }
 for(let retry=0;retry<4&&!arrived(g.p,g.y);retry++){
  const {points}=walkingRoute(g.space,g.p,g.y,p,arrived,12000)
  assert.ok(points)
  for(const next of points.slice(1)){
   for(let i=0;i<18&&dist(g.p,next)>.35;i++){
    g.camYaw=heading(sub(next,g.p));step(true)
   }
   if(dist(g.p,next)>1.18)break
  }
 }
 for(let i=0;i<(g.partner?.joined?60:12);i++)step(false)
 return n
}
function boardGame(w,land,point,reverse){
 const start={...chooseSpawn(w,0,point.p),seed:w.seed}
 const g=new Game(start,{nonce:0,mode:'explore',testKit:false})
 g.traffic.active=false
 load(g,land,reverse);g.readyAtSpawn()
 return g
}
function approach(g,point){
 const f=g.space.nearby(point.p,'fixtures',12).find(x=>x.id===point.id)
 assert.ok(f)
 const walked=stepTo(g,f.p,(p,h)=>dist(p,f.p)<1.25&&Math.abs(h+1.29-f.y)<1)
 g.camYaw=heading(sub(f.p,g.p));g.updateContext()
 assert.equal(g.prompt?.action,'transit')
 assert.equal(g.prompt.item.id,point.id)
 return walked
}

const copy=x=>JSON.parse(JSON.stringify(x))
const time=g=>Math.round(g.clock*60000)
const key=(...parts)=>JSON.stringify(parts)
const current=()=>true
const options={cacheScale:.08}

function packet(s,input,clock,clear=true){
 const {actor,payer,owner,epoch,planKey,role,target}=s
 const {gameMs,mode,tick,pending=null}=clock
 const command={id:key(input.trip,input.phase),revision:s.revision,world:planKey,actor,payer,
  target:input.trip,kind:'settleJourney',payload:input}
 return {actor,payer,owner,epoch,authority:'host',phase:'commit',clear,command,
  binding:{schema:1,planKey,role,entity:target},clock:{gameMs,mode,tick,pending}}
}

function settleJourney(state,input,context){
 const data=issueJourney(state,input,context)
 assert.deepEqual(data,transition(state,input,context))
 const {schema,planKey,role,epoch:generation}=state
 const reply=copy({schema,planKey,role,generation,id:context.command.id,data})
 const received=receiveSettleJourney(state,input,context,reply)
 const {view,...result}=received
 assert.deepEqual(result,data)
 if(!data.events.length)assert.equal(view,undefined)
 return received
}

function propose(s,leg,phase,clock,clear=true,reason){
 const input={...leg,phase},env=packet(s,input,clock,clear)
 const before=copy([s,input,env])
 const result=settleJourney(s,input,env)
 assert.deepEqual([s,input,env],before)
 if(reason){
  assert.equal(result.reason,reason)
  assert.equal(result.next,s)
  assert.deepEqual(result.events,[])
 }else{
  assert.ok(result.ok,result.reason)
  assert.equal(result.events.length,1)
  assert.deepEqual(result.receipt.party,s.people)
  assert.deepEqual(result.receipt.cargo,s.cargo)
  assert.equal(result.receipt.driver,null)
 }
 return result
}

function advance(clock,gameMs,admitted,events){
 const {actor,payer,owner,epoch,planKey:world,role,target,revision,tick,mode}=clock
 const payload={gameMs,tick:tick+admitted,phase:admitted?'step':'travel',mode,events,paused:false}
 const command={id:'calendar-'+(revision+1),world,actor,payer,kind:'advanceCalendar',target,revision,tick,payload}
 const result=advanceCalendar(clock,payload,{actor,payer,owner,epoch,authority:'host',phase:'commit',
  binding:{schema:1,planKey:world,role,entity:target},retainedMs:gameMs,allowSkip:true,admitted,command})
 assert.ok(result.ok,result.reason)
 assert.deepEqual(result.receipt.settled.map(v=>v.id),events)
 assert.equal(result.receipt.gameMs,gameMs)
 return result.next
}

function loadId(g){
 const pack=g.cache[g.partner.id]
 const serial=JSON.stringify(pack)
 const mass=Object.entries(pack).reduce((sum,[item,n])=>sum+items[item].weight*n,0)
 return {id:key(g.partner.id,'pack'),serial,kg:Math.ceil(mass)}
}

function clearLanding(w,land,t){
 const p=arrival(w,t),start={...chooseSpawn(w,0,p),seed:w.seed}
 const view=new Game(start,{nonce:0,mode:'explore',testKit:false})
 view.integrate(land.generate(...p.map(tile),0,'explore','coarse',0))
 const spot=view.space.safeSpot(p,.86,true,11)
 assert.ok(spot)
 const h=view.space.ground(spot)
 return Number.isFinite(h)&&!view.space.solid(spot,h,.33,1.74)&&!view.space.water(spot,h)
}

// Use real service tickets and the marked lift at the interchange. These
// quotas are the host's exact reservation for this party, not an estimate
// of train capacity. S1 has time costs and no native coin fare or driver.
async function travel(seed,reverse){
 let world=new World(seed,options),land=new Land(world)
 const points=boardings(world,reverse)
 let g=boardGame(world,land,points[0],reverse)
 const a=g.partner
 const reached=stepTo(g,a.p,(p,h)=>dist(p,a.p)<1.5&&Math.abs(h-a.y)<1.15&&
  g.space.cast(p,h+1.2,a.p,a.y+1.2,.05)>.99)
 assert.ok(reached>0&&canTalk(g,a))
 assert.ok(action(g,{cmd:'contactAction',k:'join',source:a.id}))
 action(g,{cmd:'contactAction',k:'packs',source:a.id})
 assert.equal(openSource(g)?.id,a.id)
 const before=g.cache[a.id].beans
 assert.ok(action(g,{cmd:'stow',k:'beans',source:a.id,count:1}))
 assert.equal(g.cache[a.id].beans,before+1)
 const cargo=loadId(g),actor=runId(g)
 const {planKey,role,entity:target}=points[1].board.stationRole
 const grant={planKey,role,target,actor,payer:actor,owner:actor,epoch:0,mode:g.mode}
 const people=[actor,a.id],funds=g.bag.coins??0,origin=points[0].station
 const start={tick:0,gameMs:time(g),sequence:0,revision:0}
 let clock={schema:1,...grant,session:'offline',policy:'retained',limit:4,
  start,schedule:[],history:[],cursor:0,...start}
 let state={schema:1,...grant,carrier:points[0].board.trips[0].line,driver:null,
  seats:people.length,capacity:cargo.kg,people,cargo:[cargo],origin,funds,startMs:start.gameMs,
  routes:[],history:[],revision:0,balance:funds,stop:origin,active:null}
 const observations=[]
 for(let i=0;i<2;i++){
  const from=points[i],to=points[i+1]
  const steps=approach(g,from)
  const ticket=departures(world,g.prompt.item,'worker').trips.find(t=>t.id===to.station)
  assert.equal(ticket.origin,from.station)
  assert.equal(ticket.line,state.carrier)
  assert.deepEqual(ticket,from.board.trips.find(t=>t.id===to.station))
  assert.deepEqual(arrival(world,ticket),to.entry)
  assert.equal(canTravel(g,ticket),'')
  assert.deepEqual(loadId(g),cargo)
  assert.equal(state.stop,ticket.origin)
  const legId=key(actor,ticket.line,ticket.origin,ticket.id,state.revision)
  const leg={trip:legId,carrier:ticket.line,party:people,loads:[cargo.id],from:ticket.origin,
   to:ticket.id,hold:key(legId,'hold')}
  const lockMs=time(g)+Math.round(MINUTES_PER_SECOND*1000)
  const arrivalMs=lockMs+ticket.minutes*60000
  const route={from:leg.from,to:leg.to,alternate:leg.from,fare:0,lockMs,arrivalMs}
  state={...state,routes:[...state.routes,route]}
  const depart=key(legId,'departure'),arrive=key(legId,'arrival')
  clock={...clock,schedule:[...clock.schedule,{id:depart,at:lockMs,reason:'departure'},
   {id:arrive,at:arrivalMs,reason:'arrival'}]}
  clock=advance(clock,time(g),steps,[])
  const clear=clearLanding(world,land,ticket)
  assert.ok(clear)
  propose(state,leg,'reserved',clock,false,'landing_unavailable')
  const duplicate=propose(state,{...leg,party:[actor,actor]},'reserved',clock,true,'duplicate_entity')
  assert.equal(duplicate.receipt.field,'input.party[1]')
  if(i){
   propose(state,{...leg,from:origin},'reserved',clock,true,'wrong_source')
   propose(state,{...leg,party:[actor]},'reserved',clock,true,'party_conflict')
   propose(state,{...leg,loads:[]},'reserved',clock,true,'load_conflict')
   propose(state,{...leg,hold:state.history[0].input.hold},'reserved',clock,true,'hold_used')
   const changed=copy(state)
   changed.cargo[0].serial+=' '
   propose(changed,leg,'reserved',clock,true,'invalid_history')
  }
  const booked=propose(state,leg,'reserved',clock,clear)
  assert.equal(booked.view.canCancel,true)
  assert.equal(booked.view.waitUntilMs,lockMs)
  const cancel=propose(booked.next,leg,'cancelled',clock)
  assert.equal(cancel.view.canCancel,false)
  assert.equal(cancel.view.waitUntilMs,null)
  assert.equal(cancel.next.stop,ticket.origin)
  assert.equal(cancel.next.active,null)
  assert.equal(cancel.next.balance,funds)
  if(i)assert.deepEqual(booked.receipt.cargo,observations[0].arrival.cargo)
  g.update(1/60,input)
  assert.equal(time(g),lockMs)
  clock=advance(clock,lockMs,1,[depart])
  propose(booked.next,leg,'cancelled',clock,true,'committed_leg')
  const locked=propose(booked.next,leg,'locked',clock)
  assert.equal(locked.view.canCancel,false)
  assert.equal(locked.receipt.terms.arrivalMs,arrivalMs)
  const lock={...leg,phase:'locked'},confirmation=packet(booked.next,lock,clock)
  assert.ok(startTrainTrip(g,ticket.origin,ticket))
  assert.equal(g.trainTrip.state.from.id,ticket.origin)
  assert.equal(g.trainTrip.state.stopped,true)
  const departure=await exportRun(g.trainTrip.checkpoint)
  // The host checkpoints the contract and its unmodified boarding file
  // together. A fresh native reader must re-resolve the same physical stop.
  const bytes=await saveWorld(world,{progress:{state:locked.next,ticket,clock,departure}})
  const restored=await restoreWorld(bytes,options)
  world=restored.world
  land=new Land(world)
  const reopened=restored.progress
  assert.equal(reopened.departure,departure)
  assert.deepEqual(reopened.state,locked.next)
  clock=reopened.clock
  const retry=settleJourney(reopened.state,lock,confirmation)
  assert.equal(retry.next,reopened.state)
  assert.deepEqual(retry.receipt,locked.receipt)
  assert.deepEqual(retry.events,[])
  const changed=copy(reopened.state)
  changed.routes.at(-1).arrivalMs++
  changed.active.arrivalMs++
  propose(changed,leg,'moving',clock,true,'invalid_history')
  const {saved}=await readBackup(new Blob([reopened.departure]),current)
  assert.equal(runId(saved),actor)
  assert.equal(saved.partner.id,a.id)
  assert.equal(saved.stats.journeys??0,i)
  const restart={...chooseSpawn(world,saved.nonce,saved.p),seed}
  g=new Game(restart,{mode:saved.mode,nonce:saved.nonce,saved})
  g.traffic.active=false
  load(g,land,!reverse)
  g.readyAtSpawn(true)
  g.updateContext()
  assert.deepEqual(loadId(g),cargo)
  assert.equal(g.prompt?.item?.id,from.id)
  const point=arrival(world,reopened.ticket)
  assert.deepEqual(point,to.entry)
  const shifted=copy(reopened.ticket)
  shifted.boarding.p[0]+=11
  assert.throws(()=>arrival(world,shifted),e=>e.code==='binding_conflict'&&
   e.field==='station.entry'&&e.view.action==='refresh_selection'&&/Reopen departures/.test(e.message))
  assert.deepEqual(g.p,saved.p)
  assert.equal(g.stats.journeys??0,i)
  assert.ok(!g.space.solid(g.p,g.y,.33,1.74)&&!g.space.water(g.p,g.y))
  assert.ok(startTrainTrip(g,from.station,reopened.ticket))
  advanceTrainTrip(g,3.1)
  assert.ok(!g.trainTrip.state.stopped)
  const moving=propose(retry.next,leg,'moving',clock)
  assert.equal(moving.view.waitUntilMs,arrivalMs)
  propose(moving.next,leg,'landed',clock,true,'waiting')
  const dest=chooseSpawn(world,g.nonce,point)
  let resets=0
  assert.ok(commitTravel({game:g,view:{reset(){resets++}}},{to:reopened.ticket},{start:dest}))
  assert.equal(resets,1)
  load(g,land,reverse)
  g.readyAtSpawn(false,true)
  assert.equal(time(g),arrivalMs)
  clock=advance(clock,time(g),0,[arrive])
  const alternate=propose(moving.next,leg,'landed',clock,false)
  assert.equal(alternate.next.stop,ticket.origin)
  assert.equal(alternate.view.disruption,'alternate')
  assert.equal(alternate.view.stop,ticket.origin)
  assert.equal(alternate.view.returnOffer,null)
  const landed=propose(moving.next,leg,'landed',clock)
  assert.equal(landed.receipt.stop,ticket.id)
  assert.equal(landed.view.disruption,null)
  assert.equal(landed.view.stop,ticket.id)
  assert.equal(g.tickets[0].id,ticket.id)
  assert.equal(g.tickets[0].origin,ticket.origin)
  assert.equal(g.stats.journeys,i+1)
  assert.equal(g.partner.id,a.id)
  assert.ok(g.partner.joined&&dist(g.p,g.partner.p)<3)
  assert.ok(!g.space.solid(g.p,g.y,.33,1.74)&&!g.space.water(g.p,g.y))
  assert.deepEqual(loadId(g),cargo)
  const landing={...leg,phase:'landed'}
  const repeat=settleJourney(landed.next,landing,packet(moving.next,landing,clock))
  assert.deepEqual(repeat.events,[])
  assert.deepEqual(repeat.receipt,landed.receipt)
  assert.equal(repeat.next,landed.next)
  const released=propose(landed.next,leg,'released',clock)
  assert.equal(released.view.returnOffer,null)
  state=released.next
  assert.equal(state.active,null)
  assert.equal(state.balance,funds)
  const again=settleJourney(state,lock,confirmation)
  assert.equal(again.next,state)
  assert.deepEqual(again.receipt,locked.receipt)
  assert.deepEqual(again.events,[])
  observations.push({ticket,arrival:landed.receipt,at:g.p.slice(),dependent:g.partner.p.slice(),
   alternate:alternate.next.stop,steps,prior:state.revision-5,after:state.revision})
 }
 const final=await readBackup(new Blob([await exportRun(g.snapshot())]),current)
 assert.equal(final.saved.tickets.length,2)
 assert.equal(final.saved.stats.journeys,2)
 assert.deepEqual(loadId(final.saved),cargo)
 assert.deepEqual(final.saved.tickets.map(t=>t.id),[points[2].station,points[1].station])
 return {seed,companion:a.name,reached,observations,people:state.people,cargo:state.cargo,stamps:final.saved.tickets}
}

async function compare(t){
 const forward=[]
 for(const seed of ['0','00'])forward.push(await travel(seed,false))
 for(const original of forward.slice().reverse()){
  const reverse=await travel(original.seed,true)
  assert.deepEqual(reverse,original)
  const {seed,companion,people,cargo,observations}=original
  const legs=observations.map(({ticket,arrival,alternate,steps,prior,after})=>({
   line:ticket.line,from:ticket.origin,to:ticket.id,name:ticket.name,minutes:ticket.minutes,
   alternate,steps,prior,after,lock:arrival.terms.lockMs,landed:arrival.gameMs
  }))
  t.diagnostic(JSON.stringify({seed,companion,people,cargo,legs}))
  const other=forward.find(row=>row.seed!==original.seed)
  const world=new World(original.seed,options)
  assert.throws(()=>arrival(world,other.observations[0].ticket),/Reopen departures/)
 }
 return forward
}

test('S1 keeps one joined companion, a real crew pack and the locked stop through two boardings',compare)
