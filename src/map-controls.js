import {meetingMode,nextMeeting,welcomeMeeting} from './courtyard-meeting.js'
import {clamp,dist,heading,sub,readableDistance} from './geo.js'
import {viewSeed,viewWorldKey} from '../Elsewhere/app/view-link.js'
import {checkFootprints,districtNote,districtTarget} from './world-depth/id/client/district-walk.js'
import {unavailableCompileRegions} from './world-depth/reg/client/unavailable.js'
import {mapPlaces,placeGroups} from './map-places.js'
import {upperDestination} from './itinerary.js'
import {facingText,relativePlace} from './map-bearing.js'
import {esc} from './icons.js'
import {bindings} from './key-bindings.js'
import {phrase} from './message-format.js'
import {ariaKeys,keyName} from './control-labels.js'
import {fieldTabs} from './field-layout.js'
import {$,update} from './hud.js'

export {mapPlaces,relativePlace}

// The map always has north at the top, independently of the camera.
const moves={north:[0,-1],west:[-1,0],south:[0,1],east:[1,0]}
const keys={ArrowUp:'north',ArrowLeft:'west',ArrowDown:'south',ArrowRight:'east',
  Home:'home',Equal:'in',NumpadAdd:'in',Minus:'out',NumpadSubtract:'out',
  Enter:'pin',NumpadEnter:'pin',Delete:'clear'}

const arrow=(action,text,name)=>`<button type="button" class="square" data-map="${action}" aria-label="${name}" title="${name}">${text}</button>`
export const mapHint='View a place without changing your route. Drag to pan or scroll to zoom.'
export function mapControls(floorKey){
  const keys=phrase('map.keyboard','On the map, move with {move}. Use {closer} / {further} to zoom, {pin} to pin, {home} to centre on you and {clear} to clear.',{
    move:['west','north','south','east'].map(keyName).join(' '),closer:keyName('zoomIn'),further:keyName('zoomOut'),
    pin:keyName('pin'),home:keyName('home'),clear:keyName('unpin')})
  const navigation=['north','west','south','east','home','zoomIn','zoomOut']
  const floorKeys=floorKey?`<div id="floorKeys" class="note" data-keys="${ariaKeys(navigation)}">Move with ${esc(navigation.slice(0,4).map(keyName).join(' '))}. Use ${esc(keyName('zoomIn'))} / ${esc(keyName('zoomOut'))} to zoom and ${esc(keyName('home'))} to centre on you.</div>`:''
  return `<div class="mapGrid">
    <div class="mapFrame">
      <canvas id="fieldmap" tabindex="0" role="group" aria-label="Local street map, north up" aria-describedby="mapKeys mapPosition routestatus" aria-keyshortcuts="${ariaKeys(['north','west','south','east','pin','home','unpin','zoomIn','zoomOut'])}">Use the map controls to choose a destination.</canvas>
      <span class="mapCursor" aria-hidden="true"></span>
    </div>
    ${fieldTabs()}
    <div id="mapControls" role="group" aria-label="Map navigation">
      <div id="mapPosition"></div>
      <div class="mapNudge" role="group" aria-label="Move map centre">
        ${arrow('west','←','Move west')}${arrow('north','↑','Move north')}${arrow('south','↓','Move south')}${arrow('east','→','Move east')}
        <label>Step <select id="mapStep">${[1,5,25,100].map(n=>`<option value="${n}" ${n===25?'selected':''}>${n} m</option>`).join('')}</select></label>
      </div>
      <div class="mapNudge">
        ${arrow('out','−','Zoom out')}${arrow('in','+','Zoom in')}
        <button type="button" data-map="pin" class="button">Pin centre</button>
        ${floorKey?'<button type="button" data-map="home" class="button" aria-label="Centre on you">You</button><button type="button" data-map="fit" class="button">Fit floor</button>':''}
      </div>
      ${floorKey?floorKey+floorKeys:''}
      <div class="note" id="mapKeys">${esc(keys)}</div>
      <div class="mapPlaces">
        <select id="mapGroup" aria-label="Place list">${Object.entries(placeGroups).map(([key,row])=>
          '<option value="'+key+'">'+esc(row.name)+'</option>').join('')}</select>
        <button type="button" class="button" id="mapCommand" data-map="commands" hidden>Find Command within 80 km</button>
        <button type="button" class="button" id="mapDistrict" data-map="district" hidden>Check where I am</button>
        <select id="mapPlace" aria-label="Choose a place" aria-describedby="mapSelection"></select>
        <div class="note" id="mapSelection"></div>
        <div class="mapNudge">
          <button type="button" class="button" id="mapPreview" data-map="preview" aria-label="View selected place">View</button>
          <button type="button" class="button" id="mapPinPlace" data-map="place" aria-label="Pin selected place">Pin place</button>
        </div>
        <button type="button" class="button" id="mapResume" data-map="resume" hidden>Resume trip</button>
        <button type="button" class="button" id="courtFind" data-map="courtFind" hidden>Find a courtyard gathering</button>
        <div class="note" id="courtHint" role="status" hidden></div>
        <button type="button" class="button" id="courtVisit" data-map="courtVisit" hidden>Travel to the square</button>
      </div>
    </div>
    <div class="srOnly" id="mapUpdates" role="status" aria-atomic="true"></div>
  </div>`
}

export class MapControls{
  constructor(map){
    this.map=map
    this.places=[]
    this.group='nearby'
  }
  bind(canvas,schedule){
    this.unwatchDistricts?.()
    if(this.request&&this.group==='districts')this.stopSearch()
    this.schedule=schedule
    const m=this.map,session=m.app?.online
    const visible=()=>this.group==='districts'&&m.app?.online===session&&m.app.map===m&&
      m.app.panelId==='map'&&m.app.game===m.g&&session.game===m.g
    this.unwatchDistricts=session?.watchDistricts?.(()=>{
      if(!visible())return
      this.refuseDistrict(unavailableCompileRegions('disconnected'))
    },()=>{
      // A returning room may already have saved the visit. Refresh just
      // the open list. Never repeat the player's confirmation or walk.
      if(visible())this.findDistrict(false)
    })
    canvas.onkeydown=e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.defaultPrevented)return
      const action=keys[bindings.resolve('mapFocus',e)?.code]
      if(!action)return
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat||Object.hasOwn(moves,action)||action==='in'||action==='out')this.act(action)
    }
    const choices=$('mapPlace'),group=$('mapGroup')
    if(group){
      group.value=this.group
      group.onchange=()=>{
        if(this.map.onFloor||!Object.hasOwn(placeGroups,group.value))return
        this.stopSearch()
        this.group=group.value
        choices.value=''
        this.map.preview=null
        this.map.draw()
        this.announce(this.listSummary(),160)
        if(this.group==='districts'&&(this.map.g.districtStops||this.map.app?.online))return this.findDistrict(false)
      }
    }
    if(choices)choices.onchange=()=>{
      this.stopSearch()
      this.map.preview=null
      this.updatePin()
    }
    const controls=$('mapControls')
    if(controls)controls.onclick=e=>{
      const action=e.target.closest('[data-map]')?.dataset.map
      if(action)this.act(action)
    }
  }
  dispose(){
    this.unwatchDistricts?.()
    this.unwatchDistricts=null
    clearTimeout(this.speech)
    this.stopSearch()
    const controls=$('mapControls')
    if(this.map.app?.map===this.map){
      if(controls)controls.onclick=null
      const choices=$('mapPlace')
      if(choices)choices.onchange=null
      const group=$('mapGroup')
      if(group)group.onchange=null
    }
    this.places=[]
    this.schedule=null
  }
  position(visual=false){
    const m=this.map
    const census=!m.onFloor&&m.g.space?.get?.(m.center)?.census
    const seed=census?.region&&viewSeed(m.g.seed)
    const region=seed&&census.planKey===viewWorldKey(seed)?' · '+census.region:''
    return 'Centre · '+relativePlace(m.g.p,m.center)+region+(visual?'\n':' · ')+readableDistance(m.w/m.k)+' across · '+facingText(m.g.camYaw)
  }
  announce(text,delay=0){
    clearTimeout(this.speech)
    const node=$('mapUpdates')
    if(!node)return
    const speak=()=>{
      const {app}=this.map
      if(app.map===this.map&&app.panelId==='map'&&node===$('mapUpdates')&&node.textContent!==text)
        node.textContent=text
    }
    if(delay)this.speech=setTimeout(speak,delay)
    else speak()
  }
  refresh(objective,labels){
    const choices=$('mapPlace')
    if(!choices)return
    const m=this.map,previous=this.restoreKey??choices.value
    this.restoreKey=null
    this.places=mapPlaces(m.g,m.center,objective,labels,m.pinName,this.group,this.commands)
    const options=this.places.map(v=>`<option value="${esc(v.key)}">${esc(v.name)} · ${esc(v.location)}</option>`)
    // Never treat the first nearby vehicle as a deliberate selection.
    const prompt=options.length?'Choose a place…':this.group==='nearby'?'Move to see nearby places':'No places in this list'
    update('mapPlace','<option value="">'+prompt+'</option>'+options.join(''))
    // A return to the upper lane and an ordinary pin can share exact XY.
    const upper=upperDestination(m.g)
    const active=m.g.marker&&this.places.find(v=>v.trip?.upperRoad===upper&&dist(v.p,m.g.marker)<.01)
    choices.value=previous&&this.places.some(v=>v.key===previous)?previous:active?.key||''
    if(m.preview?.key!==choices.value)m.preview=null
    this.updatePin()
    update('mapPosition',esc(this.position(true)))
  }
  selectedPlace(){
    const key=$('mapPlace')?.value
    return this.places.find(v=>v.key===key)
  }
  showCourt(note='',offer=null){
    this.court=offer
    if(this.map.app?.map!==this.map||!this.courtNote&&!note)return
    this.courtNote=note
    const hint=$('courtHint'),visit=$('courtVisit')
    if(hint){hint.textContent=note;hint.hidden=!note}
    if(visit){
      if(!offer&&document.activeElement===visit)$('courtFind')?.focus({preventScroll:true})
      visit.hidden=!offer
    }
  }
  async meeting(travel){
    const m=this.map,{g,app}=m,{world}=app
    if(this.group!=='nearby'||m.searching||app.loading||app.online||app.map!==m||app.panelId!=='map'||app.game!==g||m.onFloor||!meetingMode(g))return
    const {reason,start,number}=nextMeeting(g)
    if(reason)return this.showCourt(reason)
    if(travel){
      const stop=this.court
      this.showCourt()
      if(!stop||stop.world!==world||stop.start!==start||stop.site.seed!==g.seed)
        return this.showCourt('That gathering has changed. Search again.')
      const {p,approach}=stop.site,from=g.space
      await app.travel({seed:g.seed,x:p[0],y:p[1]})
      if(app.game!==g||app.world!==world||!app.playing||!g.ready||g.space===from)return
      // Only the committed arrival replaces the space. A blocked landing
      // may place us off the aisle. Keep the message but leave the view alone.
      if(dist(g.p,p)<=.45)g.camYaw=g.yaw=heading(sub(approach,p))
      welcomeMeeting(g,stop.site.id)
      return
    }
    const request=this.request=m.searching={}
    this.showCourt('Looking for neighbours in the bay square…')
    let site
    try{site=await world.ask('gathering',{number,nonce:g.nonce})}
    catch{site=undefined}
    if(this.request!==request)return
    this.request=null
    if(m.searching!==request)return
    m.searching=null
    if(app.map!==m||app.panelId!=='map'||app.world!==world||app.game!==g)return
    if(m.onFloor||app.online||nextMeeting(g).start!==start)return this.showCourt('Conditions changed. Search again.')
    if(!site||site.number!==number||site.seed!==g.seed)
      return this.showCourt(site===null?'No clear courtyard meeting here right now.':'Could not check the square. Search again.')
    this.showCourt('The bay square is '+readableDistance(dist(g.p,site.p))+' away. Travel there in Explore and walk up to the parasol.',
      {site,start,world})
  }
  stopSearch(){
    this.showCourt()
    const busy=this.request&&this.map.searching===this.request
    if(busy)this.map.searching=null
    this.request=null
    this.commandNote=''
    this.districtDenial=null
    if(busy&&this.map.app?.map===this.map&&this.map.app.panelId==='map')this.updatePin()
  }
  refuseDistrict(denial){
    this.stopSearch()
    this.districtDenial=denial
    this.map.preview=denial.preview
    this.commandNote=denial.message
    this.map.draw()
    this.announce(denial.message)
  }
  async findDistrict(remember=true){
    const m=this.map,{g,app}=m,world=app.world,online=app.online
    if(m.onFloor||this.group!=='districts'||m.searching)return
    const request=this.request=m.searching={}
    const active=()=>this.request===request&&m.searching===request&&app.map===m&&
      app.panelId==='map'&&app.world===world&&m.g===g&&app.game===g&&!m.onFloor&&app.online===online&&this.group==='districts'
    const marker=g.marker,target=districtTarget(g)
    this.commandNote='Checking your district visits…'
    this.updatePin()
    this.announce(this.commandNote)
    let note
    try{
      note=app.online?await app.checkDistrictVisits(g,remember,active,unavailableCompileRegions):
        await checkFootprints(g,world,remember,active,unavailableCompileRegions)
    }catch{note=unavailableCompileRegions('invalid_reply')}
    if(!active()){
      if(this.request===request)this.stopSearch()
      return
    }
    if(!note||online?.state==='retry')return this.refuseDistrict(unavailableCompileRegions('disconnected'))
    if(typeof note!=='string')return this.refuseDistrict(note)
    this.stopSearch()
    const visits=mapPlaces(g,m.center,{},[],'','districts')
    const nearby=visits.find(v=>dist(g.p,v.p)>.8)
    const saved=target&&marker===g.marker&&visits.find(v=>dist(marker,v.p)<.01)
    this.restoreKey=(target?saved:nearby??visits[0])?.key??''
    this.commandNote=note+(saved?' Saved destination '+saved.name+'.':target?
      ' Waypoint kept. Choose a checked visit before walking.':nearby?' Nearest other visit · '+nearby.name+' · '+nearby.location:'')
    m.draw()
    this.announce(this.commandNote+this.districtLabel())
  }
  districtLabel(){
    if(this.group!=='districts'||this.request||this.districtDenial)return ''
    const text=districtNote(this.map.g,this.selectedPlace())
    return text?' \u00b7 '+text:''
  }
  // Opening a result is a preview. Never replace a route or pull the
  // camera back if the player has already moved on to another action.
  async findCommand(){
    const m=this.map,{g,app,center,zoom}=m,world=app.world
    if(m.onFloor||this.group!=='military'||m.searching)return
    const request=this.request=m.searching={}
    const active=()=>this.request===request&&m.searching===request&&app.map===m&&
      app.panelId==='map'&&app.world===world&&m.g===g&&app.game===g&&!m.onFloor
    this.commandNote='Looking for a Command post near you…'
    this.updatePin()
    this.announce(this.commandNote)
    let sites
    try{sites=await world.ask('commands',{p:g.p.slice()})}
    catch{sites=null}
    if(!active()){
      if(this.request===request)this.stopSearch()
      return
    }
    this.stopSearch()
    if(!sites){
      this.commandNote='Could not check military areas. Try again or use the World atlas.'
      this.updatePin()
      this.announce(this.commandNote)
      return
    }
    this.commands=sites
    const places=mapPlaces(g,center,{},[],'','military',sites)
    const place=places.find(v=>sites.some(site=>dist(site.p,v.p)<.01))
    if(!place){
      this.commandNote='No Command post within 80 km of you. Move the World atlas and search from there.'
      this.announce(this.commandNote)
    }else if(m.center===center&&m.zoom===zoom){
      this.restoreKey=place.key
      m.preview=place
      m.center=place.p.slice();m.zoom=.59
      this.announce('Viewing '+place.name+' · '+place.location+'. Waypoint unchanged. Choose Pin place to mark it.')
    }
    m.draw()
  }
  cancelPreview(){
    this.stopSearch()
    if(this.map.onFloor||!this.map.preview)return
    this.map.preview=null
    const choices=$('mapPlace')
    if(choices)choices.value=''
  }
  listSummary(){
    if(!this.places.length)return placeGroups[this.group].hint
    const count=this.places.length
    return count===1?'1 place':phrase('map.placeCount','{count} places',{count})
  }
  updatePin(){
    const place=this.selectedPlace(),resume=$('mapResume')
    const court=$('courtFind'),m=this.map
    if(court)court.hidden=this.group!=='nearby'||m.onFloor||!!m.app.online||!meetingMode(m.g)
    const district=$('mapDistrict'),pin=$('mapPinPlace')
    if(district){
      district.hidden=this.group!=='districts'
      const busy=!!this.request&&this.map.searching===this.request
      district.textContent=busy?'Checking visits…':'Check where I am'
      district.setAttribute('aria-busy',String(busy))
    }
    if(pin){
      const walk=this.group==='districts'
      pin.textContent=walk?'Walk here':'Pin place'
      pin.setAttribute?.('aria-label',walk?'Walk to selected district':'Pin selected place')
    }
    const command=$('mapCommand')
    if(command){
      command.hidden=this.group!=='military'
      const busy=!!this.request&&this.map.searching===this.request
      const text=busy?'Searching 80 km…':'Find Command within 80 km'
      if(command.textContent!==text)command.textContent=text
      command.setAttribute('aria-busy',String(busy))
    }
    const mode=place?.trip&&this.map.resumeMode(place.trip)
    for(const button of [$('mapPinPlace'),$('mapPreview')]){
      if(!button)continue
      if(!place&&button===document.activeElement)$('mapPlace')?.focus()
      button.disabled=!place
    }
    if(resume){
      if(!mode&&!resume.hidden&&resume===document.activeElement)$('mapPlace')?.focus()
      resume.hidden=!mode
      if(mode){
        const text=place.trip.parked&&place.trip.mode==='walk'&&dist(this.map.g.p,place.p)<=180?
          'Walk to vehicle':phrase('map.resume','Resume · {mode}',{mode})
        if(resume.textContent!==text)resume.textContent=text
      }
    }
    if($('mapSelection')){
      const info=place?(this.map.preview?'Viewing · ':'')+place.name+' · '+place.location+(place.trip?.note?' · '+place.trip.note:''):
        this.places.length&&this.group==='nearby'?'':this.listSummary()
      const label=(this.group==='military'||this.group==='districts')&&this.commandNote||info
      update('mapSelection',esc(label+this.districtLabel()))
    }
  }
  zoom(next){
    const m=this.map,value=clamp(next,.46,4)
    if(value===m.zoom){
      this.announce(value===4?'Closest zoom':'Widest zoom',240)
      return
    }
    m.zoom=value
    m.k=m.scale(m.w,m.h)
    this.schedule()
    this.announce(this.position(),240)
  }
  act(action){
    const m=this.map
    if(action==='courtFind'||action==='courtVisit')return this.meeting(action==='courtVisit')
    if(action==='district')return this.findDistrict()
    if(this.group==='districts'&&this.request&&(action==='place'||action==='pin'))
      return this.announce(this.commandNote)
    if(action==='commands')return this.findCommand()
    this.stopSearch()
    if(m.onFloor){
      if(['pin','clear','place','preview','resume'].includes(action))return
      if(action==='fit'){
        m.center=m.bunker.centre.slice();m.zoom=1
        m.draw();this.announce('Whole floor. '+this.position())
        return
      }
    }
    if(Object.hasOwn(moves,action)){
      this.cancelPreview()
      const step=Number($('mapStep')?.value)||25
      m.center=m.center.map((x,i)=>x+moves[action][i]*step)
      this.schedule()
      this.announce(this.position(),240)
    }else if(action==='in'||action==='out')this.zoom(m.zoom*(action==='in'?1.35:1/1.35))
    else if(action==='pin'){
      const place=this.selectedPlace()
      if(this.group==='districts'&&place&&dist(m.center,place.p)<.001)return m.walkDistrict(place)
      const trip=m.preview?.trip
      m.pin(m.center,trip?.name||m.preview?.name,trip?.upperRoad?trip:undefined)
    }
    else if(action==='clear')m.clearPin()
    else if(action==='home'){
      this.cancelPreview()
      m.center=m.g.p.slice()
      m.draw()
      this.announce('Centred on survivor. '+this.position())
    }else if(['place','preview','resume'].includes(action)){
      const place=this.selectedPlace()
      if(!place){this.announce('No place selected. Move the map or use Pin centre.');return}
      if(action==='resume')return m.resumeTrip(place.trip)
      if(action==='place'&&this.group==='districts')return m.walkDistrict(place)
      m.center=place.p.slice()
      if(action==='preview'){
        m.preview=place
        m.draw()
        $('fieldmap')?.focus?.()
        this.announce('Viewing '+place.name+' · '+place.location+'. Inspect or save in Field notes. Waypoint unchanged.')
      }else m.pin(place.p,place.trip?.name||place.name,place.trip?.upperRoad?place.trip:undefined)
    }
  }
}
