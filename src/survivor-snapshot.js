import {gameFormat} from './saves.js'
import {infectedSnapshot} from './horde.js'
import {aircraftSnapshot} from './aircraft.js'
import {boatSnapshot} from './boats/records.js'
import {currentJourney,routeIntent} from './itinerary.js'

// The simulation and the checkpoint reader share the same scalar and collection fields.
export const fields=('seed nonce mode slot postcard nightfall testKit loan loanCount lastGun issuedCamp town centre street p yaw camYaw pitch skyYaw climateControl weatherFlow weatherMotion shoulder walkView crouch clock time health stamina food water energy warmth mood bleed pain infection illness charge torch wet rain snow packSnow equip skills wellbeing shelter garments fabrics storedFabrics exchangePapers parcelOrders tradeskills trailPack finishedShelves prepared finds keepsakes shopping prints sightings livestock harvest fieldNotes shopVisits homePin trades alarm lastPlayed deck perishable storedExpiry fridges taps hearths unlit floorSupply order bag stats records notes cache killed structures drops serial crashed mission partner flight wave marker vehicles caravans wreckage garages driving cockpit salvaged telemetryKnown telemetry bikeTelemetry doorDamage route lineMode round').split(' ')

export function survivorSnapshot(g,encodeInfected=infectedSnapshot){
  if(g.trainTrip)return g.trainTrip.checkpoint
  const state={format:gameFormat,open:[...g.space.open],enemies:g.enemies.map(encodeInfected),outfit:g.outfit}
  if(Object.keys(g.injuredInfected).length)state.injuredInfected={...g.injuredInfected}
  if(g.metroClears.length)state.metroClears=g.metroClears.slice()
  if(g.dna)state.dna=g.dna
  if(g.wardrobe)state.wardrobe=g.wardrobe
  for(const k of fields)if(g[k]!==undefined)state[k]=g[k]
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
  if(intent)state.navigation=intent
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
  const home=g.space.room(g.p)
  if(!g.flight&&!g.pilot&&!g.helm&&home?.stairs)state.floor={id:home.id,above:g.y-home.y}
  if(!g.flight&&!g.pilot&&!g.helm){
    const floor=g.space.publicFloor(g.p,g.y)
    if(floor)state.floor={id:floor.id,y:floor.y}
  }
  // Mid-animation saves resume on solid ground, clear of the obstacle.
  if(g.vault)state.p=(g.vault.progress>.56?g.vault.land:g.vault.start).slice()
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
  state.vehicles=Object.fromEntries(Object.entries(g.vehicles).filter(([id,v])=>v.modified||!v.generated||id===g.driving))
  // A lift is transient. Resume a paused pickup on foot, at a spot
  // clear of the bike, with the machine resting on its original side.
  const b=g.board
  if(b?.pickup&&state.vehicles[b.id]){
    const v=state.vehicles[b.id]={...state.vehicles[b.id],tip:b.pickup.tip}
    delete v.ride;delete v.bank
    state.p=b.p.slice()
  }
  return state
}
