import {gameFormat} from './saves.js'
import {saveCounterJournal} from './stock/counter-binding.js'
import {infectedSnapshot} from './horde.js'
import {aircraftSnapshot} from './aircraft.js'
import {boatSnapshot} from './boats/records.js'
import {parkPickup} from './cycles/mount.js'
import {currentJourney,routeIntent} from './itinerary.js'
import {parkCar,releasePosition} from './vehicle-release.js'

// A dedicated observer receives nearby cars and trailers on independent
// budgets. Keep a confirmed pair together. If one end went out of view or
// changed hitches, release only the unmatched pointer on the solo copy.
function replicaVehicles(g,state){
  for(const t of Object.values(state.caravans))if(t.puller){
    const v=g.vehicles[t.puller]
    if(v?.tow===t.id)state.vehicles[v.id]??={...v,modified:true}
    else{
      const parked=state.caravans[t.id]={...t,modified:true}
      delete parked.puller
    }
  }
  for(let v of Object.values(state.vehicles)){
    // The passenger has no driver in a solo file. Preserve the local
    // driver's journey, but settle other occupied cars on a deep copy
    // since stopping a rollover also updates its nested body state.
    if(v.id!==g.driving&&(v.id===g.passenger||g.driverOf?.(v.id))){
      v=state.vehicles[v.id]=structuredClone(v)
      parkCar(v)
    }
    if(!v.tow)continue
    const t=g.caravans[v.tow]
    if(t?.puller===v.id)state.caravans[t.id]??={...t,modified:true}
    else{
      const car=state.vehicles[v.id]={...v}
      delete car.tow
    }
  }
}

// The simulation and the checkpoint reader share the same scalar and collection fields.
export const fields=('seed nonce mode slot runStart postcard nightfall militaryStart testKit loan loanCount lastGun heldItem issuedCamp campCommand town centre street p yaw camYaw pitch skyYaw climateControl weatherFlow weatherMotion shoulder walkView crouch clock time health stamina food water energy warmth mood bleed pain infection illness charge torch wet rain snow packSnow equip skills wellbeing shelter garments fabrics storedFabrics exchangePapers parcelOrders tradeskills trailPack finishedShelves prepared finds keepsakes localStories trailBoxes postRun shopping prints sightings livestock harvest fieldNotes districtStops gathering motelJob depositAccount shopVisits homePin trades alarm lastPlayed deck perishable storedExpiry fridges taps hearths unlit floorSupply order bag stats records notes cache killed structures drops serial crashed mission partner flight wave marker roadReturn tickets vehicles caravans wreckage garages driving cockpit salvaged telemetryKnown telemetry bikeTelemetry doorDamage route lineMode round').split(' ')

export function survivorSnapshot(g,encodeInfected=infectedSnapshot){
  if(g.trainTrip)return g.trainTrip.checkpoint
  const state={format:gameFormat,open:[...g.space.open],enemies:g.enemies.map(encodeInfected),outfit:g.outfit}
  const counter=saveCounterJournal(g,state)
  if(Object.keys(g.injuredInfected).length)state.injuredInfected={...g.injuredInfected}
  if(g.metroClears.length)state.metroClears=g.metroClears.slice()
  if(g.dna)state.dna=g.dna
  if(g.human){
    state.human=g.human
    if(g.humanState)state.humanState={...g.humanState}
  }
  if(g.wardrobe)state.wardrobe=g.wardrobe
  if(g.occupationBook)state.occupationBook=g.occupationBook
  if(g.occupationRewards)state.occupationRewards=g.occupationRewards
  for(const k of fields)if(g[k]!==undefined)state[k]=g[k]
  // A retained appointment must not inherit the coins from a later payout.
  if(g.motelJob?.paid===null)state.bag={...g.bag}
  // The generic fields above are live references. Keep the transaction at
  // the same instant as its journal without cloning the surrounding world.
  if(counter)Object.assign(state,counter)
  if(g.serverReplica){
    // A distant stash, or a drop outside the sender's stock budget,
    // can have a visible shell without known contents. Never generate
    // fresh loot for that shell or change the online cache on export.
    state.cache={...g.cache}
    for(const d of g.drops)if(d.outfit||d.kind==='raider'||d.id.startsWith('drop/'))state.cache[d.id]??={}
    for(const s of g.structures)if(s.type==='stash')state.cache[s.id]??={}
    state.enemies=state.enemies.filter(z=>z.hp<=0||!Object.hasOwn(g.killed,z.id))
  }
  // A legacy route is a single walk or drive. Keep the destination but
  // never restore a platform approach as directions for the whole trip.
  const trip=currentJourney(g)
  if(trip&&(trip.mode==='indoor'||trip.cursor<trip.legs.length-1))delete state.route
  const intent=routeIntent(g)
  // Keep an ordinary waypoint for a gathering or local district walk.
  // Recheck the chosen approach against the current terrain after loading.
  if(intent?.ground||intent?.meeting||['gather','district'].includes(g.routePlan?.ground)&&g.routePlan.p===g.route)delete state.route
  // An older reader can still load the survivor and pin. Do not give it
  // a flat trace or a street request for a different level of the road.
  if(intent?.upperRoads){
    delete state.route
    state.upperDrive=intent
  }else if(intent)state.navigation=intent
  if(g.rules)state.rules={...g.rules}
  if(state.round?.travellers)state.round={...state.round,travellers:state.round.travellers.map(infectedSnapshot)}
  state.loaded={...g.loaded}
  if(Object.keys(g.gunOptics).length)state.gunOptics={...g.gunOptics}
  state.actionBar=g.actionBar.slice()
  aircraftSnapshot(g,state)
  boatSnapshot(g,state)
  if(g.kitRevision)state.kitRevision=g.kitRevision
  if(g.glassVersion)state.brokenPanes={...g.brokenPanes}
  if(g.breaks.size)state.breaks=Object.fromEntries(g.breaks)
  if(g.effects.flying.length)state.flying=g.effects.snapshot()
  const confirmed=g.horde.confirmedLures
  for(const e of confirmed??g.horde.sounds.events)if((confirmed||e.lure)&&e.until>g.time){
    // A frame can move the replica clock back after a predicted throw.
    // Bound the exported remaining time without changing live effects.
    (state.lures??=[]).push({p:e.p.slice(),y:e.y,until:Math.min(e.until,g.time+8)})
  }
  if(g.serverReplica)state.lures?.sort((a,b)=>a.until-b.until)
  const passenger=g.serverReplica&&g.passenger&&g.vehicles[g.passenger]
  if(passenger)state.p=releasePosition(g,passenger,true)
  const home=g.space.room(state.p)
  if(!g.flight&&!g.pilot&&!g.helm&&home?.stairs)state.floor={id:home.id,above:g.y-home.y}
  if(!g.flight&&!g.pilot&&!g.helm){
    const floor=g.space.publicFloor(state.p,g.y)
    if(floor)state.floor={id:floor.id,y:floor.y}
  }
  // Mid-animation saves resume on solid ground, clear of the obstacle.
  if(g.vault?.kind==='ladder'){
    // Until both feet have cleared the lip, restoration uses the checked
    // wet approach. Never restore inside a wall or a deck above the canal.
    const dry=g.vault.progress>=.84&&!g.vault.returning
    state.p=(dry?g.vault.land:g.vault.start).slice()
    delete state.floor
    if(!dry)state.swimming=true
  }else if(g.vault)state.p=(g.vault.progress>.56?g.vault.land:g.vault.start).slice()
  // A swimmer can have a street address under a bridge. A future map copy
  // must not mistake that address for a missing road beneath their feet.
  if(g.swimming&&!g.driving&&!g.pilot&&!g.helm&&!g.flight&&!g.support)state.swimming=true
  if(g.support)state.support=g.support
  if(g.vault?.support&&g.vault.progress>.56)state.support=g.vault.support
  if(g.descent){
    state.p=g.descent.land.slice()
    if(!g.descent.retain)delete state.support
  }
  // Untouched vehicles have stable IDs and regenerate with the same fuel.
  state.caravans=Object.fromEntries(Object.entries(g.caravans).filter(([,t])=>t.modified||!t.generated||g.vehicles[t.puller]?.modified))
  const raids=g.raids.snapshot()
  if(raids)state.raids=raids
  if(g.traffic.active&&(g.traffic.net.patches.size||g.traffic.sim.serial))state.roadLife=g.traffic.snapshot()
  state.vehicles=Object.fromEntries(Object.entries(g.vehicles).filter(([id,v])=>v.modified||!v.generated||id===g.driving||v===passenger))
  if(g.serverReplica)replicaVehicles(g,state)
  // An out-of-range car may be absent from a dedicated replica's export.
  // Never invent the remote vehicle to keep a personal waypoint alive.
  if(state.roadReturn&&!Object.hasOwn(state.vehicles,state.roadReturn.id))delete state.roadReturn
  // The snapshot owns the released machine. Keep the live grip intact.
  const b=g.board
  if(b?.pickup&&state.vehicles[b.id]){
    const v=state.vehicles[b.id]={...state.vehicles[b.id]}
    if(parkPickup(b,v))state.p=b.p.slice()
  }
  return state
}
