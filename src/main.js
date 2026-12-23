import {waitAtStop,pinMeeting} from './reunion.js'
import {GraphicsRecovery} from './graphics-recovery.js'
import {LoadControl,launchDraft,prepareView,stageHud,startAgain,loadProblem} from './load-control.js'
import {cancelChoice,cycleChoice,choiceIntent} from './interaction-choice.js'
import {parseSurvivor,starterLook,starterSelection,saveStarterLook} from './wardrobe/identity.js'
import {outfits} from './survivor.js'
import {landingIssue} from './arrival.js'
import {recoveryPlan,recoverSurvivor} from './recovery.js'
import {confirmCamp,refreshCamp,isCampItem} from './camp-plan.js'
import {maxBatch} from './craft-plan.js'
import {confirmCraft} from './assembly.js'
import {editList} from './shopping.js'
import {confirmReclaim} from './reclaim.js'
import {recipeFor,followRecipe,previousRecipe,revealRecipe} from './recipe-panel.js'
import {fieldAction} from './field-log.js'
import {changeRule,standardRules} from './world-rules.js'
import {closeExpedition,expeditionAction} from './expedition.js'
import {herdAction} from './husbandry.js'
import {shelterAction} from './shelter-care.js'
import {pocketLink} from './stock/pocket-guide.js'
import {unpick,unpickLots} from './wardrobe/unpick.js'
import {applyPrint,printFabric} from './wardrobe/printing.js'
import {garmentAction} from './garment-care.js'
import {closetAction,closetInput} from './wardrobe/closet.js'
import {tradeAction} from './trade-school.js'
import {previewPack,readPackFile,packAction,downloadPack,showPackResult} from './trail-library.js'
import {recoverVehicle} from './rollover.js'
import {salvageWheel,toggleTelemetry} from './motor-service.js'
import {motorAction,motorInput,openStudioBuild} from './motor-panel.js'
import {boatAction,boatInput} from './boats/book.js'
import {hideBoatStage} from './boats/preview.js'
import {itemStudyState,endItemStudy} from './item-study.js'
import {studioFragment} from './studio-links.js'
import {extendDirectory,shopPage} from './directory-panel.js'
import {couple} from './tow.js'
import {shiftGear} from './gearbox.js'
import {DriverInput} from './drive-input.js'
import {PlayClock,input,discardControls} from './play-clock.js'
import {GamePointer,reconcileMouse,bindHudTaps} from './game-pointer.js'
import {CoopSession,inviteRoom} from './coop-session.js'
import {menuAction,keyAction} from './server-actions.js'
import {FrameTimes} from './frame-times.js'
import {drawFlightStick} from './aircraft-hud.js'
import {seaTrial,startTrial} from './boats/launch.js'
import {helmKey,padHelm} from './boats/controls.js'
import {aircraftKey,movedPlanes} from './aircraft.js'
import {campSource} from './caravan.js'
import {powerFridge} from './household.js'
import {benchCommand} from './workshop.js'
import {atPump,serviceBay,depotCoats} from './garage.js'
import {indicate} from './vehicle-electrics.js'
import {remoteSignal,retune} from './relay.js'
import {showGarageStage} from './garage-stage.js'
import {showPackStage} from './pack-stage.js'
import {defaultCombatKit,switchGun} from './field-kit.js'
import {actionKeys,useAction,quickAid,riskyShortcut} from './action-bar.js'
import {chooseAmount} from './quantity.js'
import {moveAmount,takeContainer} from './transfer-plan.js'
import {putOnSet} from './wardrobe/dressing.js'
import {rememberGuide,rememberPanel,rememberSettings,restorePanel,cyclePanel,watchOverflow} from './panel-focus.js'
import {bindings} from './key-bindings.js'
import {editKeys} from './key-editor.js'
import {controlActions} from './control-actions.js'
import {HeldKeys,playContext,menuContext,menuActionFor,navigateMenu,journalClickGuard,cancelClickGuard,launchRepeat,commandEvent} from './input-keys.js'
import {editAction} from './inventory.js'
import {holdFocus,liftFocus,pressFocus,releaseFocus,reloadField,toggleAim} from './field-state.js'
import {dodgeDirection,doubleDodge,effortDefaults,loadEffort} from './effort.js'
import {Fitting} from './fitting.js'
import {deckCommand} from './recordings.js'
import {turnDeck,tuneDeck} from './tapes-panel.js'
import {souvenirIds} from './souvenirs.js'
import {alarmSetting,journalPoint} from './finds.js'
import {inJournal} from './stock/parcels.js'
import {dressingChoice,personalAction} from './wellbeing.js'
import {finishHome} from './unfinished.js'
import {animalPin} from './observations.js'
import {zoomGlasses,lookThrough,markView} from './optics.js'
import {gunSight} from './weapon-design.js'
import {checkout} from './stock/checkout.js'
import {countersNearby,exchange} from './trade.js'
import {Photo} from './photo.js'
import {View} from './renderer.js'
import {Generator} from './files.js'
import {loadRing,SectorStream,sectorWorkers} from './sector-stream.js'
import {Game} from './game.js'
import {Atlas} from './map.js'
import {panel,modes,updateSaveStep,seedLinkWarning} from './panels.js'
import {Sound} from './audio.js'
import {showCaptions} from './captions.js'
import {mixDefaults} from './audio-mixer.js'
import {embers,mainMenu,drawHud,drawReticle,loading,wakeControls,$,update} from './hud.js'
import {esc,icon,identifier} from './icons.js'
import {inspectionPoint} from './inspection.js'
import {viewSeed} from '../Elsewhere/app/view-link.js'
import {readLocation,unrecognisedLocation} from './location.js'
import {onObservationDeck} from './levels.js'
import {panoramaOrigin,needsPanorama} from './panorama.js'
import {FlightSurvey} from './flight-survey.js'
import {canTravel,changeLevel} from './transit.js'
import {atlasRoute,journeyChange} from './itinerary.js'
import {startTrainTrip} from './train-trip.js'
import {moveTo,returnTicket,startingSectors} from './travel-load.js'
import {randomSeed} from './spawn.js'
import {checkRuntime,inspectRuntime,diagnosticReport} from './runtime.js'
import {toggleFlight,changeFlightSpeed,recall,beginFlightView,flightURL} from './flight.js'
import {benchmarkCamera,takeCamera,interiorRun,positionInterior,visitRun,positionVisit} from './benchmark-camera.js'
import {openMetroPicker,chooseMetro,selectedMetro} from './underworld-visits.js'
import {encounters,chooseEncounter,unpinEncounter,needsPursuit,encounterSlot} from './encounter-visits.js'
import {GraphicsProbe} from './gpu-probe.js'
import {PerformanceTrace,exportTrace} from './performance-trace.js'
import {partnerRig,speak} from './company.js'
import {TAU,clamp,dist,pad2,facing,heading,sub} from './geo.js'
import {displayDefaults,loadDisplay,applyDisplay} from './display-options.js'
const defaults={...displayDefaults,...effortDefaults,quality:2,brightness:1,fov:57,adaptive:true,adaptiveEffects:true,blood:true,sensitivity:1,captureMouse:true,flightMouse:1,hints:true,fadeControls:true,minimap:true,fps:false,music:true,volume:.52,mute:false,...mixDefaults}
import {districtKey} from './district-cards.js'
import {postcards,tripState,browseAlbum,openAlbum} from './postcards.js'
import {surveyStart} from './formation-cards.js'
import {Records,runId,backupFilename} from './saves.js'
import {downloadJSON,downloadNotice,copyText,fullscreen} from './browser-actions.js'
import {panelRequest,backupBody,exportProblem,stopRun,saveLocal,retryRun,claimRun,copyRun,openRun,deleteRun,readBackup,validateLocalRun} from './run-session.js'
import {importName,localStamp,worldTime} from './save-status.js'
const lookKey='elsewhere-3d.starter-look'
const optionKey='elsewhere-3d.options'
const walkKey='elsewhere-3d.walkShown'
const read=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))||fallback}catch{return fallback}}
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}

const readStarterLook=()=>starterLook(read(lookKey,null),outfits)
const canvas=$('game')
import {menuImages} from './image-recovery.js'
menuImages(GAME_FILES,document.documentElement.style)
class App{
  constructor(){
    this.graphics=new GraphicsRecovery()
    this.progress=new LoadControl($('cancelLoad'))
    const params=new URLSearchParams(location.search)
    try{sessionStorage.removeItem('elsewhere-load')}catch{}
    this.wheel=new DriverInput()
    this.pointer=new GamePointer(canvas)
    this.dragOnly=params.get('capture')==='off'
    this.sampleGraphics=params.get('profile')==='gpu'
    const savedOptions=read(optionKey,{})
    bindings.load(savedOptions.keyboard)
    this.settings={...defaults,...loadDisplay(savedOptions),...loadEffort(savedOptions),keyboard:bindings.save()}
    const preference=matchMedia('(prefers-reduced-motion: reduce)')
    this.applyDisplay=()=>applyDisplay(this.settings,preference.matches,document.documentElement)
    this.applyDisplay()
    preference.addEventListener('change',()=>{
      this.applyDisplay()
      if(this.fitting)this.fitting.force=true
      this.photo?.change()
    })
    this.saved=null
    this.records=new Records()
    this.runtime=inspectRuntime(globalThis,canvas)
    this.checked=checkRuntime(globalThis,canvas,this.records,this.runtime).then(result=>{
      this.runtimeNotice()
      return result
    })
    this.prepareSaves()
    this.panelId='';this.game=null;this.playing=false;this.loading=false
    this.audio=new Sound(this.settings);this.atlas=new Atlas(this)
    this.audio.onNotice=warning=>{
      const status=$('soundStatus'),button=$('retrySound')
      if(!status||!button)return
      if(!warning&&document.activeElement===button)$('panel').querySelector('[data-option="volume"]')?.focus()
      button.hidden=!warning
      button.setAttribute('aria-disabled',String(!!this.audio.retrying))
      status.textContent=warning
    }
    this.input=input();this.keys=new HeldKeys();this.testKit=undefined;this.siege=false;this.mode='survival';this.seed=randomSeed();this.outfit='hiker'
    this.metrics={fps:0};this.prev=0;this.frame=0
    this.clock=new PlayClock()
    this.frameTimes=new FrameTimes()
    this.fitting=new Fitting()
    this.events();this.home()
    watchOverflow($('menu').parentElement,{watchChildren:true})
    requestAnimationFrame(t=>this.loop(t))
    const linked=()=>{
      const room=inviteRoom(location.hash)
      if(this.online||this.loading||this.game||this.fitting.draft)return
      if(room){this.lobby(room);return}
      const key=new URLSearchParams(location.hash.slice(1)).get('host')
      if(/^[0-9a-f]{64}$/.test(key||'')){
        this.hostKey=key
        history.replaceState(null,'',location.pathname+location.search)
        this.lobby()
        return
      }
      const siege=params.has('siege')
      const link=readLocation(location.hash)||(siege&&{seed:viewSeed(params.get('siege'))||this.seed,point:null})
      if(link&&!this.loading&&!this.game){
        this.testKit=undefined;this.link=link;this.mode=siege?'horde':'explore';this.siege=siege;this.seed=link.seed;this.point=link.point;this.show('new')
      }else return openStudioBuild(this,studioFragment(location.hash))
    }
    addEventListener('hashchange',linked)
    if(!params.has('benchmark')){
      if(linked())return
      // Earlier shared links put the order in the query.
      if(!location.hash&&openStudioBuild(this,{boat:params.get('boat')}))return
      if(openMetroPicker(this,params,location.hash)||encounters.open(this,params,location.hash))return
      const visit=!this.panelId&&!location.hash&&visitRun(params.get('visit'))
      if(visit){
        this.start({...visit,...readStarterLook()})
        return
      }
      const card=params.get('postcard')
      if(!this.panelId&&postcards.some(c=>c.id===card))this.show('postcards',{card,survival:params.has('survival')})
      const model=params.get('formation')
      if(!this.panelId&&GAME_FILES.formations.some(c=>c.model===model))this.show('postcards',{model})
      openStudioBuild(this,{motor:params.get('motor'),motorSeed:params.get('motorSeed')})
    }
    if(params.has('benchmark')){
      const name=params.get('benchmark')
      const scene=(name==='workplace'||name==='interior')&&interiorRun(params.get('interior'))
      this.start(scene||{seed:name||'Ember-Field',mode:'horde',nonce:47,benchmark:true})
    }
  }
  async prepareSaves(){
    const previous=this.saved
    try{
      for(const entry of await this.records.list()){
        try{
          const last=validateLocalRun(await this.records.get(entry),entry.seed)
          if((!this.game||this.game.dead)&&!this.loading&&this.saved===previous){
            this.saved=last;mainMenu(last,this.settings)
          }
          break
        }catch{this.saveWarning=true}
      }
    }catch{this.saveWarning=true}
  }
  async showSaves(notice=''){
    const current=panelRequest(this)
    let entries
    try{entries=await this.records.list()}
    catch(error){
      if(!current())return
      this.show('importFailed','Saved games unavailable. Check storage access and try again. '+error.message)
      return
    }
    if(!current())return
    this.saveNotice=notice
    this.show('saves',entries)
  }
  async removeSurvivor(){
    const {entry}=this.data
    this.opening=true
    let message
    try{
      try{
        await deleteRun(this.records,entry)
        message='Deleted the selected survivor from this browser.'
      }catch(error){message=error.message}
      this.saved=null
      await this.prepareSaves()
      await this.showSaves(message)
    }finally{this.opening=false}
  }
  releaseRun(){
    this.gpuProbe?.reset()
    this.gpuProbe=null
    this.metrics.firstGraphics=null
    this.map?.dispose()
    closeExpedition(this.game)
    const release=this.releaseSlot
    this.releaseSlot=null
    if(release)Promise.resolve(this.lastWrite).then(release,release)
  }
  async openSelection(id){
    const opening=this.opening={}
    try{await this.continueRun(id)}
    finally{if(this.opening===opening)this.opening=false}
  }
  async continueRun(id){
    const current=panelRequest(this)
    let result
    try{result=await openRun(this.records,id)}
    catch(error){
      if(current())await this.showSaves('Could not open that survivor. '+error.message)
      return
    }
    const {saved,release,degraded,changed,omittedTrail}=result
    if(!current()){release?.();return}
    if(!release){
      this.show('runCopy',{saved,seed:saved.seed,locked:true,degraded,changed,omittedTrail})
      return
    }
    await this.start({seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved,release})
  }
  home(){
    const stopped=this.panelId==='error'
    endItemStudy(this)
    hideBoatStage(this);this.boatBook=null
    this.panelTicket=null
    this.leaveRoom()
    this.releaseRun()
    this.endSurvey()
    this.fitting.clear()
    this.playing=false;this.release()
    this.atlas.hide();this.tileStream?.close();this.world?.close();this.world=null;this.view?.reset()
    this.game=this.failedRun=null;this.tileStream=null;this.loading=false;this.panelId='';this.point=null
    if(stopped){
      this.clock.wake(this)
      Promise.resolve(this.lastWrite).then(()=>this.prepareSaves(),()=>this.prepareSaves())
    }
    this.trace=this.benchmark=this.result=null
    $('home').inert=false;$('home').hidden=false;$('panel').hidden=$('hud').hidden=$('loading').hidden=true
    mainMenu(this.saved,this.settings);update('messages','')
    document.title='Elsewhere 3D'
  }
  async lobby(room=null){
    if(this.online?.state==='closed')this.online=null
    const data={room,seed:randomSeed(),name:room?'Guest':'Host',
      dna:this.dna,outfit:this.dna?this.outfit:room?'female-mechanic':'hiker',mode:room?null:'explore',checking:location.protocol!=='file:'}
    this.show('multiplayer',data)
    if(!data.checking)return
    try{
      const key=room||this.hostKey
      const response=await fetch('/worlds',{cache:'no-store',signal:AbortSignal.timeout(10000),
        headers:key?{Authorization:'Bearer '+key}:{}})
      if(response.ok){
        const {worlds,mode}=await response.json()
        data.worlds=worlds
        data.pick=!room&&worlds?.length>0
        if(room)data.mode=worlds?.[0]?.game?.mode??mode
        if(room&&worlds?.[0]?.name){
          data.returning=true
          data.name=worlds[0].name;data.outfit=worlds[0].outfit
        }
      }else if(response.status===403||room&&response.status===404){
        data.error=room?'This invite is unavailable or expired. Ask the host for a new invite.':'Open your private host shortcut or use an invite to join a world.'
      }else if(response.status!==404)throw Error()
    }catch{data.error='Could not reach your worlds. Check your connection and try again.'}
    data.checking=false
    if(this.panelId==='multiplayer'&&this.data===data)panel(this)
  }
  leaveRoom(){
    this.online?.finish()
    this.online=null
    $('crewHud').textContent=''
    if(this.panelId==='multiplayer'||this.game){
      if(inviteRoom(location.hash))history.replaceState(null,'',location.pathname+location.search)
    }
  }
  openRoom(index){
    if(this.panelId!=='multiplayer'||this.online&&this.online.state!=='closed')return
    const d=this.data
    const selected=d.pick&&d.worlds[index]
    if(d.checking||d.error||d.pick&&!selected)return
    if(selected){
      d.name=selected.name;d.outfit=selected.outfit
    }else if(!d.returning){
      d.name=$('crewName').value.trim()||(d.room?'Guest':'Host')
      const rigs=$('crewOutfit')
      d.outfit=rigs.value
      const code=$('crewDNA').value.trim()
      const profile=code&&parseSurvivor(code,d.outfit,[...rigs.options].map(o=>o.value))
      if(code&&!profile){
        const field=$('crewDNA')
        field.setAttribute('aria-invalid','true')
        $('crewCodeError').textContent='Invalid survivor code. Copy a code from Survivor studio or clear this field to use the selected outfit.'
        field.focus();field.select()
        return
      }
      d.dna=profile?.dna
      if(profile)d.outfit=profile.outfit
    }
    if(!d.room&&!selected){
      d.seed=viewSeed($('crewSeed').value)||randomSeed()
      d.mode=document.querySelector('input[name="crewMode"]:checked').value
    }
    const hello={build:GAME_FILES.build,name:d.name,outfit:d.outfit,...d.dna&&{dna:d.dna},...(d.room?
      {type:'join',room:d.room}:selected?{type:'host',room:selected.room,hostKey:this.hostKey}:
      {type:'host',seed:d.seed,mode:d.mode,hostKey:this.hostKey,
        nonce:crypto.getRandomValues(new Uint32Array(1))[0]&0x7fffffff})}
    for(const b of document.querySelectorAll('[data-do^="openRoom"],[data-do="newWorld"]'))b.disabled=true
    $('crewProblem').textContent='Connecting…'
    const session=this.online=new CoopSession({hello,origin:location.origin,change:()=>{
      if(this.online!==session)return
      if(this.panelId==='multiplayer'&&d.room&&session.state==='closed'){
        d.error=session.problem
        this.online=null
      }
      if(this.panelId==='multiplayer'&&(!session.host||selected)&&session.state==='online'){
        this.setOut()
      }else if(this.panelId==='multiplayer'||this.panelId==='pause')panel(this)
      else if(this.game?.ready&&session.problem)this.game.message(session.problem,7)
    }})
    session.connect()
  }
  setOut(){
    const s=this.online
    if(this.panelId!=='multiplayer'||s?.state!=='online')return
    this.outfit=s.profile.outfit
    this.link=null
    s.load()
    try{this.start({...s.settings,testKit:defaultCombatKit(s.settings.mode),saved:s.restore()})}
    catch(e){this.error(e)}
  }
  roomFrame(t,dt){
    const s=this.online
    if(!s||this.loading)return
    s.step(t,dt,!this.playing)
    if(s.dedicated&&!this.playing)s.input(this.input,true,t)
    if(!this.game||t<this.nextCrewStatus)return
    this.nextCrewStatus=t+300
    const status=s.status,ping=s.state==='online'&&s.rtt!=null?s.rtt+' ms':''
    const hud=$('crewHud')
    hud.textContent=s.state==='closed'?'Offline · room closed':status
    hud.toggleAttribute('data-wait',!this.game.peer)
    if($('crewStatus'))$('crewStatus').textContent=status
    if($('crewPing'))$('crewPing').textContent=ping
    if(s.durable&&this.panelId==='pause')this.saveStatus(s.saveStatus)
  }
  async copyInvite(){
    const field=$('crewLink'),index=field?.selectedIndex
    await copyText(field,$('copyResult'),index>=0?
      'Guest '+(index+1)+' invite copied. Use a different number for each friend.':'Invite copied. Send it to your guest.')
  }
  runtimeNotice(){
    const {blocks,warnings}=this.runtime,notice=$('runtimeHint')
    const text=this.fullscreenProblem||(blocks.length?'3D unavailable · Check browser support':warnings[0])
    notice.hidden=!text
    notice.textContent=text||''
  }
  async initView(outfit,companion,traffic){
    await prepareView(this,()=>{
      this.view??=new View(canvas,this.settings)
      return this.view.init(outfit,companion,traffic)
    })
  }
  async start(options,draft){
    const {seed,nonce,mode='survival',point=null,outfit:chosen,saved,benchmark=false,interior,visit,boat,testKit,siege=false,release,rules}=options
    if(this.loading){release?.();return}
    // A pinned link or direct benchmark can start before the probe answers.
    // Never discard the prior session or a slot claim on a failed probe.
    const current=panelRequest(this)
    const runtime=await this.checked
    if(!current()){release?.();return}
    if(runtime.blocks.length||this.graphicsLost){
      release?.()
      this.show('runtime')
      return
    }
    const active=this.game
    if(active?.ready&&!active.dead&&!active.benchmark){
      this.show('saving')
      if(!await this.save()){
        release?.();this.show('saveFailed')
        return
      }
    }
    this.releaseRun()
    this.cancelledSetup=null
    this.loadBegan=performance.now()
    this.endSurvey()
    this.fitting.clear()
    this.playing=false;this.loading=true;this.atlas.hide()
    this.panelId='';$('panel').hidden=$('home').hidden=$('hud').hidden=true
    update('messages','');loading(seed,.06,options.loadingText||'Finding a settlement…')
    this.release()
    let retry={options}
    const signal=this.online||benchmark?null:this.progress.begin('Cancel loading',this.pointer.foreground,error=>{
      this.opening=false
      this.home()
      if(error)this.show('startFailed',{retry,draft,problem:loadProblem(error)})
      else{
        this.cancelledSetup=draft
        if(this.pointer.foreground)$('home').querySelector('[data-do="'+(this.saved&&!draft?'continue':'new')+'"]')?.focus()
      }
    })
    try{
      if(signal)retry=startAgain(options)
      const slot=encounterSlot(options,this.online)
      const claimed=release||(!this.online&&!benchmark&&await claimRun(runId(saved||{seed,nonce,mode,slot})))
      if(signal?.aborted){if(claimed)claimed();return}
      this.releaseSlot=claimed
      this.tileStream?.close()
      this.world?.close()
      const world=this.world=new Generator()
      const outfit=benchmark?'hiker':saved?.outfit||chosen||this.outfit
      const flyTo=mode==='explore'&&!saved&&point&&point===this.link?.point&&seed===this.link.seed?this.link.view:null
      const facing=!saved&&point===this.link?.point?this.link?.headingIn:undefined
      const begin=world.init().then(()=>world.ask('start',{seed,nonce,point:saved?.p||point}))
      // WebGL setup occupies the main thread. On larger systems dispatch the
      // flight worker first. Only the upload waits for setup, never vice versa.
      const eager=flyTo&&sectorWorkers(navigator)>2
      const create=begin.then(start=>{
        signal?.throwIfAborted()
        if(Number.isFinite(facing))start.yaw=facing
        if(boat&&mode==='explore'&&!saved&&!this.online){
          start.p=point.slice();start.town='Claymoor'
        }
        const g=new Game(start,{mode,nonce,saved,benchmark,outfit,testKit,siege,rules})
        if(slot)g.slot=slot
        if(!benchmark&&!saved)g.dna=this.online?this.online.profile?.dna:
          Object.hasOwn(options,'dna')?options.dna:this.dna
        if(boat&&mode==='explore'&&!saved&&!this.online){
          g.firstBoat=boat
          // Late morning in a clear spell under the natural forecast.
          // Keep normal clouds, rain and wind for the rest of the voyage.
          g.clock=2130
        }
        if(benchmark&&interior)g.requestedInterior=interior
        else if(visit&&!saved&&!this.online)g.firstVisit=visit
        this.online?.prepare(g)
        if(eager&&this.world===world&&this.loading)this.surveyFlight(g,setup)
        return {start,g}
      })
      const setup=(eager?create:Promise.resolve()).then(async()=>{
        if(this.world!==world)return
        await this.initView(outfit,mode==='horde'?null:saved?.partner?.outfit||partnerRig(seed,outfit),mode!=='horde'&&!benchmark)
        if(this.world===world)this.view.reset()
      })
      const [{start,g}]=await Promise.all([create,setup])
      if(this.world!==world)return
      loading(start.town,.21,'Building streets and terrain…')
      this.game=g
      this.configure(g)
      await this.populate(g,start,{resume:!!saved,travel:!!point,initial:!saved,flyTo,signal})
      if(!signal?.aborted){
        this.link=null
        saveStarterLook(this,g,options,outfits,look=>write(lookKey,look))
      }
    }catch(e){if(!signal?.aborted)this.error(e)}
    finally{this.progress.finish(signal)}
  }
  configure(g){
    g.onPanel=(id,obj)=>id==='departures'?this.connections(obj):this.show(id,obj)
    g.onSave=()=>this.save()
    g.sound=(ev,p,amp,y,follow)=>this.audio.play(ev,g,p,amp,y,follow)
    g.onDead=()=>{
      if(this.online?.durable)this.online.save()
      if(this.panelId)this.resume(false)
      if(!g.benchmark&&!this.online){
        if(this.saved&&runId(this.saved)===runId(g))this.saved=null
        this.lastWrite=this.records.died(runId(g)).catch(()=>{this.saveWarning=true})
        this.lastWrite.then(()=>this.prepareSaves())
        this.releaseRun()
      }
      $('hud').hidden=true
    }
  }
  async populate(g,start,{resume=false,travel=false,initial=false,flyTo=null,attempt=0,signal,prepared}={}){
    this.online?.suspend()
    this.tileStream=new SectorStream(this.world,g)
    const tiles=prepared||startingSectors(g.p)
    let lighting
    const arrived=(d,n)=>{
      g.integrate(d);this.view.addTile(d,true)
      if(!n&&!this.graphicsLost){
        lighting=this.graphics.warm(this.view,g.mode,()=>!signal?.aborted&&this.game===g).then(()=>null,error=>error)
      }
      const fraction=(n+1)/tiles.length
      loading(start.town,prepared ? .72+.13*fraction : .21+.64*fraction,n<3?'Building streets and terrain…':'Placing supplies and survivors…')
    }
    const capacity=sectorWorkers(navigator)
    if(capacity>1&&!this.survey&&(flyTo||g.flight||g.pilot?.airborne))this.surveyFlight(g)
    // Keep the existing worker cap even on a warm restart.
    const lanes=this.view.programsReady?Math.max(1,capacity-(this.survey&&!this.survey.failed?1:0)):1
    if(prepared){
      // Spread a staged transfer across paints and release packets as
      // ownership moves to the destination scene.
      for(let i=0;i<prepared.length;i++){
        if(i&&i%3===0)await new Promise(r=>requestAnimationFrame(r))
        if(this.game!==g||!this.loading)return
        arrived(prepared[i],i)
        prepared[i]=null
      }
    }else await loadRing(this.world,g.seed,tiles,this.settings.quality===0?512:1024,arrived,lanes,undefined,g.mode,signal)
    signal?.throwIfAborted()
    loading(start.town,.88,'Preparing light and shadows…')
    const error=await lighting
    signal?.throwIfAborted()
    if(error)throw error
    if(this.graphicsLost)await this.graphics.wait(undefined,signal)
    signal?.throwIfAborted()
    if(this.online?.dedicated&&!this.online.simReady){
      loading(start.town,.91,'Joining the dedicated world…')
      await this.online.waitReady()
    }
    // A pinned new game needs the same precise floor as travel. It is
    // still a new arrival, so offer a choice before the first checkpoint.
    g.readyAtSpawn(resume,travel,initial)
    if(g.firstBoat){
      const order=g.firstBoat
      delete g.firstBoat
      if(!startTrial(g,order))throw Error('The trial berth is blocked. Try a different boat.')
    }
    const checkLanding=initial&&!g.flight&&!flyTo&&!g.pilot&&!g.helm&&!g.firstVisit&&!g.requestedInterior&&
      !g.benchmark&&!this.online&&g.mode!=='horde'
    const landing=checkLanding&&landingIssue(g,start)
    if(g.requestedInterior)positionInterior(g,g.requestedInterior)
    if(g.firstVisit){
      positionVisit(g,g.firstVisit)
      g.firstVisit=null
    }
    if(this.online){
      // Offset only the arriving guest. Both players still generate the
      // exact same starting area, mission and containers from seed + nonce.
      if(!travel&&!resume&&!this.online.host){
        const spot=g.space.safeSpot([g.p[0]+Math.cos(g.yaw)*1.85,g.p[1]+Math.sin(g.yaw)*1.85],.46,true,3,null,g.y)
        if(spot){g.p=spot;g.y=g.space.height(spot,g.y);g.room=g.space.room(spot,g.y);g.updateContext()}
      }
      this.online.attach(g,()=>{
        if(this.game===g&&['loot','pack'].includes(this.panelId))panel(this)
      },(id,data)=>{
        if(this.game===g&&this.playing&&!this.panelId&&!this.loading&&!g.dead)this.show(id,data)
      })
    }
    if(g.needsRally&&!g.flight){
      if(attempt>=3)throw Error('No streets can hold this horde. Try another starting point.')
      return this.rally(g,attempt,signal)
    }
    if(attempt)g.message('The horde needed more space · moved to '+start.town,6)
    if(flyTo)beginFlightView(g,start.p,flyTo)
    loading(start.town,.96,'Preparing the first frame…')
    // A link can change both position and time of day. Resolve its wildlife
    // only after applying the view, without advancing the simulation clock.
    if(!g.serverReplica)g.wildlife.stream(g)
    let first
    const unstage=stageHud($('hud'),signal)
    try{
      // Leave the hidden chart and camera-dependent markers for the
      // first live pose. The static slots and gauges can paint now.
      if(unstage)drawHud(g,this.view,this.settings,{...this.metrics,fps:0,worst:0,p95:null})
      await Promise.all([new Promise(r=>requestAnimationFrame(r)),this.view.wildlife.prepare(this.view,g)])
      signal?.throwIfAborted()
      first=performance.now()
      await this.graphics.present(()=>{
        if(this.sampleGraphics){
          this.gpuProbe=new GraphicsProbe(this.view.gl.getContext())
          this.metrics.firstGraphics=this.gpuProbe.draw(()=>this.view.draw(g,.035))
        }else this.view.draw(g,.035)
      },signal,this.view,g.mode)
    }finally{
      unstage?.()
    }
    signal?.throwIfAborted()
    this.progress.finish(signal)
    this.loading=false;this.started=performance.now()
    this.metrics.ready=this.started-this.loadBegan;this.metrics.first=this.started-first
    this.benchmark=g.benchmark?new PerformanceTrace(this.started+(g.interiorTest?4700:2600),true):null
    if(document.hidden)this.benchmark?.flag('Hidden tab')
    if(g.benchmark&&this.settings.hints&&document.pointerLockElement!==canvas)
      g.message('Automatic sweep · Looking around marks this run as interactive',4)
    this.metrics.fps=this.metrics.worst=0;this.metrics.input=null
    g.introAt=g.flight||g.pilot||g.helm||start.airfield?g.time-5:g.time
    if((initial||resume)&&!g.benchmark&&this.view.simplifiedImages)
      g.message('Some images did not load. Using simpler textures. Save and reopen the game to retry.',9)
    if(start.airfield)g.message(start.airfield.name+'  ·  Stand '+start.airfield.stand,2.5)
    update('intro',`<small>${esc(g.mode==='horde'?'Horde  /  '+g.horde.count:g.street||g.seed)}</small><h2>${esc(start.town)}</h2>`)
    $('loading').hidden=true
    if(initial&&!this.online&&!g.benchmark&&g.mode==='survival'&&this.settings.hints&&!this.walkShown&&!read(walkKey,false))
      g.firstWalk={p:g.p.slice(),until:g.time+12}
    if(landing){
      g.arrivalPending=true
      this.show('landing',{message:landing})
      $('panel').querySelector('[data-do="keepLanding"]')?.focus()
      return
    }
    this.resume(false)
    this.save()
    if(this.motorRequest&&g.mode==='explore'&&!this.online){
      this.motorRequest=null
      if(this.playing)this.show('journal',{group:'Cars',motors:{catalog:true,...this.lastCar}})
    }
  }
  async rally(g,attempt=0,signal){
    this.loading=true;this.playing=false;this.panelId=''
    $('hud').hidden=$('panel').hidden=true
    loading(g.seed,.09,'Finding a connected street for the horde…')
    try{
      const start=await this.world.ask('rally',{point:g.p,nonce:g.nonce,attempt})
      signal?.throwIfAborted()
      this.view.reset();g.relocate(start)
      g.yaw=g.camYaw=start.yaw
      g.street=start.street||''
      await this.populate(g,start,{attempt:attempt+1,signal})
    }catch(e){if(!signal?.aborted)this.error(e)}
  }
  endSurvey(){
    this.survey?.close()
    this.survey=null
  }
  surveyFlight(g,ready){
    this.survey??=new FlightSurvey(g,d=>{
      this.view.setPanorama(d)
      this.photo?.change()
    })
    this.survey.request(this.settings.quality,ready)
  }
  stream(){
    const g=this.game
    if(!g||this.loading)return
    if(g.flight||g.pilot?.airborne)this.surveyFlight(g)
    else if(this.survey)this.endSurvey()
    const world=this.world,space=g.space
    if(this.tileStream.advance(this.view,this.settings.quality===0?512:1024)){
      if(this.survey?.last)return
      if(!this.settings.quality&&!g.flight&&!onObservationDeck(g)||this.panoramaTask||!needsPanorama(this.view.panoramaOrigin,g.p))return
      // Fill the playable sector ring before spending worker time on the horizon.
      const here=panoramaOrigin(g.p)
      if(this.skippedHorizon===here.join(','))return
      this.panoramaTask=world.ask('panorama',{origin:here,res:this.settings.quality>0?1024:0,moved:movedPlanes(g)}).then(d=>{
        if(this.game===g&&space===g.space&&!this.survey?.last)this.view.setPanorama(d)
        else d.sheet?.close()
      }).catch(err=>{
        if(space!==g.space||world!==this.world||err.name==='AbortError')return
        this.skippedHorizon=here.join(',')
        console.warn('Distant scenery unavailable',err.message)
      }).finally(()=>{this.panoramaTask=null})
      return
    }
  }
  async connections(fixture){
    if(fixture.viewing)return this.show('departures',{fixture,name:fixture.name})
    const request={fixture,loading:true}
    this.show('departures',request)
    try{
      const info=await this.world.ask('departures',{fixture})
      if(this.panelId!=='departures'||this.data!==request)return
      Object.assign(request,info,{loading:false})
      panel(this)
    }catch(e){
      if(this.panelId==='departures'&&this.data===request){
        request.loading=false;request.error=e.message;panel(this)
      }
    }
  }
  async board(){
    const g=this.game
    if(this.loading||!g)return
    const ride=g.trainTrip
    const to=ride?ride.ticket:this.data?.selected
    if(!ride&&this.panelId!=='departures'||!to||canTravel(g,to))return
    const change=journeyChange(g,this.data?.fixture,to)
    if(this.online?.dedicated)return this.travel({seed:g.seed,trip:{source:this.data.fixture.id,id:to.id,line:to.line}},change)
    return moveTo(this,{to,change})
  }
  async travel(q=this.atlas.view,change){
    const g=this.game
    if(!q)return
    if(this.online&&q.seed!==g.seed){this.show('pause');return}
    if(g&&this.online?.dedicated){
      const target=await this.online.regroup(q.regroup||q.trip?null:[q.x,q.y],q.trip)
      if(this.game!==g)return
      if(!target){
        this.show('pause')
        g.message('Cannot travel there right now. Try again on foot.',4)
        return
      }
      q={...q,x:target[0],y:target[1]}
    }
    this.seed=q.seed;this.point=[q.x,q.y]
    if(!g||g.seed!==q.seed){this.atlas.hide();this.show('new');return}
    return moveTo(this,{q,change})
  }
  save(){
    const g=this.game
    if(this.panelId==='error'||g&&this.failedRun===g)return
    if(this.online)return this.online.save()
    if(!g?.ready||g.arrivalPending||g.dead||g.benchmark||this.loading||g.trainTrip)return
    return saveLocal(this,g)
  }
  saveStatus(text){
    const status=$('saveStatus')
    if(status)status.textContent=text
  }
  async saveAndQuit(){
    if(this.game?.benchmark){this.home();return}
    this.show('saving')
    const current=panelRequest(this),saved=await this.save()
    if(!current())return
    if(saved){
      const list=this.online?.durable&&this.online.host
      const savedRun=!this.online&&this.saved
      this.home()
      if(savedRun){
        clearTimeout(this.menuNotice)
        update('messages','<span class="save-confirmation"><strong>Saved on this device</strong> · '+
          esc(localStamp(savedRun.savedAt))+'<br>'+identifier(savedRun.town)+' · '+
          esc(modes[savedRun.mode][0])+' · '+worldTime(savedRun)+'</span>')
        this.menuNotice=setTimeout(()=>{if(!this.game&&!this.panelId)update('messages','')},5500)
      }
      if(list)this.lobby()
    }else{
      if(this.online)this.saveProblem=this.online.saveProblem||'The world server did not confirm the save.'
      this.show('saveFailed')
    }
  }
  exportStatus(text){
    const status=$('exportStatus')
    if(status)status.textContent=text
  }
  async export(selected,current){
    const leave=this.panelId==='leaveWorld'&&$('panel').querySelector('[data-do="quit"]')
    if(leave)leave.disabled=true
    this.exportStatus('Preparing your backup…')
    try{
      const source=selected||this.game||this.saved
      const name=backupFilename(source)
      const label=source.town+' · '+modes[source.mode][0]+' · '+worldTime(source)
      const data=await backupBody(this,selected,current)
      if(current()&&data)this.exportStatus(label+' · '+downloadNotice(downloadJSON(document,data,name),name))
    }catch(error){if(current())this.exportStatus(exportProblem(error))}
    finally{if(leave&&current())leave.disabled=false}
  }
  fileOrigin(action){
    if(this.panelId!=='new'&&this.panelId!=='saves')return this.data?.fileOrigin
    // Mouse and touch activation need not focus the originating button.
    const host=$('panel')
    host.querySelector('[data-do="'+action+'"]')?.focus({preventScroll:true})
    return {id:this.panelId,data:this.data,focus:rememberPanel(host),seed:$('seed')?.value}
  }
  show(id,data){
    this.supplyPage=this.letterView=null
    endItemStudy(this)
    hideBoatStage(this);this.boatBook=null
    this.panelTicket=null
    if(id==='new'&&this.runtime.blocks.length)id='runtime'
    if(this.panelId==='settings'&&(id==='runtime'||id==='defaults'))
      data={restoreSettings:rememberSettings($('panel'),id)}
    if(id==='pause'&&this.game?.trainTrip)id='train'
    if(this.playing)this.benchmark?.flag('Opened a menu')
    if(this.game?.placement)delete this.game.placement
    if(this.loading||this.game?.dead&&id!=='death'&&id!=='error')return
    if(id==='credits'&&this.panelId==='guide')data={restoreGuide:rememberGuide($('panel'))}
    const restoreGuide=id==='guide'&&this.panelId==='credits'&&this.data?.restoreGuide
    if(!this.game&&!this.panelId)this.homeFocus=rememberPanel($('home'))
    if(this.panelId==='pack'&&['craft','journal'].includes(id)){
      this.packReturn={selected:this.selected,focus:rememberPanel($('panel'))}
    }else if(!['craft','journal'].includes(id))this.packReturn=null
    const fromPause=this.panelId==='pause'&&['guide','settings','atlas','photo','recovery','leaveWorld'].includes(id)
    if(fromPause)this.pauseFocus=rememberPanel($('panel'))
    $('home').inert=true
    this.audio.panel(id)
    if(this.game){
      this.game.glasses=0
      if(!['photo','pause','settings','defaults','guide','recovery','leaveWorld'].includes(id))this.game.reload=null
    }
    this.playing=false
    this.pointer.release(['pack','loot','craft','journal','inspect','map','atlas'].includes(id))
    this.photo?.dispose();this.photo=null
    if(id==='new'&&this.panelId!=='new'&&!this.online&&this.data?.fileOrigin?.id!=='new'){
      this.cancelledSetup=null
      this.unconfirmedLink=null
      if(data?.draft)Object.assign(this,data.draft)
      else{
        const look=readStarterLook()
        this.storedLook=look
        this.rememberLook=!!look
        if(look)Object.assign(this,look)
      }
    }
    if(this.panelId==='new'&&id!=='new')this.fitting.clear()
    this.clearControls()
    if(fromPause)this.parentPanel='pause'
    if(this.panelId==='map'&&(id==='inspect'||id==='journal'||id==='shareView'))this.parentPanel='map'
    if(id==='pause'||id==='new'||id==='map')this.parentPanel=null
    if(id==='map'){
      // A journal pin or a return from Inspect needs the street view.
      // Only direct openings from play follow an underground floor.
      if(this.panelId&&!data)data={surface:true}
      this.map?.dispose()
    }
    if(this.game)this.game.talking=id==='contact'
    this.shopBook=null;this.motors=id==='journal'?data?.motors:null
    this.treated=this.circuitResult=null
    if(id==='pack'&&this.panelId!=='pack')this.packScope=null
    this.data=data;this.selected=id==='pack'||id==='craft'?data?.inspectItem??null:null;this.group=data?.group;this.panelId=id
    this.recipeSearch='';this.recipeHistory=[];this.mealFilter=data?.mealFilter;this.sewingFilter=data?.sewingFilter
    $('hud').hidden=true
    if(id==='photo'){
      $('panel').hidden=true;update('messages','')
      this.photo=new Photo(this.game,this.view,data?.telephoto,data?.fieldLens,!!this.online)
      return
    }
    if(id==='atlas'){
      $('panel').hidden=true
      this.atlas.show(this.game?.seed||this.seed,data?.p||this.game?.p||this.point||[0,0],data?.z).catch(e=>this.error(e));return
    }
    clearTimeout(this.menuNotice)
    update('messages','')
    if(id==='pause'||this.packChanged){this.save();this.packChanged=false}
    if(restoreGuide)restoreGuide()
    else panel(this)
    if(id==='journal'&&this.group==='Shops'&&data?.roadbook)extendDirectory(this,panel)
    if(id==='shareView'){$('viewLink').focus();$('viewLink').select()}
  }
  previewReport(){
    if(this.panelId!=='runtime'||!$('reportBody'))return
    $('reportBody').value=diagnosticReport({manifest:globalThis.GAME_FILES?.release,agent:navigator.userAgent,
      runtime:this.runtime,quality:this.settings.quality,category:$('reportIssue').value,
      seed:$('reportSeed')?.checked?this.game?.seed:undefined,timings:$('reportMetrics')?.checked?this.metrics:undefined})
  }
  close(){
    if(this.opening||this.panelId==='saving')return
    this.panelTicket=null
    if(this.panelId==='itemStudy'&&this.itemStudy){
      const {from,focus}=this.itemStudy
      endItemStudy(this)
      this.panelId=from
      panel(this)
      restorePanel($('panel'),focus,false)
      return
    }
    if(this.panelId==='supplies'&&this.supplyPage){
      const {from,focus}=this.supplyPage
      this.panelId=from
      this.supplyPage=null
      panel(this)
      if(from==='loot')$('panel').querySelector('details.pocketOdds')?.setAttribute('open','')
      restorePanel($('panel'),focus,false)
      return
    }
    if(this.panelId==='new'&&this.fitting.back?.())return
    if(this.panelId==='credits'){this.show('guide');return}
    if(this.panelId==='landing'){this.home();return}
    if(this.panelId==='travelFailed'&&this.game?.trainTrip){this.show('pause');return}
    if(['runCopy','importFailed','exportReview'].includes(this.panelId)&&this.data?.fileOrigin){
      const {id,data,focus,seed}=this.data.fileOrigin
      this.show(id,data)
      if(seed!==undefined&&$('seed'))$('seed').value=seed
      restorePanel($('panel'),focus)
      return
    }
    if(this.panelId==='confirmDelete'){
      const {entries,index}=this.data
      this.show('saves',entries)
      $('panel').querySelector('[data-do="removeRun:'+index+'"]')?.focus()
      return
    }
    if(this.panelId==='multiplayer')this.leaveRoom()
    if(this.panelId==='new')this.fitting.clear()
    this.photo?.dispose();this.photo=null
    if((this.panelId==='runtime'||this.panelId==='defaults')&&this.data?.restoreSettings){
      const restore=this.data.restoreSettings
      this.show('settings')
      restore()
      return
    }
    if(['results','death','error','startFailed'].includes(this.panelId)){this.home();return}
    this.atlas.hide()
    if(this.parentPanel==='map'&&this.game){this.show('map',this.map?.source);return}
    if(this.parentPanel==='pause'&&this.game&&this.panelId!=='new'){
      this.show('pause')
      restorePanel($('panel'),this.pauseFocus,false)
      this.pauseFocus=null
      return
    }
    if(this.packReturn&&this.game&&['craft','journal'].includes(this.panelId)){
      const {selected,focus}=this.packReturn
      this.show('pack',{inspectItem:selected})
      restorePanel($('panel'),focus,false)
      return
    }
    if(this.game&&!this.game.dead){this.resume();return}
    this.panelId='';$('home').inert=false;$('panel').hidden=true;mainMenu(this.saved,this.settings)
    restorePanel($('home'),this.homeFocus)
    this.homeFocus=null
  }
  resume(lock=true){
    endItemStudy(this)
    hideBoatStage(this);this.boatBook=null
    if(!this.game||this.failedRun===this.game)return
    this.panelTicket=null
    this.map?.dispose()
    this.packReturn=null;this.pauseFocus=null
    clearTimeout(this.menuNotice)
    if(this.panelId==='pack'||this.panelId==='loot')this.audio.play('packClose')
    else if(['map','atlas','journal','inspect','craft'].includes(this.panelId))this.audio.play('page')
    this.game.talking=false
    wakeControls(this.game)
    if(this.packChanged){this.save();this.packChanged=false}
    this.atlas.hide();this.playing=true;this.panelId='';this.parentPanel=null
    this.clearControls()
    this.frameTimes.reset()
    this.metrics.terrainSince=null
    this.trace=null
    this.clock.reset()
    $('hud').hidden=false;$('panel').hidden=true;$('home').hidden=true
    update('messages','')
    // Loading can finish in the background. Never focus a canvas or
    // restart a survival run while the player is in another window.
    if(!this.clock.ready(this)){
      if(!this.game.benchmark)this.show('pause')
      return
    }
    if(this.game.firstWalk&&!this.walkShown){
      this.walkShown=true;write(walkKey,true)
    }
    canvas.focus({preventScroll:true})
    this.pointer.resume(lock&&!this.dragOnly&&this.settings.captureMouse)
  }
  clearControls(){discardControls(this)}
  release(){
    this.pointer.release()
  }
  lock(){
    if(!this.dragOnly&&this.settings.captureMouse)this.pointer.request()
  }
  error(e){
    if(this.panelId==='error'||this.loading&&this.progress.stop(e))return
    const details=stopRun(this,e)
    if(this.online)this.leaveRoom()
    if(this.loading)this.endSurvey()
    this.atlas.hide()
    this.audio.active(false)
    console.error('Elsewhere 3D stopped',details.code)
    this.loading=false;$('loading').hidden=true;this.show('error',details)
  }
  // Keyboard and touch share the same safety check, placement preview
  // and network command. A touch selects a slot, not a physical key.
  useBarSlot(action){
    const g=this.game,index=actionKeys.indexOf(action.code)
    if(index<0||!g.actionBar||g.dead||g.health<=0)return
    const risk=riskyShortcut(g,index)
    if(risk){this.show('pack',{inspectItem:risk});return}
    const item=g.actionBar[index]
    if(isCampItem(item)&&g.bag[item]&&this.startPlacement(item))return
    if(this.online?.dedicated)this.online.command(keyAction(action.code))
    wakeControls(g)
    useAction(g,index)
  }
  startPlacement(type){
    const g=this.game
    if(!g?.bag[type]||!isCampItem(type)||g.dead||g.benchmark||g.flight||g.board||g.pilot||g.helm||g.passenger||g.driving)return false
    if(!this.playing)this.resume()
    if(!this.playing)return false
    releaseFocus(g);g.glasses=0
    $('hud').hidden=false
    this.clearControls()
    g.placement={type,turn:0}
    refreshCamp(g)
    return true
  }
  place(){
    if(confirmCamp(this.game,this.online))this.save()
  }
  async cmd(raw,amount){
    if(raw==='cancelLoad'){this.progress.stop();return}
    if(this.opening||this.loading||this.panelId==='saving')return
    const [cmd,k,dye]=raw.split(':'),g=this.game,prior=g?.messages.at(-1)
    if(cmd==='studyItem'||cmd==='finishItem'||cmd==='unpickItem'){
      const gallery=itemStudyState(this,k)
      if(cmd==='unpickItem'){
        if(gallery?.from!=='pack'||!unpickLots(g,k).length)return
        gallery.unpicking=true
        gallery.ids=[k]
        gallery.index=0
      }
      if(cmd==='finishItem'){
        if(gallery?.from!=='pack'||!printFabric(g,k))return
        gallery.printing=true
        gallery.ids=gallery.ids.filter(id=>printFabric(g,id))
        gallery.index=gallery.ids.indexOf(k)
      }
      if(gallery){
        const host=$('panel')
        host.querySelector('[data-do="'+cmd+':'+k+'"]')?.focus({preventScroll:true})
        this.itemStudy={...gallery,focus:rememberPanel(host)}
        this.panelId='itemStudy'
        panel(this)
      }
      return
    }
    if(cmd==='shopping'&&this.panelId==='itemStudy'){
      const study=this.itemStudy
      if(!study?.track||k!==study.track||!editList(g,k))return
      if(this.online?.dedicated)this.online.command(menuAction(cmd,k))
      this.save()
      study.updateList()
      return
    }
    if(cmd==='unpick'){
      const study=this.itemStudy
      if(this.panelId!=='itemStudy'||!study?.unpicking||study.from!=='pack')return
      const id=study.ids[study.index]
      if(k?.split('~')[0]!==id||!unpick(g,k)){
        g.message('Spare unavailable · check the backpack again')
        panel(this)
        return
      }
      if(this.online?.dedicated)this.online.command(menuAction(cmd,k))
      this.selected=g.bag[id]?id:null
      this.save()
      this.close()
      return
    }
    if(cmd==='printRecipe'||cmd==='printCloth'){
      const study=this.itemStudy
      if(this.panelId!=='itemStudy'||!study?.printing||study.from!=='pack')return
      if(cmd==='printRecipe'){
        if(recipeFor(k,g)){
          this.close()
          this.show('craft',{inspectItem:k})
          revealRecipe($('panel'))
        }
        return
      }
      const id=study.ids[study.index]
      if(k?.split('~')[0]!==id||!applyPrint(g,k)){
        g.message('Finish unavailable · check the supplies again')
        panel(this)
        return
      }
      if(this.online?.dedicated)this.online.command(menuAction(cmd,k))
      this.selected=id
      this.save()
      this.close()
      return
    }
    if(this.panelId==='error'){
      if(cmd==='copyCode')await copyText($('failureCode'),$('codeStatus'),'Diagnostic code copied.')
      else if(cmd==='recoverSaves'&&!this.data.room){this.home();await this.showSaves()}
      else if(cmd==='close'||cmd==='quit')this.home()
      return
    }
    if(cmd==='retryAtlas'){
      if(this.panelId==='atlas')this.show('atlas',this.data)
      return
    }
    if(cmd==='retrySound'){
      if(this.panelId==='settings')await this.audio.retry()
      return
    }
    if(cmd==='takeAmount'||cmd==='stowAmount'){
      if(this.panelId!=='loot')return
      const source=this.data,deposit=cmd==='stowAmount'
      chooseAmount(g,source,g.cache[source.id],k,deposit,n=>{
        if(this.game===g&&this.panelId==='loot'&&this.data===source)
          this.cmd((deposit?'stow:':'take:')+k,n).catch(err=>this.error(err))
      })
      return
    }
    if(cmd==='use'&&isCampItem(k)){this.startPlacement(k);return}
    if(cmd==='boats'){
      await boatAction(this,k,panel)
      return
    }
    if(cmd==='metroStart'&&this.panelId==='new'){
      chooseMetro(this,'metro-infested')
      return
    }
    if(cmd==='encounter'&&this.panelId==='new'){
      if(chooseEncounter(this,k))$('spawnNote')?.focus()
      return
    }
    if((cmd==='adjustPopulation'||cmd==='begin')&&needsPursuit(encounters.selected(this)?.visit,this.rules)){
      const field=$('rule-population')
      field.closest('details').open=true
      field.focus()
      return
    }
    if(cmd==='startSkiff'&&this.panelId==='new'&&this.mode==='explore'&&!this.online){
      await this.start(seaTrial('EW1-skiff-bc42b05b-07'))
      return
    }
    if(g&&this.online?.dedicated&&cmd!=='closet')this.online.command(menuAction(cmd,k,cmd==='motors'?this.motors:this.data,amount,dye))
    this.audio.unlock()
    if(!['take','stow','all','pack','craft','map','atlas','journal','photo','inspect'].includes(cmd))
      this.audio.play(cmd==='close'||cmd==='resume'?'back':'ui')
    if(cmd==='multiplayer')this.lobby()
    else if(cmd==='openRoom')this.openRoom(k)
    else if(cmd==='newWorld'||cmd==='myWorlds'){
      if(this.panelId!=='multiplayer'||this.online&&this.online.state!=='closed')return
      this.data.pick=cmd==='myWorlds'
      panel(this)
    }
    else if(cmd==='reloadWorlds')this.lobby(this.data.room)
    else if(cmd==='setOut')this.setOut()
    else if(cmd==='copyInvite')await this.copyInvite()
    else if(cmd==='regroup'&&g?.peer){
      const [x,y]=g.peer.p
      await this.travel({seed:g.seed,x:x+1.8,y,regroup:true})
    }else if(cmd==='new'){
      if(this.cancelledSetup)this.show('new',{draft:this.cancelledSetup})
      else{
        this.rules=standardRules;this.rulesOpen=false
        this.testKit=undefined;this.seed=randomSeed();this.point=this.link=null;this.siege=false;this.mode='survival';this.show('new')
      }
    }else if(cmd==='literalSeed'&&this.panelId==='new'&&this.unconfirmedLink){
      this.unconfirmedLink=null
      panel(this)
      $('seed').focus()
    }else if(cmd==='begin'||cmd==='retry'){
      if(cmd==='begin'&&this.unconfirmedLink&&$('seed')){
        $('seed').focus()
        $('seed').select()
        $('spawnNote').scrollIntoView({block:'nearest'})
        return
      }
      const nonce=crypto.getRandomValues(new Uint32Array(1))[0]
      if(cmd==='retry'){
        if(this.panelId==='death'&&g?.dead&&!this.online)await this.start(retryRun(g,nonce))
      }else{
        const run=selectedMetro(this)??encounters.selected(this)??{seed:viewSeed($('seed').value)||randomSeed(),
          mode:this.mode,siege:this.siege,point:this.point}
        await this.start({...run,...starterSelection(this),testKit:this.testKit,rules:this.rules,nonce},launchDraft(this,run.seed))
      }
    }else if(cmd==='postcards')this.show('postcards',openAlbum(this.saved,GAME_FILES.buildings,GAME_FILES.districts))
    else if(this.panelId==='postcards'&&['surveyCard','surveyFamily','sectionCard','buildingCard','buildingGroup','buildingView','districtCard','districtGroup','districtTime','volume','shelf','pickCard','tripMode'].includes(cmd)){
      browseAlbum(this.data,cmd,k,GAME_FILES.formations,GAME_FILES.buildings,GAME_FILES.districts)
      panel(this)
      // The single-column picker can be a screen below the photograph.
      const district=cmd==='districtCard'||cmd==='districtTime'
      if((district||cmd==='buildingCard'||cmd==='buildingView')&&matchMedia('(max-width:720px)').matches){
        const sheet=$('panel')
        sheet.querySelector(district?'[data-do="districtTime"]':'[data-do="buildingView"]')?.focus({preventScroll:true})
        sheet.querySelector('.buildingSpread .tripPage')?.scrollIntoView({block:'nearest'})
      }
    }else if(cmd==='districtVisit'&&this.panelId==='postcards'){
      const card=GAME_FILES.districts.find(c=>c.id===this.data.district)
      if(!card||k!==districtKey(card,this.data.midnight))return
      const visit=visitRun(k)
      if(visit)await this.start({...visit,...readStarterLook(),loadingText:'Walking to '+card.title+'…'})
    }else if(cmd==='buildingVisit'&&this.panelId==='postcards'&&k===this.data.building){
      const card=GAME_FILES.buildings.find(c=>c.id===k),visit=card&&visitRun('building-'+k)
      if(visit)await this.start({...visit,...readStarterLook(),loadingText:'Visiting '+card.title+'…'})
    }else if((cmd==='surveyVisit'||cmd==='surveyFly')&&this.panelId==='postcards'){
      const card=GAME_FILES.formations.find(c=>c.model===k)
      if(!card)return
      const fly=cmd==='surveyFly'
      this.link=surveyStart(card,fly)
      const loadingText=(fly?'Preparing a flight over ':'Preparing a walk at ')+card.title+'…'
      await this.start({seed:card.seed,point:this.link.point,mode:'explore',loadingText,nonce:crypto.getRandomValues(new Uint32Array(1))[0]})
    }else if(cmd==='visit'&&this.panelId==='postcards'){
      const saved=tripState(GAME_FILES.trips,k,this.data.survival,crypto.getRandomValues(new Uint32Array(1))[0])
      if(saved)await this.start({seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved})
    }else if(cmd==='saves')await this.showSaves()
    else if(cmd==='removeRun'&&this.panelId==='saves'&&this.data[+k]){
      this.show('confirmDelete',{entry:this.data[+k],entries:this.data,index:+k})
      $('panel').querySelector('.actions [data-do="close"]')?.focus()
    }
    else if(cmd==='deleteRun'&&this.panelId==='confirmDelete')await this.removeSurvivor()
    else if(cmd==='archive'){
      const list=this.data,entry=list?.[+k]
      if(this.panelId!=='saves'||!entry)return
      const current=panelRequest(this)
      try{
        const state=await this.records.get(entry)
        if(current())await this.export(validateLocalRun(state,entry.seed),current)
      }catch(error){
        if(current()&&this.data===list)this.exportStatus(exportProblem(error))
      }
    }
    else if(cmd==='retryStart'&&this.panelId==='startFailed'){
      const {id,options}=this.data.retry
      if(options)await this.start(options,this.data.draft)
      else await this.openSelection(id)
    }
    else if(cmd==='continue'||cmd==='loadRun'){
      await this.openSelection(cmd==='continue'?runId(this.saved):this.data[+k].id)
    }else if(cmd==='copyRun'&&this.panelId==='runCopy'){
      const saved=copyRun(this.data.saved)
      await this.start({seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved})
    }else if(cmd==='worldOnly'&&this.panelId==='runCopy'){
      const {seed,point}=this.data
      await this.start({seed,point,mode:'explore',nonce:crypto.getRandomValues(new Uint32Array(1))[0]})
    }else if(cmd==='mode'){
      if(this.mode!==k)this.testKit=undefined
      this.mode=k;panel(this)
    }
    else if(cmd==='unpin'){
      const previous=unpinEncounter(this)
      if(!previous)this.point=this.link=null
      panel(this)
      if(previous)$('panel').querySelector('[data-do="encounter:'+previous+'"]')?.focus()
    }
    else if(cmd==='roll'){this.unconfirmedLink=this.point=this.link=null;this.seed=randomSeed();panel(this)}
    else if(cmd==='timings'){
      try{
        const report=this.panelId==='results'?this.result:this.trace?.report(g,this.metrics,this.gpuProbe,this.view)
        this.exportStatus(report?downloadNotice(exportTrace(report),'Elsewhere-3D-timings.json'):'No recorded frames yet.')
      }catch{this.exportStatus('Timings unavailable. Try exporting again before leaving this screen.')}
    }
    else if(cmd==='bench'){
      // An unattended test does not need to capture the pointer.
      const seed=this.panelId==='results'?g.seed:'Ember-Field'
      const scene=this.panelId==='results'&&interiorRun(g.interiorTest?.key)
      await this.start(scene||{seed,mode:'horde',nonce:47,benchmark:true})
    }
    else if((cmd==='keepsake'||cmd==='keepSet')&&souvenirIds.has(k)){
      if(this.panelId==='supplies')this.close()
      if(this.panelId==='pack'||this.panelId==='craft')this.show('journal',{group:'Keepsakes',keepsake:k})
      else if(this.panelId==='journal'&&this.group==='Keepsakes'){
        this.selected=k
        panel(this)
        const selected=$('panel').querySelector(cmd==='keepSet'?'.keepTab[aria-pressed=true]':'.keepTile[aria-pressed=true]')
        selected?.focus({preventScroll:true})
        selected?.scrollIntoView({block:'nearest',inline:'nearest'})
      }
    }
    else if(cmd==='assemble'&&this.panelId==='supplies'&&this.supplyPage?.list){
      if(confirmCraft(g,k))this.save()
      panel(this)
    }
    else if(cmd==='shopping'&&['supplies','craft'].includes(this.panelId)){
      if(editList(g,k))this.save()
      panel(this)
    }
    else if(cmd==='findGoods'&&(['pack','craft'].includes(this.panelId)||this.panelId==='loot'&&pocketLink(this.data,k)||
      this.panelId==='journal'&&
      (this.group==='Keepsakes'&&souvenirIds.has(k)||this.group==='Finds'&&inJournal(g,k)))){
      // This is a reference page inside the current menu. Preserve the
      // selected recipe, search, history, focus and inventory return path.
      if(this.panelId==='loot')$('panel').querySelector('[data-do="findGoods:'+k+'"]')?.focus({preventScroll:true})
      this.supplyPage={from:this.panelId,focus:rememberPanel($('panel')),group:this.panelId==='journal'&&this.group==='Keepsakes'?'Keepsakes':'',
        query:'',scope:'',list:k==='planning',id:k==='planning'?null:k||this.selected}
      this.panelId='supplies'
      panel(this)
    }
    else if(this.panelId==='supplies'&&['supplyRecipe','supplyUses','supplyInspect'].includes(cmd)){
      this.close()
      if(cmd==='supplyInspect')this.show('pack',{inspectItem:k})
      else if(cmd==='supplyUses')this.show('craft',{group:'Ingredient',ingredient:k})
      else if(this.panelId==='craft'){
        if(followRecipe(this,k,$('panel').querySelector('.recipes .list').scrollTop))panel(this)
        revealRecipe($('panel'))
      }else{
        this.show('craft',{inspectItem:k})
        revealRecipe($('panel'))
      }
    }
    else if(cmd==='close')this.close()
    else if(cmd==='keepLanding'&&this.panelId==='landing'&&g.arrivalPending){
      delete g.arrivalPending
      this.resume();this.save()
    }else if(cmd==='otherLanding'&&this.panelId==='landing'&&g.arrivalPending){
      const next=retryRun(g,crypto.getRandomValues(new Uint32Array(1))[0])
      this.home()
      await this.start(next)
    }
    else if(cmd==='leaveWorld'&&this.panelId==='pause'&&this.online&&!this.online.durable&&!this.online.host){
      this.show('leaveWorld')
      $('panel').querySelector('.actions [data-do="close"]').focus()
    }
    else if(cmd==='recovery'&&this.panelId==='pause'&&!g.benchmark){
      this.show('recovery',recoveryPlan(g))
      $('panel').querySelector('[data-do="close"]')?.focus()
    }else if(cmd==='recover'&&this.panelId==='recovery'&&this.data?.p){
      if(this.online?.dedicated){
        if(!this.online.command({cmd:'recover'})){
          this.show('recovery',{reason:'Wait for the host to reconnect and try again.'})
          return
        }
      }else{
        if(!recoverSurvivor(g,this.data)){this.show('recovery',recoveryPlan(g));return}
        this.save()
      }
      this.resume()
    }
    else if(cmd==='resume')this.resume()
    else if(cmd==='flight'){toggleFlight(g);this.resume()}
    else if(cmd==='retune'){retune(g);this.resume()}
    else if(cmd==='findRelay')this.show('atlas',{p:remoteSignal(g)?.p})
    else if(cmd==='nextRound'){
      g.nextRound()
      if(g.needsRally)await this.rally(g)
      else this.resume()
    }
    else if(cmd==='home')await this.saveAndQuit()
    else if(cmd==='quit')this.home()
    else if(cmd==='export'&&this.panelId==='new'&&this.saved){
      this.show('exportReview',{saved:this.saved,fileOrigin:this.fileOrigin('export')})
    }
    else if(cmd==='export')await this.export(this.panelId==='exportReview'?this.data.saved:null,panelRequest(this))
    else if(cmd==='import')$('file').click()
    else if(cmd==='contactAction'){
      if(speak(g,k)){this.save();this.resume()}
    }else if(cmd==='crewMap'&&g?.partner){
      const a=g.partner
      let missing=false
      if(k!=='meet'||(missing=!pinMeeting(g))){
        const stop=k==='first'?a.round?.sites[0]:k==='second'?a.round?.sites[1]:k==='call'?a.round?.call:null
        g.marker=(stop?.p||(k==='home'?a.home.p:a.p)).slice()
        g.route=g.routePlan=g.directions=null
      }
      this.show('map')
      if(missing)this.map?.routeFeedback('No dry approach found here. Showing '+a.name+' instead.')
    }else if(cmd==='crewWait'&&this.panelId==='departures'&&this.data.selected){
      if(k==='confirm'&&waitAtStop(g,this.data.leaveCrew))this.save()
      this.data.leaveCrew=k==='ask'
      panel(this)
    }
    else if(cmd==='counterMap'&&this.panelId==='exchange'){
      const c=countersNearby(g)[Number(k)]
      if(c){g.marker=c.p.slice();g.route=null;this.show('map')}
    }else if((cmd==='buy'||cmd==='sell'||cmd==='buyList')&&this.panelId==='exchange'){
      if(cmd==='buyList'?checkout(g,k):exchange(g,k,cmd==='sell',dye))this.save()
      else this.audio.play('deny')
      panel(this)
    }
    else if(cmd==='wildMap'){
      const p=animalPin(g,k)
      if(p){g.marker=p;g.route=null;this.show('map')}
    }
    else if(cmd==='workbench'&&this.panelId==='loot')this.show('craft',{group:'Workbench'})
    else if(cmd==='markField'&&this.panelId==='map')this.show('journal',{group:'Field'})
    else if(cmd==='openTrades'&&this.panelId==='craft')this.show('journal',{group:'Trades'})
    else if(cmd==='planMeal'&&this.panelId==='journal')this.show('craft',{group:'Cooking',mealFilter:'balance'})
    else if(cmd==='tradeRecipes'&&this.panelId==='journal')this.show('craft',{group:'Trades'})
    else if(cmd==='trail'&&this.panelId==='journal'&&this.group==='Add-ons'){
      if(k==='open'){$('trailFile').click();return}
      if(k==='recipes'){this.show('craft',{group:'Add-ons'});return}
      if(k==='export'){
        try{this.exportStatus(downloadNotice(downloadPack(g,document),'Elsewhere-trail.json'))}
        catch{this.exportStatus('Could not prepare this trail. Retry the export here.')}
        return
      }
      if(k==='preview')previewPack(g,$('trailText').value)
      else if(packAction(g,k)){
        this.save()
        if(k==='mark'){this.show('map',{fieldMark:true});return}
      }
      panel(this)
      if(k==='preview'||k==='sample')showPackResult($('panel'))
    }
    else if(cmd==='closet'&&this.panelId==='journal'&&(this.group||'Condition')==='Condition'){
      if(closetAction(g,k))this.save()
    }
    else if(this.panelId==='journal'&&(cmd==='trade'&&this.group==='Trades'||cmd==='garment'&&(this.group||'Condition')==='Condition')){
      const y=$('panel').querySelector('.journalPage').scrollTop
      if((cmd==='trade'?tradeAction:garmentAction)(g,k))this.save()
      if(g.dead)return
      panel(this)
      $('panel').querySelector('.journalPage').scrollTop=y
    }
    else if(cmd==='expedition'&&this.panelId==='journal'&&this.group==='Team'){
      await expeditionAction(g,k,()=>{if(this.game===g&&this.panelId==='journal'&&this.group==='Team')panel(this)})
    }
    else if(this.panelId==='journal'&&(cmd==='herd'&&this.group==='Herd'||cmd==='shelter'&&this.group==='Shelter')){
      if((cmd==='herd'?herdAction:shelterAction)(g,k))this.save()
      panel(this)
    }
    else if(this.panelId==='journal'&&this.group==='Field'&&
      ['writeNote','editNote','cancelEdit','removeNote','deleteNote','recallNote','listen'].includes(cmd)){
      const changed=fieldAction(this,cmd,Number(k))
      if(cmd==='writeNote'&&!changed){$('noteText')?.focus();return}
      if(changed)this.save()
      if(cmd==='recallNote'&&changed)this.show('map',{fieldMark:true})
      else{
        panel(this)
        if(cmd==='editNote'||cmd==='cancelEdit'||cmd==='deleteNote')$('noteText')?.focus()
      }
    }
    else if(cmd==='journalMap'){
      const p=journalPoint(g,k)
      if(p){g.marker=p;g.route=g.directions=null;this.show('map')}
    }else if(cmd==='discardPrint'&&this.panelId==='journal'&&this.group==='Album'&&k===this.selected){
      g.prints.splice(Number(k),1);this.selected=null;this.save();panel(this)
    }else if(cmd==='setAlarm'&&this.panelId==='alarm'){
      const el=$('alarmTime')
      if(k!=='off'&&!el.reportValidity())return
      if(alarmSetting(g,k==='off'?-1:el.valueAsNumber/60000)){this.save();this.show('pack')}
    }
    else if(cmd==='motors'&&k==='spawn'&&this.online?.dedicated&&this.motors?.catalog&&g.mode==='explore'){
      this.lastCar={model:this.motors.model,scheme:this.motors.preview?.scheme,code:this.motors.code}
      this.resume()
    }else if(cmd==='motors')await motorAction(this,k,panel)
    else if(cmd==='motorsPage')this.show('journal',{group:'Cars',motors:this.data?.motors})
    else if(cmd==='shops')this.show('journal',{group:'Shops'})
    else if(cmd==='searchShops'&&this.panelId==='journal'&&this.group==='Shops')await extendDirectory(this,panel)
    else if(cmd==='shopNext'){
      const sheet=$('panel').querySelector('.journalPage')
      if(shopPage(this,k,true)){
        const scroll=sheet.scrollTop
        panel(this)
        $('panel').querySelector('.journalPage').scrollTop=scroll
        $('panel').querySelector('[data-do="shopNext:'+k+'"]')?.focus({preventScroll:true})
      }
    }else if(cmd==='shopMap'){
      const shop=shopPage(this,k)
      if(shop){
        g.marker=shop.p.slice();g.route=null
        this.show('map',{shop})
      }
    }
    else if(cmd==='deck'&&this.panelId==='journal'&&this.group==='Tapes'){
      if(deckCommand(g,k))this.packChanged=true
      panel(this)
    }
    else if((cmd==='personal'||cmd==='select'&&this.group==='Skills')&&this.panelId==='journal'){
      const scroll=$('panel').querySelector('.journalPage').scrollTop
      const dressing=cmd==='personal'&&dressingChoice(g,k)
      if(cmd==='select')this.selected=k
      else{
        if(personalAction(g,k)){
          if(dressing)(this.treated??=new Map()).set(dressing.key,dressing.id)
          if(k==='exercise')this.circuitResult=g.messages.at(-1)?.text
          this.save()
        }
        if(g.dead)return
        this.selected=null
      }
      panel(this)
      $('panel').querySelector('.journalPage').scrollTop=scroll
      const chosen=dressing?$('panel').querySelector('[data-do="personal:dress/'+dressing.key+'"]'):
        cmd==='personal'&&$('chosen-'+k.split('/')[0])
      if(chosen){
        chosen.focus({preventScroll:true})
        chosen.scrollIntoView({block:'nearest'})
      }
      if(k==='exercise'&&this.circuitResult){
        $('panel').querySelector('.trainingResult')?.scrollIntoView({block:'nearest'})
        return
      }
    }
    else if(cmd==='group'||cmd==='training'&&this.panelId==='journal'){
      const next=cmd==='training'?'Skills':k
      if(next!==(this.group||'Condition'))this.treated=this.circuitResult=null
      this.group=next;this.selected=null;panel(this)
      if(this.panelId==='journal')$('panel').querySelector('.journalPage').scrollTop=0
      if(cmd==='training'){
        $('training').focus({preventScroll:true})
        $('training').scrollIntoView({block:'start',behavior:'instant'})
      }
    }
    else if(cmd==='select'){this.selected=k;panel(this)}
    else if(this.panelId==='craft'&&(this.group==='Cooking'&&cmd==='mealFilter'||this.group==='Sewing'&&cmd==='sewingFilter')){
      this[cmd]=k;this.selected=null;panel(this)
      $('panel').querySelector('.recipes .list').scrollTop=0
      $('panel').querySelector('.mealFilters [aria-pressed="true"]').focus({preventScroll:true})
    }
    else if(this.panelId==='craft'&&cmd==='recipe'){
      if(!followRecipe(this,k,$('panel').querySelector('.recipes .list').scrollTop))return
      panel(this)
      revealRecipe($('panel'))
    }
    else if(this.panelId==='craft'&&cmd==='recipeBack'){
      const top=previousRecipe(this)
      if(top===undefined)return
      panel(this)
      revealRecipe($('panel'),top)
    }
    else if(cmd==='reclaim'||cmd==='reclaimChoice'){
      if(cmd==='reclaim'&&confirmReclaim(g,k))this.save()
      this.reclaimChoice=cmd==='reclaimChoice'?k:null
      this.selected=k.split('~',1)[0]
      panel(this)
      if(cmd==='reclaimChoice')$('panel').querySelector('[data-do^="reclaimChoice:"]')?.focus()
      else revealRecipe($('panel'))
    }
    else if(cmd==='make'||cmd==='batch'){
      const r=recipeFor(k,g)
      if(r&&g.craft(k,cmd==='batch'?maxBatch(g,r):1))this.save()
      this.selected=k;panel(this)
      revealRecipe($('panel'))
    }
    else if(cmd==='use'||cmd==='drop'){
      const result=cmd==='use'?g.use(k):g.drop(k)
      if(g.dead)return
      if(result&&g.structures.at(-1)?.type===k)this.resume()
      else panel(this)
    }else if(cmd==='camp'){
      const spot=campSource(g)
      if(!spot||spot.id!==this.data?.id)return
      if(k==='cook')this.show('craft',{group:'Cooking'})
      else if(k==='rest'){this.resume();if(g.sleep(240))this.save()}
      else if(k==='pin'){
        g.marker=g.caravans[spot.id].p.slice();g.route=null
        this.show('map')
      }
    }else if(cmd==='carSleep'&&this.panelId==='loot'&&this.data?.vehicle===g.driving){
      this.resume();g.sleepInCar()
    }else if(cmd==='finishHome'&&this.panelId==='loot'){
      if(finishHome(g,this.data))this.save()
      panel(this)
    }else if(cmd==='powerFridge'&&this.panelId==='loot'){
      if(powerFridge(g,this.data,k))this.save()
      panel(this)
    }else if(cmd==='salvageWheel'&&this.panelId==='loot'){
      if(salvageWheel(g,this.data.id)){this.save();panel(this)}
    }else if(cmd==='service'){
      if(this.data?.vehicle&&g.serviceVehicle(k,this.data)){this.save();panel(this)}
    }else if(cmd==='take'||cmd==='stow'||cmd==='all'||cmd==='dress'&&this.panelId==='loot'){
      const c=this.data
      if(cmd==='all')takeContainer(g,c,k)
      else if(cmd==='dress')putOnSet(g,c,k)
      else if(!moveAmount(g,c,k,amount??1,cmd==='stow'))g.sound('deny')
      if(!Object.keys(g.cache[c.id]||{}).length&&!c.storage){g.cleanDrop(c);this.resume()}
      else panel(this)
    }else if(cmd==='keyboard'&&this.panelId==='settings'){
      const restore=rememberSettings($('panel'),cmd)
      editKeys($('panel'),this.settings,keyboard=>{
        this.settings.keyboard=keyboard
        return write(optionKey,this.settings)
      },()=>{
        panel(this)
        restore()
      })
    }else if(cmd==='applyDefaults'&&this.panelId==='defaults'){
      bindings.load()
      Object.assign(this.settings,defaults,{keyboard:bindings.save()})
      const saved=this.options()
      this.show('settings')
      $('settingsStatus').textContent=saved?'Device settings reset to defaults.':
        'Settings reset for this visit. This browser could not save your changes.'
    }else if(cmd==='mute'){this.settings.mute=!this.settings.mute;this.options('mute')}
    else if(cmd==='reportFile'&&this.panelId==='runtime'){
      const body=$('reportBody'),status=$('reportStatus')
      if(downloadJSON(document,body.value,'Elsewhere-support.json'))status.textContent='Check downloads for Elsewhere-support.json.'
      else{
        body.focus();body.select()
        status.textContent='Download unavailable. Copy the selected report instead.'
      }
    }
    else if(cmd==='fullscreen'){
      const task=this.screenRequest={}
      const problem=await fullscreen(document)
      if(this.screenRequest!==task)return
      this.fullscreenProblem=problem
      this.runtimeNotice()
      if(problem&&g&&this.game===g)g.message(problem)
    }else if(cmd==='photo'&&k==='sky'&&g.mode==='explore'){
      this.show('photo');this.photo.sky.show(true)
    }else if(cmd==='use-sky'&&this.photo?.sky.apply()){
      this.parentPanel=null;this.close();this.save()
    }else if(cmd==='travel')await this.travel(this.atlas.destination())
    else if(cmd==='reviewTravel'&&this.panelId==='travelFailed'){
      const {q,platform}=this.data.request
      if(q&&!q.airfield&&!platform&&!g.trainTrip)this.show('atlas',{p:[q.x,q.y],z:q.z})
    }else if(cmd==='retryTravel'&&this.panelId==='travelFailed'){
      await moveTo(this,{...this.data.request,proceed:k==='proceed'&&this.data.storage})
    }else if(cmd==='platform'&&this.panelId==='travelFailed'&&g.trainTrip)await moveTo(this,returnTicket(g))
    else if(cmd==='lift'&&this.panelId==='departures'){
      if(changeLevel(g,this.data.fixture,Number(k))){
        this.view.lastHeight=undefined;this.view.camDistance=.45
        this.resume();this.save()
      }else{this.resume();g.message('Move closer to the lift or clear its landing.')}
    }
    else if(cmd==='trip'&&this.panelId==='departures'){
      this.data.leaveCrew=false
      this.data.selected=this.data.trips?.[+k]
      panel(this)
    }else if(cmd==='ride'&&this.panelId==='departures'){
      if(!this.data.selected||canTravel(g,this.data.selected))return
      this.save()
      if(!this.online?.dedicated&&startTrainTrip(g,this.data.id,this.data.selected))this.resume()
      else await this.board()
    }else if(cmd==='board')await this.board()
    else if(cmd==='inspect'){
      const p=this.panelId==='map'?(g.marker||g.p).slice():inspectionPoint(g)
      const shop=this.panelId==='map'&&this.map.source?.shop
      const request={p,shop:shop&&dist(shop.p,p)<.01?shop:undefined}
      this.show('inspect',request)
      try{
        const result=await this.world.ask('details',{p})
        if(this.panelId==='inspect'&&this.data===request){this.data={...result,shop:request.shop};panel(this)}
      }catch(e){
        if(this.panelId==='inspect'&&this.data===request){request.error=e.message;panel(this)}
      }
    }else if(cmd==='showPlace')this.show('atlas',{p:this.data.p})
    else if(cmd==='markEntrance'&&this.panelId==='inspect'){
      const arrival=this.data?.features?.[k]?.arrival
      if(arrival){g.marker=arrival.p.slice();g.route=null;this.show('map')}
    }
    else if(cmd==='markPlace'){g.marker=this.data.p;g.route=null;this.show('map')}
    else if(cmd==='locateAtlas')this.atlas.send('focus',{x:g.p[0],y:g.p[1]})
    else if(cmd==='pinAtlas'){
      const q=this.atlas.view
      atlasRoute(g,q);this.resume()
    }else if(cmd==='clearPin')this.map.clearPin()
    else if(cmd==='copyView'&&g)this.show('shareView',{link:flightURL(g,location.href)})
    else if(cmd==='copyLink'&&this.panelId==='shareView'){
      await copyText($('viewLink'),$('linkStatus'),'View copied. Paste it into New game to visit.')
    }
    else if(cmd==='findFuel'&&this.panelId==='map')await this.map.findFuel()
    else if(cmd==='findBoat'&&this.panelId==='map')this.map.findBoat()
    else if(cmd==='boatPage'&&this.panelId==='map')this.show('journal',{group:'Boats'})
    else if((cmd==='findAirport'||cmd==='findTerminal')&&this.panelId==='map')await this.map.findAirport(cmd==='findTerminal')
    else if(cmd==='flyFromStand'&&this.panelId==='map'&&g.mode==='explore'){
      const place=this.map.source?.airfield
      if(place)await this.travel({seed:g.seed,x:place.approach[0],y:place.approach[1],airfield:place})
    }
    else if(cmd==='setup'&&this.panelId==='garage'){
      benchCommand(this,k,panel)
    }else if(cmd==='rigView'&&this.panelId==='garage'){
      this.data.rig=this.data.rig===false
      panel(this)
    }else if(cmd==='bay'&&this.panelId==='garage'){
      if(serviceBay(g,this.data.pump,k,this.data.finish,this.data.livery)){
        if(k==='tour'){this.data.rig=true;delete this.data.angle}
        this.save()
      }
      panel(this)
    }else if((cmd==='coat'||cmd==='stripe')&&this.panelId==='garage'){
      this.data.rig=false
      this.data[cmd==='coat'?'finish':'livery']=+k
      if(cmd==='stripe'&&+k>=3&&this.data.finish==null)this.data.finish=depotCoats[k-3]
      panel(this)
    }
    else if(cmd==='recenter')this.map.controls.act('home')
    else if(cmd==='navigate')await this.map.navigate()
    else this.show(cmd)
    const last=g?.messages.at(-1)
    if(g&&!this.playing&&this.game===g&&last!==prior&&last?.until>g.time){
      clearTimeout(this.menuNotice)
      // The injury row already shows this receipt. Keep its live announcement
      // without laying a second copy over the journal tabs.
      const treated=last.group==='treatment'
      update('messages',(treated?'<span class="srOnly">':'<span>')+esc(last.text)+'</span>')
      // The panel clock runs while simulation time is frozen. Don't
      // replay a delivered quest receipt when the player resumes.
      if(last.group==='relay'||treated)g.messages.pop()
      this.menuNotice=setTimeout(()=>{if(!this.playing)update('messages','')},2350)
    }
  }
  options(key){
    if(!key||Object.hasOwn(displayDefaults,key))this.applyDisplay()
    const saved=write(optionKey,this.settings)
    this.audio.volume()
    if(Object.hasOwn(displayDefaults,key)||Object.hasOwn(effortDefaults,key))return
    if(key==='volume'||key==='music'||Object.hasOwn(mixDefaults,key))return
    mainMenu(this.saved,this.settings)
    if(this.view)this.frameTimes.option(this.view,key)
    return saved
  }
  get graphicsLost(){return this.graphics.lost}
  async restoreGraphics(){
    try{
      const resumed=await this.graphics.restore(async current=>{
        const view=this.view,g=this.game
        if(!view)return
        view.uniforms.mirrorOn.value=0
        if(!g?.ready||this.loading)return
        await this.graphics.warm(view,g.mode,()=>current()&&this.game===g&&!this.loading)
        if(!current()||this.game!==g||this.loading)return
        if(this.photo){this.photo.change();this.photo.render()}
        else if(this.playing||['contact','pause','train'].includes(this.panelId))view.draw(g,0)
      })
      if(!resumed)return
      this.clock.wake(this);this.frameTimes.reset()
      $('graphicsPause').hidden=true
    }catch(error){
      $('graphicsPause').hidden=true
      this.error(error)
    }
  }
  events(){
    // Three recreates the GL resources. Suspend play until it is safe to
    // draw again, even if the browser keeps sending animation frames.
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault()
      this.graphics.suspend(this.view,this)
      this.gpuProbe?.reset('lost')
      this.gpuProbe=null
      this.clock.interrupt(this,'Graphics context lost')
      $('graphicsPause').hidden=false
    })
    canvas.addEventListener('webglcontextrestored',()=>this.restoreGraphics())
    // A direct link, keyboard-only navigation and the first settings
    // change are all valid first gestures. Never start sound on page load.
    document.addEventListener('pointerdown',()=>this.audio.unlock(),{capture:true,passive:true})
    this.clock.bind(this,document,window)
    document.addEventListener('change',e=>{
      if(e.target.id==='crewLink'&&$('copyResult'))$('copyResult').textContent='Copy the private invitation for this guest.'
      if(this.panelId==='runtime'&&['reportIssue','reportSeed','reportMetrics'].includes(e.target.id)){
        this.previewReport()
        return
      }
      if(this.panelId==='journal'&&e.target.id.startsWith('closet')){
        closetInput(this.game,e.target.id)
        return
      }
      if(this.panelId==='new'&&e.target.dataset?.rule){
        const key=e.target.dataset.rule
        this.rules=changeRule(this.rules||standardRules,key,e.target.value)
        this.rulesOpen=true
        panel(this)
        $('rule-'+key)?.focus({preventScroll:true})
        return
      }
      if(e.target.id==='trailFile'&&this.panelId==='journal'&&this.group==='Add-ons'){
        const g=this.game,file=e.target.files[0]
        if(file)readPackFile(g,file).then(changed=>{
          if(changed&&this.game===g&&this.panelId==='journal'&&this.group==='Add-ons'){
            panel(this)
            showPackResult($('panel'))
          }
        })
        return
      }
      const picker=e.target.id
      if(this.panelId==='postcards'&&['buildingGroup','districtGroup','surveyFamily','tripShelf'].includes(picker)){
        const cmd=picker==='tripShelf'?'shelf':picker
        this.cmd(cmd+':'+e.target.value).then(()=>$(picker)?.focus({preventScroll:true})).catch(err=>this.error(err))
      }else this.audio.preview(e.target.dataset?.option)
    })
    const repeatedChoice=journalClickGuard(),afterCancel=cancelClickGuard()
    document.addEventListener('mousedown',e=>{
      // Leave keyboard focus where cancellation put it.
      if(e.button===0&&afterCancel(null,e))e.preventDefault()
    })
    document.addEventListener('click',e=>{
      const b=e.target.closest('[data-do]')
      if(!b)return
      e.preventDefault()
      if(afterCancel(b.dataset.do,e)||b.getAttribute('aria-disabled')==='true'||repeatedChoice(b.dataset.do,e))return
      this.cmd(b.dataset.do).catch(err=>this.error(err))
    })
    document.addEventListener('input',e=>{
      const el=e.target,k=el.dataset.option
      if(el.id==='crewDNA'&&el.hasAttribute('aria-invalid')){
        el.removeAttribute('aria-invalid')
        $('crewCodeError').textContent=''
      }
      if(el.id==='recipeSearch'&&this.panelId==='craft'&&!e.isComposing){
        const pos=el.selectionStart
        this.recipeSearch=el.value;this.selected=null;panel(this)
        const input=$('recipeSearch')
        input.focus({preventScroll:true});input.setSelectionRange(pos,pos)
        $('panel').querySelector('.recipes .list').scrollTop=0
        return
      }
      if(this.panelId==='journal'&&this.group==='Tapes'&&tuneDeck(this.game,el))this.packChanged=true
      if(k){this.settings[k]=el.type==='checkbox'?el.checked:Number(el.value);this.options(k);if($('n-'+k))$('n-'+k).textContent=el.value}
      if(k==='adaptive')$('panel').querySelector('[data-option="adaptiveEffects"]').disabled=!el.checked
      if(k==='music'){
        const score=$('panel').querySelector('[data-option="score"]')
        $('scoreState').hidden=el.checked
        $('scoreOff').hidden=el.checked
        if(el.checked)score.removeAttribute('aria-describedby')
        else score.setAttribute('aria-describedby','scoreState')
      }
      if(k==='aimMode')$('panel').querySelector('[data-option="aimTiming"]').disabled=!!this.settings.aimMode
      if(k==='textScale')el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
      if(el.id.startsWith('motor'))motorInput(this,el,panel)
      if(el.id.startsWith('boat'))boatInput(this,el)
      if(el.id==='rememberLook')this.rememberLook=el.checked
      if(el.id==='testKit')this.testKit=el.checked
      if(el.id==='siege')this.siege=el.checked
      if(el.id==='seed'){
        this.unconfirmedLink=unrecognisedLocation(el.value)?el.value:null
        const link=!this.unconfirmedLink&&!e.isComposing&&readLocation(el.value)
        if(link){
          this.link=link;this.seed=link.seed;this.point=link.point
          if(link.view&&this.mode!=='explore'){this.testKit=undefined;this.mode='explore'}
          panel(this)
          $('seed').focus()
        }else{
          this.seed=viewSeed(el.value);this.point=this.link=null
          if($('spawnNote'))$('spawnNote').innerHTML=this.unconfirmedLink?seedLinkWarning(this.seed):el.value.trim().length>80?
            'Long seed. Starting with '+identifier(this.seed)+'.':'Start in a random settlement generated from this seed.'
        }
      }
    })
    $('file').onchange=async e=>{
      const file=e.target.files[0]
      if(!file)return
      e.target.value=''
      const fileOrigin=this.fileOrigin('import'),name=importName(file)
      const current=panelRequest(this)
      try{
        const data=await readBackup(file,current)
        if(current())this.show('runCopy',{...data,fileOrigin,name})
      }catch(e){if(current())this.show('importFailed',{fileOrigin,name,problem:e.message})}
    }
    addEventListener('resize',()=>{
      this.benchmark?.flag('Window resized');this.view?.resize();this.photo?.change();this.fitting.force=true
      if(this.panelId==='saves')updateSaveStep()
      if(this.panelId==='map')this.map.draw()
      if(this.panelId==='journal'&&this.group==='Skills')
        document.activeElement?.closest('.personalChoice')?.scrollIntoView({block:'nearest'})
      if(this.panelId==='pack')showPackStage(this)
      if(this.panelId==='garage'||this.panelId==='journal'&&this.group==='Cars')showGarageStage(this)
    })
    document.addEventListener('fullscreenchange',()=>{
      this.screenRequest=null;this.fullscreenProblem=''
      this.runtimeNotice()
      if(this.playing)this.clearControls()
      mainMenu(this.saved,this.settings)
    })
    for(const type of ['gamepadconnected','gamepaddisconnected'])
      addEventListener(type,e=>this.wheel.deviceChanged(e.gamepad?.index))
    document.addEventListener('pointerlockerror',()=>{
      this.pointer.cancel()
      if(this.playing&&this.settings.hints&&!this.pointer.locked&&!this.pointer.returning)
        this.game.message('Mouse capture unavailable. Drag on the scene to look around.',5)
    })
    document.addEventListener('pointerlockchange',()=>{
      // Continue a held press as soon as capture succeeds. In drag mode the
      // existing mouse-up threshold still separates a tap from a camera pan.
      const released=this.pointer.releasing
      const accepted=this.pointer.accept()
      this.dragging=false
      if(!accepted)reconcileMouse(this)
      if(this.playing&&accepted&&this.input.maybeTap&&this.dragDistance<6){
        this.input.primary=this.input.tap=true
        this.input.maybeTap=false
      }
      if(!released&&!document.pointerLockElement&&this.playing&&performance.now()-this.pointer.requestedAt>380&&!this.game.benchmark)this.show('pause')
    })
    addEventListener('keydown',raw=>{
      if(raw.defaultPrevented||raw.ctrlKey||raw.metaKey||raw.altKey||raw.isComposing)return
      if(launchRepeat(raw,this.panelId)){raw.preventDefault();return}
      if(!raw.repeat)this.audio.unlock()
      if(this.loading&&this.progress.task&&raw.code==='Escape'&&!raw.repeat){
        raw.preventDefault()
        this.progress.stop()
        return
      }
      if(this.loading||this.opening||this.panelId==='saving')return
      const g=this.game
      let action
      if(this.playing){
        if(!g||g.dead)return
        action=bindings.resolve(playContext(g),raw)
        if(raw.code==='Tab')raw.preventDefault()
      }else{
        if(cyclePanel($('panel'),raw))return
        action=menuActionFor(menuContext(this,raw.target),raw)
        const host=this.photo?$('photo'):this.panelId==='atlas'?$('atlas'):this.panelId?$('panel'):$('home')
        if(navigateMenu(host,action,raw))return
      }
      if(!action||this.graphicsLost&&this.playing&&action.id!=='back')return
      const e=commandEvent(raw,action),key=e.code
      if(action.id!=='confirm')e.preventDefault()
      if(e.repeat&&!this.playing&&!this.photo)return
      if(key==='F8'&&this.online?.dedicated&&g){
        e.preventDefault()
        if(!e.repeat)this.online.monitor.toggle()
        return
      }
      if(!e.repeat&&this.playing&&this.online?.dedicated&&['KeyW','KeyS','KeyA','KeyD','Space'].includes(key))
        this.online.monitor.moveAt=e.timeStamp
      if(g&&!e.repeat&&!g.dead&&
        (this.playing&&!g.flight||this.panelId==='journal'&&this.group==='Tapes')&&
        ['Slash','Semicolon','Quote'].includes(key)){
        e.preventDefault()
        if(deckCommand(g,key==='Slash'?'toggle':key==='Semicolon'?'prev':'next'))this.packChanged=true
        if(!this.playing)panel(this)
        return
      }
      if(!this.playing){
        if(this.panelId==='pack'&&$('panel').querySelector('.weaponRoom')){
          if(key==='Escape'){e.preventDefault();$('panel').querySelector('[data-back]').click()}
          return
        }
        if(key==='Escape'&&this.panelId){
          e.preventDefault()
          if(!e.repeat&&!this.photo?.sky.dismiss())this.close()
          return
        }
        if(this.photo){
          if(key==='KeyK'&&!e.repeat)this.close()
          else if(key==='KeyH'||!e.target.matches('input,select'))this.photo.key(key)
          return
        }
        if(key==='KeyJ'&&this.panelId==='journal'&&this.group==='Tapes'){
          if(!e.repeat)this.close()
          return
        }
        if(this.panelId==='journal'&&this.group==='Boats'){
          if(key==='Enter'&&['boatCode','boatSearch'].includes(e.target.id)){
            e.preventDefault()
            if(!e.repeat)this.cmd(e.target.id==='boatCode'?'boats:apply':'boats:first')
            return
          }
          if(key==='KeyV'&&e.shiftKey&&!e.target.matches('input,select')){if(!e.repeat)this.close();return}
        }
        if(this.panelId==='journal'&&this.group==='Cars'){
          if(e.target.id==='motorCode'&&key==='Enter'){
            e.preventDefault()
            if(!e.repeat)this.cmd('motors:apply')
            return
          }
          if(e.target.id==='motorName'&&key==='Enter'){
            e.preventDefault()
            if(!e.repeat)this.cmd('motors:name')
            return
          }
          if(e.target.id==='motorSearch'&&key==='Enter'){
            e.preventDefault()
            if(!e.repeat)this.cmd('motors:first')
            return
          }
          if(key==='KeyV'&&e.shiftKey&&!e.target.matches('input,select')){if(!e.repeat)this.close();return}
        }
        if(key==='Enter'&&e.target.id==='noteText'&&!e.repeat){this.cmd('writeNote');return}
        if(e.target.matches('input,select,textarea'))return
        if(this.panelId==='pack'&&!e.repeat){
          if(key==='KeyF')$('panel').querySelector('[data-inv="all"]')?.click()
          if(key==='KeyB'||key==='KeyJ'){this.show(key==='KeyB'?'craft':'journal');return}
          const index=actionKeys.indexOf(key)
          if(index>=0){e.preventDefault();editAction(this,index,e.shiftKey?null:this.selected);return}
          if(key==='KeyX'){this.online?.command(keyAction(key));switchGun(g,key);this.packChanged=true;panel(this);return}
        }
        if(this.panelId==='loot'&&key==='KeyI'){e.preventDefault();if(!e.repeat)this.show('pack');return}
        if(key==='KeyT'&&this.panelId==='garage'){this.close();return}
        if(key==='KeyO'&&this.panelId==='loot'&&this.data?.vehicle){
          if(e.repeat)return
          if(e.shiftKey&&this.data.vehicle===g.driving)this.cmd('carSleep')
          else this.close()
          return
        }
        if(key==='KeyF'&&this.panelId==='loot'){this.cmd('all');return}
        if(this.panelId&&({KeyI:'pack',KeyM:'map',KeyN:'atlas',KeyL:'inspect',KeyB:'craft',KeyJ:'journal'})[key]===this.panelId){e.preventDefault();if(!e.repeat)this.close()}
        return
      }
      this.benchmark?.flag('Player input')
      if(e.repeat||!this.keys.press(raw.code,key))return
      if(this.pointer.returning&&['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))
        this.pointer.retryLook()
      if(g.placement){
        if(key==='Escape'||key==='Tab'){
          e.preventDefault();delete g.placement;this.keys.clear()
          g.message('Placement cancelled · kept in pack',2)
        }else if(key==='KeyR'){
          g.placement.turn=(g.placement.turn+(e.shiftKey?23:1))%24
          refreshCamp(g)
        }else if(key==='KeyE'||key==='Enter'){
          e.preventDefault()
          this.keys.release(raw.code)
          this.place()
        }
        return
      }
      if(g.serverReplica&&!g.helm&&key==='KeyE'&&(g.passenger||e.shiftKey&&!g.driving&&g.ridePeer)){
        this.online.command({cmd:'rideAlong',source:g.ridePeer?.car.id})
        return
      }
      if(g.passenger&&!['Escape','KeyH','KeyM','KeyN','KeyP'].includes(key))return
      if(g.trainTrip){
        const r=g.trainTrip
        if(key==='Escape')this.show('pause')
        if(key==='Space')this.board()
        if(key==='KeyH')$('hud').hidden=!$('hud').hidden
        if(key==='KeyV')r.view=1-r.view
        if(key==='KeyR')r.rate=r.rate===1?3:r.rate===3?6:1
        return
      }
      if(g.glasses){
        if(key==='KeyE'){markView(g);return}
        if(key==='KeyK'&&!g.benchmark){this.show('photo',{fieldLens:g.glasses});return}
        if(key==='Equal'||key==='Minus'){zoomGlasses(g,key==='Equal'?1:-1);return}
        if(key.startsWith('Arrow')||key==='KeyH'||key==='KeyP'||key==='ShiftLeft'||key==='ShiftRight'){
          if(key!=='KeyH'&&key!=='KeyP')return
        }else{
          g.glasses=0
          if(!['KeyW','KeyA','KeyS','KeyD','KeyM','KeyJ','KeyK','Tab','KeyI'].includes(key))return
        }
      }
      if(key==='Escape'&&cancelChoice(g))return
      this.input.effort.press(g,key,this.settings,raw.shiftKey&&bindings.map.get(action.id).includes('Shift+'+raw.code))
      if(!g.driving&&!g.flight&&!g.pilot&&!g.helm&&!g.board){
        if(key==='Backquote'){
          e.preventDefault()
          const k=dodgeDirection(this.keys)
          this.online?.command({cmd:'evade',k})
          if(!g.evade(k))g.message(g.stamina<18?'Recover stamina to dodge':'Cannot dodge now',1.2)
          return
        }
        if(key==='Backslash'&&!g.equip.gun){this.input.shove=true;return}
        if(key==='End'||key==='PageDown'){
          e.preventDefault()
          toggleAim(g,key==='End')
          return
        }
      }
      if(!g.driving&&!g.pilot&&!g.helm&&!g.flight&&(key==='BracketLeft'||key==='BracketRight')){
        if(cycleChoice(g,key==='BracketLeft'?-1:1))wakeControls(g)
        return
      }
      if(action.id==='lantern'){
        if(!g.benchmark&&!g.bag.lantern)this.show('craft',{group:'Camp',inspectItem:'lantern'})
        else this.startPlacement('lantern')
        return
      }
      if(action.id.startsWith('slot'))return this.useBarSlot(action)
      if(g.helm&&key==='KeyV'&&e.shiftKey){
        this.show('journal',{group:'Boats'})
        return
      }
      const offer=key==='KeyE'?choiceIntent(g):undefined
      if(this.online?.dedicated)this.online.command(keyAction(key,e.shiftKey,offer))
      if(g.helm&&!['Escape','KeyM','KeyN','KeyK','KeyH','KeyP','Slash','Semicolon','Quote'].includes(key)){
        if(!this.online?.dedicated)helmKey(g,key,e.shiftKey)
        if(!g.helm){this.input=input();this.keys.clear();this.wheel.reset()}
        if(key==='KeyV')this.lookAt=-Infinity
        return
      }
      if(g.pilot&&!['Escape','KeyM','KeyN','KeyH','KeyP'].includes(key)){
        aircraftKey(g,key,this.input.yoke)
        if(!g.pilot)this.input=input()
        if(key==='KeyR'||key==='KeyV')this.lookAt=-Infinity
        return
      }
      if(key==='KeyB'&&e.shiftKey){
        if(lookThrough(g)){this.clearControls()}
        return
      }
      if(key==='KeyU'&&!g.benchmark){
        e.preventDefault()
        toggleFlight(g);this.input=input()
        return
      }
      if(key==='KeyV'&&e.shiftKey&&(g.mode==='explore'||g.flight)){
        this.show('journal',{group:'Cars',motors:g.mode==='explore'?{catalog:true,model:5,...this.lastCar}:null})
        return
      }
      if(g.flight){
        if(key==='KeyV'){
          if(!e.repeat)this.show('shareView',{link:flightURL(g,location.href)})
          return
        }
        if(key==='KeyR')g.flight.level=!g.flight.level
        if(key==='Home'){e.preventDefault();recall(g)}
        if(key==='Equal'||key==='NumpadAdd')changeFlightSpeed(g,-1)
        if(key==='Minus'||key==='NumpadSubtract')changeFlightSpeed(g,1)
        if(!['Escape','KeyK','KeyM','KeyN','KeyP','KeyH','KeyL','KeyF'].includes(key))return
      }
      if(key==='KeyV'&&e.shiftKey){this.show('journal',{group:'Cars'});return}
      if(key==='KeyJ'&&e.shiftKey){this.show('journal',{group:'Tapes'});return}
      if(key==='Escape')this.show('pause')
      if(g.driving&&g.vehicles[g.driving]?.tumble){
        if(key==='KeyR'&&!e.shiftKey){recoverVehicle(g,g.vehicles[g.driving]);return}
        if(['KeyV','KeyT','KeyX','BracketLeft','BracketRight'].includes(key))return
      }
      if(key==='KeyE'){
        g.interact(e.shiftKey,offer)
        if(g.pilot||g.helm){this.input=input();this.lookAt=-Infinity}
      }
      if(key==='KeyK'&&!g.benchmark){
        if(e.shiftKey&&g.mode==='explore'&&!g.driving&&!g.flight){
          g.walkView=!g.walkView
          g.message(g.walkView?'Eye level with hands free':'Over the shoulder',2)
        }else this.show('photo')
      }
      if(key==='KeyC'&&!g.seat&&!g.vault&&!g.evading&&!g.driving&&!g.swimming)g.crouch=!g.crouch
      if(key==='KeyY')pressFocus(g,'key',e.timeStamp,this.settings)
      if(!g.driving&&['KeyA','KeyW','KeyS','KeyD'].includes(key)&&doubleDodge(this.input.taps,key,performance.now(),this.settings)){
        this.online?.command({cmd:'evade',k:key})
        g.evade(key)
      }
      if(g.driving&&['KeyX','BracketLeft','BracketRight'].includes(key)){
        shiftGear(g,key==='KeyX'?0:key==='BracketLeft'?-1:1);return
      }
      if(key==='KeyV'){
        if(g.driving){
          g.cockpit=!g.cockpit
          g.camYaw=g.yaw;g.pitch=.147
        }else g.shoulder*=-1
      }
      if(key==='KeyF')g.toggleLight(e.shiftKey)
      if(key==='KeyQ')g.signal()
      if(key==='KeyO'){
        if(g.driving&&e.shiftKey)g.sleepInCar()
        else g.boot()
      }
      if(g.driving&&['Comma','Period','KeyG'].includes(key)){
        const v=g.vehicles[g.driving]
        indicate(v,key==='KeyG'?2:key==='Comma'?-1:1,g.time)
      }else if(key==='KeyG'&&e.shiftKey)g.use('lure')
      if(key==='Backspace'&&g.driving&&g.vehicles[g.driving]?.tow){
        e.preventDefault()
        if(couple(g))this.save()
        return
      }
      if(key==='KeyT'&&g.driving){
        const pump=atPump(g)
        if(e.shiftKey||!pump){if(couple(g))this.save()}
        else if(pump&&g.speed<=.35)this.show('garage',{pump})
        else if(pump)g.message('Stop between the pumps')
      }else if(key==='KeyT'){
        this.input.tap=true
        if(g.shots)this.input.shotAt=e.timeStamp
      }
      if(key==='KeyX')switchGun(g,key)
      if(key==='KeyR'){
        if(g.equip.gun&&!e.shiftKey&&!g.driving)reloadField(g)
        else quickAid(g)
      }
      if(key==='KeyL')this.cmd('inspect').catch(e=>this.error(e))
      if(key==='KeyH'){wakeControls(g);$('hud').hidden=!$('hud').hidden}
      if(key==='KeyP'&&e.shiftKey&&g.driving){toggleTelemetry(g);return}
      if(key==='KeyP'){this.settings.fps=!this.settings.fps;write(optionKey,this.settings)}
      if(key==='Space')this.input.jump=true
      const id=({Tab:'pack',KeyI:'pack',KeyB:'craft',KeyM:'map',KeyN:'atlas',KeyJ:'journal'})[key]
      if(id)this.show(id)
      if(id==='map')$('fieldmap')?.focus()
    })
    addEventListener('keyup',e=>{
      const code=this.keys.release(e.code)
      if(code&&this.playing)this.input.effort.release(this.game,code,this.settings)
      if(code==='KeyY'&&this.playing&&!this.game.pilot&&!this.game.helm)liftFocus(this.game,'key',e.timeStamp)
    })
    canvas.oncontextmenu=e=>e.preventDefault()
    canvas.addEventListener('wheel',e=>{
      if(this.graphicsLost)return
      if(this.playing)this.benchmark?.flag('Player input')
      if(this.playing&&this.game?.glasses&&!e.ctrlKey){
        e.preventDefault();zoomGlasses(this.game,-e.deltaY);return
      }
      if(this.playing&&this.game?.pilot?.airborne&&!e.ctrlKey&&!e.metaKey){
        e.preventDefault()
        this.input.yoke.trimPower(this.wheel.notch(e))
        return
      }
      if(this.playing&&this.game?.driving&&!e.ctrlKey&&!e.metaKey){
        const g=this.game
        if(g.vehicles[g.driving]?.manual){
          e.preventDefault()
          const dir=this.wheel.notch(e)
          if(dir){this.online?.command({cmd:'shift',k:String(dir)});shiftGear(g,dir)}
        }
        return
      }
      if(this.playing&&this.game?.flight&&!e.ctrlKey){
        e.preventDefault();changeFlightSpeed(this.game,e.deltaY)
      }
    },{passive:false})
    bindHudTaps(canvas,{map:$('minimap'),journal:$('objective'),hotbar:$('hotbar')},id=>{
      const g=this.game
      if(!this.playing||this.loading||this.graphicsLost||!g||g.dead)return
      const action=controlActions.get(id)
      if(!action?.contexts.includes(playContext(g)))return
      if(id.startsWith('slot'))return this.useBarSlot(action)
      this.show(id,id==='journal'?{group:g.objective().journal}:undefined)
    })
    canvas.onmousedown=e=>{
      if(this.graphicsLost)return
      if(this.playing)this.benchmark?.flag('Player input')
      if(!this.playing)return
      this.audio.unlock()
      const locked=this.pointer.locked
      if(!locked){this.lock();this.dragging=true;this.dragDistance=0}
      if(this.game.placement){
        if(e.button===0){
          if(locked)this.place()
          else this.input.placeTap=true
        }
        if(e.button===2)delete this.game.placement
        return
      }
      if(this.game.pilot){
        if(e.button===2)this.input.yoke.look=true
        return
      }
      if(this.game.trainTrip||this.game.helm)return
      if(this.game.glasses){
        if(e.button===2)this.game.glasses=0
        else if(locked&&e.button===0)markView(this.game)
        return
      }
      if(e.button===0){
        if(this.game.shots)this.input.shotAt=e.timeStamp
        if(locked)this.input.primary=this.input.tap=true
        else if(this.benchmark&&!this.benchmark.clicked)this.benchmark.clicked=true
        else this.input.maybeTap=true
      }
      if(e.button===1&&!this.game.flight&&!this.game.equip.gun){e.preventDefault();this.input.shove=true}
      if(e.button===2)pressFocus(this.game,'mouse',e.timeStamp,this.settings)
    }
    addEventListener('mouseup',e=>{
      if(e.button===0&&this.input.placeTap){
        this.input.placeTap=false
        if(this.playing&&this.game?.placement&&this.dragDistance<6)this.place()
      }
      this.dragging=this.dragging&&!!e.buttons
      if(e.button===0){
        if(this.input.maybeTap&&this.dragDistance<6)this.input.tap=true
        this.input.maybeTap=this.input.primary=false
      }
      if(e.button===2){
        this.input.yoke.look=false
        if(this.playing&&!this.game.pilot&&!this.game.helm)liftFocus(this.game,'mouse',e.timeStamp)
      }
      reconcileMouse(this,e.buttons)
    })
    canvas.addEventListener('pointercancel',()=>reconcileMouse(this))
    addEventListener('mouseout',e=>{
      if(!e.relatedTarget&&!this.pointer.locked)reconcileMouse(this)
    })
    addEventListener('mousemove',e=>{
      if(this.graphicsLost||!this.playing)return
      const look=this.pointer.canLook(e.target)
      if(!this.dragging&&!look)return
      reconcileMouse(this,e.buttons)
      if(!this.dragging&&!look)return
      if(Math.abs(e.movementX)>520||Math.abs(e.movementY)>520)return
      takeCamera(this.benchmark,e.movementX,e.movementY)
      if(this.settings.fps||this.benchmark||this.online?.dedicated)this.input.mouseAt=e.timeStamp
      if(this.dragging)this.dragDistance+=Math.abs(e.movementX)+Math.abs(e.movementY)
      const g=this.game,k=.0024*this.settings.sensitivity*(g.glasses?1/g.glasses:g.firstPerson?Math.min(.49,1/(gunSight(g)?.magnification||1)):g.focus?.59:1)
      if(g.pilot&&this.input.yoke.move(g.pilot,e.movementX,e.movementY,this.keys.has('KeyW'),this.settings))return
      g.camYaw+=e.movementX*k
      g.pitch=clamp(g.pitch+e.movementY*k,g.flight?-1.566:-1.03,g.flight?1.566:1.25);this.lookAt=performance.now()
    })
  }
  controls(dt){
    const g=this.game,down=k=>this.keys.has(k),i=this.input
    if(!g.pilot&&!g.helm)holdFocus(g,performance.now())
    i.w=down('KeyW');i.a=down('KeyA');i.s=down('KeyS');i.d=down('KeyD')
    i.run=down('ShiftLeft')||down('ShiftRight')
    i.slow=down('KeyZ')
    i.rise=down('Space')||!g.pilot&&down('KeyE')
    i.sink=down('KeyC')||!g.pilot&&down('KeyQ')
    const car=g.driving&&!g.board&&!g.flight&&!this.benchmark&&g.vehicles[g.driving]
    const pad=i.pad=this.wheel.read((car||g.helm)&&document.hasFocus()&&(car||g.helm))
    if(pad?.used){
      if(pad.pause){this.show('pause');return}
      if(g.helm){
        padHelm(g,pad,(key,shift)=>{
          if(this.online?.dedicated)this.online.command(keyAction(key,shift))
          else helmKey(g,key,shift)
          if(key==='KeyV')this.lookAt=-Infinity
        })
        if(!g.helm){this.input=input();this.keys.clear();this.wheel.reset();return}
      }else{
        if(this.online?.dedicated){
          if(pad.shift||pad.auto)this.online.command({cmd:'shift',k:String(pad.auto?0:pad.shift)})
          if(pad.horn)this.online.command(keyAction('KeyQ'))
          if(pad.lights)this.online.command(keyAction('KeyF'))
          if(pad.signal)this.online.command(keyAction(pad.signal===2?'KeyG':pad.signal<0?'Comma':'Period'))
        }
        if(pad.view){g.cockpit=!g.cockpit;g.camYaw=g.yaw;g.pitch=.147}
        if(pad.shift||pad.auto)shiftGear(g,pad.auto?0:pad.shift)
        if(pad.horn)g.signal()
        if(pad.lights)g.toggleLight()
        if(pad.signal)indicate(car,pad.signal,g.time)
      }
      this.padUntil=g.time+3.7
    }
    g.padHints=!!(pad&&g.time<this.padUntil&&!this.keys.size)
    if(g.driving||g.helm){
      i.jump=down('Space')
      g.rearView=down('KeyC')||!!pad?.rear
    }else g.rearView=false
    i.hit=!g.placement&&!!(i.tap||i.primary||i.shove||down('KeyT'))
    i.effort.apply(g,i,this.settings,down)
    const x=Number(down('ArrowRight'))-Number(down('ArrowLeft'))||pad?.yaw||0
    const y=Number(down('ArrowDown'))-Number(down('ArrowUp'))||pad?.pitch||0
    if(x||y){
      takeCamera(this.benchmark,x,y)
      this.lookAt=performance.now()
    }
    i.looking=this.benchmark?.manualLook||performance.now()-this.lookAt<840
    if(g.pilot){
      const steering=this.settings.flightMouse&&i.yoke.active(g.pilot,i.w)
      i.looking=!!(i.yoke.look||x||y||(!steering&&i.looking))
    }
    const turnRate=g.glasses?1/g.glasses:g.firstPerson?Math.min(.56,1/(gunSight(g)?.magnification||1)):g.equip.gun&&g.focus?.72:1
    g.camYaw+=x*dt*2.11*turnRate
    g.pitch=clamp(g.pitch+y*dt*1.39*turnRate,g.flight?-1.566:-1.08,g.flight?1.566:1.27)
  }
  test(t){
    const b=this.benchmark,g=this.game
    const elapsed=(t-b.t0)/1000
    if(elapsed<0)return
    benchmarkCamera(g,b,elapsed)
    g.benchSeconds=Math.ceil(Math.max(0,20-elapsed))
    if(elapsed>=20){
      this.result=b.report(g,this.metrics,this.gpuProbe,this.view)
      this.gpuProbe?.reset()
      this.benchmark=null;this.show('results');update('messages','')
    }
  }
  loop(t){
    if(this.graphicsLost||this.panelId==='error'){
      this.clock.reset(t)
      requestAnimationFrame(t=>this.loop(t))
      return
    }
    try{
      const dt=this.clock.frame(t)
      const tapes=this.panelId==='journal'&&this.group==='Tapes'
      if(this.online)this.roomFrame(t,dt)
      this.audio.update(this.game,this.playing,this.playing||tapes||this.panelId==='pack'||this.panelId==='loot')
      if(tapes)turnDeck(this,panel)
      if(this.playing&&dt>0){
        const g=this.game,view=this.view
        this.frame++
        if(!this.settings.fps)this.trace=null
        const trace=this.benchmark||(this.settings.fps&&(this.trace??=new PerformanceTrace(t)))
        const record=trace&&trace.begin(t,this.world)
        this.frameTimes.measure(this.clock.raw,this.metrics,view,this.settings.adaptive&&!g.benchmark&&!g.photo,this.settings.fps)
        const start=record?performance.now():0
        this.clock.advance(this,t)
        if(g.placement)refreshCamp(g)
        const simulated=record?performance.now():0
        let graphics
        if(this.gpuProbe)graphics=this.gpuProbe.draw(()=>view.draw(g,dt))
        else view.draw(g,dt)
        const monitor=this.online?.monitor
        // The rest of the HUD runs at a lower cadence. Do not defer the
        // hit marker to that update, or re-run the minimap for every shot.
        if(g.shots?.reticle){
          const shot=g.shots.trace.at(-1)
          if(shot&&shot.drawMs==null)shot.drawMs=performance.now()-shot.triggerAt
          if(!g.glasses&&!g.pilot&&!g.helm&&!g.flight&&!g.trainTrip)drawReticle(g)
          if(shot?.predictedHit&&shot.hitMs==null)shot.hitMs=performance.now()-shot.triggerAt
          g.shots.reticle=false
        }
        if(monitor?.moveAt){monitor.move=performance.now()-monitor.moveAt;monitor.moveAt=0}
        const drawn=record||this.input.mouseAt?performance.now():0
        const mouse=this.input.mouseAt
        if(mouse){
          if(monitor)monitor.mouse=drawn-mouse
          this.frameTimes.submitted(mouse,drawn)
          this.input.mouseAt=0
        }
        drawFlightStick($('flightStick'),g.pilot,this.input,this.settings)
        if(this.playing)showCaptions(this.audio.captions,update)
        if(t-this.prev>42&&this.playing){
          this.prev=t
          // Aim now reflects the frame the player sees, including the
          // shoulder camera sliding in against a stairwell wall.
          if(!g.flight&&!g.dead&&!g.driving&&!g.trainTrip)g.updateContext()
          drawHud(g,view,this.settings,this.metrics,this.input.effort.status(g))
        }
        const hud=record?performance.now():0
        if(this.playing&&(this.frame%3===0||g.driving||g.flight||g.pilot||g.helm||g.trainTrip||g.waitingTerrain||this.tileStream.ready.length))this.stream()
        if(record&&this.playing)trace.record(g,view,this.tileStream,simulated-start,drawn-simulated,hud-drawn,
          performance.now()-hud,mouse>0&&mouse<=drawn?drawn-mouse:null,graphics)
        if(this.benchmark&&this.playing)this.test(t)
      }else if(this.panelId==='contact'&&this.game&&this.game.talking){
        if(t-(this.lastDialogue||0)>30){
          this.view.draw(this.game,Math.max(.002,Math.min(.045,(t-(this.lastDialogue||0))*.001)))
          this.lastDialogue=t
        }
      }else if(this.photo)this.photo.render()
      else if(this.panelId==='new')this.fitting.draw(t,this.settings.motion)
      else if(!this.loading&&this.settings.motion)embers(t)
    }catch(e){this.error(e)}
    requestAnimationFrame(t=>this.loop(t))
  }
}
new App()
