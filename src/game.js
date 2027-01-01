import {attachGathering,detachGathering,leaveGathering,updateGathering,gatheringSeat,gatheringChoices,answerGathering} from './courtyard-meeting.js'
import {attachMotel,releaseMotel,parkMotel,motelChoices,answerMotel} from './motel-guest.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {checkDistrictGround} from './world-depth/id/client/district-walk.js'
import {depositChoice} from './deposit-control.js'
import {leaveMount} from './mount-aim.js'
import {mountedStep,resupplyMount} from './mounted-weapons.js'
import {restoreMount} from './mount-core.js'
import {looseId,groundName} from './stock/loose.js'
import {stockName} from './stock/specialties.js'
import {equipHuman,advanceAppearance} from './human/persistence.js'
import {privateParcel} from './stock/parcels.js'
import {relayDefence,relayStages} from './mission-rules.js'
import {keyName} from './key-bindings.js'
import {choiceKey,choiceIntent,offeredChoice,resolveChoices,sideTarget,repeatSearch} from './interaction-choice.js'
import {wrenchGain} from './skills.js'
import {footSurface,footImpact,walkingNoise,splash} from './action-noise.js'
import {impactNoise} from './impact-noise.js'
import {connectRelay} from './arrival.js'
import {campContact,campHint,triggerSnare} from './camp-contact.js'
import {campOffer,salvagePart,riveted} from './camp/state.js'
import {visibleCamp,isLamp,lamps} from './camp-light.js'
import {gameFormat} from './saves.js'
import {atDestination,boardingGuide,currentJourney,walkFromStand,upperRoadAt} from './itinerary.js'
import {restoreCounterJournal,writableStock} from './stock/counter-binding.js'
import {openCounterOwner,acceptCounterSites} from './stock/counter-owner.js'
import {stairCue} from './crew/meet-guide.js'
import {fallingBikes,letGo} from './cycles/parking.js'
import {mountBike,quickMount,saddleRoute,cancelLift} from './cycles/mount.js'
import {handPlan,holdBike} from './cycles/hand.js'
import {isBike,isPedal} from './cycles/catalogue.js'
import {bicycleParking,bikePrompt,dismountParty,integrateCycles,luggageName} from './cycles/access.js'
import {isLooseRoad,roadWidth} from './road-profile.js'
import {dampPrint} from './weather-cover.js'
import {printHeight} from './weather-walks.js'
import {biteOutfit} from './wardrobe/gameplay.js'
import {protection,separateLayers,torsoGuard} from './wardrobe/loadout.js'
import {restoreRuns,trackDrive} from './road-tests.js'
import {standardRules,legacyRules} from './world-rules.js'
import {injury,staminaRecovery} from './wellbeing.js'
import {sewingTable} from './wardrobe/pattern-book.js'
import {homeJob} from './unfinished.js'
import {offerPicture,readPicture} from './neighbourhood/stories.js'
import {offerBox,readBox} from './letterbox/play.js'
import {offerPost,postGoal} from './relief/posts.js'
import {validSetup} from './tuning.js'
import {careHistory,farmPrompt,offer} from './livestock.js'
import {restoreSightings} from './observations.js'
import {validOccupationBook,validRecoveries} from './infected-notes.js'
import {Wildlife} from './wildlife.js'
import {fruiting,hasRegrown,plotPrompt} from './fieldwork.js'
import {restoreRoll,recoverVehicle} from './rollover.js'
import {cars} from './car-models.js'
import {coachPlan,footprint,reachPoint} from './coach/plan.js'
import {carSpec} from './range.js'
import {garageOccupied} from './garage-parking.js'
import {inGarage} from './garage-space.js'
import {restoreModel,visiblePaint,paintName} from './paint-range.js'
import {charms} from './motor-goods.js'
import {installPart} from './motor-service.js'
import {claimRoadCar,clearRoadWork,pourReserve,roadAlert,stepRoadWork} from './road-recovery.js'
import {worstTyre,restoreTyre} from './tyre-condition.js'
import {logDrive,carName} from './motor-record.js'
import {fuelPercent} from './petrol.js'
import {campSource,integrateCaravans,linked,settleCaravan,trailerShape} from './caravan.js'
import {restoreDeck,noteTapes} from './recordings.js'
import {manifest,loadCargo,shipment} from './delivery.js'
import {stampShop} from './shopbook.js'
import {atPump,luggageLimit} from './garage.js'
import {checkSupplies,holdingSignal,installRelay,relayGoal,relayPrompt,relayReward,siteRelay} from './relay.js'
import {withinReach} from './vicinity.js'
import {defaultCombatKit,grantKit,hordeAmmo,upgradeKit} from './field-kit.js'
import {cleanOptics} from './weapon-design.js'
import {cancelField,restoreLoads,updateField} from './field-state.js'
import {resetBreath} from './field-motion.js'
import {fly,eye,flightObjective} from './flight.js'
import {Melee} from './combat.js'
import {Effects} from './effects.js'
import {arriveTogether,canTalk,companionGoal,findCompany,together} from './company.js'
import {updatePartner} from './partner.js'
import {RUN_SPEED,WALK_SPEED,CREEP_SPEED,CROUCH_SPEED,CROUCH_RUN_SPEED,swimSpeed,mobility,exert,pursuitSpeed,MIN_PURSUIT_SPEED,PURSUIT_SPEED,stride} from './pace.js'
import {inWell} from './stairs.js'
import {boarding,departingCar,reenter,tickBoard,tickPassengerBoard,turnBack} from './boarding.js'
import {vehicleContact} from './vehicle-noise.js'
import {entryRoute,exitRoute,hasRider} from './vehicle-access.js'
import {leavePartnerSeat} from './passenger.js'
import {interactionStep,startInteraction,cancelInteraction,doorPhase,guardPassages} from './interaction.js'
import {nearbyDoors,canReachPanel} from './pocket-doors.js'
import {windowTarget,patchWindow} from './window-repair.js'
import {tapLabel} from './household.js'
import {showerLabel,useShower} from './garment-care.js'
import {showerReach,showerRunning} from './shower.js'
import {cookInside,stoveLabel,switchLabel,flipSwitch,unitAt,unitName} from './room-power.js'
import {airframes} from './airframes.js'
import {boardBoat,exitBoat,helmStep,driftBoats,resumeHelm,secureBoat} from './boats/gameplay.js'
import {integrateBoats,parkedBoats,boatOffer,unloadBoats,releaseHelm} from './boats/berths.js'
import {restoreBoats} from './boats/records.js'
import {dockChoice} from './boats/dock-prompt.js'
import {restoreAircraft,integrateAircraft,unloadAircraft,parkedPlanes,parkBeforeTravel,boardAircraft,exitAircraft,aircraftStep,recoverAircraft} from './aircraft.js'
import {aircraftTarget,doorScan,doorTarget,interactionView,objectTarget} from './targeting.js'
import {carrySwimmer,immersion} from './swim.js'
import {planLadder} from './shore/ladders.js'
import {liftOffer,useCommandLift,mazeGoal,resumeReserve,restoreReserveOccupants} from './military-lift.js'
import {shelterGoal,shelterBell,commandGoal} from './encounter-visits.js'
import {horizon,seedClimate,tickWeather} from './climate.js'
import {sit,stand,restStep} from './seating.js'
import {climbHeight,headroom,planStep,startVault,vaultStep} from './traversal.js'
import {deckFloor,deckMove,landStep,restoreSupport,placeCargo,shedCargo} from './mantle.js'
import {Navigation} from './navigation.js'
import {groundStep} from './ground-motion.js'
import {roadArrival} from './road-trail.js'
import {activePick,endGatherWalk,gatherArrival} from './gather-walk.js'
import {continueRecovery} from './road-rescue.js'
import {Space,suppressWrecks} from './space.js'
import {recoverParking,restoreParking} from './parking.js'
import {Survival} from './survival.js'
import {Horde,MAX_INFECTED,infected,infectedState} from './horde.js'
import {canAdvanceHorde,recoverBetweenRounds,knownChallenge,nextSeries,trackSeries,finishSeries,hordeObjective} from './horde-series.js'
import {knownProfile} from './horde-rules.js'
import {courierCourse,leaveCourse} from './horde-courier.js'
import {breakoutLane,signalBreakout,interruptEscape,breakoutRide} from './horde-breakout.js'
import {restoreMetro} from './population.js'
import {profession} from './professions.js'
import {restoredAttire} from './wardrobe/encounters.js'
import {restoreBar,handInput,validHeld} from './action-bar.js'
import {findShelter} from './siege.js'
import {driveStep,roadSpeed,withinBootSpeed,withinExitSpeed} from './chassis.js'
import {updateLeaks,landProps} from './loose-props.js'
import {restoreBreaks,settleBreaks} from './breakage.js'
import {RoadLife} from './road-life.js'
import {aroundRaiders} from './raid-contact.js'
import {Raids} from './raids.js'
import {canCarjack,carjack} from './getaway.js'
import {getawayPursuit} from './getaway-chase.js'
import {resetCar,looseStep,parkLoose} from './car-impact.js'
import {coastRecording,captureStep,interruptRecording} from './crash/record.js'
import {recoverKeepsakes} from './souvenirs.js'
import {visiblePickup} from './stock/displays.js'
import {items,change} from './items.js'
import {add,sub,dist,dist2,hash,random,roll,normal,clamp,tileAt,unit,readableDistance,turn,facing,right,heading,decay} from './geo.js'

import {foundWeapon,weaponQuest} from './weapon-quest.js'
import {fields,survivorSnapshot} from './survivor-snapshot.js'
import {hurtSurvivor} from './after-action.js'
import {incomingHit} from './incoming-hit.js'
const carReach2=3.74**2
export {gameFormat}
export class Game extends Survival{
  // Clock edits, sleep, travel and restored games all cross the same water levels.
  get clock(){return this.minutes}
  set clock(value){
    this.minutes=value
    if(this.space?.setWaterClock(value))this.navVersion++
  }
  constructor(start,{mode='survival',nonce=0,saved,benchmark=false,outfit='hiker',human,testKit=defaultCombatKit(mode),siege=false,hordeProfile,rules=standardRules,marketFiles=globalThis.GAME_FILES}={}){
    super()
    this.space=new Space(this.clock,(id,open)=>doorPhase(this,id,open));this.enemies=[];this.metroClears=saved?.metroClears??[];this.horde=new Horde(this)
    this.injuredInfected={...saved?.injuredInfected}
    this.wildlife=new Wildlife()
    this.seed=start.seed;this.nonce=nonce;this.seedInt=hash(this.seed);this.mode=mode
    if((saved?.mode??mode)==='survival')this.rules={...(saved?saved.rules??legacyRules:rules)}
    this.outfit=saved?.outfit||outfit
    this.dna=saved?.dna
    if(saved?.wardrobe)this.wardrobe=saved.wardrobe
    this.testKit=!saved&&!benchmark&&testKit
    this.kitRevision=saved?.kitRevision||0
    this.town=start.town;this.centre=start.centre;this.street=start.street||''
    this.p=start.p.slice();this.yaw=this.camYaw=start.yaw;this.pitch=.147
    this.skyYaw=start.yaw-.39;this.shoulder=1;this.y=0
    this.tracks=[];this.sprint=false;this.crouch=false;this.focus=false;this.driving=null;this.board=null;this.speed=0
    this.swimming=false;this.immersion=this.damp=0;this.velocity=[0,0];this.vertical=0;this.air=false
    this.melee=new Melee();this.attack=0;this.stagger=0;this.stepPhase=0;this.foot=0;this.dead=false
    this.evading=this.vault=null;this.evadeAgain=0
    this.support=this.descent=null
    this.cooldown=0;this.shotFX=null;this.tick=0;this.wave=0;this.benchmark=benchmark;this.navVersion=0
    this.round={size:0,cleared:false,start:0,number:1}
    if(mode==='horde'&&siege&&!benchmark&&!saved)this.round.siege=true
    if(mode==='horde'&&!benchmark&&!saved&&knownProfile(hordeProfile)&&hordeProfile!=='standard')this.round.profile=hordeProfile
    this.deathTime=0
    this.shopVisits={}
    this.brokenPanes=saved?.brokenPanes||{}
    this.garments={}
    this.glassChanges=new Map()
    this.leaks=new Set()
    this.tossing=new Set()
    this.tipping=new Set()
    this.breaks=new Map(Object.entries(saved?.breaks||{}))
    this.glassVersion=Object.keys(this.brokenPanes).length
    this.effects=new Effects(saved?.flying)
    this.shards=[]
    this.saveClock=0;this.vehicles={};this.caravans={};this.wreckage={};this.garages={};this.rolling=new Map();this.doorDamage={};this.doorTimers={};this.marker=null
    this.fallingBikes=new Set()
    this.closingPanels=new Map()
    this.onPanel=()=>{};this.sound=()=>{};this.onSave=()=>{};this.onDead=()=>{}
    if(saved){
      for(const k of fields)if(Object.hasOwn(saved,k))this[k]=saved[k]
      restoreCounterJournal(this,saved)
      const navigation=saved.upperDrive??saved.navigation
      if(navigation&&this.marker)this.resumeRoute={...navigation,marker:this.marker}
      for(const v of Object.values(this.vehicles)){
        if(!Number.isInteger(v.model)||!cars[v.model])v.model=0
        restoreModel(v)
        if(v.mount)restoreMount(v)
        v.burnout=v.burnAxles=0
        restoreRoll(v)
        if(v.fall&&isBike(v))this.fallingBikes.add(v)
        restoreRuns(v)
        if(!validSetup(v.setup))delete v.setup
        if(Object.hasOwn(v,'flats')){
          if(!Array.isArray(v.flats)||v.flats.length!==4||v.flats.some(x=>!Number.isFinite(x)||x<0||x>1)||!v.flats.some(Boolean))delete v.flats
        }
        if(v.charm&&!charms.includes(v.charm))delete v.charm
        if(v.swing&&!['x','z','u','w','twist'].every(key=>Number.isFinite(v.swing[key])))delete v.swing
      }
      for(const v of [...Object.values(this.vehicles),...Object.values(this.wreckage)])if(v.rolling&&v.id!==this.driving)this.rolling.set(v.id,v)
      this.equip=separateLayers(this.equip)
      upgradeKit(this)
      for(const id in this.bag)if(this.bag[id])foundWeapon(this,items[id]?.slot,true)
      this.resumeFloor=saved.floor
      if(saved.lures)this.resumeSounds={time:this.time,lures:saved.lures}
      this.support=saved.support||null
      this.space.open=new Set(saved.open||[])
      this.enemies=(saved.enemies||[]).slice(0,this.mode==='horde'?MAX_INFECTED:1000).map(infectedState)
      for(const z of this.enemies){
        if(!Number.isFinite(z.pursuit)||z.pursuit<MIN_PURSUIT_SPEED||z.pursuit>PURSUIT_SPEED)z.pursuit=pursuitSpeed(z.id,this.seedInt)
        z.speed=Math.min(z.speed||0,z.pursuit)
        if(z.missing!==undefined)z.missing=Number.isInteger(z.missing)?z.missing&(z.hp>0?15:31):0
      }
      this.horde.importInjuries()
      this.indexBarricades()
    }else{
      this.log('Arrived in '+this.town+'.'+(mode==='survival'?' The radio is picking up a weak signal.':''))
      if(mode==='horde')Object.assign(this.bag,{warden:1,ammo:hordeAmmo,gloves:1,vest:1,bandage:5,lure:6,boots:1,soda:2})
      if(mode==='explore'){
        Object.assign(this.bag,{warden:1,ammo:240,boots:1})
        this.equip.feet='boots'
      }
      if(mode==='horde')this.equip={armour:'vest',hands:'gloves',feet:'boots',...(!benchmark&&{gun:'warden'})}
      if(mode==='survival')this.bag.lantern=1
      if(this.testKit)grantKit(this)
      this.clock=460+Math.floor(roll(this.seedInt,nonce)*66)
      // At high latitudes a winter sunrise can be later than the ordinary
      // start. New survivors still get a full first day to find shelter.
      if(mode==='survival'&&this.rules.population)
        this.clock=Math.max(this.clock,Math.ceil(horizon(this.seedInt,0,this.p[1],false)))
      seedClimate(this)
    }
    this.traffic=new RoadLife(this,saved)
    this.raids=new Raids(this,saved)
    this.actionBar=restoreBar(this,saved?.actionBar)
    this.gunOptics=cleanOptics(saved?.gunOptics)
    restoreAircraft(this,saved)
    for(const plane of this.planes.values())if(plane.mount)restoreMount(plane)
    restoreBoats(this,saved)
    recoverKeepsakes(this)
    this.sightings=restoreSightings(saved?.sightings)
    if(validOccupationBook(saved?.occupationBook))this.occupationBook={...saved.occupationBook}
    if(validRecoveries(saved?.occupationRewards))this.occupationRewards=saved.occupationRewards.slice()
    this.livestock=careHistory(this,saved?.livestock)
    this.deck=restoreDeck(saved?.deck)
    noteTapes(this)
    restoreLoads(this,saved?.loaded,!!saved&&this.testKit&&!(saved.kitRevision>=2))
    resetBreath(this)
    cancelField(this)
    if(!benchmark&&(saved?.human||human))equipHuman(this,saved?saved.human:human,saved?.humanState)
    openCounterOwner(this,start,marketFiles)
  }
  addDrop(...args){
    writableStock(this)
    return super.addDrop(...args)
  }
  stockContainer(f){
    writableStock(this,f.id)
    return super.stockContainer(f)
  }
  prepareTransfer(key){
    writableStock(this,key)
    super.prepareTransfer(key)
  }
  checkStorage(key){
    if(this.storedExpiry[key])writableStock(this,key)
    super.checkStorage(key)
  }
  indexBarricades(){
    for(const b of this.structures){
      if(b.door)this.space.blocked.add(b.door)
      if(b.pane)this.space.patches.set(b.pane,b)
    }
  }
  // A dedicated join or travel activates a complete ring before the next
  // step. Build its fleet index once, then place supported cargo and actors
  // against the complete set of decks, even on a boundary.
  integrateRing(tiles){
    for(const d of tiles)this.integrate(d,false)
    this.reindex()
    for(const d of tiles)this.activateSector(d)
  }
  integrate(d,rebuild=true){
    restoreParking(this,d)
    suppressWrecks(d,this.wreckage)
    restoreBreaks(this,d)
    this.space.add(d)
    attachGathering(this,d)
    attachMotel(this,d)
    acceptCounterSites(this,d)
    this.traffic.attach(d)
    this.raids.attach(d)
    // Align existing saves with regenerated geometry, including parked cars.
    if(this.mission&&tileAt(this.mission.tower)===d.key)this.mission.y=this.space.height(this.mission.tower)
    for(const obj of this.structures)if(tileAt(obj.p)===d.key&&!obj.story&&!obj.pane)
      obj.y=this.space.metro(obj.p,obj.y)?.y??this.space.ground(obj.p)
    for(const v of [...Object.values(this.vehicles),...Object.values(this.wreckage)])if(tileAt(v.p)===d.key){
      const ground=this.space.height(v.p,v.y)
      if(v.id===this.driving&&Number.isFinite(v.springY)&&Math.abs(v.y-ground)<.6){
        // Preserve the suspension phase on a rolling save, including a
        // crest or a slide. Old saves and regenerated terrain settle anew.
        v.springY+=ground-v.y
        v.lastGround=(v.lastGround??v.y)+ground-v.y
      }else{
        delete v.bank;delete v.pitch;delete v.springY;delete v.ride
      }
      v.y=ground
    }
    for(const v of d.vehicles){
      if(this.vehicles[v.id]||(v.homeGarage||v.layby||v.military)&&garageOccupied(this,v))continue
      this.vehicles[v.id]={...v,generated:true,type:'car',u:facing(v.yaw),fuel:30+roll(hash(v.id),17)*41,hp:100,v:0}
    }
    integrateCycles(this,d)
    integrateAircraft(this,d)
    integrateBoats(this,d)
    integrateCaravans(this,d)
    for(const t of Object.values(this.caravans))if(tileAt(t.p)===d.key&&(!this.driving||this.driving!==t.puller)){
      settleCaravan(this.space,t,this.vehicles[t.puller])
    }
    if(!rebuild)return
    this.reindex()
    this.activateSector(d)
  }
  activateSector(d){
    if(this.tossing.size)landProps(this)
    // Recover gear before the normal drop pass can raise a cache in a
    // former wing to the surface. Guards also need a real floor here.
    if(d.garrison?.kind==='command')restoreReserveOccupants(this,d)
    for(const drop of this.drops)if(tileAt(drop.p)===d.key&&!drop.story){
      if(drop.support)placeCargo(this,drop,drop.support)
      else drop.y=(this.space.metro(drop.p,drop.y)?.y??this.space.ground(drop.p))+(drop.kind==='crate'?.4:.12)
    }
    // A saved guard can be outside the initial ring of playable terrain.
    if(this.mode==='survival'&&d.underground?.length)for(const z of this.enemies){
      if(z.metro==null&&Number.isFinite(z.floorY)&&tileAt(z.p)===d.key)restoreMetro(this,z)
    }
    if(this.ready&&!this.flight&&!this.serverReplica)this.horde.seedArea(d)
  }
  unload(key,rebuild=true){
    detachGathering(this,key)
    releaseMotel(this,key)
    this.horde.groups.delete(this.space.sectors.get(key)?.cluster?.id)
    this.traffic.detach(key)
    this.raids.detach(key)
    this.space.remove(key)
    unloadAircraft(this,key)
    unloadBoats(this,key)
    for(const tap of this.leaks)if(tap.owner===key)this.leaks.delete(tap)
    for(const s of this.tipping)if(s.owner===key)this.tipping.delete(s)
    for(const prop of this.tossing)if(prop.fall.owner===key)this.tossing.delete(prop)
    for(const [id,t] of Object.entries(this.caravans))if(t.generated&&!t.modified&&!this.vehicles[t.puller]?.modified&&tileAt(t.p)===key&&t.puller!==this.driving)delete this.caravans[id]
    for(const [id,v] of Object.entries(this.vehicles))if(v.generated&&!v.modified&&id!==this.driving&&(v.owner??tileAt(v.p))===key)delete this.vehicles[id]
    if(rebuild)this.reindex()
  }
  // Both the solo simulation and the room own their own current terrain.
  // A Field Map query or a receipt cannot issue its own access decision.
  districtAccess(){
    const {seed,mode,navVersion:revision}=this
    if(!this.ready||this.dead||this.benchmark||this.replica||this.serverReplica||this.arrivalPending||
      mode!=='explore'||!Number.isSafeInteger(revision)||revision<1)return null
    const planKey=viewWorldKey(seed)
    let settlement
    for(const d of this.space.slots.values()){
      if(d.seed!==this.seedInt)return null
      if(d.districtRoot===undefined)continue
      if(settlement&&settlement!==d.districtRoot)return null
      settlement=d.districtRoot
    }
    if(typeof settlement!=='string'||!settlement)return null
    const state={planKey,mode,revision}
    const eligibility={mode,permissions:[settlement],candidates:[{...state,settlement,permitted:true}]}
    return {state,eligibility}
  }
  reindex(changed=true){
    parkMotel(this)
    const list=this.structures.filter(b=>b.w&&b.h>.33&&this.space.get(b.p))
    for(const v of [...Object.values(this.vehicles),...this.traffic.cars.values()])if(this.space.get(v.p)){
      list.push({...v,vehicle:v,...footprint(v)})
    }
    for(const v of Object.values(this.wreckage))if(this.space.get(v.p))list.push({...v,vehicle:v,w:4.41,d:1.87,h:[1.46,1.72,1.74,2.04][v.model%4]})
    for(const t of Object.values(this.caravans))if(this.space.get(t.p))list.push(trailerShape(t))
    if(this.mission?.tower&&this.space.get(this.mission.tower))list.push({id:'relay',p:this.mission.tower,y:this.mission.y,u:[1,0],w:2.07,d:1.71,h:1.45})
    parkedPlanes(this,list)
    parkedBoats(this,list)
    this.space.setDynamic(list)
    if(changed){
      this.navVersion++
      checkDistrictGround(this)
    }
  }
  readyAtSpawn(resuming=false,travelling=false,initial=!resuming&&!travelling){
    const a=this.space
    const onFoot=resuming&&!this.driving&&!this.flight&&!this.pilot&&!this.helm&&!this.support
    if(onFoot&&!this.resumeFloor)recoverAircraft(this)
    if(onFoot&&this.resumeFloor)this.p=resumeReserve(a,this.p,this.resumeFloor)??this.p
    const p=this.p.slice()
    const base=a.room(this.p)
    const restore=resuming&&this.resumeFloor?.id===base?.stairs?.id&&base?.stairs&&Number.isFinite(this.resumeFloor?.above)
    this.y=restore?base.y+clamp(this.resumeFloor.above,0,base.top-base.y-.5):a.ground(p)
    const arrival=(travelling&&a.publicFloor(p,this.landing))||(!resuming&&a.passArrival(p))
    this.landing=undefined
    const floor=resuming&&a.publicFloor(p,this.resumeFloor?.y)
    if(floor&&floor.id===this.resumeFloor?.id)this.y=floor.y
    // A Postcard or an older save may only carry the vehicle's height.
    // Match the surveyed lane before immersion and the first camera frame,
    // including where a tunnel and an upper street share the same point.
    const car=resuming&&this.driving&&this.vehicles[this.driving]
    if(car&&Number.isFinite(car.y)&&dist2(p,car.p)<1){
      this.p=recoverParking(a,car)||this.p
      this.y=a.height(this.p,car.y)
    }
    let perch
    if(onFoot){
      // Reconstruct from regenerated props, even on legacy saves inside a
      // planter. Never carry a stale world height into an empty tile.
      const room=a.room(p,this.y),ground=a.ground(p,this.y)
      const top=a.topAt(p,ground+climbHeight)
      if(top>ground&&top<=headroom(room)&&!a.solid(p,top,.33,1.78))perch=top
      else if(!floor){
        this.p=a.resolveFurnishings(this.p,restore?this.y:undefined)
        if(!room&&a.insideObstacle(this.p,ground,1.78)){
          this.p=a.safeSpot(this.p,.34,true,38,null,ground)||this.p
        }else if(top>ground&&a.solid(this.p,ground,.33))this.p=a.safeSpot(this.p,.34,true,8,null,ground)||this.p
      }
    }
    this.resumeFloor=null
    let shelter
    if(arrival&&!a.solid(p,arrival.y,.36))this.y=arrival.y
    else if(!resuming){
      const q=a.safeSpot(p,.86,true,travelling?11:35)
      if(q)this.p=q
      if(this.round.siege&&!this.round.size&&!this.flight){
        shelter=findShelter(a,p)
        if(shelter){
          this.p=shelter.p;this.y=shelter.y
          this.camYaw=this.yaw=shelter.yaw;this.pitch=.035
        }
      }
    }
    this.y=perch??immersion(this,0);this.room=a.room(this.p,this.y);this.navVersion++
    if(!resuming||travelling)seedClimate(this)
    if(this.driving&&this.vehicles[this.driving])loadCargo(this,this.vehicles[this.driving])
    noteTapes(this)
    const freshRelay=initial&&!this.mission&&!resuming&&!this.firstVisit&&!this.flight&&this.mode==='survival'
    if(!this.mission&&this.mode!=='explore'){
      siteRelay(this)
      const fwd=facing(this.camYaw)
      if(!Object.values(this.vehicles).some(v=>!isBike(v)&&dist2(v.p,this.p)<100**2)){
        const spot=a.safeSpot(add(this.p,fwd,34),2.53,true,28)
        if(spot){
          const v=this.vehicles['car/'+this.nonce]={id:'car/'+this.nonce,p:spot,y:a.height(spot),yaw:this.camYaw,u:fwd,type:'car',paint:0x765443,model:1,fuel:52,hp:100,v:0}
          if(this.roadSeat)claimRoadCar(this,v,true)
        }
      }
    }
    if(this.mode==='explore'&&!resuming&&!this.ready&&!this.flight&&!this.issuedCamp){
      // Camping supplies from the original exploration loadout remain
      // accessible. Taking them is optional and doesn't grant a free bag.
      const spot=a.safeSpot(add(this.p,facing(this.camYaw+.83),4.6),.57,true,4)
      if(spot){
        const f=this.addDrop(spot,'cache','camp-kit',{wall:1,bedroll:1,fire:1,collector:1,wood:2,seed:1})
        if(f)f.name='Camping supplies'
      }
      this.issuedCamp=true
    }
    this.ready=true;this.reindex()
    if(resuming)this.horde.contacts.resume(this)
    if(this.resumeSounds){
      this.horde.resumeLures(this.resumeSounds)
      this.resumeSounds=null
    }
    if(freshRelay)this.relayConnected=connectRelay(this)
    if(!this.serverReplica&&!this.trafficReplica)this.traffic.update(this,0)
    // Older snapshots have no occupation. Keep their already-rolled drops.
    if(resuming)for(const z of this.enemies)if(!z.dropped){
      const owner=a.get(z.home),source=z.group&&owner?.cluster?.site
      z.outfit??=profession(z.id,this.seedInt,owner,z.home,source)
      z.attire=restoredAttire(this,owner,z,z.home,source)
    }
    if(resuming)restoreSupport(this)
    arriveTogether(this);findCompany(this)
    if(this.mode==='horde'){
      if(resuming&&(this.enemies.length||this.driving||this.pilot||this.flight))this.horde.recoverRound()
      if(!this.flight&&this.horde.needsWave){
        const siege=!this.round.size&&this.round.siege
        this.needsRally=!this.horde.startRound(shelter)
        if(this.needsRally){this.ready=false;return}
        if(siege){
          if(shelter)this.log('Holding the windows at '+(shelter.name||this.town))
          else this.message('No suitable windows nearby · starting outside',5)
        }
      }else if(!this.flight)this.round.size||=Math.min(MAX_INFECTED,this.enemies.filter(z=>z.hp>0).length+this.stats.kills)
    }
    // A field visit chooses its actual elevation after the street is ready.
    else if(this.mode==='survival'&&!this.flight&&!this.serverReplica&&!this.firstVisit){
      this.raids.update(0)
      this.horde.seedArea()
    }
    this.horde.count=this.enemies.filter(z=>z.hp>0).length+(this.horde.unplaced?.length||0)
    if(this.flight){
      this.y=this.flight.y-eye;this.room=this.prompt=null
      this.flight.pending=false;this.flight.loaded=false;this.landingWait=0
    }else if(this.helm){
      resumeHelm(this)
    }else if(this.pilot){
      this.y=this.pilot.y;this.room=this.prompt=null
    }else{this.checkMission();this.updateContext()}
  }
  snapshot(encodeInfected){
    return survivorSnapshot(this,encodeInfected)
  }
  relocate(start,{shared=false,passenger}={}){
    leaveGathering(this)
    interruptRecording(this)
    clearRoadWork(this)
    leaveMount(this)
    delete this.mountTraces
    cancelLift(this)
    // Settle every fall before discarding the source space and its floors.
    this.horde.prune(true)
    if(!shared)parkBeforeTravel(this)
    releaseHelm(this)
    if(!shared)unloadBoats(this)
    this.roadClock=null
    this.leaks.clear();this.tossing.clear();this.tipping.clear()
    this.wildlife.reset()
    this.traffic.reset()
    this.raids.relocate()
    this.effects=new Effects()
    cancelField(this)
    this.flight=null
    // A scenic ride remembers the exact local companion who boarded.
    // Null means the player boarded alone. Ordinary transfers still use
    // the current position, including shared and server-owned journeys.
    const accompanied=passenger===undefined||shared||this.serverReplica?together(this,15):
      passenger&&passenger===this.partner&&passenger.joined&&passenger.follow&&passenger.health>0
    if(accompanied)this.partner.travel=true
    else if(this.mode==='explore'&&!this.partner?.joined)this.partner=null
    else if(this.partner){this.partner.trail=[];this.partner.follow=false}
    if(this.driving)resetCar(this.vehicles[this.driving])
    for(const v of this.rolling.values())parkLoose(this,v)
    this.foot=0;this.tracks.length=0
    this.support=this.descent=null
    this.interaction=this.seat=this.evading=this.vault=null;this.air=false;this.vertical=0;this.focus=false;this.shotFX=this.gesture=null
    this.melee.reset(this);this.cooldown=0
    this.landing=start.landing
    this.town=start.town;this.street='';this.centre=start.centre
    if(shared){
      // The server's sector eviction keeps objects in the other player's
      // streaming ring. Blanket purges would despawn occupied vehicles.
      for(const key of this.space.sectors.keys())this.unload(key,false)
    }else{
      for(const [id,v] of Object.entries(this.vehicles))if(v.generated&&!v.modified)delete this.vehicles[id]
      for(const [id,t] of Object.entries(this.caravans))if(t.generated&&!t.modified&&!this.vehicles[t.puller]?.modified)delete this.caravans[id]
    }
    if(this.mode==='horde'){
      if(!this.needsRally&&!this.round.cleared){
        leaveCourse(this)
        interruptEscape(this)
        this.round.travellers=this.horde.travellers()
        this.round.remaining=this.round.travellers.length
        this.round.origin??=this.wave
      }
      this.aim=null
    }
    this.p=start.p;this.room=this.driving=this.board=this.rideBoard=null;this.enemies.length=0;this.velocity=[0,0];this.speed=0
    noteTapes(this)
    this.marker=this.route=this.routePlan=this.resumeRoute=null;this.ready=false
    const previous=this.space
    this.space=new Space(this.clock,previous.panelPhase);this.space.open=previous.open
    if(shared){
      this.space.blocked=previous.blocked
      this.space.patches=previous.patches
      if(Object.hasOwn(previous,'detachWreck'))this.space.detachWreck=previous.detachWreck
    }
    this.indexBarricades()
    this.horde=new Horde(this)
    this.lure=this.resumeSounds=null
    this.log('Travelled to '+this.town)
  }
  nextRound(choice='standard'){
    if(!knownChallenge(choice)||!canAdvanceHorde(this))return false
    const round={size:0,cleared:false,start:this.time,number:this.round.number+1,
      series:nextSeries(this.round.series,choice),...(this.round.siege&&{siege:true})}
    if(this.round.profile)round.profile=this.round.profile
    if(choice==='courier'){
      round.series.delivery=courierCourse(this)
      if(!round.series.delivery)return false
    }
    if(choice==='breakout'){
      const exit=breakoutLane(this)
      if(!exit)return false
      round.series.breakout.lane={start:this.p.slice(),exit}
    }
    // Relocating a mounted player parks their vehicle. Try the actual
    // deployment first, while staying here remains a safe choice.
    const fixedSite=this.pilot||this.driving||round.series.delivery||round.series.breakout
    const prepared=fixedSite?this.horde.prepareRound(round):undefined
    if(fixedSite&&!prepared)return false
    this.effects=new Effects()
    delete this.mountTraces
    resupplyMount(this)
    for(const z of this.enemies)z.deadTime=this.time-46
    this.horde.prune()
    this.horde.retireWaves()
    this.round=round
    recoverBetweenRounds(this)
    this.bag.ammo=Math.max(hordeAmmo,this.bag.ammo||0)
    this.bag.warden||=1
    if(!this.equip.blade)this.equip.gun||='warden'
    if(this.testKit)this.bag.grenade=Math.max(this.bag.grenade||0,5)
    resetBreath(this);cancelField(this);restoreLoads(this)
    this.needsRally=!this.horde.startRound(undefined,prepared)
    if(this.needsRally)this.ready=false
    else{this.sound('radio');this.onSave()}
    return true
  }
  objective({quests=false}={}){
    if(this.flight)return flightObjective(this)
    if(this.benchmark)return {title:this.interiorTest?this.interiorTest.label+' test':'Horde test',
      hint:this.benchSeconds===undefined?'Warming up…':this.benchSeconds+' seconds remaining'}
    const maze=mazeGoal(this)
    if(maze)return maze
    if(this.mode==='horde')return hordeObjective(this)
    if(this.mode==='explore'){
      const goal=this.partner?.joined&&companionGoal(this)
      if(this.partner&&!this.partner.joined)
        return {title:'Explore the world',hint:keyName('journal')+'  ·  Crew  ·  Signal from '+this.partner.name,journal:'Crew'}
      return goal||{title:'Explore the world',hint:'Open the atlas to travel'}
    }
    const m=this.mission,goal=shelterGoal(this)||commandGoal(this)||
      (this.partner?.joined&&this.partner.health<=0&&m.phase!==relayStages.defend&&companionGoal(this))||
      (this.postRun?.letter&&m.phase!==relayStages.defend&&postGoal(this))||
      (quests&&weaponQuest(this))||relayGoal(this)
    if(goal)return goal
    if(m.phase===relayStages.answer)return {title:'Answer the broadcast',hint:'Return to the radio mast',p:m.tower}
    return companionGoal(this)||{title:'Signal established',hint:'Keep surviving  ·  Day '+this.day}
  }
  checkMission(){checkSupplies(this)}
  relayWave(){
    const count=Math.round(relayDefence.count*(this.rules?.[relayDefence.population]??1))
    if(count)this.horde.wave(Math.min(MAX_INFECTED,this.enemies.length+count))
  }
  activateRelay(){
    const m=this.mission
    if(this.mode!=='survival'){this.sound('radio');this.message('Emergency channel 88.4 FM');return}
    if(m.phase<relayStages.defend){
      if(!installRelay(this))return
      const duration=relayDefence.seconds===60?'one minute':relayDefence.seconds+' seconds'
      this.log('The relay is live. Hold the area for '+duration+'.')
      this.message('Signal live · stay within '+(relayDefence.radius-1)+' m',4);this.sound('radio')
      this.relayWave()
    }else if(m.phase===relayStages.answer){
      m.phase=relayStages.complete;findCompany(this);this.log('Someone answered. A survivor station is listening on 88.4 FM.')
      this.message('Signal established · the line is open',5);this.sound('radio')
      relayReward(this)
      this.mood=100;this.onPanel('success')
    }else if(m.phase!==relayStages.defend)this.message(this.objective().hint)
  }
  // A reach can take over a second. Use the same offer at key-down and
  // contact, even if the player has since looked away from the lid.
  searchLabel(f){
    if(privateParcel(this,f))return 'Open  ·  Your parcel'
    const stock=this.cache[f.id]
    const cleared=stock&&!Object.keys(stock).length&&!hasRegrown(this,f)
    const job=homeJob(this,f)
    if(job&&!job.day)return (cleared?job.action:'Search · Unfinished work')+'  ·  '+f.name
    if(cleared&&!f.storage)return
    if(f.kind==='car'&&this.space.decks.get(f.id)?.wreck)return 'Search wreck  ·  '+f.name
    if(f.counter)return 'Search or trade  ·  '+stockName(f)
    if(cleared)return 'Store  ·  '+f.name
    if(f.pickup){
      const shown=visiblePickup(f.pickup,stock)
      return 'Take  ·  '+(shown===f.pickup?f.name:items[shown]?.name??f.name)
    }
    if(f.kind==='raider'){
      const weapon=Object.keys(stock||{}).find(k=>items[k]?.slot==='gun')
      return 'Search  ·  '+f.name+(weapon?'  ·  '+items[weapon].name:'')
    }
    if(f.gear&&items[f.gear]&&stock?.[f.gear])return 'Search  ·  '+f.name+'  ·  '+items[f.gear].name
    return (['woodland','berry','crops'].includes(f.kind)?'':'Search  ·  ')+groundName(this,f,true)
  }
  searchAtContact(reach){
    const {id,source,height,known,label,drop}=reach
    const room=this.space.room(this.p,this.y)
    const list=drop?this.drops:this.space.nearby(this.p,'containers',3.1,room)
    const f=list.find(item=>item.id===id)
    if(!f||f.kind!==reach.obj.kind||dist2(source,f.p)>.08**2||Math.abs((f.y??height)-height)>.08)return
    // Disappearing drops must not be recreated as fresh stock. Replicas
    // may replace the object while retaining this same published source.
    if(known&&!Object.hasOwn(this.cache,id)||!withinReach(this,f,room)||this.searchLabel(f)!==label)return
    return f
  }
  updateContext(){
    const pin=this.pinnedChoice,choices=this.interactionChoices=[]
    const last=repeatSearch(this)
    this.pinnedChoice=null
    if(this.board?.pickup){
      const b=this.board
      this.vaultHint=false
      const phase=b.approach<1?'Approaching bike':b.bend<1?'Taking hold':b.rise<1?'Lifting bike':b.hand?'Balancing bike':'Mounting'
      this.prompt={item:this.vehicles[b.id],action:'cancelLift',label:b.hand&&b.rise===1?'Park bike':'Cancel · '+phase}
      return
    }
    if(this.passenger){this.room=this.prompt=null;this.vaultHint=false;return}
    if(this.pilot||this.helm){this.room=this.prompt=null;return}
    const a=this.space,p=this.p
    this.room=a.room(p,this.y)
    if(this.room?.company!=null)stampShop(this,this.room)
    const road=!this.room?.stairs&&a.road(p)
    this.street=this.room?.stairs?this.room.name+(this.room.level?'':' · Floor 1'):road&&road.d<28?road.name||'':this.room?.name||''
    if(!this.room&&!this.street)this.street=a.get(p)?.garrison?.name||''
    if(this.shower&&!showerRunning(this))this.shower=null
    const flat=unitAt(this.room,p)
    if(flat)this.street+=' · '+unitName(flat)
    if(this.seat){
      this.vaultHint=false
      this.prompt={item:this.seat.seat,action:'rise',label:'Stand up'}
      return
    }
    const plan=!this.driving&&!this.vault&&!this.focus&&!this.swimming&&!this.crouch&&!this.air&&this.stamina>=18&&
      planStep(this,facing(this.camYaw))
    this.vaultHint=!!plan
    this.vaultLabel=plan?.kind==='mantle'?plan.fromCab?'Climb cab':'Climb on':plan?.kind==='fence'?'Climb over':'Vault'
    if(this.support||this.descent||this.vault){
      this.prompt=null
      return
    }
    if(this.driving){
      const car=this.vehicles[this.driving]
      const pump=atPump(this)
      this.prompt={item:car,action:'exit',label:isBike(car)?'Dismount':'Leave vehicle',pump};return
    }
    const view=interactionView(this)
    const pane=windowTarget(this,2.4,false,view)
    if(pane)choices.push(pane)
    const push=(item,action,label,range=2.66)=>{
      let rank=action==='door'?doorTarget(this,view,item):objectTarget(this,view,item,action,range)
      if(!rank&&action==='car'&&item===departingCar(this))
        rank={tier:2,score:-1,d:dist(p,reachPoint(item,p))}
      // A salvage boot is still the real interaction point. Once it is
      // reachable, aiming at the wreck's side should select it as well.
      if(action==='search'&&item.kind==='car'&&a.decks.get(item.id)?.wreck){
        rank??=objectTarget(this,view,a.decks.get(item.id).v,'car',3.74)
      }
      rank??=sideTarget(this,view,item,action,range)
      if(last&&action==='search'&&item.id===last.id){
        // The container loop already rechecked floor, reach and the
        // survivor's clear path. Recheck the camera path for a low lid.
        if(!rank&&dist2(p,item.p)<=range**2&&a.cast(view.p,view.y,item.p,(item.y??a.height(item.p))+.28,.012,item.id)>.985)
          rank={tier:4,score:0,d:Math.sqrt(dist2(p,item.p))}
        if(rank){this.lastSearch=last;rank.repeat=true}
      }
      if(rank&&action==='build')rank.campOffer=campOffer(this,item,label)
      if(rank)choices.push({item,action,label,...rank})
    }
    if(!this.room?.level)for(const f of a.nearby(p,'doors',doorScan)){
      push(f,'door',(a.open.has(f.id)?'Close':'Open')+'  ·  '+f.name)
    }
    for(const f of this.room?.pockets||[])if(dist2(p,f.p)<doorScan*doorScan)
      push(f,'door',(a.open.has(f.id)?'Close':'Open')+'  ·  '+f.name)
    for(const b of this.boats.values()){
      const offer=boatOffer(this,b,view)
      if(offer)choices.push(offer)
    }
    for(const item of this.planes.values()){
      if(this.driverOf?.(item.id))continue
      const d=airframes[item.type],rank=aircraftTarget(this,view,item,d)
      if(rank)choices.push({item,action:'pilot',label:'Pilot  ·  '+d.name,...rank})
    }
    for(const f of a.nearby(p,'containers',3.1,this.room).concat(this.drops)){
      if(!withinReach(this,f,this.room))continue
      const label=this.searchLabel(f)
      if(label)push(f,'search',label,f.kind==='raider'?2.75:2.73)
      else{
        if(sewingTable(f))push(f,'sewing','Use sewing table',2.73)
        else if(f.fitting==='bench')push(f,'workbench','Craft at workbench',2.73)
        if(f.counter)push(f,'exchange','Trade  ·  '+f.name,2.73)
      }
    }
    gatheringChoices(this,push)
    motelChoices(this,push)
    for(const f of a.nearby(p,'fixtures',3.75,this.room)){
      if(f.type==='commandLift'){
        const offer=liftOffer(this,f)
        if(offer)choices.push(offer)
        continue
      }
      if(f.levels&&Math.abs(f.y-this.y-1.29)>1.15)continue
      if(f.room&&f.room!==this.room?.id)continue
      if((f.site||f.type==='stove')&&!this.canUseService(f))continue
      if(f.type==='garage')push(f,'garage',f.name,2.91)
      else if(f.type==='transit')push(f,'transit',f.name,3.47)
      else if(f.type==='water')push(f,'fixture',tapLabel(this,f),3.61)
      else if(f.type==='shower')push(f,'fixture',showerLabel(this,f),showerReach)
      else if(f.type==='stove')push(f,'fixture',stoveLabel(this,f),2.47)
      else if(f.type==='switch')push(f,'fixture',switchLabel(this,f),1.91)
      else if(f.meeting){
        const name=gatheringSeat(this,f)
        if(name)push(f,'fixture',name,2.47)
      }else push(f,'fixture',f.name,2.47)
    }
    for(const s of this.structures){
      if(s.pane||!campContact(this,s))continue
      if(s.type==='plot'){
        if(dist2(s.p,p)<=3**2)push(s,'build',plotPrompt(this,s)+campHint(this,s),2.7)
        continue
      }
      const label=salvagePart(s)?'Inspect damaged '+items[s.type].name.toLowerCase()+' · '+keyName('ride')+' dismantle':
        isLamp(s.type)?'Pack '+lamps[s.type].name.toLowerCase():
        {wall:'Recover barricade',fire:s.until>this.clock?'Cook at fire':'Add timber',stash:'Open storage',bedroll:'Sleep 4 hours',collector:'Collect rainwater',snare:'Recover mat',board:'Unseal door'}[s.type]
      push(s,'build',label+(riveted(s)?' · Lose rivets':campHint(this,s)),2.7)
    }
    if(!this.room&&!this.swimming)farmPrompt(this,push)
    if(canTalk(this,this.partner)){
      const a=this.partner
      push(a,'partner',(a.health<=0?'Help ':'Talk to ')+a.name,3.24)
    }
    const radio=this.mission&&relayPrompt(this)
    if(radio)push({id:'relay',p:this.mission.tower,y:this.mission.y+1},'relay',radio,3.47)
    const camp=campSource(this)
    if(camp)push(camp,'camper',camp.name+'  ·  Make camp',2)
    if(!this.room||inGarage(this.room,this.p))for(const car of Object.values(this.vehicles)){
      if(!this.canReachCar(car))continue
      if(isBike(car)){push(car,'car',bikePrompt(car),3.74);continue}
      const action=car.tumble?'Right vehicle':car.hp<=0?'Disabled':car.fuel<=0?'Out of fuel':'Drive'
      const paint=visiblePaint(car)
      const badge=car.military?'  ·  '+luggageLimit(car)+' kg cargo':paint?'  ·  '+paintName(paint):''
      push(car,'car',action+'  ·  '+carName(car)+badge+'  ·  '+fuelPercent(car)+'% fuel',3.74)
    }
    if(!this.room)for(const v of this.traffic.cars.values())if(v.getaway&&canCarjack(this,v)){
      const d=Math.sqrt(dist2(this.p,v.p))
      choices.push({item:v,action:'carjack',label:'Pull driver out · Steal car',tier:0,score:d,d})
    }
    if(!this.room&&this.bag.empty&&this.nearWater())push({p,y:this.y},'water','Fill bottle',1)
    if(this.room)offerPicture(this,view,choices)
    else if(this.postRun)offerPost(this,push)
    if(this.trailBoxes&&!this.room)offerBox(this,view,choices)
    const terminal=depositChoice(this,view)
    if(terminal)choices.push(terminal)
    this.prompt=dockChoice(this,resolveChoices(this,choices,pin))
  }
  // Live key presses include an offer. Direct simulation actions without a
  // displayed prompt can still resolve the current context on demand.
  interact(kickstand=false,expected=this.pinnedChoice?choiceIntent(this):null){
    if(this.dead||this.health<=0)return false
    if(this.board?.pickup){
      if(this.board.hand&&expected!=null&&expected!==choiceIntent(this))return false
      cancelLift(this,true);this.updateContext()
      return
    }
    if(this.helm){exitBoat(this);return}
    if(this.pilot){exitAircraft(this);return}
    const releasing=this.interaction?.done&&this.lastSearch?.id===this.interaction.obj.id
    if(this.vault||this.descent||this.evading||this.interaction&&!releasing)return false
    if(this.support){this.message('Walk off the edge to climb down',1.8);return}
    if(this.seat){stand(this);return}
    this.updateContext()
    // Revalidate the specific offer shown at key-down. If the player
    // moved, a door swung shut or a target vanished, do not use a neighbour.
    const f=expected?.startsWith('pick/')?this.interactionChoices.find(item=>choiceKey(item)===expected.slice(5)):
      expected==null||'aim/'+choiceKey(this.prompt)===expected?this.prompt:null
    if(!f){
      this.message(expected?'Target changed · Choose again':'Aim at a door or supplies within reach',1.8)
      return false
    }
    // The panel pauses the reach clip at contact. A quick retry during
    // release may only reopen the same still-valid search, never a neighbour.
    if(releasing){
      if(!f.repeat||f.item.id!==this.interaction.obj.id)return false
      this.openLoot(f.item)
      return true
    }
    this.prompt=f;this.pinnedChoice=null;this.lastSearch=null
    const obj=f.item
    if(['courtJoin','courtWatch','courtLeave','courtSit'].includes(f.action))return answerGathering(this,obj,f.action)
    if(f.action==='deposit'){this.onPanel('deposit',obj);return true}
    if(['quietTalk','quiet0','quiet1','quiet2','quietFit','quietLeave'].includes(f.action))return answerMotel(this,obj,f.action)
    if(f.action==='corner')return readPicture(this,obj)
    if(f.action==='letterbox')return readBox(this,obj)
    if(f.action==='post'){this.onPanel('journal',{group:'Posts'});return true}
    if(f.action==='helm'){boardBoat(this,obj);return}
    if(f.action==='pilot'){boardAircraft(this,obj);return}
    if(f.action==='window')patchWindow(this,obj)
    if(f.action==='feed'){
      const target=offer(this,obj)
      if(target)startInteraction(this,target,false)
      return
    }
    if(f.action==='door'||f.action==='search')startInteraction(this,obj,f.action==='door',f.label)
    if(f.action==='camper')this.openLoot(obj)
    if(f.action==='exchange')this.onPanel('exchange')
    if(f.action==='partner'){
      obj.yaw=heading(sub(this.p,obj.p));obj.speed=0
      this.onPanel('contact',obj)
    }
    if(f.action==='relay')this.activateRelay()
    if(f.action==='garage')this.onPanel('garage',{pump:obj})
    if(f.action==='sewing')this.onPanel('craft',{group:'Sewing'})
    else if(f.action==='workbench')this.onPanel('craft',{group:'Workbench'})
    if(f.action==='transit')this.onPanel('departures',obj)
    if(f.action==='fixture'){
      if(obj.type==='commandLift')return useCommandLift(this,obj)
      if(obj.type==='seat')sit(this,obj)
      else if(obj.type==='water')this.use('empty',obj)
      else if(obj.type==='shower')useShower(this,obj)
      else if(obj.type==='stove')cookInside(this,obj)
      else if(obj.type==='switch')flipSwitch(this,obj)
      else if(obj.type==='boiler'){
        if(this.hob)this.onPanel('craft',{group:'Cooking'})
      }else if(obj.type==='charger'){
        if(this.charge>=99)this.message('Torch already charged')
        else{
          this.charge=100;this.gesture={name:'Interact',length:1.043}
          this.message('Torch recharged');this.sound('light')
        }
      }else this.sleep(obj.type==='bed'?240:30)
    }
    if(f.action==='water')this.use('empty')
    if(f.action==='carjack'&&!carjack(this,obj)){
      this.message('Move to the driver’s door while the car is slow',2.3)
      this.updateContext()
      return false
    }
    if(f.action==='car'||f.action==='exit')this.drive(obj,kickstand)
    if(f.action==='build'){
      // A familiar pack shortcut must never silently change into salvage.
      if(kickstand&&salvagePart(obj)&&!expected){this.message('Choose the damaged item again');return false}
      const action=obj.type==='plot'?(obj.ripe?'Farm_Harvest':'Farm_Watering'):'Interact'
      const previous=this.gesture
      this.gesture={name:action,length:obj.type==='plot'?1.42:.73}
      if(this.useBuild(obj,kickstand)===false){
        // A full pack can leave the same item available to the next seat.
        this.gesture=previous
        this.updateContext()
        return false
      }
    }
    this.updateContext()
  }
  targetCar(){
    if(this.driving)return this.vehicles[this.driving]
    const offer=offeredChoice(this)
    const selected=offer?.action==='car'&&offer.item
    if(selected&&this.vehicles[selected.id]===selected&&this.canReachCar(selected))return selected
    const recent=departingCar(this)
    if(recent&&this.canReachCar(recent))return recent
    let best=Infinity,result=null
    for(const v of Object.values(this.vehicles)){
      if(v===selected)continue
      const d=dist2(this.p,reachPoint(v,this.p))
      if(d<=carReach2&&d<best&&this.canReachCar(v)){best=d;result=v}
    }
    return result
  }
  canReachCar(car){
    if(!car||car.motel||car.rolling||car.fall||this.board?.pickup||this.seat||this.vault||this.support||this.evading||this.swimming)return false
    if(this.driving)return car.id===this.driving
    const target=reachPoint(car,this.p)
    if(dist2(this.p,target)>carReach2||this.room&&!inGarage(this.room,this.p)||this.air||this.descent||
      !this.space.get(car.p)||Math.abs(this.y-this.space.ground(this.p,car.y))>.69)return false
    return this.space.cast(this.p,this.y+1.18,target,car.y+1.19,.055,car.id)>.976
  }
  nearbyBoots(){
    // An aimed vehicle still owns explicit boot/driver actions. A parked
    // neighbour must not disappear from the inventory when the camera turns.
    if(this.driving)return [this.bootSource()].filter(Boolean)
    const all=[]
    for(const car of Object.values(this.vehicles)){
      const boot=this.bootSource(car)
      if(boot)all.push(boot)
    }
    return all
  }
  bootSource(car=this.targetCar()){
    if(!car||!this.canReachCar(car)||!withinBootSpeed(car))return
    if(isBike(car)){
      const plan=coachPlan(car)
      return {...manifest(car),capacity:plan.capacity,p:car.p,name:carName(car)+' · '+luggageName(plan)}
    }
    return {...manifest(car),capacity:luggageLimit(car),p:add(car.p,car.u,.19-footprint(car).w*.5),
      ...shipment(car.operator,carName(car)+' · Boot')}
  }
  boot(car=this.targetCar()){
    if(!this.canReachCar(car)){this.message('Move closer to a drivable vehicle');return}
    if(!withinBootSpeed(car)){this.message(isBike(car)?'Stop to access luggage':'Stop to access the boot');return}
    const f=this.bootSource(car)
    // Keep the opened panel tied to this stationary release even if a
    // closer boot becomes the default after the feet reach the ground.
    if(departingCar(this)===car)f.release={p:this.p.slice(),yaw:this.camYaw,car:car.p.slice()}
    if(isBike(car))this.sound('pack')
    else vehicleContact(this,car,'boot',11,f.p)
    this.openLoot(f)
    return f
  }
  get carRestWarning(){
    const v=this.vehicles[this.driving]
    if(!v||this.flight||this.pilot||this.helm||this.board)return 'Get settled in the driver’s seat first'
    if(isBike(v))return 'Dismount and find a place to rest'
    if(v.tumble)return 'Right the car before sleeping'
    const trailer=linked(this,v)
    if(v.airborne||v.rolling||v.burnout||this.speed>.12||roadSpeed(v)>.12||Math.abs(v.spin)>.018||
      trailer&&roadSpeed(trailer)>.12)return 'Stop the car before sleeping'
    return ''
  }
  sleepInCar(){
    const warning=this.carRestWarning
    if(warning){this.message(warning);return 0}
    const slept=this.sleep(120)
    if(slept&&!this.dead){
      const v=this.vehicles[this.driving]
      v.v=v.lateral=v.spin=this.speed=0;this.velocity=[0,0]
      this.onSave()
    }
    return slept
  }
  serviceVehicle(item,fromBoot){
    if(item==='roadTin')return pourReserve(this,fromBoot)
    const equipment=items[item]?.vehiclePart
    if(!equipment&&!['service','fuel','wrench','cell'].includes(item))return false
    const car=fromBoot?this.vehicles[fromBoot.vehicle]:this.targetCar()
    if(!this.canReachCar(car)){this.message('Stand beside a usable vehicle');return false}
    if(car.tumble){this.message('Right the vehicle before servicing it');return false}
    if(roadSpeed(car)>.35){this.message('Stop before servicing the vehicle');return false}
    const charge=item==='cell'
    if(charge&&(!isBike(car)||!coachPlan(car).electric))return false
    if(isBike(car)){
      const p=coachPlan(car)
      if(equipment){this.message('That part fits cars only');return false}
      if(item==='fuel'&&(p.pedal||p.electric)){
        this.message(p.pedal?'Bicycles use pedal power':'Open luggage to fit a battery');return false
      }
    }
    if(equipment)return installPart(this,car,item,fromBoot)
    const tyre=item==='service'?worstTyre(car):-1
    const patch=item==='wrench',repair=item!=='fuel'&&!charge,key=repair?'hp':'fuel'
    if(patch){
      if(!this.bag.wrench){this.message('Carry a workshop wrench');return false}
      if(car.hp>=65){this.message('Use a repair kit above 65% condition');return false}
      if(!this.bag.scrap&&!fromBoot){this.message('One scrap required');return false}
      item='scrap'
    }
    if(tyre<0&&car[key]>=99.5){this.message(charge?'Battery full':repair?'Vehicle already in good condition':'Tank already full');return false}
    const boot=this.cache['boot/'+car.id]
    if(this.bag[item])this.give(item,-1)
    else if(fromBoot&&boot?.[item])change(boot,item,-1)
    else{this.message(charge?'Requires a battery':patch?'One scrap required':repair?'Requires a vehicle repair kit':'Requires a fuel can');return false}
    if(tyre>=0)restoreTyre(car,tyre)
    car.modified=true
    car[key]=charge?100:patch?Math.min(65,car.hp+wrenchGain(this.skill('drive'))):Math.min(100,car[key]+(repair?45:44))
    if(repair&&car.dents)car.dents=car.dents.map(n=>car.hp===100?0:Math.max(0,n-(patch?.115:.416)))
    this.train('drive',repair?3:1)
    if(!this.driving)this.gesture={name:'Fixing_Kneeling',length:1.16}
    vehicleContact(this,car,charge?'light':repair?'craft':'pour',charge?3:repair?14:5.4)
    this.message(charge?'Battery recharged':(repair?'Condition  ·  '+Math.round(car.hp):'Fuel  ·  '+fuelPercent(car))+'%')
    this.updateContext()
    return true
  }
  signal(){
    if(this.driving){
      if(this.hornUntil>this.time)return
      this.hornUntil=this.time+.93
      const v=this.vehicles[this.driving]
      if(isPedal(v)){
        this.horde.report(this.p,27,1.7);this.sound('cycleBell')
      }else{
        const twin=v.airhorn
        this.horde.report(this.p,twin?186:119,twin?5:4)
        this.sound(isBike(v)?'bikeHorn':twin?'airhorn':'horn');this.message(twin?'Twin air horns':'Sounded horn',1.36)
      }
    }else{
      this.horde.report(this.p,74,2);this.sound('call');this.message('Called out')
    }
    if(this.mode==='horde')signalBreakout(this)
  }
  toggleLight(high=false){
    if(this.driving){
      const car=this.vehicles[this.driving]
      if(car.tumble)return
      if(high){
        car.highBeam=!car.highBeam||!car.headlights
        car.headlights=true
      }else{
        car.headlights=!car.headlights
        car.highBeam=false
      }
      this.message(!car.headlights?'Headlights off':car.highBeam?'High beams':'Headlights on',1.45)
    }else this.torch=this.charge>0&&!this.torch
    this.sound('light')
  }
  drive(v,kickstand=false,recovered=false,recoveryExit){
    if(!v||this.dead||this.health<=0)return
    const bike=isBike(v)&&coachPlan(v)
    if(this.driving){
      if(v.id!==this.driving)return
      if(bike&&!withinExitSpeed(v)){this.message('Brake to a stop before dismounting');return}
      if(v.tumble&&(!v.tumble.rest||roadSpeed(v)>.12)){this.message('Wait for the vehicle to stop');return}
      if(!withinExitSpeed(v)||v.airborne){this.message('Stop before getting out');return}
      const stand=bike.pedal&&!recoveryExit&&bicycleParking(this,v)
      const pair=hasRider(this,v)
      const undo=!recoveryExit&&!kickstand&&(!pair||this.partner?.approach)&&turnBack(this,v,this.board)
      const door=!recoveryExit&&!undo&&(bike?dismountParty(this,v,stand,pair):exitRoute(this,v,{pair,other:kickstand}))
      const spot=recoveryExit??(undo?undo.p:door?.p)
      if(!spot){this.message((bike?'No room to dismount':'Doors blocked')+' · Move or try Stuck? in Pause',4);return}
      resetCar(v);v.headlights=v.highBeam=false;v.parked=true;this.velocity=[0,0]
      this.driving=null;this.p=spot;this.speed=0;this.y=this.space.ground(spot,v.y)
      this.board=recoveryExit||v.tumble?null:undo||(bike?mountBike(this,v,true):boarding(this,v,true,door))
      if(undo){
        this.yaw=undo.yaw;this.camYaw=undo.camYaw
        if(undo.tilt)this.pitch+=undo.tilt
      }
      if(pair){
        leavePartnerSeat(this,v,door?.rider)
        this.releaseRider?.(v,door?.rider,spot)
      }
      if(bike&&!undo){
        this.sprint=false
        if(stand)walkFromStand(this,stand)
        else if(!kickstand)letGo(this,v,this.board?this.board.duration*.91:0)
        if(v.fall)this.releasedBike={id:v.id,origin:spot.slice(),time:this.time,yaw:this.camYaw}
      }
    }else{
      if(!this.canReachCar(v))return
      if(v.tumble){recoverVehicle(this,v);return}
      const hand=bike&&kickstand&&handPlan(this,v,bike)
      if(typeof hand==='string'){this.message(hand);return}
      if(!hand&&(v.hp<=0||!bike.pedal&&v.fuel<=0)){this.boot(v);return}
      if(bike&&(v.tip||hand)){
        const board=mountBike(this,v,false,null,hand)
        if(!board){this.message('Make room beside the bike to lift it');return}
        cancelField(this);this.melee.reset(this)
        this.rideBoard=null;this.board=board;this.speed=this.volume=0;this.velocity=[0,0]
        this.crouch=this.sprint=this.focus=this.firstPerson=false
        if(hand)holdBike(this,v,board,cancelLift)
        v.modified=true
        this.updateContext()
        return
      }
      const resume=!recovered&&reenter(this,v,this.board)
      let pose=resume||null
      if(!recovered&&!resume){
        if(bike){
          const door=bike.sidecar?entryRoute(this,v):null
          const saddle=(!bike.sidecar||door)&&saddleRoute(this,v,false,door)
          if(!saddle&&!door?.inside){this.message('Make room on the saddle side',3);return}
          if(!quickMount(this))pose=saddle
        }else{
          const door=entryRoute(this,v)
          if(!door){this.message('No clear route to a door · Try the other side',3);return}
          pose=boarding(this,v,false,door)
        }
      }
      loadCargo(this,v)
      this.rideBoard=null;this.board=pose
      if(!bike)shedCargo(this,v)
      if(bike){
        if(resume)this.pitch-=resume.tilt||0
        else{
          const pitch=this.cockpit?.174:.189
          if(this.board)this.board.tilt=this.pitch-pitch
          this.pitch=pitch
        }
        v.gear=v.manual||1
        this.message(bike.pedal?'Mounted · Pedal to pick up speed':'Mounted · Apply throttle to pull away',3)
      }
      if(v.incident){delete v.incident;v.signal=0}
      claimRoadCar(this,v)
      v.parked=false;v.headlights=this.dark||this.torch
      this.torch=false;this.focus=false;this.sprint=false
      v.modified=true;this.driving=v.id;this.p=v.p.slice();this.y=v.y;this.yaw=v.yaw
      this.speed=roadSpeed(v)
      this.camYaw=resume?(resume.returnYaw??resume.camYaw):v.yaw
      this.crouch=this.air=false;this.evading=null;this.vertical=0;this.velocity=[0,0]
    }
    if(this.mode==='horde')breakoutRide(this,v,bike&&recovered)
    logDrive(this,v)
    const t=linked(this,v)
    if(t){t.modified=true;settleCaravan(this.space,t,v)}
    noteTapes(this)
    this.volume=0
    if(bike){
      const ignition=this.driving&&!bike.pedal&&!bike.electric
      vehicleContact(this,v,ignition?'bikeStart':'mountBike',ignition?0:bike.pedal?3:6)
    }else if(!this.board)vehicleContact(this,v,'carClose',17)
    this.reindex()
  }
  getawayPursuit(v,first){getawayPursuit(this,v,first)}
  getawayDriverOut(v,pose,kind,hp,visitor=false){
    this.raids.driverOut(v,pose,kind,hp,visitor)
  }
  damageCar(n,kind='impact',from){
    const v=this.vehicles[this.driving]
    if(!v)return
    const before=v.hp
    v.hp=Math.max(0,v.hp-n*(carSpec(v).damageScale??1))
    if(kind!=='impact'||before-v.hp>=1||!v.hp)incomingHit(this,kind,from,before-v.hp)
    if(!v.hp){v.load=0;v.headlights=false}
  }
  motor(input,dt){
    if(this.serverReplica&&this.motionHistory?.motor?.(this,input,dt))return
    const car=this.vehicles[this.driving],hp=car?.hp,fuel=car?.fuel
    driveStep(this,input,dt)
    if(car&&(car.hp<=0||car.fuel<1))roadAlert(this,car,hp,fuel)
  }
  get staminaLimit(){return 54+this.energy*.46}
  evade(code){
    if(this.seat||this.vault||this.air||this.swimming||this.driving||this.stamina<18||this.evading||this.time<this.evadeAgain)return false
    const v={KeyW:[0,'Forward'],KeyS:[Math.PI,'Backward'],KeyD:[Math.PI/2,'Right'],KeyA:[-Math.PI/2,'Left']}[code]
    if(!v)return false
    cancelField(this)
    this.evading={u:facing(this.camYaw+v[0]),clip:'Dodge_'+v[1],progress:0}
    this.stamina-=18;this.evadeAgain=this.time+.94;this.crouch=false;this.sprint=false
    this.melee.reset(this);this.cooldown=0
    this.sound('dodge');footImpact(this,12)
    return true
  }
  dodge(dt){
    const f=this.evading
    const next=Math.min(1,f.progress+dt/.43)
    // Integrate the easing curve over this frame. Collision resolution is
    // identical to running, including when a frame arrives late.
    const delta=2.27*(Math.cos(Math.PI*f.progress)-Math.cos(Math.PI*next))*.5
    this.yaw+=turn(this.yaw,this.camYaw)*Math.min(1,dt*16)
    const offset=f.u.map(x=>x*delta)
    let p=this.support?deckMove(this.space,this,offset,this.y,.334,1.54):this.space.move(this.p,offset,this.y,.334,1.54,null,this)
    p=aroundRaiders(this,this.p,p,1.54)
    if(this.descent){this.evading=null;landStep(this,dt);return}
    const path=dist(p,this.p)
    this.p=p;this.stats.distance+=path
    this.speed=path/dt;this.volume=0;this.velocity=[0,0]
    this.y=this.support?deckFloor(this.space,this):decay(this.y,this.footing(dt),24,dt)
    f.progress=next
    if(next===1&&!this.swimming){footImpact(this,16);this.footfall(this.p,1,undefined,.96)}
    if(next===1||this.swimming)this.evading=null
  }
  footfall(p,side=1,tread,force){
    const {type,road,deck,covered,metro}=footSurface(this,p,tread)
    const soft=this.speed>0&&this.speed<(this.crouch?.86:1.66)
    const gain=force??(this.crouch?(this.sprint?.59:soft?.23:.33):this.speed>4?1.12:soft?.54:.83)
    if(this.support||metro){this.sound(type,p,gain*(this.support?1.09:1.04),this.y);return}
    const dust=!covered&&type==='step'&&this.wet<.29&&this.speed>1.52&&road?.feature?.tags&&
      isLooseRoad(road.feature.tags,road.feature.roadSurface)&&road.d<roadWidth(road.feature.tags)*.5
    if(dust||type==='splash'||type==='snow'){
      const angle=this.yaw+side*.075
      const y=deck??printHeight(this,p)
      this.tracks.push({p,side,y,angle,type:dust?'dust':type,t:this.time,clock:this.clock,
        sx:printHeight(this,add(p,right(angle),.079))-y,sz:printHeight(this,add(p,facing(angle),.182))-y})
    }else if(covered&&!tread){
      const print=dampPrint(this,p,side)
      if(print)this.tracks.push(print)
    }
    if(this.tracks.length>42)this.tracks.shift()
    this.sound(type,p,gain,this.y)
  }
  footing(dt){
    const floor=immersion(this,dt)
    return Math.max(floor,this.space.topAt(this.p,this.y+.024))
  }
  walk(input,dt){
    // A failed shot cannot cancel an interaction. Spend through the same
    // guarded path as a dedicated seat, before this tick's contact marker.
    const reachShot=this.interaction&&this.equip.gun&&(input.hit||input.tap)
    if(reachShot)this.horde.shoot()
    if(this.interaction&&interactionStep(this,input,dt))return
    if(this.seat){restStep(this,input,dt);if(!this.seat)this.updateContext();return}
    if(this.vault){vaultStep(this,dt);return}
    if(this.descent){landStep(this,dt);return}
    if(input.jump&&this.focus)this.evade(input.a?'KeyA':input.d?'KeyD':input.w?'KeyW':'KeyS')
    if(this.evading){this.dodge(dt);return}
    const a=Number(input.w)-Number(input.s),b=Number(input.d)-Number(input.a)
    const motion=unit(add(facing(this.camYaw).map(x=>a*x),right(this.camYaw),b))
    if(input.jump&&!this.air&&!this.focus&&this.stamina>=18){
      const plan=this.swimming?planLadder(this):!this.crouch&&planStep(this,a||b?motion:facing(this.camYaw))
      if(plan){startVault(this,plan);vaultStep(this,dt);return}
    }
    let vel=0
    if(this.stamina<2)this.exhausted=true
    if(this.stamina>21)this.exhausted=false
    const run=this.sprint=!!(input.run&&(a||b)&&!this.attack&&!this.exhausted&&!this.swimming&&!this.focus)
    if(a||b){
      if(this.swimming)vel=swimSpeed(this.immersion)
      else if(this.crouch)vel=run?CROUCH_RUN_SPEED:input.slow?CREEP_SPEED:CROUCH_SPEED
      else vel=run?RUN_SPEED:input.slow?1.48:WALK_SPEED
      vel*=mobility(this)
      if(this.focus)vel*=.62
      vel*=1-this.horde.tangle
      if(this.attack>.35)vel*=a<0?.59:.311
      const turnTo=this.focus||this.cooldown>0?this.camYaw:heading(motion)
      if(!this.attack)this.yaw+=turn(this.yaw,turnTo)*Math.min(1,dt*14)
      if(run)exert(this,dt)
      else if(this.crouch)this.train('stealth',dt*.19)
    }
    const regen=this.focus&&!this.equip.gun?.328:1
    if(!run&&this.attack<=0&&!this.air)this.stamina=Math.min(this.staminaLimit,this.stamina+dt*(vel?7.3:15)*regen*staminaRecovery(this))
    if(!this.attack&&(this.focus||this.cooldown>0))this.yaw+=turn(this.yaw,this.camYaw)*Math.min(1,dt*14)
    const afloat=this.swimming&&!this.air&&!this.support
    this.motionHistory?.stride(motion,vel,this.air,this.attack,afloat)
    stride(this.velocity,motion,vel,this.air,this.attack,dt)
    const previous=this.p,grounded=!this.air&&!this.swimming
    const delta=this.melee.motion(this,this.velocity.map(x=>x*dt),input)
    if(afloat)carrySwimmer(this.space,previous,delta,dt)
    const h=this.crouch?1.24:1.74
    this.p=this.support?deckMove(this.space,this,delta,this.y,.33,h):this.space.move(previous,delta,this.y,.33,h,null,a||b?this:null)
    this.p=aroundRaiders(this,previous,this.p,h)
    if(this.descent){landStep(this,dt);return}
    const path=dist(previous,this.p)
    this.speed=path/dt;this.stats.distance+=path
    const ground=this.support?deckFloor(this.space,this):this.footing(dt)
    if(input.jump&&!this.air&&!this.crouch&&!this.swimming&&this.stamina>17&&!(this.room?.stairs&&inWell(this.room.stairs,this.p,.3))){
      footImpact(this,run?16:9)
      this.air=true;this.vertical=4.08;this.stamina-=14;this.sound('jump')
    }
    if(!this.air&&!this.support&&!this.swimming&&this.y-ground>.23&&
      (this.space.topAt(previous,this.y+.024)>ground+.2||this.space.rooftop(previous,this.y))){
      this.air=true;this.vertical=0
    }
    if(this.air){
      this.vertical-=12.25*dt;this.y+=this.vertical*dt
      const limit=Math.min(headroom(this.room),this.space.ceiling(this.p,this.y-this.vertical*dt,.33)-h)
      if(this.vertical>0&&this.y>limit){
        this.y=Math.max(ground,limit);this.vertical=0
      }
      if(this.y<=ground){
        const impact=clamp(-this.vertical,0,9)
        this.air=false;this.y=ground;this.vertical=0
        if(this.swimming)splash(this,ground+this.immersion*.89,13+impact*1.6,'swim')
        else{
          footImpact(this,9+impact*2)
          this.sound('landing',this.p,.55+impact*.11,this.y)
        }
      }
    }else this.y=this.support?ground:decay(this.y,ground,26,dt)
    groundStep(this,previous,this.p,delta,grounded&&!this.air&&!this.swimming&&!this.melee.active)
    this.volume=walkingNoise(this,input.slow,a||b)
    if(afloat&&this.swimming){
      // Stroke against the water. A current alone can carry a motionless
      // survivor, and a swimmer working upstream can hold still on the map.
      this.foot+=Math.min(2.1,Math.hypot(...this.velocity))*dt
      if(this.foot>=1.12){this.foot-=1.12;splash(this,ground+this.immersion*.89,9+this.immersion*4)}
    }
    if(this.swimming&&this.attack)this.melee.reset(this)
    if(!reachShot&&(input.hit||input.tap)&&this.equip.gun)this.horde.shoot()
  }
  bite(z,contactPoint=z.p){
    // A relay guest may still see an interpolated pose. Judge the guard
    // from the same contact sample used for cover, damage and direction.
    const contact=this.melee.guardContact(this,z,contactPoint)
    if(this.melee.block(this,z,contact,contactPoint)){
      incomingHit(this,contact,contactPoint)
      return
    }
    if(this.benchmark||this.mode==='explore'||this.evading&&this.evading.progress>.13&&this.evading.progress<.8)return
    const r=random(hash(z.id,++this.serial))
    const armored=torsoGuard(this.equip)>0
    const mitigation=protection(this.equip)
    hurtSurvivor(this,r(6.2,11.5)*(1-mitigation),'Infected attack',contactPoint,z.outfit,contact)
    biteOutfit(this)
    this.pain=Math.min(100,this.pain+6);this.mood=Math.max(0,this.mood-4)
    if(r()<(armored?.08:.22))this.bleed=Math.min(4,this.bleed+1)
    if(r()<.15)this.infection=Math.min(100,this.infection+9)
    if(this.health>0)injury(this,r())
    this.damage=1;this.stagger=.46;this.sound('hurt')
  }
  bash(z){
    if(!(z.hp>0)||z.dead||!this.space.get(z.p))return
    const b=this.structures.find(o=>['board','wall'].includes(o.type)&&campContact(this,o,z,'blow'))
    if(b){
      b.hp-=17
      if(b.hp<=0){this.removeBuild(b,false,z.id);this.message('A barricade gave way')}
      else this.sound('bash',b.p,1,(b.y??this.space.height(b.p))+1.16)
      return
    }
    const y=z.floorY??z.y??this.space.height(z.p),actor={p:z.p,y}
    for(const d of nearbyDoors(this.space,actor,1.76))if(!this.space.open.has(d.id)&&!this.space.blocked.has(d.id)){
      if(d.pocket?!canReachPanel(this.space,actor,d,false):Math.abs(d.y-y)>1.8||
        this.space.cast(z.p,y+1,d.p,d.y+1,.022,d)<.995)continue
      this.doorDamage[d.id]=(this.doorDamage[d.id]||0)+1;this.sound('bash',d.p,1,d.y+1.16)
      if(this.doorDamage[d.id]>=4){
        this.space.open.add(d.id);this.navVersion++
        this.doorTimers[d.id]={from:doorPhase(this,d.id,false),to:1,until:this.time+.255,length:.255}
        this.sound('doorBreak',d.p,1,d.y+1.16)
        impactNoise(this,d.p,d.y,28,{world:true,instigator:z.id})
      }
      return
    }
  }
  die(){
    if(this.dead)return
    if(this.mode==='horde'&&this.health<=0&&!this.round.cleared&&this.round.series?.timing)
      this.round.series.timing.hit??=this.time-this.round.start
    cancelLift(this)
    secureBoat(this)
    leaveMount(this)
    clearRoadWork(this)
    this.dead=true;this.deathTime=this.time;this.board=this.rideBoard=this.interaction=this.seat=this.evading=null;this.speed=0
    cancelField(this);this.stagger=0;this.melee.reset(this);this.sound('death');this.onDead()
  }
  update(dt,input){
    // Only a rejected player move marks the frame. A pending sector in
    // another direction, a parked car or a blocked NPC is not a delay.
    this.waitingTerrain=null
    if(this.needsRally)return
    if(this.fallingBikes.size&&!this.serverReplica)fallingBikes(this,dt)
    if(this.closingPanels.size&&!this.serverReplica)guardPassages(this)
    if(this.glasses&&(this.dead||this.flight||this.stagger>.01||this.air||!this.bag.binoculars&&!this.bag.keeper))this.glasses=0
    if(!this.serverReplica){
      if(this.tipping.size)settleBreaks(this)
      if(this.leaks.size)updateLeaks(this)
      if(this.tossing.size)landProps(this)
    }
    if(this.health<=0&&!this.dead)this.die()
    if(this.roadWork)stepRoadWork(this,dt,input,continueRecovery)
    if(this.dead){
      this.time+=dt
      if(this.time-this.deathTime>=1.83&&!this.debriefed){
        this.debriefed=true;this.onPanel('death')
      }
      return
    }
    if(this.flight){
      if(!this.serverReplica)tickWeather(this,dt)
      fly(this,dt,input)
      if(this.mode==='horde')trackSeries(this,dt)
      if(!this.serverReplica)this.wildlife.update(this,dt)
      return
    }
    this.time+=dt;this.tick++
    let weatherStep
    if(!this.serverReplica){
      if(!this.trafficReplica)this.traffic.update(this,dt)
      const before=this.clock
      weatherStep=tickWeather(this,dt)
      if(this.gathering?.active)updateGathering(this)
      if(this.nightfall)shelterBell(this,before)
    }else this.traffic.advanceReplica(dt)
    if(this.dead)return
    if(this.human)advanceAppearance(this,dt,weatherStep)
    if(this.rideBoard)tickPassengerBoard(this,input,dt)
    // The seat follows its driver's chassis. Only needs and world time run
    // for this survivor until the car stops and a safe exit is available.
    if(this.passenger)return
    if(this.heldItem&&!validHeld(this.heldItem,this.bag,this.equip))this.clearHands()
    if(!this.driving&&!this.helm&&!this.pilot)input=handInput(this,input,dt)
    this.damage=Math.max(0,this.damage-dt*1.9);this.stagger=Math.max(0,this.stagger-dt*2.3)
    this.cooldown=Math.max(0,this.cooldown-dt)
    this.effects.update(this,dt)
    driftBoats(this,dt)
    if(!this.pilot&&!this.helm){
      // Give the attack edge to combat in this tick, including a tap that
      // began and ended while a hand was on its way to the handle.
      if(this.interaction&&!this.equip.gun&&(input.hit||input.tap||input.shove))cancelInteraction(this)
      updateField(this,dt,input)
      this.melee.update(this,input,dt)
    }
    if(this.driving){
      if(!this.roadClock)trackDrive(this,this.vehicles[this.driving],0)
      this.motor(input,dt)
    }
    else{
      if(this.pilot)aircraftStep(this,input,dt)
      else if(this.helm)helmStep(this,input,dt)
      else if(!this.board?.pickup)this.walk(input,dt)
      if(this.dead)return
      if(this.rolling.size&&!this.serverReplica){
        const n=Math.ceil(dt*120)
        const capture=coastRecording(this,dt,n)
        for(let i=0;i<n;i++){
          looseStep(this,dt/n)
          if(capture)captureStep(capture,this,capture.car)
        }
      }
    }
    if(this.pilot||this.driving||this.gunner)mountedStep(this,input,dt)
    // A dedicated client predicts local motion for responsiveness. The
    // server owns NPCs, needs, mission progression and physical world changes.
    if(this.serverReplica){
      if(this.attack>0)this.horde.impact()
      if(this.board)tickBoard(this,input,dt)
      this.updateGuidance()
      return
    }
    if(this.partner&&!this.pilot?.crew&&!this.helm?.crew)updatePartner(this,dt)
    this.raids.update(dt)
    this.horde.update(dt)
    if(this.mode==='horde')trackSeries(this,dt)
    if(this.driving||this.roadClock)trackDrive(this,this.vehicles[this.driving],dt)
    this.wildlife.update(this,dt)
    if(this.board)tickBoard(this,input,dt)
    const m=this.mission
    if(m?.phase===relayStages.defend&&holdingSignal(this)){
      m.timer-=dt
      if(!m.half&&m.timer<relayDefence.secondWaveAt){m.half=true;this.relayWave();this.sound('radio')}
      if(m.timer<=0){m.phase=relayStages.answer;this.message('Incoming broadcast');this.sound('radio')}
    }
    if(this.tick%61===0)for(const id in this.doorTimers)if(this.doorTimers[id].until<this.time)delete this.doorTimers[id]
    if(this.tick%4===0){
      this.updateContext()
      for(const s of this.structures)if(s.type==='snare'&&(!this.otherSimulation||!this.otherSimulation.has(s))){
        triggerSnare(this,s)
      }
    }
    this.updateGuidance()
    if(this.health<=0)this.die()
    else if(this.mode==='horde'&&!this.benchmark&&this.ready&&this.round.size>0&&!this.round.cleared&&!this.horde.count){
      this.round.cleared=true;this.round.duration=this.time-this.round.start
      finishSeries(this)
      this.sound('radio');this.onSave();this.onPanel('victory')
    }else if(this.time>this.saveClock+17){this.saveClock=this.time;this.onSave()}
  }
  updateGuidance(){
    if(this.routePlan?.ground==='gather'&&!activePick(this))endGatherWalk(this)
    // Dedicated clients keep their own itinerary. Wait for the server
    // to finish the dismount and confirm the bike was parked here.
    if(this.serverReplica&&this.route){
      const plan=currentJourney(this)
      if(plan?.legs[plan.cursor].role==='park'){
        if(this.driving)plan.bike=this.driving
        else if(!this.board&&!this.passenger&&plan.bike){
          const v=this.vehicles[plan.bike]
          if(v?.parked&&dist2(this.p,v.p)<3**2)walkFromStand(this,bicycleParking(this,v))
        }
      }
    }
    if(this.marker&&this.routePlan?.meeting&&this.routePlan.p===this.route){
      this.navigator=null
      if(this.directions?.meeting!==this.routePlan.meeting||this.tick%4===0){
        this.directions=stairCue(this)
        if(!this.directions)this.route=this.routePlan=null
      }
    }else if(this.route?.length>=2&&this.marker){
      const changed=this.navigator?.path!==this.route
      if(changed){
        const plan=this.routePlan?.p===this.route?this.routePlan:null
        this.navigator=new Navigation(this.route,plan?.roadbook,plan?.upperRoads)
      }
      if(changed||this.tick%9===0){
        const road=this.navigator.lanes?upperRoadAt(this):undefined
        this.directions=boardingGuide(this,this.navigator.guide(this.p,this.driving,this.vehicles?.[this.driving]?.u,road))
        if(this.room?.door&&this.space.room(this.marker)?.id!==this.room.id){
          this.directions.next=this.room.door;this.directions.arrow='↥'
          this.directions.preview=this.directions.bearing=false
          this.directions.text='Exit · '+readableDistance(dist(this.p,this.room.door))
        }
      }
    }else{
      this.navigator=null
      this.directions=boardingGuide(this,null)
    }
    if(atDestination(this)){
      const site=this.routePlan?.p===this.route&&this.routePlan?.ground
      if(site==='road')this.message(roadArrival(this,this.routePlan),5.5,'road')
      else if(site==='district')this.message('Visited district · reserved ground')
      else if(site==='gather')this.message(gatherArrival(this,keyName('journal')),5.5)
      else this.message(site?'Check the ground · '+keyName('journal')+' → '+(site==='post'?'Posts':'Camp workbench'):'Waypoint reached')
      this.marker=null;this.route=this.directions=null
    }
  }
  renderObjects(){
    const out=[]
    if(this.mission&&dist2(this.mission.tower,this.p)<270**2)out.push({id:'relay',type:'tower',p:this.mission.tower,u:[1,0],y:this.mission.y})
    for(const b of visibleCamp(this))out.push(b)
    fruiting(this,out)
    for(const d of this.drops)if((!this.cache[d.id]||Object.keys(this.cache[d.id]).length)&&d.kind!=='infected'&&
      !(d.kind==='raider'&&this.raids.actors.has(d.id.slice(5)))&&
      !(d.kind==='carcass'&&this.wildlife.animals.some(a=>a.down&&a.id===(d.animal||d.cow)?.id)))
      out.push({...d,y:d.y-.12,u:[1,0],type:'dropped',loose:looseId(this,d)})
    return out
  }
}
