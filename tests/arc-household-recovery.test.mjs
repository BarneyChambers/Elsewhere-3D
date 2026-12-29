import {encodeFrame,makeFrame,applyFrame} from '../src/server-frame.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {openWorldStore} from '../tools/world-store.mjs'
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
import {mapPlaces} from '../src/map-places.js'
import {speak} from '../src/company.js'
import {relayStages} from '../src/mission-rules.js'
import {siteRelay} from '../src/relay.js'
import {postAction,postDesk} from '../src/relief/work.js'
import {offerPost} from '../src/relief/posts.js'
import {logDrive} from '../src/motor-record.js'
import {parkCar} from '../src/vehicle-release.js'
import {parkWalk} from '../src/road-trail.js'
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
  const site={id:door.id,at:[door.p[0],door.y,door.p[1]],name:door.name,
    terminal:lift.id,out:found.out,back:found.back,departures:board.trips.length}
  householdDestinations(seed,site,start,land)
  return site
}

// Resolve the opaque owner links against existing gameplay. Use real
// dispatch work, a recruited companion and a recorded vehicle. A post's
// number alone cannot select between two personal dispatch books.
function householdDestinations(seed,site,start,land){
  const settings={seed,mode:'survival',nonce:4,testKit:false}
  const places=g=>mapPlaces(g,g.p,{},[],null,'camp')
  const named=(g,prefix)=>places(g).filter(place=>place.name.startsWith(prefix))
  const linked=g=>places(g).filter(place=>/^(Household |Free-roam return )/.test(place.name))
  const source=new SharedState(settings)
  const enter=(room,role,saved)=>{
    const g=new Game(start,{...settings,saved})
    room.bind(role,g)
    g.integrate(land.generate(...start.p.map(tile),0))
    g.readyAtSpawn(!!saved,!saved)
    return g
  }
  function open(g){
    const choice=postDesk(g).offers.find(row=>row.action==='start'&&!row.reason)
    assert(choice)
    g.clock=calendar.cases.find(row=>row.seed===seed).input.gameMs/60000-choice.minutes
    assert(postAction(g,choice.key))
    let board
    offerPost(g,item=>{board=item})
    assert(board)
    return board
  }
  const host=enter(source,'host')
  const stop=host.prompt.item
  assert.equal(stop.id,site.terminal)
  assert.equal(stop.level,0)
  const board=open(host)
  // Stage the relay unlock, then let the game select a real contact.
  const yaw=host.camYaw
  for(const turn of [Math.PI,Math.PI/2,-Math.PI/2]){
    if(host.mission)break
    host.camYaw=yaw+turn
    siteRelay(host)
  }
  host.camYaw=yaw
  host.mission.phase=relayStages.complete
  host.readyAtSpawn(true)
  const contact=host.partner
  host.p=contact.p.slice()
  host.y=contact.y
  if(!host.bag.water)assert(host.give('water'))
  assert(speak(host,'join'))
  const car=Object.values(host.vehicles).find(v=>v.type==='car'&&!v.tow&&v.id.includes('/kerb/'))
  logDrive(host,car)
  parkCar(car)
  const guest=enter(source,'guest')
  assert.equal(open(guest).id,board.id)
  assert.deepEqual(linked(host),[])
  const group=wire(source.checkpointGroup(seats))
  const leads=seats.map(id=>({id,money:group.personal[id].bag.coins||0,perceptions:[],journal:[]}))
  const env=exchange(seed,site,0,host)
  const first=opening(env,leads,[])
  first.contacts=[contact.id]
  first.paused=[]
  first.links={vehicle:car.id,companion:contact.id,jobBoard:board.id}
  function resume(initial){
    const gift=act(initial,request(initial,env,'home','handover'))
    assert.equal(gift.ok,true,gift.reason)
    const change=act(gift.next,request(gift.next,env,'lead','switch','guest'))
    assert.equal(change.ok,true,change.reason)
    const saved=wire(change.next)
    const read=request(saved,env,'room-read')
    const room=new SharedState({...settings,household:first.household,generator:GENERATOR_ID},
      group.shared,saved,wire({...read,result:act(saved,read)}))
    assert.equal(room.chapter.ok,true,room.chapter.reason)
    assert.deepEqual(room.chapter.events,[])
    return room
  }
  function restore(room,role){
    const saved=restoreState(settings,group.personal[role],group.shared)
    validateSurvivor(saved,seed)
    return enter(room,role,saved)
  }
  const room=resume(first)
  const other=restore(room,'guest')
  const g=restore(room,'host')
  const before=wire(g.snapshot())
  const target=prefix=>{
    const matches=named(g,prefix)
    assert.equal(matches.length,1,prefix)
    return matches[0]
  }
  assert.equal(linked(g).length,5)
  assert.deepEqual(target('Household home').p,[site.at[0],site.at[2]])
  const home=g.space.get([site.at[0],site.at[2]])
  const doors=home.doors
  for(const replacement of [[],doors.map(d=>d.id===site.id?{...d,y:d.y+1}:d)]){
    home.doors=replacement
    assert.equal(named(g,'Household home').length,0)
  }
  home.doors=doors
  assert.deepEqual(target('Household home').p,[site.at[0],site.at[2]])
  assert.deepEqual(target('Household companion').p,g.partner.p)
  assert.deepEqual(target('Household jobs').p,board.p)
  assert.deepEqual(target('Free-roam return').p,stop.p)
  const vehicle=target('Household vehicle')
  assert.deepEqual(vehicle.p,g.vehicles[car.id].p)
  assert.equal(vehicle.trip.parked,car.id)
  assert.equal(vehicle.trip.mode,'walk')
  assert(parkWalk(g,vehicle.trip.parked,vehicle.trip.p)?.metres>0)
  assert.deepEqual(g.p,group.personal.host.p)
  assert.deepEqual(wire(g.snapshot()),before)
  assert.equal(named(other,'Household jobs').length,0)
  assert.equal(named(other,'Household companion').length,0)
  assert.equal(named(other,'Household vehicle').length,1)
  assert.equal(named(other,'Home post').length,1)
  const check=wire(room.checkpointGroup(seats))
  for(const saved of [check.shared,...Object.values(check.personal)])
    for(const key of ['householdResume','householdDispatch'])assert(!Object.hasOwn(saved,key))
  const recorded=g.vehicles[car.id]
  recorded.rolling=true
  assert.equal(named(g,'Household vehicle').length,0)
  delete recorded.rolling
  const sector=g.space.get(stop.p)
  const fixtures=sector.fixtures
  sector.fixtures=fixtures.filter(f=>f.id!==stop.id||f.level!==0)
  assert(sector.fixtures.some(f=>f.id===stop.id&&f.level===1))
  assert.equal(named(g,'Free-roam return').length,0)
  sector.fixtures=fixtures
  // An existing home is neither a vehicle nor a job site. Never guess
  // either destination when the host refers to a different kind of site.
  const paused=resume({...first,paused:[contact.id],links:{...first.links,jobBoard:site.id,vehicle:site.id}})
  const waiting=restore(paused,'host')
  assert.equal(named(waiting,'Household companion').length,0)
  assert.equal(named(waiting,'Household jobs').length,0)
  assert.equal(named(waiting,'Household vehicle').length,0)
  assert.equal(named(waiting,'Home post').length,1)
  assert.equal(named(waiting,waiting.partner.name).length,1)
  room.unbind('host')
  assert.equal(g.householdDispatch,undefined)
  assert.deepEqual(linked(g),[])
}


// Retain the exchange identities. A historic plan cannot stand in for a
// current placement. Materialise the new binding from this generated door.
function exchange(seed,site,slot,survivor){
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
  if(survivor){
    row.input.mode=row.state.mode=command.payload.mode=survivor.mode
    command.actor=row.context.actor=row.state.actor=survivor.roadSeat
    row.state.policy='retained'
    row.context.retainedMs=Math.round(survivor.clock*60000)
  }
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
function players(seed,minute,save,room){
  const settings={seed,mode:'explore',nonce:42,testKit:false}
  if(save)validateGroup(settings,save.personal,save.shared)
  const state=room??new SharedState(settings,save?.shared)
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
  const settings={seed,mode:'explore',nonce:42,generator:GENERATOR_ID,household:'shared'}
  const frame=(arc,packet)=>wire({...packet,result:act(arc,packet)})
  const address=g=>mapPlaces(g,g.p,{},[],null,'camp').filter(p=>p.name==='Household home').map(p=>p.p)
  assert.deepEqual(address(live.host),[])
  function join(party,role,properties={}){
    const game=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},settings)
    Object.assign(game,properties)
    party.bind(role,game)
    return game
  }
  const openingRoom=new SharedState(settings,group.shared,state,frame(state,request(state,env,'before')))
  assert.equal(openingRoom.chapter.ok,true)
  assert.equal(openingRoom.chapter.publicReturn,state.publicReturn)
  const newcomer=join(openingRoom,'host')
  assert.equal(newcomer.householdResume,undefined)
  assert.deepEqual(address(newcomer),[])
  const noHome=wire(state)
  delete noHome.home
  assert.equal(new SharedState(settings,group.shared,noHome,frame(state,offer)).chapter.reason,'invalid_state')
  const staged=new SharedState(settings,group.shared,state,wire({...offer,result:accepted}))
  assert.deepEqual(address(join(staged,'host')),[])
  const delivery=staged.chapter
  assert.equal(delivery.fresh,true)
  assert.deepEqual(delivery.events,accepted.events)
  const save=wire({room:group,arc:delivery.next})
  const read=frame(save.arc,request(save.arc,env,'room-read'))
  const room=new SharedState(settings,save.room.shared,save.arc,read)
  read.result.receipt.destination.at[0]+=512
  const resumed=players(seed,minute,save.room,room)
  assert.equal(room.chapter.next,save.arc)
  assert.deepEqual(room.chapter.events,[])
  for(const id of seats){
    const g=resumed[id]
    assert.deepEqual(g.householdResume,{...accepted.receipt.resume,destination:place})
    assert(Object.isFrozen(g.householdResume))
    assert.deepEqual(address(g),[[site.at[0],site.at[2]]])
    assert.deepEqual(g.p,save.room.personal[id].p)
// Frame-by-frame travel on the player's own map
    const client=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},settings)
    client.serverReplica=true
    client.roadSeat=id
    const send={},receive={}
    const first=JSON.parse(encodeFrame(g,send).raw)
    assert.deepEqual(first.campGuide.at,site.at)
    assert.equal(first.campGuide.seat,id)
    for(const k of ['arc','profile','rights','journal','available','household','actor','account'])
      assert.equal(Object.hasOwn(first.campGuide,k),false)
    assert(applyFrame(client,first,receive))
    first.campGuide.at[0]+=100
    assert.deepEqual(address(client),[[site.at[0],site.at[2]]])
    assert.equal(client.householdResume,undefined)
    assert(!Object.hasOwn(client.snapshot(),'campGuide'))
    const other=makeFrame(g,send)
    other.campGuide.seat=id==='guest'?'host':'guest'
    assert(applyFrame(client,other,receive))
    assert.deepEqual(address(client),[])
    const stable=makeFrame(g,send)
    assert(applyFrame(client,stable,receive))
    assert.deepEqual(address(client),[[site.at[0],site.at[2]]])
    const expired=makeFrame(g,send)
    delete expired.campGuide
    assert(applyFrame(client,expired,receive))
    assert(!applyFrame(client,stable,receive))
    assert.deepEqual(address(client),[])
    assert(applyFrame(client,makeFrame(g,send),receive))
    client.nonce++
    assert.deepEqual(address(client),[])
    client.nonce--
    assert.deepEqual(address(client),[])
  }
  assert.deepEqual(seats.map(id=>wardrobe(resumed[id])),looks)
  const checkpoint=resumed.checkpoint()
  for(const saved of [checkpoint.shared,...Object.values(checkpoint.personal)])
    for(const key of ['householdResume','arc','arcFrame'])assert(!Object.hasOwn(saved,key))
  validateGroup(settings,checkpoint.personal,checkpoint.shared)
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

  const lead=new SharedState(settings,current.shared,fresh,wire({...change,result:switched})).chapter
  assert.equal(lead.fresh,true)
  assert.deepEqual(lead.next,switched.next)
  const final=wire(lead.next)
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

  // A delayed receipt after the switch is not a request to restore links.
  const old=new SharedState(settings,current.shared,final,frame(final,retry)).chapter
  assert.equal(old.ok,true)
  assert.equal(old.next,final)
  assert.deepEqual(old.events,[])
  assert.equal(old.resume,null)
  const valid=frame(final,again)
  const visitors=new SharedState(settings,current.shared,final,valid)
  assert.equal(visitors.chapter.ok,true)
  assert.equal(join(visitors,'guest2').householdResume,undefined)
  assert.equal(join(visitors,'guest',{serverReplica:true}).householdResume,undefined)
  assert.equal(join(visitors,'host',{nonce:43}).householdResume,undefined)
  const free=new SharedState(settings,current.shared,final,valid)
  assert.deepEqual(address(join(free,'guest')),[[site.at[0],site.at[2]]])
  function refused(reply,reason,overrides={},fallback=site.terminal){
    const blocked=new SharedState({...settings,...overrides},current.shared,final,reply)
    assert.equal(blocked.chapter.reason,reason)
    assert.equal(blocked.chapter.next,final)
    assert.equal(blocked.chapter.resume,null)
    assert.equal(blocked.chapter.publicReturn,fallback)
    assert.deepEqual(blocked.chapter.events,[])
    return blocked
  }
  refused(undefined,'missing_provider')
  const edited=wire(final)
  edited.publicReturn='not-an-accepted-return'
  const missingProvider=new SharedState(settings,current.shared,edited).chapter
  assert.equal(missingProvider.publicReturn,null)
  assert.equal(missingProvider.receipt.publicReturn,null)
  assert.equal(missingProvider.resume,null)
  refused(valid,'wrong_household',{household:'other'},null)
  refused(valid,'wrong_household',{household:undefined},null)
  refused(valid,'wrong_world',{seed:seed+'-other'},null)
  const foreign=wire(again)
  foreign.context.route.binding.planKey=JSON.stringify([GENERATOR_ID,seed+'-other','world',1])
  refused(frame(final,foreign),'wrong_world')
  const forged=wire(valid)
  forged.result.receipt.resume.vehicle='unearned'
  refused(forged,'resume_conflict')
  const closed=wire(again)
  closed.context.route.accessible=false
  refused(frame(final,closed),'inaccessible_destination')
  const lost=wire(again)
  lost.context.route.binding=null
  const blocked=refused(frame(final,lost),'missing_destination')
  const retained=players(seed,minute,current,blocked)
  assert.deepEqual(possessions(retained.checkpoint()),updated)
  for(const id of seats){
    assert.deepEqual(address(retained[id]),[])
    assert.deepEqual(retained[id].homePin,current.personal[id].homePin)
    assert.deepEqual(retained[id].p,current.personal[id].p)
    room.unbind(id)
    assert.equal(resumed[id].householdResume,undefined)
  }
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

// Round-trip the same validated capture that the live simulation submits.
// Only the local host decides whether a selected household can be resumed.
async function storedCampaign(row){
  const [seed,,slot]=row,site=doorway(row),env=exchange(seed,site,slot)
  const settings={seed,mode:'explore',nonce:42},id='household-world'
  const live=new SharedState(settings)
  const native=players(seed,481,undefined,live)
  const group=native.checkpoint()
  const {leads,storage}=possessions(group)
  const initial=opening(env,leads,storage)
  const offer=request(initial,env,'store-offer','handover')
  const accepted=act(initial,offer)
  const home=g=>mapPlaces(g,g.p,{},[],null,'camp').filter(p=>p.name==='Household home').map(p=>p.p)
  const expected=[[site.at[0],site.at[2]]]
  const profile=role=>({name:role,outfit:group.personal[role].outfit})
  let access=true,change=false
  function provider({operation,room,arc}){
    if(room!==id)return
    if(!access)throw Error('Household temporarily unavailable')
    const household='shared'
    if(operation==='checkpoint'){
      if(!arc)return {household,arc:initial,arcFrame:wire({...offer,result:accepted})}
      if(!change||arc.lead!=='host')return
      const step=request(arc,env,'stored-lead','switch','guest')
      return {household,arcFrame:wire({...step,result:act(arc,step)})}
    }
    const read=request(arc,env,'read-after-commit')
    return {household,arcFrame:wire({...read,result:act(arc,read)})}
  }
  const path=mkdtempSync(join(tmpdir(),'elsewhere-arc-'))
  let store,writer
  try{
    store=openWorldStore(path,1,true,provider)
    assert(store.create(id,settings,profile('host')))
    store.load(id,'guest',profile('guest'))
    assert.equal(store.readHousehold(id,0),null)
    assert.deepEqual(home(native.host),[])
    const first=await new Promise((resolve,reject)=>{
      writer=store.openCheckpoints(id,0,resolve,reject)
      writer.port.postMessage({token:1,requests:[],...group})
    })
    writer.close()
    writer=null
    assert.equal(first.ok,true)
    assert.equal(first.revision,1)
    const committed=store.readHousehold(id,1)
    assert.deepEqual(committed.arc,accepted.next)
    assert.deepEqual(committed.arcFrame.result.events,[])
    assert.equal(store.readHousehold(id,0),null)
    const absent=wire(committed)
    delete absent.household
    live.restoreHousehold(absent)
    assert.deepEqual(home(native.host),[])
    live.restoreHousehold({...committed,nonce:43})
    assert.deepEqual(home(native.host),[])
    live.restoreHousehold(committed)
    assert.deepEqual(home(native.host),expected)
    assert.deepEqual(home(native.guest),expected)
    // A failed transaction cannot install the proposed lead or its reward.
    change=true
    assert.throws(()=>store.commitWorld(id,0,group.personal,group.shared))
    assert.equal(store.readHousehold(id,1).arc.lead,'host')
    assert.equal(store.commitWorld(id,1,group.personal,group.shared),2)
    store.close()
    store=null
    store=openWorldStore(path,1,true)
    const host=store.load(id,'host'),guest=store.load(id,'guest')
    assert.equal(store.readHousehold(id,2),null)
    const saved={personal:{host:host.personal,guest:guest.personal},shared:host.shared}
    for(const record of [host,guest,host.game,guest.game,host.shared,...Object.values(saved.personal)])
      for(const key of ['arc','arcFrame','household','householdResume','householdDispatch'])
        assert(!Object.hasOwn(record,key))
    assert.deepEqual(possessions(saved),{leads,storage})
    const restored=new SharedState(settings,saved.shared)
    const party=players(seed,481,saved,restored)
    assert.deepEqual(home(party.host),[])
    store.close()
    store=null
    store=openWorldStore(path,1,true,provider)
    restored.restoreHousehold(store.readHousehold(id,2))
    assert.deepEqual(home(party.host),expected)
    assert.deepEqual(home(party.guest),expected)
    assert.equal(restored.chapter.next.lead,'guest')
    assert.equal(restored.chapter.next.history.length,2)
    assert.deepEqual(restored.chapter.events,[])
    access=false
    restored.restoreHousehold(store.readHousehold(id,2))
    assert.deepEqual(home(party.host),[])
    assert.deepEqual(home(party.guest),[])
    assert.deepEqual(possessions(party.checkpoint()),{leads,storage})
    assert.equal(store.commitWorld(id,2,saved.personal,saved.shared),3)
    assert.equal(store.readHousehold(id,3),null)
    access=true
    const recovered=store.readHousehold(id,3)
    assert.equal(recovered.arc.history.length,2)
    assert.deepEqual(recovered.arcFrame.result.events,[])
  }finally{
    writer?.close()
    store?.close()
    rmSync(path,{recursive:true,force:true})
  }
}

test('A-ARC.B02 publishes the room and selected chapter together and requires a fresh host read after restart',async()=>{
  for(const row of worlds)await storedCampaign(row)
})
for(const row of worlds){
  const [seed,,slot]=row
  test('A-ARC.A02 through A-ARC.A04 a generated home, two journals and one handover survive a cold return on '+JSON.stringify(seed),()=>{
    const other=worlds.find(([key])=>key!==seed)
    const neighbour=exchange(other[0],doorway(other),other[2]).route.binding
    return campaign(seed,doorway(row),slot,neighbour)
  })
}
// Exercise the actual room and both live maps, then reconnect in reverse order.
import {once} from 'node:events'
import {setTimeout as pause} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {createGameServer} from '../tools/serve.mjs'
import {CoopSession} from '../src/coop-session.js'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'

const roomSettings=seed=>({seed,mode:'explore',nonce:42})
const homePins=g=>mapPlaces(g,g.p,{},[],null,'camp').filter(p=>p.name==='Household home').map(p=>p.p)

function campaignParty(seed){
  const site=neighbourhood(seed,seed==='0'?0:1)
  const env=exchange(seed,site,seed==='0'?0:65535)
  const {leads,storage}=possessions(players(seed,481).checkpoint())
  const initial=opening(env,leads,storage)
  // The room can autosave before a slow second player arrives. The
  // household makes its offer only when the players begin the handover.
  let offered=false,switched=false,leader
  function supply({operation,game,arc}){
    assert.equal(game.seed,seed)
    let packet
    if(operation==='resume'){
      leader=arc.lead
      packet=request(arc,env,'read')
    }else if(!arc){
      if(!offered)return
      arc=initial
      packet=request(arc,env,'handover','handover')
    }else if(switched&&arc.lead==='host')packet=request(arc,env,'switch','switch','guest')
    else return
    return wire({household:'shared',arc,arcFrame:{...packet,result:act(arc,packet)}})
  }
  return {supply,offer(){offered=true},change(){switched=true},get lead(){return leader},
    expected:[[site.at[0],site.at[2]]]}
}

async function waitForGame(s,condition){
  const limit=performance.now()+30000
  while(!condition()){
    if(s.state==='closed'||performance.now()>limit)throw Error(s.problem||'Household map was not ready')
    await pause(25)
  }
}

async function playHousehold(path,fx,seed,visit){
  const build=createHash('sha256').update(readFileSync(new URL('../tools/simulation.mjs',import.meta.url))).digest('hex')
  const service=createGameServer({worldDir:path,dedicated:true,serverBuild:build,
    maxRooms:1,maxWorlds:1,maxPlayers:2,hz:20,snapHz:5,heapMb:768,householdProvider:fx.supply})
  const sessions=[]
  service.server.listen(0,'127.0.0.1')
  await once(service.server,'listening')
  const origin='http://127.0.0.1:'+service.server.address().port
  async function play(role,room){
    const hello={build,type:role==='host'?'host':'join',name:role,outfit:'hiker',
      ...(room?{room}:roomSettings(seed))}
    const s=new CoopSession({hello,origin,change(){},socket:url=>new WebSocket(url,{origin})})
    sessions.push(s)
    s.connect()
    await waitForGame(s,()=>s.state==='online')
    assert(s.dedicated)
    const world=new World(seed,{cacheScale:.05})
    const saved=s.restore()
    const start={seed,...chooseSpawn(world,s.settings.nonce,saved?.p)}
    const g=new Game(start,{...s.settings,saved})
    s.prepare(g)
    g.integrate(new Land(world).generate(...start.p.map(tile),0,'explore','full',s.settings.nonce))
    g.readyAtSpawn(!!saved)
    s.load()
    await s.waitReady()
    s.attach(g)
    await waitForGame(s,()=>s.replica?.last>0)
    assert(g.serverReplica)
    return {s,g}
  }
  try{await visit(play)}
  finally{
    for(const s of sessions)s.finish()
    const stop=once(service.server,'close')
    await service.stop()
    await stop
  }
}

for(const seed of ['0','00'])test('both players recover only the committed household map on '+seed,async t=>{
  const path=mkdtempSync(join(tmpdir(),'elsewhere-house-'))
  t.after(()=>rmSync(path,{recursive:true,force:true,maxRetries:3}))
  const fx=campaignParty(seed)
  let room
  async function check({s,g},visible=true){
    const start=s.replica.last
    await waitForGame(s,()=>s.replica.last>=start+2&&(!visible||homePins(g).length>0))
    assert.deepEqual(homePins(g),visible?fx.expected:[])
    assert.equal(g.householdResume,undefined)
    assert.equal(g.arc,undefined)
  }
  await playHousehold(path,fx,seed,async play=>{
    const host=await play('host')
    room=host.s.room
    const guest=await play('guest',room)
    async function publish(writer,peer){
      const before=writer.s.revision
      assert(await writer.s.save())
      const saved=writer.s.revision
      assert.ok(saved>before)
      await waitForGame(peer.s,()=>peer.s.revision>=saved)
    }
    // Exercise a real checkpoint before the offer even on fast machines.
    await publish(host,guest)
    assert.equal(fx.lead,undefined)
    await Promise.all([check(host,false),check(guest,false)])
    fx.offer()
    await publish(host,guest)
    assert.equal(fx.lead,'host')
    fx.change()
    await publish(guest,host)
    assert.equal(fx.lead,'guest')
    await Promise.all([check(host),check(guest)])
  })
  await playHousehold(path,fx,seed,async play=>{
    const guest=await play('guest',room)
    const host=await play('host',room)
    await Promise.all([check(guest),check(host)])
    assert(await guest.s.save())
    host.s.suspend()
    assert.deepEqual(homePins(host.g),[])
    guest.s.detach()
    assert.deepEqual(homePins(guest.g),[])
  })
})

// A missing door must preserve the original return and both player saves. The
// provider can answer a fresh read without approving the paused action.
async function pausedCampaign(row){
  const [seed,,slot]=row,site=doorway(row),env=exchange(seed,site,slot)
  const settings={seed,mode:'explore',nonce:42},id='paused-campaign'
  const party=players(seed,481)
  party.host.cache['crew/pet/host']={wood:2}
  party.guest.cache['crew/pet/guest']={water:1}
  const group=party.checkpoint(),{leads,storage}=possessions(group)
  assert.deepEqual(group.personal.host.cache,{'crew/pet/host':{wood:2}})
  assert.deepEqual(group.personal.guest.cache,{'crew/pet/guest':{water:1}})
  assert.deepEqual(leads.map(p=>p.journal),[['New house'],['Meet at the ferry']])
  const initial=opening(env,leads,storage)
  const profile=role=>({name:role,outfit:group.personal[role].outfit})
  const path=mkdtempSync(join(tmpdir(),'elsewhere-paused-'))
  const effects=[],attempts=[],refusedReplacements=[]
  let store,writer,access=true,missing=true,revision=0
  let command=request(initial,env,'move-home','handover')
  function provider({room,operation,arc,refusal}){
    if(room!==id||!access)return
    const prior=arc??initial
    const packet=operation==='resume'?request(prior,env,'read-home'):wire(command)
    if(operation==='checkpoint'&&missing)packet.context.route.binding=null
    const result=act(prior,packet)
    if(operation==='checkpoint'){
      attempts.push(wire({arc,refusal,reason:result.reason,proposal:result.events,
        commandId:packet.context.command.id}))
    }
    return wire({household:initial.household,...(!arc?{arc:initial}:{}),arcFrame:{...packet,result}})
  }
  function reopen(){
    store?.close()
    store=openWorldStore(path,1,true,provider)
  }
  function check(expected,blocked){
    const selected=store.readHousehold(id,revision)
    assert(selected,'the saved household and refusal must survive a fresh read')
    assert.deepEqual(selected.arc,expected)
    assert.deepEqual(selected.refusal??null,blocked??null)
    assert.deepEqual(selected.arcFrame.result.events,[])
    const host=store.load(id,'host'),guest=store.load(id,'guest')
    const saved={personal:{host:host.personal,guest:guest.personal},shared:host.shared}
    assert.deepEqual(saved,group)
    const room=new SharedState(settings,saved.shared)
    const restored=players(seed,481,saved,room)
    room.restoreHousehold(selected)
    const {chapter}=room
    assert.equal(chapter.ok,!blocked)
    assert.equal(chapter.publicReturn,expected.publicReturn)
    assert.deepEqual(chapter.next,expected)
    assert.deepEqual(chapter.events,[])
    if(blocked){
      assert.equal(chapter.reason,'missing_destination')
      assert.equal(chapter.resume,null)
    }
    const pins=blocked?[]:[[site.at[0],site.at[2]]]
    assert.deepEqual(homePins(restored.host),pins)
    assert.deepEqual(homePins(restored.guest),pins)
    assert.deepEqual(restored.checkpoint(),group)
  }
  function save(){
    const next=store.commitWorld(id,revision,wire(group.personal),wire(group.shared))
    assert.equal(next,revision+1)
    revision=next
    if(access){
      // Providers calculate a proposal even for a substituted request.
      // Count it only when its receipt appears in the saved history.
      const selected=store.readHousehold(id,revision),last=attempts.at(-1)
      if(selected&&!selected.refusal&&selected.arc.revision===(last.arc?.revision??0)+1&&
        selected.arc.history.at(-1).id===last.commandId)effects.push(...last.proposal)
    }
  }
  function retry(prior,kinds){
    const blocked={commandId:command.context.command.id,reason:'missing_destination',
      field:'context.route.binding',publicReturn:prior.publicReturn}
    assert.equal(attempts.at(-1).reason,blocked.reason)
    check(prior,blocked)
    reopen()
    access=false
    assert.equal(store.readHousehold(id,revision),null)
    save()
    assert.equal(store.readHousehold(id,revision),null)
    reopen()
    access=true
    const older=players(seed,481,wire(group))
    assert(writeNote(older.guest,'Trail','An earlier visit'))
    const stale=older.checkpoint()
    validateGroup(settings,stale.personal,stale.shared)
    assert.throws(()=>store.commitWorld(id,revision-1,stale.personal,stale.shared))
    check(prior,blocked)
    missing=false
    const original=command
    const substitute=wire(command)
    substitute.context.command.id+='-other'
    const alternatives=[substitute]
    if(prior.revision===0){
      // Same ID but a different, independently valid, non-moving action.
      alternatives.push(request(prior,env,command.context.command.id,'visit'))
    }
    for(const alternative of alternatives){
      reopen()
      command=alternative
      const valid=act(prior,command)
      assert.equal(valid.ok,true,valid.reason)
      assert.equal(valid.next.history.length,prior.history.length+1)
      const count=effects.length
      save()
      reopen()
      check(prior,blocked)
      assert.deepEqual(store.readHousehold(id,revision).arcFrame.context.command,original.context.command)
      assert.equal(effects.length,count)
      refusedReplacements.push([command.context.command.id,command.input.next])
    }
    command=original
    command.context.command.tick++
    const expected=act(prior,command)
    assert(expected.ok,expected.reason)
    assert.equal(expected.next.history.length,prior.history.length+1)
    save()
    const retry=attempts.at(-1)
    assert.deepEqual(retry.arc,prior)
    assert.deepEqual(retry.refusal,blocked)
    check(expected.next)
    // Resend the same command id and original revision after a cold reopen.
    reopen()
    save()
    assert.deepEqual(attempts.at(-1).arc,expected.next)
    assert.equal(attempts.at(-1).refusal??null,null)
    assert.equal(attempts.at(-1).reason,null)
    assert.equal(store.readHousehold(id,revision-1),null)
    check(expected.next)
    assert.deepEqual(effects.map(e=>e.kind),kinds)
    assert.equal(new Set(effects.map(e=>e.id)).size,effects.length)
    return expected.next
  }
  try{
    reopen()
    assert(store.create(id,settings,profile('host')))
    store.load(id,'guest',profile('guest'))
    const first=await new Promise((resolve,reject)=>{
      writer=store.openCheckpoints(id,0,resolve,reject)
      writer.port.postMessage({token:1,requests:[],...group})
    })
    writer.close()
    writer=null
    assert.equal(first.ok,true)
    assert.equal(first.revision,1)
    revision=first.revision
    const moved=retry(initial,['handover','reward','scene'])
    assert.deepEqual(moved.changes,['home-transferred'])
    assert.equal(moved.publicReturn,site.terminal)
    missing=true
    command=request(moved,env,'switch-home','switch','guest')
    save()
    const final=retry(moved,['handover','reward','scene','switch'])
    assert.equal(final.lead,'guest')
    assert.deepEqual(final.history.map(row=>row.id),['move-home','switch-home'])
    assert.equal(refusedReplacements.length,3)
    return {seed,revision,home:site.id,refusedReplacements,events:effects.map(e=>e.kind),
      returns:attempts.filter(a=>a.refusal).map(a=>a.refusal.publicReturn)}
  }finally{
    writer?.close()
    store?.close()
    rmSync(path,{recursive:true,force:true,maxRetries:3})
  }
}

test('a missing household door keeps the old return through save, reopen and one retry',async t=>{
  for(const row of worlds)t.diagnostic(JSON.stringify(await pausedCampaign(row)))
})

import {syncMoveChapter} from '../src/world-depth/arc/client/sync.js'

function syncHousehold(row){
  const [seed,index,slot]=row,site=doorway(row)
  const world=new World(seed,{cacheScale:.08}),land=new Land(world)
  const station=world.cityLevels().filter(f=>f.transit?.kind==='station')[index]
  const start={...chooseSpawn(world,4,station.transit.entry),seed}
  const settings={seed,mode:'explore',nonce:4}
  const enter=(room,id,group)=>{
    const saved=group&&restoreState(settings,group.personal[id],group.shared)
    const g=new Game(start,{...settings,saved,testKit:false})
    room.bind(id,g)
    g.integrate(land.generate(...start.p.map(tile),0))
    g.readyAtSpawn(!!saved,!saved)
    return g
  }
  const live=new SharedState(settings),env=exchange(seed,site,slot)
  const host=enter(live,'host'),guest=enter(live,'guest')
  const stop=host.prompt.item
  assert.equal(stop.id,site.terminal)
  assert.equal(stop.level,0)
  for(const g of [host,guest]){
    g.clock=env.clock.gameMs/60000
    assert(g.bag.compass||g.give('compass'))
    assert(setHome(g))
    assert(writeNote(g,'Camp',g===host?'My platform':'My front door'))
  }
  const group=wire(live.checkpointGroup(seats))
  const leads=seats.map(id=>{
    const p=group.personal[id]
    return {id,money:p.bag.coins??0,perceptions:p.fieldNotes.map(n=>n.kind),journal:p.fieldNotes.map(n=>n.text)}
  })
  assert.deepEqual(leads.map(lead=>lead.journal.at(-1)),['My platform','My front door'])
  const initial=opening(env,leads,[]),offer=request(initial,env,'move-home','handover')
  const sync=(state,packet,mode)=>syncMoveChapter(state,packet.input,packet.context,mode)
  const inspect=wire(offer)
  inspect.context.phase='inspect'
  const preview=sync(initial,inspect)
  assert.equal(preview.status,'inspect')
  assert.equal(preview.next,initial)
  assert.deepEqual(preview.events,[])
  assert.equal(preview.view.destination,null)
  assert.equal(preview.receipt.destination.siteId,site.id)
  const lost=sync(initial,offer)
  assert.equal(lost.status,'committed')
  const exit=sync(initial,offer,'unload')
  assert.equal(exit.status,'unloaded')
  assert.equal(exit.next,initial)
  assert.equal(exit.view,null)
  assert.equal(exit.receipt,null)
  assert.deepEqual(exit.events,[])
  // Closing the game before publication leaves only the original command.
  // Rebuild its proposed effects once, with the same identities.
  const first=sync(wire(initial),wire(offer),'reconnect')
  assert.deepEqual(first,lost)
  assert.deepEqual(first.events.map(e=>e.kind),['handover','reward','scene'])
  assert.deepEqual(first.view.destination.at,site.at)
  assert.equal(first.view.resume.freeRoam,stop.id)
  const durable=wire(first.next)
  const earlier=request(durable,env,'old-refresh')
  assert.equal(sync(durable,earlier).view.lead,'host')
  const switchLead=request(durable,env,'move-lead','switch','guest')
  const changed=sync(durable,switchLead)
  assert.equal(changed.status,'committed')
  assert.deepEqual(changed.events.map(e=>e.kind),['switch'])
  const final=wire(changed.next),before=wire(final)
  const stale=sync(final,earlier,'reconnect')
  assert.equal(stale.reason,'stale_revision')
  assert.equal(stale.next,final)
  assert.equal(stale.view,null)
  assert.deepEqual(stale.events,[])
  assert.deepEqual(stale.receipt.previous,changed.receipt)
  const older=wire(offer)
  older.context.command.tick++
  const replay=sync(final,older,'reconnect')
  assert.equal(replay.status,'replay')
  assert.equal(replay.receipt.lead,'host')
  assert.equal(replay.view.lead,'guest')
  assert.equal(replay.view.revision,2)
  assert.deepEqual(replay.view.home.rights,seats)
  assert.deepEqual(replay.view.leads,leads)
  assert.notEqual(replay.view.leads[0].journal,final.leads[0].journal)
  assert(Object.isFrozen(replay.view.leads[0].journal))
  assert.equal(replay.next,final)
  assert.deepEqual(replay.events,[])
  const pending=sync(final,older,'unload')
  assert.deepEqual(pending.receipt,changed.receipt)
  assert.notEqual(pending.receipt,final.history.at(-1).receipt)
  assert.equal(pending.view,null)
  assert.deepEqual(pending.events,[])

  // Rejoin in reverse order. Only the verified owner fields can enter the
  // room. Historical acknowledgements and display data grant no map links.
  const room=new SharedState(settings,group.shared)
  const party={guest:enter(room,'guest',group),host:enter(room,'host',group)}
  const pins=(g,label)=>mapPlaces(g,g.p,{},[],null,'camp')
    .filter(p=>p.name.startsWith(label)).map(p=>p.p)
  function install(packet,{ok,next,events,reason,receipt}){
    room.restoreHousehold(wire({nonce:settings.nonce,household:final.household,savedGenerator:GENERATOR_ID,
      arc:final,arcFrame:{...packet,result:{ok,next,events,reason,receipt}}}))
    assert.equal(room.chapter.ok,true,room.chapter.reason)
    assert.deepEqual(room.chapter.events,[])
  }
  install(older,replay)
  assert.equal(room.chapter.resume,null)
  assert.deepEqual(pins(party.host,'Household home'),[])
  const read=request(final,env,'refresh')
  const refreshes=['reconnect','reload','reconnect']
  for(const mode of refreshes){
    const refresh=sync(final,wire(read),mode)
    assert.equal(refresh.status,'resume')
    assert.equal(refresh.next,final)
    assert.equal(refresh.view.lead,'guest')
    assert.deepEqual(refresh.events,[])
    install(read,refresh)
    for(const id of seats){
      const g=party[id],saved=group.personal[id]
      assert.deepEqual(pins(g,'Household home'),[[site.at[0],site.at[2]]])
      assert.deepEqual(pins(g,'Free-roam return'),[stop.p])
      assert.deepEqual(g.p,saved.p)
      assert.deepEqual(g.homePin,saved.homePin)
      assert.deepEqual(g.fieldNotes,saved.fieldNotes)
    }
  }
  const missing=wire(read)
  missing.context.route.binding=null
  const refusal=sync(final,missing,'reconnect')
  assert.equal(refusal.status,'refused')
  assert.equal(refusal.reason,'missing_destination')
  assert.equal(refusal.next,final)
  assert.equal(refusal.view,null)
  assert.deepEqual(refusal.events,[])
  assert.deepEqual(refusal.receipt.previous,changed.receipt)
  assert.equal(refusal.receipt.publicReturn,stop.id)
  assert.deepEqual(pins(party.guest,'Free-roam return'),[stop.p])
  const corrupt=wire(final)
  corrupt.history[0].receipt.resume.freeRoam='edited-return'
  const blocked=sync(corrupt,read,'unload')
  assert.equal(blocked.reason,'invalid_history')
  assert.equal(blocked.receipt.previous,null)
  assert.equal(blocked.view,null)
  assert.deepEqual(blocked.events,[])
  assert.deepEqual(final,before)
  assert.equal(final.history.length,2)
  return {seed,door:site.id,stop:stop.id,lead:final.lead,revision:final.revision,history:final.history.length,
    receipt:replay.receipt.lead,stale:stale.reason,refreshes:refreshes.length,refusal:refusal.reason,corrupt:blocked.reason}
}

test('A-ARC.B06 keeps both private journals and the current map through reload and delayed handover',t=>{
  for(const row of worlds)t.diagnostic(JSON.stringify(syncHousehold(row)))
})
