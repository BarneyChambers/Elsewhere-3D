import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {moveChapter} from '../src/world-depth/arc/contract.js'
import {readMoveChapter} from '../src/world-depth/arc/owner/read.js'
import {eligibleMoveChapter} from '../src/world-depth/arc/owner/eligible.js'
import {evaluateMoveChapter} from '../src/world-depth/arc/owner/evaluate.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import identity from '../Elsewhere/src/world-depth/id/examples.json' with {type:'json'}
import calendar from '../src/world-depth/clock/examples.json' with {type:'json'}
import {Game} from '../src/game.js'
import {flat} from './fixture.mjs'
import {SharedState,validateGroup,restoreState} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {writeNote} from '../src/field-log.js'
import {setHome} from '../src/finds.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {changeLevel,departures} from '../src/transit.js'
import {dist,tile} from '../src/geo.js'
import {walkStep,walkingRoute} from '../src/walking-route.js'
import {changeOutfit} from '../src/wardrobe/closet.js'
import {appearanceCode,readAppearance} from '../src/wardrobe/gameplay.js'

const wire=value=>JSON.parse(JSON.stringify(value))

// Measure the way from an operating station to a residential threshold and
// back. Shops can also be tagged home. A short path to retail is insufficient.
function neighbourhood(seed,index){
  const world=new World(seed,{cacheScale:.08})
  const station=world.cityLevels().filter(f=>f.transit?.kind==='station')[index]
  const start={...chooseSpawn(world,4,station.transit.entry),seed}
  const land=new Land(world)
  function load(saved){
    const game=new Game(start,{mode:'explore',nonce:4,saved})
    const sector=land.generate(...start.p.map(tile),0)
    game.integrate(sector)
    game.readyAtSpawn(!!saved,!saved)
    return {game,sector}
  }
  const {game,sector}=load()
  assert.equal(game.prompt.action,'transit')
  const lift=game.prompt.item
  assert.equal(lift.level,0)
  assert(Number.isFinite(walkStep(game.space,game.p,game.p,game.y)))
  const homes=sector.doors.filter(d=>d.kind==='home'&&!d.store)
    .sort((a,b)=>dist(game.p,a.p)-dist(game.p,b.p))
  let found
  for(const door of homes.slice(0,5)){
    const out=walkingRoute(game.space,game.p,game.y,door.p,
      (p,y)=>dist(p,door.p)<1.65&&Math.abs(y-door.y)<.8,550)
    if(!out.points)continue
    const back=walkingRoute(game.space,out.p,out.y,game.p,
      (p,y)=>dist(p,game.p)<1.4&&Math.abs(y-game.y)<.4,550)
    if(back.points){
      found={door,out:out.points.length,back:back.points.length}
      break
    }
  }
  assert(found,'no accessible dwelling and return route')
  assert(changeLevel(game,lift,1))
  const save=wire(game.snapshot())
  validateSurvivor(save,seed)
  const {game:resumed,sector:fresh}=load(save)
  const door=fresh.doors.find(d=>d.id===found.door.id)
  assert.deepEqual(door.p,found.door.p)
  assert.equal(door.y,found.door.y)
  assert.equal(resumed.y,station.transit.platform)
  assert.equal(resumed.prompt.action,'transit')
  const landing=resumed.prompt.item
  assert.equal(landing.id,lift.id)
  assert.equal(landing.level,1)
  const board=departures(world,landing)
  assert.equal(board.id,station.id)
  assert(board.trips.length>0)
  return {id:door.id,at:[door.p[0],door.y,door.p[1]],name:door.name,
    terminal:lift.id,out:found.out,back:found.back,departures:board.trips.length}
}

// Retain the exchange identities. A historic plan cannot stand in for a
// current placement. Materialise the new binding from this generated door.
function exchange(seed,site,slot){
  const record=wire(identity.records.find(x=>x.context.plan.seed===seed))
  const {plan,pair}=record.context
  const {role}=record.input
  if(pair.generator!==GENERATOR_ID)assert.throws(()=>lookup(plan,role),{code:'version_conflict'})
  pair.generator=GENERATOR_ID
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const canonical=plan.bindings.find(row=>row.role===role).aliasOf
  const entity=JSON.stringify([key,'entity',canonical,0])
  plan.key=record.state.planKey=key
  plan.bindings=[{role,slot,aliasOf:canonical},
    {role:canonical,id:entity,slot:0,siteId:site.id,level:0,at:site.at}]
  const input={planKey:key,schema:1,role,entity,level:0,slot}
  const resolved=resolveRole(record.state,input,{...record.context,lookup})
  assert.equal(resolved.ok,true,resolved.reason)
  const binding=resolved.receipt
  assert.equal(binding.siteId,site.id)
  assert.deepEqual(binding.at,site.at)
  assert.equal(binding.entity,entity)
  assert.equal(binding.slot,slot)
  const row=wire(calendar.cases.find(x=>x.seed===seed))
  const {command,binding:target}=row.context
  target.planKey=row.state.planKey=command.world=key
  target.entity=row.state.target=command.target=binding.entity
  assert.equal(binding.role,row.state.role)
  const settled=advanceCalendar(row.state,row.input,row.context)
  assert.equal(settled.ok,true,settled.reason)
  const {tick,gameMs,revision,mode,planKey}=settled.next
  assert.equal(binding.planKey,planKey)
  assert.equal(tick,600)
  assert.equal(gameMs,28860000)
  const {actor,payer,owner,epoch}=row.context
  const grant={actor,payer,owner,epoch}
  const route={campaign:'neighbours',from:'old-door',base:role,returnRole:site.terminal,
    requires:['offer'],accessible:true,binding}
  return {pair,grant,route,clock:{tick,gameMs,revision,mode,planKey}}
}

function opening({grant,route,clock},leads,storage){
  return {...grant,planKey:clock.planKey,schema:1,household:'shared',campaign:route.campaign,
    revision:0,chapter:0,lead:leads[0].id,leads,home:{base:route.from,rights:leads.map(row=>row.id),storage},
    publicReturn:'old-landing',contacts:['guide','driver'],paused:['driver'],facts:['offer'],changes:[],
    lock:null,clock:{tick:0,gameMs:28800000,revision:0,mode:clock.mode},
    links:{vehicle:'van',companion:'guide',jobBoard:'noticeboard'},history:[]}
}
function request(state,env,id,next,lead=state.lead){
  const {pair,grant,clock,route}=env
  const {household,facts,paused,revision}=state
  const input={household,lead,chapter:next==='handover'?1:state.chapter,
    base:next==='handover'?route.base:state.home.base,facts,paused,...(next?{next}:{})}
  const command={id,actor:grant.actor,payer:grant.payer,world:state.planKey,kind:'moveChapter',
    target:household,revision,tick:clock.tick,payload:wire(input)}
  return {input,context:{...grant,authority:'host',phase:'commit',pair,clock,route,command}}
}
function act(state,{input,context}){
  const expected=moveChapter(state,input,context)
  const proposed=evaluateMoveChapter(state,input,context)
  assert.deepEqual(proposed,expected)
  assert.equal(proposed.next===state,expected.next===state)
  return proposed
}

// Preserve a normal SharedState save. ARC is an opt-in companion snapshot,
// outside the legacy wire format. The room uses the campaign fixture floor.
const seats=['host','guest']
function players(seed,minute,save){
  const settings={seed,mode:'explore',nonce:42,testKit:false}
  if(save)validateGroup(settings,save.personal,save.shared)
  const state=new SharedState(settings,save?.shared)
  const party={}
  for(const id of save?[...seats].reverse():seats){
    const saved=save&&restoreState(settings,save.personal[id],save.shared)
    if(saved)validateSurvivor(saved,seed)
    const start={seed,town:'Field',p:saved?.p??[0,0],centre:[0,0],yaw:0}
    const g=party[id]=new Game(start,{...settings,saved})
    state.bind(id,g)
    g.integrate(flat())
    g.readyAtSpawn(!!saved)
    if(!saved){
      g.p=[0,0]
      g.y=g.camYaw=0
      g.clock=minute
      assert(g.give('coins',id==='host'?7:2))
      assert(g.bag.compass||g.give('compass'))
      assert(setHome(g))
      assert(changeOutfit(g,'preset',{preset:id==='host'?1:2,seed:id==='host'?14:39}))
      assert(writeNote(g,'Camp',id==='host'?'New house':'Meet at the ferry'))
    }
  }
  const {host,guest}=party
  if(!save){
    assert(host.give('stash')&&host.use('stash'))
    const box=host.structures.at(-1)
    assert.equal(box.type,'stash')
    assert(host.give('water',2))
    assert.equal(host.transfer(box,'water',2,true),2)
    assert(guest.give('wood',1))
    assert.equal(guest.transfer(box,'wood',1,true),1)
  }
  assert.equal(host.cache,guest.cache)
  const checkpoint=()=>wire(state.checkpointGroup(seats))
  return {host,guest,checkpoint}
}
function possessions(snapshot){
  const {personal,shared}=snapshot
  const leads=seats.map(id=>({
    id,money:personal[id].bag.coins,
    perceptions:personal[id].fieldNotes.map(n=>n.kind),
    journal:personal[id].fieldNotes.map(n=>n.text)
  }))
  const boxes=shared.structures.filter(s=>s.type==='stash')
  assert.equal(boxes.length,1)
  const storage=Object.entries(shared.cache[boxes[0].id]).sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([id,count])=>({id,count}))
  return {leads,storage}
}

function denied(state,packet,reason,field){
  const before=wire({state,packet})
  const result=act(state,packet)
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.deepEqual({state,packet},before)
  return result.receipt
}
function wardrobe(game){
  const code=appearanceCode(game.wardrobe)
  assert.equal(appearanceCode(readAppearance(code)),code)
  return code
}
function campaign(seed,site,slot,neighbour){
  const env=exchange(seed,site,slot)
  const minute=env.clock.gameMs/60000
  const live=players(seed,minute)
  const group=live.checkpoint()
  const before=possessions(group)
  const looks=seats.map(id=>wardrobe(live[id]))
  assert.notEqual(looks[0],looks[1])
  assert.deepEqual(before.storage,[{id:'water',count:2},{id:'wood',count:1}])
  assert.deepEqual(before.leads.map(x=>x.money),[7,2])
  assert.deepEqual(before.leads.map(x=>x.journal),[['New house'],['Meet at the ferry']])
  const state=opening(env,before.leads,before.storage)
  const offer=request(state,env,'home','handover')
  const start=wire({state,offer,group})
  // Both addresses came from successful lifts, walks and role resolutions.
  // Only this household's own plan may offer the action. Preserve the position
  // in the original list even when an adjacent entry cannot be inspected.
  const eligible=(snapshot,packet,choices)=>eligibleMoveChapter.candidates(
    snapshot,packet.input,packet.context,choices)
  const here=wire(offer.context.route.binding)
  assert.notEqual(here.planKey,neighbour.planKey)
  const options=[neighbour,null,here,wire(neighbour),wire(here)]
  const prior=wire(options)
  assert.deepEqual(eligible(state,offer,options),[2,4])
  assert.deepEqual(eligible(state,offer,options.slice().reverse()),[0,2])
  assert.deepEqual(options,prior)
  const unreadable=[here,null,neighbour]
  Object.defineProperty(unreadable,1,{get(){return assert.fail('read an offer accessor')}})
  assert.deepEqual(eligible(state,offer,unreadable),[0])
  assert.deepEqual({state,offer,group},start)
  assert.deepEqual(live.checkpoint(),group)
  const missing=wire(offer)
  missing.context.route.binding=null
  const unavailable=readMoveChapter(state,missing.input,missing.context)
  assert.equal(unavailable.reason,'missing_destination')
  assert.equal(unavailable.next,state)
  assert.deepEqual(unavailable.events,[])
  const refusal=denied(state,missing,'missing_destination','context.route.binding')
  assert.equal(refusal.publicReturn,state.publicReturn)
  assert(Object.isFrozen(refusal))
  const guest=wire(offer)
  guest.context.authority='guest'
  denied(state,guest,'guest','context.authority')
  assert.deepEqual(eligible(state,guest,options),[])
  const preview=wire(offer)
  preview.context.phase='inspect'
  const inspection=act(state,preview)
  assert.equal(inspection.ok,true,inspection.reason)
  assert.equal(inspection.next,state)
  assert.deepEqual(inspection.events,[])
  assert(Object.isFrozen(inspection.receipt.destination.at))

  // The read side can inspect the original commit envelope without issuing
  // the move or retaining any part of the party's editable display cache.
  const first=readMoveChapter(state,offer.input,offer.context)
  assert(first.ok)
  assert.deepEqual(first.receipt,inspection.receipt)
  assert.deepEqual(first.input,offer.input)
  assert.deepEqual(first.events,[])
  assert(!Object.hasOwn(first,'next'))
  assert.notEqual(first.input.facts,state.facts)
  assert.notEqual(first.input.paused,state.paused)
  assert(Object.isFrozen(first.input.facts)&&Object.isFrozen(first.input.paused))
  assert(Object.isFrozen(first.input)&&Object.isFrozen(first.receipt.destination.at))
  const panel=wire(first)
  panel.input.facts.push('display-only')
  panel.input.paused.length=0
  panel.receipt.destination.at[0]+=4096
  panel.receipt.resume.available.length=0
  assert.deepEqual(readMoveChapter(state,offer.input,offer.context),first)
  assert.deepEqual(first.receipt.destination.at,site.at)
  assert.deepEqual(wire(first),first)

  // An abandoned proposal never published anything. Retry from the original
  // save and compare all output bytes after the new calculation.
  const abandoned=wire(act(state,offer))
  assert.deepEqual({state,offer,group},start)
  assert(!Object.isFrozen(state))
  assert(!Object.isFrozen(offer.input))
  const accepted=act(start.state,start.offer)
  assert.equal(accepted.ok,true,accepted.reason)
  assert.deepEqual(accepted,abandoned)
  // The first UI can discard or edit its own wire copy while the host still
  // has an uncommitted decision. Neither the proposal nor the save can change.
  const detached=wire(accepted)
  detached.next.home.storage[0].count=90
  detached.next.leads[0].journal.push('Wrong household')
  detached.events.splice(0)
  assert.deepEqual(evaluateMoveChapter(state,offer.input,offer.context),accepted)
  assert.deepEqual(accepted,abandoned)
  assert.deepEqual(live.checkpoint(),group)
  assert.deepEqual({state,offer,group},start)
  assert.deepEqual(accepted.receipt,inspection.receipt)
  assert.deepEqual(accepted.events.map(e=>e.kind),['handover','reward','scene'])
  assert.equal(new Set(accepted.events.map(e=>e.id)).size,3)
  for(const event of accepted.events){
    assert.equal(event.cause,'home')
    assert.equal(event.tick,env.clock.tick)
    assert.equal(event.gameMs,env.clock.gameMs)
    assert.equal(event.version,1)
    assert.deepEqual(event.detail,{campaign:state.campaign,chapter:1,action:'handover'})
    assert(Object.isFrozen(event.detail))
  }
  assert.throws(()=>{accepted.receipt.destination.at[0]++},TypeError)
  assert.throws(()=>{accepted.next.history[0].receipt.resume.available.push('driver')},TypeError)
  assert(!Object.isFrozen(start.offer.context.route.binding.at))
  const place=accepted.receipt.destination
  assert.equal(place.siteId,site.id)
  assert.deepEqual(place.at,site.at)
  assert.equal(place.slot,slot)
  assert.equal(place.canonicalSlot,slot===0?undefined:0)
  assert.deepEqual(accepted.next.changes,['home-transferred'])
  assert.deepEqual(accepted.next.home,{base:env.route.base,rights:seats,storage:before.storage})
  assert.deepEqual(accepted.next.leads,before.leads)

  // Resume the actual game with the guest joining first. Private home pins
  // and outfits remain owned by their original journals across the handoff.
  const save=wire({room:group,arc:accepted.next})
  const resumed=players(seed,minute,save.room)
  assert.deepEqual(seats.map(id=>wardrobe(resumed[id])),looks)
  const checkpoint=resumed.checkpoint()
  for(const id of seats){
    assert.deepEqual(checkpoint.personal[id].fieldNotes,group.personal[id].fieldNotes)
    assert.deepEqual(checkpoint.personal[id].homePin,group.personal[id].homePin)
  }
  assert.deepEqual(possessions(checkpoint),before)
  assert.deepEqual(checkpoint.shared.cache,group.shared.cache)
  assert.equal(checkpoint.shared.clock,minute)
  assert(writeNote(resumed.guest,'Trail','Back from the station'))
  const current=resumed.checkpoint()
  const updated=possessions(current)
  assert.deepEqual(updated.leads[0],before.leads[0])
  assert.deepEqual(updated.leads[1].journal,['Meet at the ferry','Back from the station'])
  const fresh={...save.arc,leads:updated.leads}
  const change=request(fresh,env,'lead','switch','guest')
  assert.deepEqual(eligible(fresh,change,options),[2,4])
  const switching=readMoveChapter(fresh,change.input,change.context)
  assert.equal(switching.ok,true)
  assert.deepEqual(switching.input,change.input)
  assert.deepEqual(switching.events,[])
  const switched=act(fresh,change)
  assert.deepEqual(switching.receipt,switched.receipt)
  assert.equal(switched.ok,true,switched.reason)
  assert.equal(switched.next.lead,'guest')
  assert.equal(switched.next.chapter,1)
  assert.deepEqual(switched.next.home,save.arc.home)
  assert.deepEqual(switched.next.leads,updated.leads)
  assert.deepEqual(switched.events.map(e=>e.kind),['switch'])
  assert.deepEqual(switched.receipt.resume,{...state.links,home:env.route.base,
    freeRoam:site.terminal,available:['guide']})

  const final=wire(switched.next)
  const retry=wire(offer)
  retry.context.command.tick++
  assert.deepEqual(eligible(final,retry,options),[])
  const historical=readMoveChapter(final,retry.input,retry.context)
  assert.deepEqual(historical,first)
  assert.notEqual(historical.input.facts,final.history[0].input.facts)
  assert.notEqual(historical.input.paused,final.history[0].input.paused)
  const replay=act(final,retry)
  assert.equal(replay.next,final)
  assert.deepEqual(replay.receipt,accepted.receipt)
  assert(Object.isFrozen(replay.receipt.resume.available))
  assert.deepEqual(replay.events,[])
  assert.equal(final.lead,'guest')
  assert.equal(final.history.length,2)
  const again=request(final,env,'resume')
  const check=act(final,again)
  assert.equal(check.ok,true,check.reason)
  assert.equal(check.next,final)
  assert.equal(check.receipt.resume.freeRoam,site.terminal)
  assert.deepEqual(check.events,[])
  const swapped=wire(again)
  swapped.context.route.binding.entity=JSON.stringify([state.planKey,'entity',place.canonicalRole,1])
  const conflict=denied(final,swapped,'binding_conflict','context.route.binding')
  assert.deepEqual(conflict.previous,switched.receipt)
  assert(Object.isFrozen(conflict.previous.destination.at))
  return {seed,slot,door:site.id,out:site.out,back:site.back,departures:site.departures,
    inventory:final.home.storage,balances:final.leads.map(x=>x.money),
    journalSizes:final.leads.map(x=>x.journal.length),active:final.lead,
    looks:looks.map(code=>code.length),replayed:replay.events.length}
}

const worlds=[['0',0,0],['00',1,65535]]
const homes=new Map()
function doorway([seed,station]){
  if(!homes.has(seed))homes.set(seed,neighbourhood(seed,station))
  return wire(homes.get(seed))
}
for(const row of worlds){
  const [seed,,slot]=row
  test('A-ARC.A02 through A-ARC.A04 a generated home, two journals and one handover survive a cold return on '+JSON.stringify(seed),()=>{
    const other=worlds.find(([key])=>key!==seed)
    const neighbour=exchange(other[0],doorway(other),other[2]).route.binding
    return campaign(seed,doorway(row),slot,neighbour)
  })
}
