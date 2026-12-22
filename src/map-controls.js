import {clamp,dist,heading,readableDistance,sub} from './geo.js'
import {esc} from './icons.js'
import {bindings} from './key-bindings.js'
import {phrase} from './message-format.js'
import {ariaKeys,keyName} from './control-labels.js'
import {$,update} from './hud.js'

// The map always has north at the top, independently of the camera.
const compass=['north','north east','east','south east','south','south west','west','north west']
const moves={north:[0,-1],west:[-1,0],south:[0,1],east:[1,0]}
const keys={ArrowUp:'north',ArrowLeft:'west',ArrowDown:'south',ArrowRight:'east',
  Home:'home',Equal:'in',NumpadAdd:'in',Minus:'out',NumpadSubtract:'out',
  Enter:'pin',NumpadEnter:'pin',Delete:'clear'}
const valid=p=>Number.isFinite(p?.[0])&&Number.isFinite(p?.[1])

export function relativePlace(origin,p){
  const metres=dist(origin,p)
  return metres<.5?'Here':phrase('map.relative','{distance} {heading}',{
    distance:readableDistance(metres),heading:compass[Math.round(heading(sub(p,origin))*4/Math.PI)&7]})
}

export function mapPlaces(g,center,objective,labels,pinName){
  const seen=new Set(),places=[]
  function add(name,p){
    if(!name||!valid(p))return
    const key=p[0].toFixed(2)+','+p[1].toFixed(2)
    if(seen.has(key))return
    seen.add(key)
    places.push({name,key,p:[p[0],p[1]],location:relativePlace(g.p,p)})
  }
  add(objective.title||'Objective',objective.p)
  add(pinName||'Current waypoint',g.marker)
  if(g.partner&&!g.partner.ride)add(g.partner.name,g.partner.p)
  for(const note of g.fieldNotes||[])add(note.text,note.p)
  // Use the same visible extent as painted labels. Retain a small, stable
  // neighbourhood in dense cities. Panning exposes the next group.
  const near=labels.filter(l=>valid(l.p)).map(l=>({...l,d:dist(center,l.p)}))
  near.sort((a,b)=>a.d-b.d||b.priority-a.priority)
  const limit=places.length+32
  for(const l of near){
    if(places.length>=limit)break
    add(l.text,l.p)
  }
  return places
}

const arrow=(action,text,name)=>`<button type="button" class="square" data-map="${action}" aria-label="${name}" title="${name}">${text}</button>`
export const mapHint='Choose a place or pin a point on the map. Drag to pan or scroll to zoom.'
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
      <label>Nearby and saved places<select id="mapPlace"></select></label>
      <button type="button" class="button" id="mapPinPlace" data-map="place">Pin selected place</button>
    </div>
    <div class="srOnly" id="mapUpdates" role="status" aria-atomic="true"></div>
  </div>`
}

export class MapControls{
  constructor(map){
    this.map=map
    this.places=[]
  }
  bind(canvas,schedule){
    this.schedule=schedule
    canvas.onkeydown=e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing||e.defaultPrevented)return
      const action=keys[bindings.resolve('mapFocus',e)?.code]
      if(!action)return
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat||Object.hasOwn(moves,action)||action==='in'||action==='out')this.act(action)
    }
    const choices=$('mapPlace')
    if(choices)choices.onchange=()=>this.updatePin()
    const controls=$('mapControls')
    if(controls)controls.onclick=e=>{
      const action=e.target.closest('[data-map]')?.dataset.map
      if(action)this.act(action)
    }
  }
  dispose(){
    clearTimeout(this.speech)
    const controls=$('mapControls')
    if(this.map.app.map===this.map){
      if(controls)controls.onclick=null
      const choices=$('mapPlace')
      if(choices)choices.onchange=null
    }
    this.places=[]
    this.schedule=null
  }
  position(visual=false){
    const m=this.map
    return 'Centre · '+relativePlace(m.g.p,m.center)+(visual?'\n':' · ')+readableDistance(m.w/m.k)+' across'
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
    const m=this.map,previous=choices.value
    this.places=mapPlaces(m.g,m.center,objective,labels,m.pinName)
    const options=this.places.map(v=>`<option value="${v.key}">${esc(v.name)} · ${v.location}</option>`)
    // Never treat the first nearby vehicle as a deliberate selection.
    const prompt=options.length?'Choose a place…':'Move to see nearby places'
    update('mapPlace','<option value="">'+prompt+'</option>'+options.join(''))
    const active=m.g.marker&&this.places.find(v=>dist(v.p,m.g.marker)<.01)
    choices.value=previous&&this.places.some(v=>v.key===previous)?previous:active?.key||''
    this.updatePin()
    update('mapPosition',esc(this.position(true)))
  }
  selectedPlace(){
    const key=$('mapPlace')?.value
    return this.places.find(v=>v.key===key)
  }
  updatePin(){
    const pin=$('mapPinPlace')
    if(pin)pin.disabled=!this.selectedPlace()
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
    if(m.onFloor){
      if(action==='pin'||action==='clear'||action==='place')return
      if(action==='fit'){
        m.center=m.bunker.centre.slice();m.zoom=1
        m.draw();this.announce('Whole floor. '+this.position())
        return
      }
    }
    if(Object.hasOwn(moves,action)){
      const step=Number($('mapStep')?.value)||25
      m.center=m.center.map((x,i)=>x+moves[action][i]*step)
      this.schedule()
      this.announce(this.position(),240)
    }else if(action==='in'||action==='out')this.zoom(m.zoom*(action==='in'?1.35:1/1.35))
    else if(action==='pin')m.pin(m.center)
    else if(action==='clear')m.clearPin()
    else if(action==='home'){
      m.center=m.g.p.slice()
      m.draw()
      this.announce('Centred on survivor. '+this.position())
    }else if(action==='place'){
      const place=this.selectedPlace()
      if(!place){this.announce('No place selected. Move the map or use Pin centre.');return}
      m.center=place.p.slice()
      m.pin(place.p,place.name)
    }
  }
}
