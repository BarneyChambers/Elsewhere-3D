import {visibleCamp,activeRadius,drawCoverage} from './camp-light.js'
import {holdingName} from './outskirts/arrival.js'
import {usableRoute} from '../Elsewhere/src/routing.js'
import {noteColours} from './field-log.js'
import {MapControls,mapControls,mapHint,relativePlace} from './map-controls.js'
import {bindFieldGesture} from './field-gesture.js'
import {bindFieldLayout} from './field-layout.js'
import {stairLabel} from './crew/meet-guide.js'
import {districtWalk} from './world-depth/id/client/district-walk.js'
import {departure,rememberTrip} from './map-return.js'
import {parkWalk} from './road-trail.js'
import {bindFloor,bunkerPlan,drawFloor,floorKey,floorTools} from './bunker-plan.js'
import {carName,registration} from './motor-record.js'
import {fuelPercent} from './petrol.js'
import {isPedal} from './cycles/catalogue.js'
import {applyRoute,currentJourney,directionsPlan,publicLevel,upperDestination,walkingGap} from './itinerary.js'
import {journeyInstructions} from '../Elsewhere/src/journey.js'
import {roadInstructions,roadCue} from '../Elsewhere/src/roadbook.js'
import {tankCount} from './garage.js'
import {locateRepairs,partsDirections,siteLabel} from './forecourt/finder.js'
import {harbourMark,drawHarbourMark} from './harbour-chart.js'
import {militaryChart} from './military-chart.js'
import {chartPosts} from './relief/chart.js'
import {mapAircraft,mapAirfield} from './airfield-map.js'
import {airframes} from './airframes.js'
import {locateBoats,boatMarker} from './boats/locations.js'
import {movedPlanes} from './aircraft.js'
import {icon,esc,button,identifier} from './icons.js'
import {metres} from './location.js'
import {$,square,update} from './hud.js'
import {waterCycle,waterStage,riverStage} from '../Elsewhere/src/waterscapes.js'
import {TAU,clamp,dist,street,water,width,bounds,centroid,contains,readableDistance,tileAt,sub,add,facing,heading,turn,dir} from './geo.js'

export function coordinates(p,places=1){
  return '<bdi dir="ltr" translate="no">X '+metres(p[0],places)+' m  Y '+metres(p[1],places)+' m</bdi>'
}
// A cultural landscape can cross grass and forest. Keep the underlying
// climate and the survivor's saved home town separate from the local sign.
export function villageHere(g,p=g.p){
  const village=g.space?.get?.(p)?.village
  return village&&dist(p,village.center)<village.radius*1.32?village.name:undefined
}
export function mapReference(place,seed,p){
  return '<span>'+identifier(place)+'  /  '+identifier(seed)+'  /  '+coordinates(p)+'</span>'
}

// The worker knows airport stands. Only the live fleet knows where a
// helicopter was last set down or whether another survivor has boarded.
function nearerHelicopter(g,stand){
  let found,distance=stand?dist(g.p,stand.p):Infinity
  for(const v of g.planes.values()){
    if(!airframes[v.type]?.rotor||v.airborne||g.pilot?.id===v.id||g.driverOf?.(v.id))continue
    const d=dist(g.p,v.p)
    if(d<distance){found=v;distance=d}
  }
  return found
}

// Pin the drive-through lane, not the face of the pump. The station ID
// tracks remaining stock even after the sector is streamed back in.
function* fieldBays(g){
  for(const d of g.space.sectors.values())for(const f of d.fixtures||[]){
    if(f.type==='garage'&&f.station?.startsWith('mx/fuel/'))
      yield {id:f.station,name:f.name,p:f.centre,reserve:f.reserve}
  }
}
const remainingFuel=(g,site)=>g.garages?.[site.id]?.fuel??site.reserve
function nearestService(g,site,minimum){
  if(site&&remainingFuel(g,site)<minimum)site=null
  let distance=site?dist(g.p,site.p):Infinity
  for(const bay of fieldBays(g)){
    if(remainingFuel(g,bay)<minimum)continue
    const d=dist(g.p,bay.p)
    if(d<distance){site=bay;distance=d}
  }
  return site
}

// Both views read the saved game clock on demand. A panel can remain
// open while the simulation is paused without starting another timer.
export function localWaterStage(code,clock=0){
  const level=waterStage(code,waterCycle(clock))
  const name=riverStage(code)?'River stage':'Tide'
  const trend=level<.005?'Low':level>.995?'High':
    waterStage(code,waterCycle(clock+1))>level?'Rising':'Falling'
  // Match the whole-percentage bands used by updateShore on the ground.
  const percent=Math.floor(100*level+1e-7)
  return {name,level:percent/100,trend,percent}
}

const waterColours={
  bar:'#a28e70',bank:'#34748e',river:'#34748e',oxbow:'#397b85',reeds:'#668567',
  levee:'#637446',backswamp:'#486754',meadow:'#68764c',inlet:'#2e5e72',
  estuary:'#356677',lagoon:'#357878',spit:'#bca16b',tombolo:'#baa272',
  tied_island:'#7c7a6b',mudflat:'#93765a',saltmarsh:'#606f42',marsh_edge:'#7b824e'
}

function waterChart(c,features,clock,shape,point,label,outside){
  const names=new Set()
  const offMap=([x,y])=>outside([x,y,x,y],0)
  let stage
  for(const f of features){
    if(f.box&&outside(f.box,1))continue
    const {part,code,centre,inundation,facts}=f.waterscape
    stage??=localWaterStage(code,clock)
    const covered=inundation!=null&&stage.level>=inundation
    if(f.kind==='area'){
      const path=shape(f.p,true)
      for(const hole of f.holes||[])shape(hole,true,path)
      c.fillStyle=covered?'#428495':waterColours[part]||'#486754'
      c.fill(path,'evenodd')
    }else if(f.kind==='line'){
      const cliff=part==='cliff'
      c.lineWidth=cliff?2.5:1.5
      c.strokeStyle=cliff?'#ddc4a6':'#93d8e7'
      if(!cliff)c.setLineDash([7,5])
      c.stroke(shape(f.p));c.setLineDash([])
    }else{
      const [x,y]=point(f.p[0])
      c.beginPath();c.arc(x,y,facts?4.5:3,0,TAU)
      c.fillStyle='#ffe49d';c.fill()
      c.strokeStyle='#2e2920';c.lineWidth=1.5;c.stroke()
    }
    if(!f.tags.name||part==='marsh_edge'||part==='thread'||names.has(f.id))continue
    let anchor=f.kind==='point'?f.p[0]:centre
    // The chart can show a kilometre of beach without its survey
    // centre. In that case label the visible piece of the clipped ring.
    if(f.kind==='area'&&offMap(anchor)){
      const mid=centroid(f.p)
      if(contains(mid,f.p)&&!offMap(mid))anchor=mid
    }
    if(offMap(anchor))continue
    names.add(f.id)
    const state=inundation==null?'':covered?' · submerged':' · exposed'
    const height=f.tags.ele?' · '+Math.round(+f.tags.ele)+' m':''
    const wet=covered||f.kind==='line'||f.tags.water||f.tags.natural==='bay'
    label(anchor,f.tags.name+height+state,wet?'#baf4ff':'#fff0bf',facts?3:1)
  }
  return stage
}

export {Atlas,atlasPosition} from './atlas-bridge.js'

const ridingModes={cycle:'Cycle route',park:'Park and walk',parkTransit:'Cycle then transit',
  stepParkTransit:'Cycle then transit · step-free paths'}
const fieldModes={walk:'Walk',wheelchair:'Step-free',...ridingModes,cycle:'Cycle',transit:'Transit',stepTransit:'Transit · step-free paths'}
const levels=[[-1,'−1 Arcade'],[0,'G Street'],[1,'+1 Platform / deck']]

function journeyDetails(title,steps,note){
  return '<details class="journey"><summary>'+esc(title)+'</summary><ol>'+
    steps.map(s=>'<li>'+esc(s.title)+(s.detail?'<br><small>'+esc(s.detail)+'</small>':'')+'</li>').join('')+
    '</ol>'+esc(note)+'</details>'
}
function transitStatus(g,plan){
  const legs=plan.legs.slice(plan.cursor)
  if(g.navigator?.path===g.route&&g.directions&&legs[0].metres){
    const {remaining}=g.directions
    legs[0]={...legs[0],metres:remaining,seconds:legs[0].seconds*remaining/legs[0].metres}
  }
  const changes=legs.filter(l=>l.role==='transfer').length
  const seconds=legs.reduce((sum,l)=>sum+l.seconds,0)
  const wait=legs.reduce((sum,l)=>sum+(l.wait||0),0)
  const {steps,lines,wait:delay,changes:count}=journeyInstructions({mode:plan.mode,legs,changes,wait},readableDistance)
  const gap=plan.snap?.[1]>4?' · Last path ends '+readableDistance(plan.snap[1])+' from pin':''
  const lift=plan.mode==='indoor'&&legs[1]?.role==='lift'&&legs[1]
  const here=lift&&legs[0].metres<.5
  let action=steps[here?1:0].title
  if(lift){
    const rise=lift.to.y-lift.from.y
    action+=' · '+readableDistance(Math.abs(rise))+(rise>0?' up':' down')
  }
  action+=gap
  if(!lines)return {message:action,details:''}
  const transfers=lift?legs.slice(2).filter(l=>l.role==='lift').map(l=>l.code?'Lift '+l.code:'Lift').join(' → '):count
  const title=[lines,transfers,'~'+Math.max(1,Math.round(seconds/60))+' min'].filter(Boolean).join(' · ')
  const details=journeyDetails('Journey steps',steps,'Directions resume from the saved journey.')
  return {message:[action,title,delay].filter(Boolean).join(' · '),details}
}

function driveStatus(g,plan){
  const book=plan.roadbook
  const nav=g.navigator?.path===g.route?g.navigator:null
  const along=nav?.along||0
  let metres=0,seconds=0
  for(const s of book.steps){
    if(s.to<=along)continue
    const m=s.metres*(s.to-Math.max(along,s.from))/(s.to-s.from)
    metres+=m
    seconds+=m*3.6/(s.speed||30)
  }
  const cue=nav?.offLevel?'Rejoin U1 at the ramp':nav?.missedTurn||nav?.lastDistance>28?'Rejoin route':roadCue(book,along,readableDistance)
  const message=['Drive',readableDistance(metres),'~'+Math.max(1,Math.round(seconds/60))+' min',cue].filter(Boolean).join('  ·  ')
  const {lines,steps,wait}=roadInstructions(book,readableDistance)
  const details=journeyDetails(lines,steps,wait+'. Directions resume from the saved journey.')
  return {message,details}
}
export class FieldMap{
  constructor(app){
    const view=app.data?.mapView
    this.g=app.game;this.app=app;this.zoom=1.28
    this.source=view?view.source:app.data?.shop||app.data?.motor||app.data?.ad?app.data:undefined
    const vehicle=this.source?.ad||this.source?.motor
    const note=app.data?.fieldMark&&this.g.marker&&this.g.fieldNotes?.find(n=>dist(n.p,this.g.marker)<.01)
    this.pinName=rememberTrip(this.g,view?.pinName||this.source?.shop?.name||this.source?.runTitle||
      (vehicle&&carName(vehicle))||note?.text)
    const {driving,vehicles,routePlan,route}=this.g
    const plan=currentJourney(this.g),stepFree=plan?.access==='wheelchair'
    if(driving&&!isPedal(vehicles?.[driving]))this.mode='drive'
    else if(plan?.legs[plan.cursor].role==='park')
      this.mode=plan.mode==='cycle'?'park':stepFree?'stepParkTransit':'parkTransit'
    else if(driving)this.mode='cycle'
    else if(plan?.mode==='transit')this.mode=stepFree?'stepTransit':'transit'
    else if(plan?.mode==='indoor')this.mode=stepFree?'wheelchair':'walk'
    else this.mode=route&&routePlan?.p===route&&fieldModes[routePlan.mode]?routePlan.mode:'walk'
    const retry=this.g.resumeRoute
    if(retry&&retry.marker===this.g.marker&&!driving&&fieldModes[retry.mode])this.mode=retry.mode
    this.floorTarget=plan?.endLevel??(retry&&retry.marker===this.g.marker?retry.floors?.endLevel:undefined)??0
    if(!this.source&&this.g.space?.sectors){
      // The walking-scale view can hide the opposite bank completely.
      for(const d of this.g.space.sectors.values())if(d.features?.some(f=>f.waterscape)){
        this.zoom=.46
        break
      }
    }
    // A walker at the south gate can see command and all four adjacent
    // compounds without the first zoom-out. Leave pinned visits alone.
    if(!this.source&&!this.g.marker&&this.g.space?.get?.(this.g.p)?.garrison)this.zoom=.59
    if(!this.source&&routePlan?.ground&&routePlan.p===route)this.zoom=clamp(112/Math.max(1,routePlan.metres),1.28,3.75)
    const line=this.source?.run?.line
    if(line)this.zoom=clamp(115/Math.max(1,...line.map(p=>dist(line[0],p))),.54,3.75)
    this.center=(app.data?.fieldMark&&this.g.marker||line?.[0]||this.source?.motor?.p||this.source?.ad?.p||this.source?.shop?.p||this.g.p).slice()
    this.rect=null;this.pending=false;this.extent=null
    if(!this.source&&!app.data?.fieldMark&&!app.data?.surface)this.bunker=bunkerPlan(this.g)
    this.onFloor=!!this.bunker
    this.controls=new MapControls(this)
    this.routeTicket=0
    if(view){
      this.center=view.center;this.zoom=view.zoom;this.mode=view.mode;this.floorTarget=view.floorTarget
      this.preview=view.preview;this.controls.group=view.group;this.controls.restoreKey=view.key
      this.controls.commands=view.commands
      this.rect=view.rect;this.extent=view.extent;this.routeMessage=view.message
    }
  }
  // Temporary panels keep the field camera, chosen stop and keyboard
  // context. A journal or atlas pin is an explicit new destination.
  leave(focus){
    const marker=this.g.marker
    rememberTrip(this.g,this.pinName)
    this.view={marker,focus,source:this.source,center:this.center.slice(),zoom:this.zoom,
      mode:this.mode,floorTarget:this.floorTarget,step:$('mapStep')?.value,pinName:this.pinName,
      group:this.controls.group,key:$('mapPlace')?.value,preview:this.preview,commands:this.controls.commands,
      rect:this.rect,extent:this.extent,floor:this.floorView?.state(),section:this.layout?.page,
      message:this.routing===this.routeTicket?'':this.routeMessage,note:!this.searching&&$('mapNote')?.last,
      details:$('routestatus')?.querySelector?.('details')?.open}
    this.routeTicket++
  }
  returning(data){
    const view=this.view
    if(!view||data)return data
    if(view.marker!==this.g.marker)return this.g.marker?{fieldMark:true}:{surface:true}
    return {...view.source,mapView:view,surface:!view.floor}
  }
  get title(){
    if(this.onFloor)return this.bunker.here.bunker+' bunker'
    const vehicle=this.source?.ad||this.source?.motor
    return vehicle?carName(vehicle):this.source?.shop?.name||this.g.street||this.g.town
  }
  // Keep the remote site's name and coordinates together. On returning
  // to the player, restore the local street and the original map reference.
  commandHeading(){
    const site=!this.source&&!this.onFloor?this.controls.commands?.find(s=>dist(this.center,s.p)<.01):undefined
    if(this.commandSite===site)return
    const title=$('panelTitle'),stamp=document.querySelector?.('.mapSeed')
    if(!title||!stamp)return
    this.commandSite=site
    title.textContent=site?.name||this.title
    stamp.innerHTML=site?mapReference('00 · COMMAND',this.g.seed,site.p):
      mapReference(villageHere(this.g)||this.g.town,this.g.seed,this.g.p)
    this.layout?.location()
  }
  floorSelection(){
    if(this.mode!=='walk'&&this.mode!=='wheelchair')return
    const startLevel=publicLevel(this.g),endLevel=this.floorTarget
    if(startLevel||endLevel)return {startLevel,endLevel}
  }
  routeControl(){
    if(this.g.helm)return button('close','Return to boat','map','primary')
    if(this.g.pilot)return button('close','Resume flight','plane','primary')
    if(this.g.driving&&this.mode==='drive')return button('navigate','Drive route','car','primary')
    const modes=this.g.driving?ridingModes:fieldModes
    const choices=Object.entries(modes).map(([value,name])=>
      '<option value="'+value+'"'+(this.mode===value?' selected':'')+'>'+name+'</option>').join('')
    const floors=levels.map(([floor,name])=>
      '<option value="'+floor+'"'+(this.floorTarget===floor?' selected':'')+'>To '+name+'</option>').join('')
    const hidden=this.mode==='walk'||this.mode==='wheelchair'?'':' hidden'
    const level=this.g.driving?'':'<select id="fieldfloor" aria-label="Destination floor"'+hidden+'>'+floors+'</select>'
    return '<select id="fieldmode" aria-label="Route mode">'+choices+'</select>'+level+button('navigate','Route','arrow','primary')
  }
  setRoute(plan,start){
    const g=this.g
    applyRoute(g,plan,this.mode)
    if(plan)rememberTrip(g,this.pinName,start)
    // A pin still has a destination floor before directions are available.
    const floors=!plan&&g.marker&&this.floorSelection()
    if(floors)g.resumeRoute={marker:g.marker,origin:g.p.slice(),mode:this.mode,cursor:0,regional:false,floors}
  }
  resumeMode(trip){
    const g=this.g
    if(!trip?.mode||g.pilot||g.helm)return
    if(g.driving&&!isPedal(g.vehicles?.[g.driving]))return trip.mode==='drive'?'Drive':undefined
    const choices=g.driving?ridingModes:fieldModes
    return Object.hasOwn(choices,trip.mode)?choices[trip.mode]:undefined
  }
  async resumeTrip(trip){
    if(!this.resumeMode(trip)||this.onFloor||this.controls.selectedPlace()?.trip!==trip)return
    this.mode=trip.mode;this.floorTarget=trip.floor
    const choice=$('fieldmode'),floor=$('fieldfloor')
    if(choice)choice.value=this.mode
    if(floor){
      floor.value=String(this.floorTarget)
      floor.hidden=this.mode!=='walk'&&this.mode!=='wheelchair'
    }
    this.center=trip.p.slice()
    if(trip.parked&&this.mode==='walk'&&dist(this.g.p,trip.p)<=180){
      const leg=parkWalk(this.g,trip.parked,trip.p)
      if(!leg)return this.routeFeedback('No clear walk to the vehicle. Check the map or use Pin place.')
      if(!leg.metres)return this.routeFeedback('You are already beside '+trip.name+'.')
      this.pin(leg.p.at(-1),trip.name,trip)
      this.setRoute(leg,departure(this.g))
      this.draw()
      this.controls.announce(this.status())
      this.layout?.result()
      return
    }
    this.pin(trip.p,trip.name,trip)
    await this.navigate(trip.regional)
  }
  itinerary(){
    const plan=currentJourney(this.g)
    if(plan)return transitStatus(this.g,plan)
    const {route,routePlan}=this.g
    return route&&routePlan?.p===route&&routePlan.roadbook?.steps?.length?driveStatus(this.g,routePlan):null
  }
  routeStatus(journey=this.itinerary()){
    const g=this.g,plan=g.routePlan
    const floor=stairLabel(g,g.marker)
    if(floor)return (this.pinName||'Meeting')+' · '+floor
    if(!g.route)return g.marker?'Waypoint  ·  '+readableDistance(dist(g.p,g.marker)):g.street||g.town
    if(journey)return journey.message
    if(plan?.p!==g.route)return 'Following route'+(g.directions?'  ·  '+readableDistance(g.directions.remaining):'')
    if(plan.compound&&g.directions?.blocked)return 'Lane blocked · Choose Route to replan'
    const gap=walkingGap(g)
    const remaining=g.navigator?.path===g.route&&g.directions?g.directions.remaining:plan.metres+gap
    if(plan.ground==='road'&&plan.road?.job==='park')return g.directions?.blocked?
      'Walk blocked · Select the vehicle again':'Parked vehicle · '+readableDistance(remaining)+' on foot'
    if(plan.ground==='road')return g.directions?.blocked?'Walk blocked · Check Journal → Cars':
      'Roadside · '+readableDistance(remaining)+' on foot · Journal → Cars for the next stop'
    if(plan.ground==='district')return g.directions?.blocked?'Walk blocked · Check Visited districts again':
      'Visited district · '+readableDistance(remaining)+' on foot'
    if(plan.ground==='gather')return g.directions?.blocked?'Trail blocked · Check Journal → Trades':
      plan.pick.label+' · '+readableDistance(remaining)+' on foot · Journal → Trades to gather'
    if(plan.ground&&g.directions?.blocked)return 'Trail blocked · Check the ground again in the journal'
    if(gap&&g.directions?.bearing)return 'Off path · '+readableDistance(g.directions.remaining)+' to pin'
    if(plan.ground)return 'Follow the trail · '+readableDistance(remaining)+' · Open '+(plan.ground==='camp'?'Camp workbench':'Posts')+' on arrival'
    const minutes=Math.max(1,Math.round(plan.seconds/60*remaining/(plan.metres||1)))
    return [fieldModes[plan.mode]||'Drive',plan.compound&&'Base lanes',plan.alongside&&'Beside vehicle',readableDistance(remaining),'~'+minutes+' min',
      gap&&readableDistance(gap)+' off path'].filter(Boolean).join('  ·  ')
  }
  html(){
    const v=this.source?.motor,ad=this.source?.ad
    const fuel=v&&!isPedal(v)?esc(fuelPercent(v))+'% fuel · ':''
    return `<div class="fieldShell"><div id="fieldTools"><strong id="fieldName"></strong>
      ${this.bunker?floorTools(this.bunker):''}<div class="split mapTools" id="surfaceTools"><div class="note" id="mapNote" role="status">${this.source?.run?esc(this.source.runTitle)+' · Start pinned':ad?registration(ad)+' · '+esc(ad.road):v?registration(v)+' · '+fuel+Math.ceil(v.hp)+'% condition':this.app.data?.shop?esc(this.app.data.shop.address)+' · Shop entrance':mapHint}</div>
      <div class="tools">${square('recenter','crosshair','Centre on survivor')}${square('motorsPage','car','Motor book')}${square('shops','book','Local shops')}${square('findFuel','fuel','Find fuel')+square('findRepairs','craft','Find a stocked parts exchange')}${square('findBoat','boat','Find a boat nearby')+square('findAirport','plane','Find nearest plane or helicopter')}${button('copyView','Copy view','link')}${this.bunker?'':button('atlas','World atlas','map')}</div></div>
      </div>${mapControls(this.bunker&&floorKey(this.bunker,this.g.p))}
      <div id="surfaceRoute"><div class="note" id="mapLegend"></div>
      <div class="split mapRoute"><div id="routestatus" tabindex="-1"></div><div class="tools">${button('markField','Field notes','pin')}${button('inspect','Inspect','crosshair')}${button('clearPin','Clear','x')}<div class="fieldModes">${this.routeControl()}</div></div></div></div></div>`
  }
  bind(){
    const canvas=$('fieldmap')
    const choice=$('fieldmode')
    const floor=$('fieldfloor')
    if(floor)floor.onchange=()=>{
      this.floorTarget=Number(floor.value)
      this.routeTicket++
      this.routeMessage=''
      if(!upperDestination(this.g))this.setRoute(null)
      this.draw()
    }
    if(choice)choice.onchange=()=>{
      if(!Object.hasOwn(fieldModes,choice.value))return
      this.mode=choice.value
      if(floor)floor.hidden=this.mode!=='walk'&&this.mode!=='wheelchair'
      this.routeTicket++
      this.routeMessage=''
      if(!upperDestination(this.g))this.setRoute(null)
      this.draw()
    }
    // Commit every input immediately, but draw one map for each display frame.
    const schedule=()=>{
      if(this.frame!=null)return
      this.frame=requestAnimationFrame(()=>{
        this.frame=null
        if(this.app.map===this&&this.app.panelId==='map'&&$('fieldmap')===canvas)this.draw()
      })
    }
    const view=this.app.data?.mapView
    if(view?.step&&$('mapStep'))$('mapStep').value=view.step
    if(view?.note)update('mapNote',view.note)
    this.controls.bind(canvas,schedule)
    if(this.bunker)this.floorView=bindFloor(this,canvas,view?.floor)
    this.layout=bindFieldLayout(this,canvas,view?.section)
    this.cancelGesture=bindFieldGesture(this,canvas,schedule)
    this.draw()
    if(view?.details)$('routestatus')?.querySelector?.('details')?.setAttribute('open','')
    const Observer=canvas.ownerDocument?.defaultView?.ResizeObserver
    if(Observer){
      this.viewport=new Observer(()=>{
        if(this.g&&(canvas.clientHeight!==this.h||canvas.clientWidth!==this.w))schedule()
      })
      this.viewport.observe(canvas)
    }
    // The first set of options can change the sheet height and scrollbar.
    if(canvas.clientHeight!==this.h||canvas.clientWidth!==this.w)schedule()
  }
  // Keep the map for pending navigation and the journal's return path, but
  // never let the last field view keep a released game and its sectors alive.
  dispose(){
    this.viewport?.disconnect()
    this.cancelGesture?.();this.cancelGesture=null
    this.layout?.dispose();this.layout=null
    this.controls.dispose()
    this.floorView?.dispose();this.floorView=null
    if(this.frame!=null)cancelAnimationFrame(this.frame)
    if(this.app.map===this){
      this.app.map=null
      const el=$('fieldmap')
      const choice=$('fieldmode')
      if(choice)choice.onchange=null
      const floor=$('fieldfloor')
      if(floor)floor.onchange=null
      if(el)el.onkeydown=el.onpointerdown=el.onpointermove=el.onpointerup=el.onpointercancel=el.onlostpointercapture=el.onwheel=null
    }
    this.frame=this.g=this.source=this.extent=this.sheet=this.path=this.bunker=this.view=this.viewport=this.preview=null
  }
  needsCar(upperRoad){
    if(!upperRoad||this.mode==='drive')return false
    this.routeFeedback('Drive a car to return to U1, or pin the street. Waypoint unchanged.')
    return true
  }
  pin(point,name,retry){
    const g=this.g
    if(this.needsCar(retry?.upperRoad))return
    if(!retry&&!upperDestination(g)&&g.route&&g.marker&&dist(g.marker,point)<.01){
      this.preview=null
      this.draw()
      this.controls.announce('Already pinned. '+this.status())
      return
    }
    this.clearAddress()
    g.marker=point.slice();this.setRoute(null)
    if(retry?.upperRoad){
      const start=departure(g)
      g.resumeRoute={marker:g.marker,origin:g.p.slice(),mode:'drive',cursor:0,regional:!!retry.regional,
        upperRoads:{to:retry.upperRoad,...start.upperRoad&&{from:start.upperRoad}}}
    }
    this.pinName=name
    rememberTrip(g,name,departure(g),retry)
    this.draw()
    this.controls.announce('Waypoint set. '+this.status())
  }
  clearPin(){
    this.clearAddress()
    this.g.marker=null;this.setRoute(null)
    this.draw()
    const goal=this.g.objective({quests:true})
    const target=goal.p?['Objective',goal.title,relativePlace(this.g.p,goal.p)].filter(Boolean).join(' · '):this.controls.position()
    this.controls.announce('Waypoint cleared. '+target)
  }
  clearAddress(){
    rememberTrip(this.g,this.pinName)
    this.controls.stopSearch()
    this.preview=null
    this.searching=null
    this.routeTicket++
    this.routeMessage=this.pinName=''
    const choices=$('mapPlace')
    if(choices)choices.value=''
    if(this.source?.motor||this.source?.ad||this.source?.shop){
      $('panelTitle').textContent=this.g.street||this.g.town
      document.querySelector('.mapSeed').innerHTML=mapReference(villageHere(this.g)||this.g.town,this.g.seed,this.g.p)
      this.layout?.location()
    }
    this.source=undefined
    if($('mapNote').textContent!==mapHint)update('mapNote',mapHint)
  }
  status(journey=this.itinerary()){
    const g=this.g,parts=[]
    if(this.routeMessage)parts.push(this.routeMessage)
    if(journey||g.route?.length&&g.route===g.routePlan?.p&&Number.isFinite(g.routePlan.seconds)&&Number.isFinite(g.routePlan.metres)){
      parts.push(this.routeStatus(journey))
    }else if(g.route?.length){
      if(this.path!==g.route){
        this.path=g.route
        this.metres=g.route.reduce((sum,p,i)=>i?sum+dist(g.route[i-1],p):0,0)
      }
      parts.push('Following route · '+readableDistance(g.directions?.remaining??this.metres+walkingGap(g)))
    }
    if(g.marker&&!stairLabel(g,g.marker)){
      parts.push((this.pinName||'Waypoint')+' · '+relativePlace(g.p,g.marker))
      if(this.floorSelection())parts.push('To '+(levels[this.floorTarget+1]?.[1]||this.floorTarget))
    }
    if(!parts.length)parts.push(g.street||g.town)
    if(this.stage)parts.push(this.stage)
    if(this.fieldError)parts.push(this.fieldError)
    return parts.join(' · ')
  }
  // Assistive announcements get the same trip summary as the visible
  // map. Only render the disclosure in the panel, never in the live region.
  renderStatus(){
    const journey=this.itinerary(),status=this.status(journey)
    update('routestatus',esc(status)+(journey?.details||''))
    return status
  }
  routeFeedback(message){
    this.routeMessage=message
    if($('routestatus'))this.controls.announce(this.renderStatus())
    this.layout?.result()
  }
  walkDistrict(place){
    const {g}=this
    if(this.onFloor||this.controls.selectedPlace()!==place)return
    const {plan,error}=districtWalk(g,place)
    if(!plan)return this.routeFeedback(error)
    const start=departure(g)
    this.clearAddress()
    this.mode='walk';this.floorTarget=0
    const choice=$('fieldmode'),floor=$('fieldfloor')
    if(choice)choice.value=this.mode
    if(floor){floor.hidden=false;floor.value='0'}
    this.center=place.p.slice()
    this.pinName=place.name
    g.marker=place.p.slice()
    this.setRoute(plan,start)
    this.draw()
    this.controls.announce('Walking to '+place.name+'. '+this.status())
  }
  async navigate(regional=false){
    const {app,g}=this,world=app.world
    if(this.controls.group==='districts'&&this.controls.request)
      return this.controls.announce(this.controls.commandNote)
    const place=this.controls.selectedPlace()
    this.controls.stopSearch()
    if(this.controls.group==='districts'){
      if(place)return this.walkDistrict(place)
      return this.routeFeedback(g.marker?'Choose a verified district visit. Waypoint kept.':
        'Check your position on foot or choose a visited district.')
    }
    if(this.needsCar(place?place.trip?.upperRoad:upperDestination(g)))return
    if(place&&(!g.marker||dist(place.p,g.marker)>.01||
       place.trip?.upperRoad!==upperDestination(g))){
      this.center=place.p.slice()
      this.pin(place.p,place.trip?.name||place.name,place.trip?.upperRoad?place.trip:undefined)
    }
    if(!g.marker){
      const goal=this.controls.group==='nearby'&&g.objective({quests:true})
      if(!goal?.p){this.routeFeedback('Select a place or choose Pin centre.');return}
      // The street planner can have no legs between a player and a
      // nearby doorway. Keep following the quest as it moves indoors.
      if(goal.kind==='weapon'&&this.mode==='walk'&&dist(g.p,goal.p)<=5&&!this.floorSelection()){
        this.routeFeedback(goal.hint)
        return
      }
      this.pin(goal.p,goal.title)
    }
    const destination=g.marker,ticket=++this.routeTicket,mode=this.mode
    const current=()=>app.panelId==='map'&&this===app.map&&app.world===world&&app.game===g&&
      ticket===this.routeTicket&&destination===g.marker&&mode===this.mode
    this.routeFeedback('Calculating route…')
    this.routing=ticket
    try{
      const floors=this.floorSelection(),start=departure(g)
      const to=mode==='drive'&&upperDestination(g)
      const upperRoads=to?{to,...start.upperRoad&&{from:start.upperRoad}}:undefined
      const route=await directionsPlan(g,world,{a:start.p,b:destination,mode,...(floors&&{floors}),
        ...(regional&&{regional}),...upperRoads&&{upperRoads}})
      if(!current())return
      this.setRoute(usableRoute(route)?regional?{...route,regional:true}:route:null,start)
      if(!g.route&&upperRoads)g.resumeRoute={marker:destination,origin:start.p,mode,cursor:0,regional,upperRoads}
      this.routeMessage=g.route?'':mode==='drive'&&(to||start.upperRoad)?'No route on U1 here. Waypoint kept. Check the upper lane.':
        floors?'No public route on these floors. Waypoint kept. Select a point within 4 m of a passage.':
        route?.blocked==='base'?(mode==='wheelchair'?'No clear step-free lane. Waypoint kept. Try another entrance.':
          'Base lane blocked. Waypoint kept. Move into an open lane and retry.'):
        'No route. Waypoint kept. Try another place.'
      if($('routestatus')){
        this.draw()
        this.controls.announce(this.status())
        this.layout?.result()
      }
    }catch(e){
      if(current())this.routeFeedback('Route unavailable. Try again. '+e.message)
    }finally{if(this.routing===ticket)this.routing=null}
  }
  async findAirport(terminal=false){
    if(this.searching)return
    const request=this.searching={}
    update('mapNote',terminal?'Finding the nearest passenger airport…':'Looking for a plane or helicopter…')
    try{
      const site=await this.app.world.ask('airport',{p:this.g.p,terminal,departed:movedPlanes(this.g,true)})
      if(this.app.panelId!=='map'||this.app.map!==this||this.searching!==request)return
      const helicopter=!terminal&&nearerHelicopter(this.g,site)
      if(helicopter){
        const name=airframes[helicopter.type].name
        this.center=helicopter.p.slice()
        this.pin(helicopter.p,name)
        update('mapNote',esc(name)+' · '+relativePlace(this.g.p,helicopter.p)+'<div class="tools">'+button('findTerminal','Find airliners','plane')+'</div>')
        return
      }
      if(!site){update('mapNote',terminal?'No nearby passenger airport.': 'No flyable aircraft in this region. Try the world atlas.');return}
      this.clearAddress()
      this.g.marker=site.p.slice();this.setRoute(null)
      this.pinName=site.plane
      rememberTrip(this.g,this.pinName,departure(this.g))
      this.center=site.p.slice();this.source={airfield:site};this.draw()
      const go=this.g.mode==='explore'?button('flyFromStand','Travel to stand','plane','primary'):''
      const hub=site.terminal?'':button('findTerminal','Find airliners','plane')
      update('mapNote',esc(site.name)+' · '+esc(site.plane)+' · Stand '+esc(site.stand)+'<div class="tools">'+go+hub+'</div>')
    }catch(e){if(this.app.map===this&&this.searching===request&&$('mapNote'))update('mapNote',esc(e.message))}
    finally{if(this.searching===request)this.searching=null}
  }
  findBoat(){
    if(this.searching)return
    const b=locateBoats(this.g)[0]
    if(!b){
      update('mapNote','No known moorings nearby. Look for marina piers or fishing spots. '+button('boatPage','Boat Yard','boat'))
      return
    }
    const p=boatMarker(this.g,b)
    this.center=p.slice()
    this.pin(p,b.plan.name)
    const gate=b.boarding&&!this.g.swimming&&!this.g.helm?'Dry landing':'Boat'
    update('mapNote',esc(b.plan.name)+' · '+esc(b.plan.tier)+' · '+gate+' · '+relativePlace(this.g.p,p))
  }
  async findRepairs(){
    if(this.searching)return
    const request=this.searching={}
    const current=()=>this.app.panelId==='map'&&this.app.map===this&&this.searching===request
    update('mapNote','Looking for a forecourt with repair stock…')
    try{
      const site=await locateRepairs(this.g,this.app.world,current)
      if(!current())return
      if(!site){update('mapNote','No stocked exchange found within 2.1 km. Try a wreck or the next town.');return}
      this.center=site.p.slice()
      this.pin(site.p,site.name)
      update('mapNote',esc(partsDirections(this.g,site)))
    }catch(e){if(current()&&$('mapNote'))update('mapNote',esc(e.message))}
    finally{if(this.searching===request)this.searching=null}
  }
  async findFuel(can){
    if(this.searching)return
    const v=this.g.vehicles?.[this.g.driving]
    can??=!this.g.driving||!!v&&(v.fuel<=0||v.hp<=0)
    const request=this.searching={}
    update('mapNote','Looking for a service bay near you…')
    try{
      // A small residual supply is useful to a parked car. A survivor
      // walking back to a stranded car needs a complete portable can.
      const minimum=can?44:.5
      const excluded=Object.entries(this.g.garages||{}).filter(([id,stock])=>stock?.fuel<minimum&&
        id.length<=256&&!id.startsWith('mx/fuel/')).slice(-128).map(([id])=>id)
      const garage=await this.app.world.ask('garage',{p:this.g.p,...excluded.length&&{excluded}})
      if(this.app.panelId!=='map'||this.app.map!==this||this.searching!==request)return
      const site=nearestService(this.g,garage,minimum)
      if(!site){update('mapNote',can?'No full fuel can within 2.1 km. Try a parked donor or the next town.':
        'No stocked pump within 2.1 km. Try the next highway stop or town.');return}
      this.center=site.p.slice()
      this.pin(site.p,site.name)
      const fuel=remainingFuel(this.g,site)
      const stock=this.g.serverReplica?'Check current stock at the pump':tankCount(fuel)+' left'
      update('mapNote',esc(site.name)+' · '+readableDistance(dist(site.p,this.g.p))+' · '+stock+
        (can?' · Take a can on foot · 1.4 kg · 0.44 tanks':''))
    }catch(e){if(this.app.map===this&&this.searching===request&&$('mapNote'))update('mapNote',esc(e.message))}
    finally{if(this.searching===request)this.searching=null}
  }
  requestMap(w,h,k){
    if(this.pending||this.app.map!==this)return
    const [x,y]=this.center,hw=Math.ceil(w/(2*k)),hh=Math.ceil(h/(2*k))
    const a=this.rect
    if(a&&a[0]<=x-hw&&a[1]<=y-hh&&a[2]>=x+hw&&a[3]>=y+hh)return
    this.pending=true
    const box=[x-hw-120,y-hh-108,x+hw+120,y+hh+108]
    this.app.world.ask('field',{box}).then(features=>{
      this.pending=false
      if(this.app.map!==this||this.app.panelId!=='map')return
      this.fieldError='';this.rect=box;this.extent=features;this.draw()
    }).catch(e=>{
      this.pending=false
      if(this.app.map!==this||this.app.panelId!=='map'||!$('routestatus'))return
      this.fieldError='Map details unavailable. Move or zoom to retry. '+e.message
      this.renderStatus()
      this.controls.announce(this.fieldError)
    })
  }
  // A worker extent is immutable until the next request finishes. Build the
  // ordered drawing lists once and keep live game markers separate.
  layers(fs){
    if(this.sheet?.fs===fs)return this.sheet
    const sheet={fs,utilities:[],freight:[],hydro:[],lowlands:[],campus:[],abbey:[],ghosts:[],land:[],buildings:[],roads:[],tracks:[],lifts:[],delta:[],karst:[],falls:[],canyons:[],airport:[],fuel:[],stops:[],shops:[],names:[]}
    sheet.waterscapes=[]
    sheet.harbour=[]
    sheet.marinas=[]
    sheet.military=new Map()
    sheet.holdings=new Map()
    sheet.formations=[]
    sheet.isles=[]
    for(const f of fs){
      const t=f.tags
      if(f.isle){
        sheet.isles.push(f)
        if(['service','visit','parking'].includes(f.isle.role))continue
      }
      if(f.formation){sheet.formations.push(f);continue}
      if(f.waterscape){
        sheet.waterscapes.push(f)
        continue
      }
      if(harbourMark(f)){sheet.harbour.push(f);continue}
      // A marina is a named boundary spanning open water and land.
      // Preserve the underlying shoreline, even where it crosses a pier.
      if(f.kind==='area'&&t.leisure==='marina'){sheet.marinas.push(f);continue}
      if(f.militaryRing)sheet.military.set(f.id,f)
      if(f.fringe?.part==='yard')sheet.holdings.set(f.id,f)
      if(f.hydro)sheet.hydro.push(f)
      if(f.abbey)sheet.abbey.push(f)
      if(f.yard&&!t.highway){
        sheet.utilities.push(f)
        continue
      }
      if(f.ghost)sheet.ghosts.push(f)
      if(f.polder)sheet.lowlands.push(f)
      if(f.port)sheet.freight.push(f)
      if(f.campus&&['campus','building','gate','arcade','circuit'].includes(f.campus.kind))sheet.campus.push(f)
      if(f.kind==='area'){
        if(f.port)continue
        if(t.building)sheet.buildings.push(f)
        else if(t.natural!=='wood')sheet.land.push(f)
      }else if(f.kind==='line'){
        if(f.underworld)sheet.roads.push({p:f.p,box:bounds(f.p),width:3.6,color:f.underworld.colour,bore:true})
        else if(f.transit)sheet.tracks.push(f)
        else if(t.highway||t.railway){
          const color=f.fringe?.part==='trail'?(t.highway==='path'?'#b5a071':'#baa682'):
            t.man_made==='pier'?'#efc382':t.railway==='platform_edge'?'#e6bc57':f.ghost?(t.railway?'#ba815e':t.highway==='track'?'#a69a7c':'#837a68'):
            f.abbey?(t.highway==='steps'?'#e7ae67':t.bridge?'#ebb98e':'#c2b58e'):
            f.polder?.kind==='bridge'?'#ddb580':t.railway==='subway'?t.colour||'#3f8293':t.railway?'#191d19':street(t)?'#787764':'#9695845e'
          sheet.roads.push({p:f.p,box:bounds(f.p),width:width(t),color,bore:f.port?.kind==='bore'||!!(f.isle&&t.tunnel),broken:f.ghost?.kind==='tram'})
        }
        if(t.aeroway)sheet.airport.push(f)
        if(t.name&&street(t)){
          const p=f.p[0],q=f.p.at(-1)
          if(dist(p,q)>69)sheet.names.push({p:[(p[0]+q[0])/2,(p[1]+q[1])/2],name:t.name})
        }
      }else if(f.kind==='point'){
        if(['subway_entrance','platform','station'].includes(t.railway)||t.amenity==='ferry_terminal')sheet.stops.push(f)
        if(t.amenity!=='ferry_terminal'&&(t.shop||t.amenity&&t.name))sheet.shops.push(f)
      }
      if(f.transit?.kind==='lift')sheet.lifts.push(f)
      if(f.delta)sheet.delta.push(f)
      if(f.karst)sheet.karst.push(f)
      if(f.fall||f.cataract)sheet.falls.push(f)
      if(f.canyon)sheet.canyons.push(f)
      if(f.motor)sheet.fuel.push(f)
    }
    // A clipped marsh edge can arrive before its parent marsh from a
    // neighbouring tile. Compose all base fills before tidal bands.
    const order=f=>f.kind!=='area'?2:f.waterscape.inundation!=null?1:0
    sheet.waterscapes.sort((a,b)=>order(a)-order(b))
    if(fs===this.extent)this.sheet=sheet
    return sheet
  }
  scale(w,h){
    if(this.onFloor)return this.zoom*Math.min((w-44)/this.bunker.width,(h-50)/this.bunker.height)
    return Math.max(w/1800,h/900,h/294*this.zoom)
  }
  draw(){
    if(this.frame!=null){cancelAnimationFrame(this.frame);this.frame=null}
    const el=$('fieldmap')
    if(!el)return
    const w=this.w=el.clientWidth,h=this.h=el.clientHeight,g=this.g
    if(!w||!h)return
    this.commandHeading()
    const c=el.getContext('2d'),k=this.k=this.scale(w,h)
    if(!this.onFloor)this.requestMap(w,h,k)
    if(el.width!==w*2)el.width=w*2
    if(el.height!==h*2)el.height=h*2
    c.save()
    c.scale(2,2)
    if(this.onFloor){
      drawFloor(this,c)
      c.restore()
      return
    }
    const [cx,cy]=this.center
    const point=p=>[(p[0]-cx)*k+w/2,(p[1]-cy)*k+h/2]
    const shape=(p,closed=false,path=new Path2D())=>{
      if(!p?.length)return path
      path.moveTo((p[0][0]-cx)*k+w/2,(p[0][1]-cy)*k+h/2)
      for(let j=1;j<p.length;j++)path.lineTo((p[j][0]-cx)*k+w/2,(p[j][1]-cy)*k+h/2)
      if(closed)path.closePath()
      return path
    }
    c.fillStyle='#28332d';c.fillRect(0,0,w,h)
    const fs=this.extent||[...g.space.sectors.values()].flatMap(d=>d.features)
    const sheet=this.layers(fs)
    const left=cx-w/(2*k),right=cx+w/(2*k)
    const up=cy-h/(2*k),down=cy+h/(2*k)
    // Include the stroke and its antialiasing at the edge of the map.
    const outside=(b,r)=>b[0]>right+r||b[2]<left-r||b[1]>down+r||b[3]<up-r
    for(const building of [false,true])for(const f of building?sheet.buildings:sheet.land){
      const t=f.tags
      if(f.box&&outside(f.box,4/k))continue
      if(f.ghost?.kind==='town')continue
      c.beginPath();shape(f.p,true,c)
      for(const ring of f.holes||[])shape(ring,true,c)
      c.fillStyle=building?(t.building==='retail'?'#867158':'#67695d'):water(t)?'#345561':t.aeroway==='apron'?'#535953':t.landuse==='industrial'?'#393b31':t.leisure?'#3a4f3c':'#343f37'
      if(f.militaryRing)c.fillStyle='#484e3b'
      if(f.isle)c.fillStyle=({lava:'#4a3936',hazard:'#994036',quarry:'#b27950',deck:'#83725d',pitch:'#39633e',
        crop:'#716336',crater:'#458984',paddock:'#546638',spring:'#56b7b5',grove:'#597952',fill:'#616157',
        scar:'#966445',glacier:'#8eafb6',tidal:'#766347',stack:'#82664d',stadium:'#7a5638'})[f.isle.role]||c.fillStyle
      if(f.ghost)c.fillStyle=({roofed:'#b27a53',foundation:'#625a46',shell:'#855947',yard:'#524c43',
        pit:'#76543b',green:'#425038'})[f.ghost.condition||f.ghost.kind]||c.fillStyle
      c.fill('evenodd')
      if(building){
        if(t.ruins)c.setLineDash([3,2])
        c.lineWidth=t.ruins?1.37:.7;c.strokeStyle=t.ruins?'#e4bd8f':'#99958188';c.stroke()
        if(t.ruins)c.setLineDash([])
      }
    }
    // Lot polygons can arrive after their machinery on a neighbouring
    // sector. Paint all leased ground before the smaller footprints.
    for(const base of [true,false])for(const f of sheet.utilities){
      const {type,code}=f.yard
      if(base!==(type==='lot')||f.kind!=='area')continue
      c.fillStyle=base?(['wind','glass','solar'].includes(code)?'#40533d':'#514d41'):
        ({panels:'#4281a5',glasshouse:'#87c7b2',polytunnel:'#bdd3ad',cell:'#90724b',clarifier:'#60888e',
          settler:'#68a6bc',aeration:'#598288',tower:'#ffc680',turbine:'#eaf2cf',dish:'#efdebb'})[type]||'#948574'
      c.fill(shape(f.p,true))
    }
    const freight=sheet.freight
    for(const deck of [true,false])for(const f of freight){
      if(f.kind!=='area'||(f.port.kind==='deck')!==deck)continue
      c.fillStyle=({deck:'#77776b',stack:'#b87e55',ship:'#277980',shed:'#518489',office:'#dfc4a1'})[f.port.kind]||'#a59e8d'
      c.beginPath();shape(f.p,true,c);c.fill()
    }
    c.lineCap=c.lineJoin='round'
    for(const f of sheet.lowlands){
      const t=f.tags,kind=f.polder.kind
      if(t.waterway||kind==='dyke'){
        c.strokeStyle=kind==='dyke'?'#69845f':kind==='canal'?'#437990':'#42878f'
        c.lineWidth=Math.max(1.4,(kind==='dyke'?19:width(t))*k)
        c.stroke(shape(f.p))
      }
      if(kind==='crop'){
        c.fillStyle=({wheat:'#706744',flax:'#4e665a',potato:'#566841',rapeseed:'#8b7643',barley:'#736548'})[t.crop]||'#486644'
        c.fill(shape(f.p,true))
      }
    }
    for(const f of sheet.lowlands){
      const {kind}=f.polder
      if(kind==='waterbus'||kind==='pipe'){
        c.strokeStyle=kind==='waterbus'?'#98edf3':'#63b7bf'
        c.setLineDash(kind==='waterbus'?[7,4]:[3,3])
        c.lineWidth=kind==='waterbus'?2.18:1.55
        c.stroke(shape(f.p));c.setLineDash([])
      }
      if(['boat','landing','quay'].includes(kind)){
        c.fillStyle=kind==='quay'?'#767267':kind==='boat'?'#dcca9c':'#fdc979'
        c.fill(shape(f.p,true))
      }
    }
    for(const f of sheet.hydro){
      const kind=f.hydro.kind
      if(!['dam','penstock','spillway','outlet'].includes(kind))continue
      c.strokeStyle=kind==='dam'?'#d7c6a4':kind==='penstock'?'#91a19b':'#5aacc7'
      c.lineWidth=Math.max(1.6,(kind==='dam'?14:kind==='penstock'?3:width(f.tags))*k)
      c.stroke(shape(f.p))
    }
    const labels=[]
    const label=(p,text,color='#eee8d8',priority=0,listOnly=false,vehicle=false)=>{
      if(!text)return
      const [x,y]=point(p)
      if(x>=0&&x<=w&&y>=0&&y<=h)labels.push({p,x,y,text,color,priority,listOnly,vehicle})
    }
    let stage=sheet.waterscapes.length&&waterChart(c,sheet.waterscapes,g.clock,shape,point,label,outside)
    for(const f of sheet.military.values()){
      if(outside(f.box,2/k))continue
      militaryChart(c,f,point,k,label,p=>{
        if(outside([p[0],p[1],p[0],p[1]],51))return false
        const d=g.space.get?.(p)
        return d?d.garrison?.id===f.id:!!this.extent
      },this.controls.group==='military')
    }
    for(const road of sheet.roads){
      const thickness=road.bore?1.9:Math.max(1,road.width*k)
      if(outside(road.box,(thickness/2+1)/k))continue
      c.lineWidth=thickness
      c.strokeStyle=road.color
      if(road.bore||road.broken)c.setLineDash([5,4])
      c.beginPath();shape(road.p,false,c);c.stroke()
      if(road.bore||road.broken)c.setLineDash([])
    }
    // Sector fragments have artificial edges until the worker sends
    // the complete extent. Only outline the surveyed marina boundary.
    if(this.extent&&sheet.marinas.length){
      c.setLineDash([5,6]);c.strokeStyle='#8fcce17a';c.lineWidth=1.1
      for(const f of sheet.marinas)c.stroke(shape(f.p,true))
      c.setLineDash([])
    }
    for(const f of sheet.harbour){
      drawHarbourMark(c,f,point,k)
      if(f.kind==='point')label(f.p[0],f.tags.name,'#ffda77',3)
    }
    for(const f of sheet.isles){
      const a=f.isle,t=f.tags,p=f.p[0]
      if(a.role==='visit'){
        const [x,y]=point(p)
        c.fillStyle='#fac269';c.strokeStyle='#382b22';c.lineWidth=1.3
        c.beginPath();c.arc(x,y,3.88,0,TAU);c.fill();c.stroke()
        label(p,String(a.number).padStart(3,'0')+' · '+t.name,'#ffe4ad',2)
      }else if(a.loop){
        c.lineWidth=Math.max(1.7,k*1.8)
        c.strokeStyle=t.tunnel?'#f6b17e':'#7ce7d0'
        if(t.tunnel)c.setLineDash([5,4])
        c.stroke(shape(f.p));c.setLineDash([])
        if(a.loop.marks[0]===0)label(p,'S1 · Start / finish','#ffe4ad',4)
      }else if(a.role==='service'||a.role==='channel'||a.role==='wall'){
        c.lineWidth=a.role==='channel'?Math.max(1.44,a.width*k):a.role==='wall'?1.61:2.55
        c.strokeStyle=a.role==='channel'?'#609aaa':a.role==='wall'?(t.barrier==='hedge'?'#7a9757':'#bf9472'):
          ({M2:'#ffc154',T3:'#5ec494',C4:'#e06d59',F1:'#ee9581',A5:'#72d5ed'})[t.ref]
        if(t.tunnel||t.aerialway)c.setLineDash([5,4])
        c.stroke(shape(f.p));c.setLineDash([])
      }else if(a.role==='tidal'){
        stage=localWaterStage('tideway',g.clock)
        const covered=stage.level>=a.inundation
        if(covered){c.fillStyle='#4797c9c9';c.fill(shape(f.p,true))}
        label(centroid(f.p),covered?'Flooded · West diversion':'Open crossing','#a9e9fb',4)
      }else if(a.role==='parking'){
        const [x,y]=point(p)
        c.save()
        c.fillStyle='#275b84';c.fillRect(x-6,y-6,12,12);c.fillStyle='#e0f2ff'
        c.textAlign='center';c.font='bold 10px sans-serif';c.fillText('P',x,y+3.5);c.restore()
      }
    }
    for(const f of sheet.tracks){
      const kind=f.transit.kind
      if(!['guideway','arcade','cross','viaduct'].includes(kind))continue
      const below=kind==='arcade'||kind==='cross'
      c.lineWidth=kind==='viaduct'?Math.max(2,3.9*k):2.6
      c.strokeStyle=below?'#cbb1f1':kind==='viaduct'?'#eda65e':'#51dacf'
      c.setLineDash(below?[4,4]:[])
      c.stroke(shape(f.p))
    }
    c.setLineDash([])
    c.lineWidth=.61;c.strokeStyle='#afb59d19'
    for(let x=0;x<w;x+=50*k){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke()}
    for(let z=0;z<h;z+=50*k){c.beginPath();c.moveTo(0,z);c.lineTo(w,z);c.stroke()}
    for(const f of freight)if(f.port.kind==='port'||f.port.kind==='berth'){
      label(f.p[0],f.port.code?'Berth '+f.port.code:f.tags.name,'#ffe8ac',1)
    }
    const dams=new Set()
    const monastic=new Set()
    const works=new Set()
    for(const f of sheet.utilities){
      const {type,centre}=f.yard
      if(f.kind==='line'){
        if(f.tags.location==='underground')c.setLineDash([3,3])
        c.lineWidth=type==='main'?1.8:1.15
        c.strokeStyle=type==='main'?(f.tags.substance==='water'?'#78d4ed':'#ec9671'):'#f1ce85'
        c.stroke(shape(f.p))
        c.setLineDash([])
      }else if(f.tags.name&&!works.has(f.id)&&(type==='lot'||this.zoom>2&&f.tags.height)){
        works.add(f.id)
        label(centre,f.tags.name,type==='lot'?'#fff4c9':'#c7ded9',type==='lot'?1:3)
      }
    }
    const oldTown=new Set()
    if(this.zoom>=1.16)for(const f of sheet.holdings.values()){
      const g=f.fringe
      if(g.kind==='fuel'||g.kind==='shop'||this.zoom<2&&['homes','cottage'].includes(g.kind))continue
      label(f.focus||g.centre,holdingName(g),['well','water'].includes(g.kind)?'#9ee6fc':'#e4cd9c',1)
    }
    for(const f of sheet.ghosts){
      const {kind,centre}=f.ghost
      if(oldTown.has(f.id)||!f.tags.name)continue
      if(kind!=='town'&&!['pit','school','tank','store','works','gantry','entry'].includes(kind))continue
      oldTown.add(f.id)
      label(centre||f.p[0],f.tags.name+(kind==='town'?' · abandoned':''),'#f6ca96',kind==='town'?1:3)
    }
    for(const f of sheet.abbey){
      const {kind,centre}=f.abbey
      if(monastic.has(f.id)||!f.tags.name)continue
      const main=kind==='close'||kind==='trailhead'
      if(!main&&(this.zoom<1.5||!f.tags.building&&!['gate','lookout','belfry','well'].includes(kind)))continue
      monastic.add(f.id)
      label(centre||f.p[0],f.tags.name,main?'#ffd58d':'#ffebbf',main?1:3)
    }
    const quayLabels=new Set()
    for(const f of sheet.lowlands){
      const {kind,centre}=f.polder
      if(quayLabels.has(f.id)||!['pump','mill','town','beacon','market','isle','bridge'].includes(kind))continue
      quayLabels.add(f.id)
      if(kind==='bridge'&&this.zoom<1.6||kind==='isle'&&this.zoom<1.15)continue
      label(centre||f.p[0],f.tags.name,kind==='bridge'?'#f5ce9a':'#ffebb6',kind==='town'?1:3)
    }
    for(const f of sheet.hydro){
      if(dams.has(f.id)||!['dam','hall','grid','pool'].includes(f.hydro.kind))continue
      dams.add(f.id)
      label(f.hydro.anchor,f.tags.name,f.hydro.kind==='pool'?'#b7f4fd':'#ffe5ad',f.hydro.kind==='dam'?1:3)
    }
    const campusLabels=new Set()
    for(const f of sheet.campus){
      const {kind,centre,code}=f.campus
      if(kind==='arcade'||kind==='circuit'){
        c.lineWidth=kind==='arcade'?3:1.35
        c.strokeStyle=kind==='arcade'?'#76e2d1':'#e0be73'
        if(kind==='circuit')c.setLineDash([4,3])
        c.stroke(shape(f.p))
        c.setLineDash([])
      }
      if(campusLabels.has(f.id))continue
      campusLabels.add(f.id)
      if(kind==='campus')label(centre,f.tags.name,'#8de6da',1)
      if(kind==='gate')label(f.p[0],f.tags.name,'#ffe0a5',1)
      if(kind==='building'&&k>.44)label(centre,k>1.14?code+' · '+f.tags.name:code,'#f6f1c3',1)
    }
    const banks={marsh:'#476955',levee:'#718450',barrier:'#b6a575',dune:'#958057'}
    const channels=new Set()
    for(const f of sheet.delta){
      if(f.kind==='area'){
        c.fillStyle=banks[f.delta.kind]
        c.fill(shape(f.p,true))
        label(f.delta.anchor,f.tags.name,'#fff1c4')
      }else if(f.kind==='line'){
        c.strokeStyle='#33758a';c.lineWidth=Math.max(2,width(f.tags)*k)
        c.stroke(shape(f.p))
        const mid=f.p[f.p.length>>1],[x,y]=point(mid)
        if(x>0&&x<w&&y>0&&y<h&&!channels.has(f.id)){
          channels.add(f.id)
          label(mid,f.tags.name+' · '+f.delta.percent+'%','#bdeefc')
        }
      }else label(f.p[0],f.tags.name,'#bdeefc',1)
    }
    for(const f of sheet.formations){
      const part=f.formation.part
      if(f.kind==='point'){
        const [x,y]=point(f.p[0])
        c.fillStyle=part==='portal'?'#8ae8ee':part==='shaft'?'#bef1a9':'#ffdfa1'
        const small=part==='deposit'||part==='clast'
        c.beginPath();c.arc(x,y,small?1.1:4,0,TAU);c.fill()
        if(!small){
          const text=part==='shaft'?'Roof opening':(part==='portal'?'Entrance':part==='spill'?'Lowest sill':f.tags.name)+' · '+f.tags.ele+' m'
          label(f.p[0],text,c.fillStyle,2)
        }
      }else if(part==='shore'){
        const lake=shape(f.p,true)
        for(const hole of f.holes||[])shape(hole,true,lake)
        c.fillStyle='#366675';c.fill(lake,'evenodd')
      }else if(part==='high-water'){
        c.save();c.setLineDash([4,3]);c.lineWidth=1.3;c.strokeStyle='#9acedd'
        c.stroke(shape(f.p));c.restore()
      }else if(part==='runout'||part==='depletion'||part==='accumulation'){
        c.save()
        if(part==='runout')c.setLineDash([4,3])
        c.lineWidth=1.65
        c.strokeStyle=part==='runout'?'#fff5c9':part==='depletion'?'#ff9671':'#90e3c8'
        c.stroke(shape(f.p))
        c.restore()
      }else if(part==='passage'){
        c.save();c.setLineDash([4,3]);c.lineWidth=2.7;c.strokeStyle='#a9eff7'
        c.stroke(shape(f.p));c.restore()
      }else if(part==='fault'||part==='fold-axis'||part==='section'){
        c.save();c.setLineDash(part==='fault'?[9,2]:part==='section'?[2,4]:[11,3,2,3])
        c.strokeStyle=part==='fault'?'#fc8d6d':part==='fold-axis'?'#7adfc7':'#dedeb9'
        c.lineWidth=part==='section'?1.3:2.25;c.stroke(shape(f.p));c.restore()
      }else if(part==='contour'){
        c.strokeStyle='#ffcc8dbe';c.lineWidth=1.1;c.stroke(shape(f.p))
      }
    }
    for(const f of sheet.canyons){
      const {part,kind}=f.canyon
      if(f.kind==='point'){
        const [x,y]=point(f.p[0])
        c.fillStyle='#ffe5af'
        c.beginPath();c.arc(x,y,4,0,TAU);c.fill()
        label(f.p[0],f.tags.name+' · '+Math.round(+f.tags.ele)+' m',c.fillStyle,2)
      }else{
        const path=shape(f.p)
        if(part==='rim'||part==='ledge'){
          c.strokeStyle=part==='rim'?'#100f0e73':'#151d1f66';c.lineWidth=kind==='slot'?5:8;c.stroke(path)
        }
        c.strokeStyle=({rim:'#db9967',ledge:'#ae8261',trail:'#ffdc94',wash:'#84c0cf'})[part]
        c.lineWidth=part==='rim'?2.2:1.55
        if(part==='wash'||part==='trail')c.setLineDash(part==='wash'?[2,6]:[7,4])
        c.stroke(path)
        c.setLineDash([])
      }
    }
    for(const f of sheet.falls){
      if(f.cataract){
        c.strokeStyle='#528fa4';c.lineWidth=Math.max(2,width(f.tags)*k)
        c.stroke(shape(f.p))
        continue
      }
      const {lip,foot,pool,width:span}=f.fall
      c.strokeStyle='#adf3ff';c.lineWidth=Math.max(3,span*k)
      c.stroke(shape([lip,foot,pool]))
      const [x,y]=point(lip)
      c.beginPath();c.arc(x,y,4.5,0,TAU)
      c.fillStyle='#153f58';c.fill();c.lineWidth=2;c.stroke()
      label(lip,f.tags.name+' · '+f.tags.height+' m','#cefbff',2)
    }
    for(const f of sheet.karst){
      if(f.kind==='area'){
        c.fillStyle=f.karst.rise>0?'#847d68':'#414630'
        c.fill(shape(f.p,true))
      }else if(f.kind==='line'){
        c.lineWidth=f.tags.tunnel?2:Math.max(2,width(f.tags)*k)
        c.strokeStyle=f.tags.tunnel?'#a8cee7':'#55a6c5'
        c.setLineDash(f.tags.tunnel?[5,5]:[])
        c.stroke(shape(f.p))
        c.setLineDash([])
      }else{
        const [x,y]=point(f.p[0])
        c.fillStyle=f.karst.stream?'#89dffb':'#ebd299'
        c.beginPath();c.arc(x,y,3.4,0,TAU);c.fill()
        label(f.p[0],f.tags.name||f.karst.rise+' m',c.fillStyle,1)
      }
    }
    mapAirfield(c,sheet.airport,shape,k,label)
    // Keep the scale, heading, position and each visible route leg free of
    // label ink. Check the axes of the box and the normal of the segment.
    const metres=50*k<=w*.45?50:25*k<=w*.6?25:10
    const bar=Math.max(34,metres*k),segments=[]
    const routeLine=(points,color,size)=>{
      const line=shape(points)
      c.strokeStyle='#122d34';c.lineWidth=size+3;c.stroke(line)
      c.strokeStyle=color;c.lineWidth=size;c.stroke(line)
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i]
        if(a[0]<left&&b[0]<left||a[0]>right&&b[0]>right||a[1]<up&&b[1]<up||a[1]>down&&b[1]>down)continue
        const [x,y]=point(a),[u,v]=point(b)
        segments.push({x:(x+u)/2,y:(y+v)/2,dx:(u-x)/2,dy:(v-y)/2})
      }
    }
    const drawLabels=()=>{
      const boxes=[[25,21,20,15],[18+bar/2,h-26,bar/2+7,16],[...point(g.p),15,15],[w/2,h/2,14,14]]
      if(g.marker)boxes.push([...point(g.marker),9,9])
      if(objective.p)boxes.push([...point(objective.p),11,11])
      c.textAlign='center';c.font='600 15px Barlow,sans-serif';c.strokeStyle='#152020';c.lineWidth=3
      for(const {x,y,text,color,priority,listOnly} of labels.sort((a,b)=>b.priority-a.priority)){
        if(listOnly)continue
        const half=c.measureText(text).width*.5+7
        if(2*half>w)continue
        const mid=clamp(x,half,w-half)
        for(const offset of priority?[-11,22,-32,43,-53]:[-9]){
          const top=y+offset,cy=top-5
          if(top<16||top>h-5||boxes.some(q=>Math.abs(mid-q[0])<half+q[2]&&Math.abs(cy-q[1])<10+q[3]))continue
          if(segments.some(s=>Math.abs(mid-s.x)<Math.abs(s.dx)+half&&Math.abs(cy-s.y)<Math.abs(s.dy)+15&&
            Math.abs((mid-s.x)*s.dy-(cy-s.y)*s.dx)<Math.abs(s.dy)*half+Math.abs(s.dx)*15))continue
          boxes.push([mid,cy,half,10]);c.fillStyle=color
          c.strokeText(text,mid,top);c.fillText(text,mid,top);break
        }
      }
    }
    const dot=(p,c1,r=4)=>{
      const [x,y]=point(p)
      const pad=r+2
      if(x< -pad||x>w+pad||y< -pad||y>h+pad)return
      c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=c1;c.fill();c.lineWidth=1.5;c.strokeStyle='#11221d';c.stroke()
    }
    // These civic tenants occupy existing commercial doors. The street
    // map reads the same loaded door records that drive nearby encounters.
    for(const d of g.space.sectors.values())for(const door of d.doors||[]){
      const kind=door.tags?.amenity
      if(kind!=='police'&&kind!=='fire_station')continue
      const color=kind==='police'?'#91caff':'#ff9e84'
      dot(door.p,color,5)
      label(door.p,door.name,color,2)
    }
    for(const d of g.space.sectors.values())for(const court of d.squares||[]){
      const {p,kind,stalls}=court
      if(!stalls&&this.zoom<1.25)continue
      const name=kind==='clock'?'Clock market':stalls?'Street market':kind==='garden'?'Courtyard garden':'Fountain court'
      dot(p,stalls?'#e48145':'#91b491',5)
      label(p,name+(stalls&&this.zoom>1.41?' · '+stalls+' stalls':''),'#ffdd94',true)
    }
    if(this.zoom>1.7)for(const sector of g.space.sectors.values())for(const f of sector.containers){
      if(!f.court)continue
      dot(f.p,'#ffae61',3)
      label(f.p,f.name,'#ffdaac')
    }
    if(sheet.military.size)for(const bay of fieldBays(g)){
      const fuel=remainingFuel(g,bay),dry=fuel<.5,colour=dry?'#b4b0a4':'#ffdc84'
      if(k>1.1)dot(bay.p,colour)
      label(bay.p,bay.name+' · '+(dry?'Pump dry':tankCount(fuel)),colour,1,k<3)
    }
    const stations=new Set()
    for(const f of sheet.fuel)if(!stations.has(f.id)){
      const {p,name}=f.motor
      stations.add(f.id)
      const [x,y]=point(p)
      c.fillStyle='#9d3523';c.strokeStyle='#ffdc84';c.lineWidth=1.5
      const half=f.highwayStop?15:8
      c.fillRect(x-half,y-8,2*half,16);c.strokeRect(x-half,y-8,2*half,16)
      c.save();c.fillStyle='#ffefc6';c.font='bold 13px sans-serif';c.textAlign='center';c.fillText(f.highwayStop?'F+M':'F',x,y+4);c.restore()
      label(p,this.zoom>1.31?siteLabel(g,f.motor):name,'#ffdc84',true)
    }
    for(const f of sheet.stops){
      const t=f.tags,p=f.p[0],ferry=t.amenity==='ferry_terminal'
      const name=ferry?'Ferry':t.station==='monorail'?'Monorail':t.railway==='subway_entrance'||t.station==='subway'?'Metro':'Rail'
      if(t.station==='subway'&&this.zoom>1.6)continue
      dot(p,'#73d5df',5)
      label(p,[t.ref||name,t.name].filter(Boolean).join(' · '),'#a8ebee',true)
    }
    if(this.zoom>1.25)for(const f of sheet.lifts){
      dot(f.p[0],'#d6b0f7',3.8)
      label(f.p[0],'Lift '+f.tags.ref,'#e8ceff',true)
    }
    for(const f of sheet.shops){
      const p=f.p[0],color=['pharmacy','doctors','dentist'].includes(f.tags.amenity)?'#df8776':'#cfbd88'
      dot(p,color,3)
      if(this.zoom>1.31)label(p,f.tags.name,color)
    }
    for(const f of sheet.names)label(f.p,f.name,'#eee5ce')
    for(const report of g.horde.reports()){
      const [x,y]=point(report.p)
      c.beginPath();c.arc(x,y,Math.max(9,Math.sqrt(report.size)*k*1.94),0,TAU)
      c.fillStyle='#a3373363';c.fill();c.strokeStyle='#d58375';c.lineWidth=1;c.stroke()
      label(report.p,report.size+' infected','#ffa18f',true)
    }
    for(const b of g.boats?.values()??[]){
      if(b===g.helm)continue
      dot(b.p,'#87dddf',4)
      label(b.p,b.plan.name+' · '+b.plan.tier,'#aef6f4',3)
    }
    mapAircraft(c,g,point,k,label)
    for(const b of visibleCamp(g)){
      const radius=g.mode==='survival'&&activeRadius(b,g.clock,g.y)
      if(radius&&k*radius>=7){
        const [x,y]=point(b.p)
        drawCoverage(c,x,y,k*radius)
        label(b.p,b.name+' · '+radius+' m','#a2ffda')
      }else dot(b.p,'#bbe1b4')
    }
    if(g.traffic&&k>.56){
      for(const v of g.traffic.cars.values()){
        const [x,y]=point(v.p)
        const w=Math.min(6,2.2*k+1)
        c.save();c.translate(x,y);c.rotate(v.yaw-Math.PI/2)
        c.fillStyle=v.brake?'#f5b358':'#80d0bc'
        c.strokeStyle='#142627';c.lineWidth=1
        c.beginPath();c.moveTo(w,0);c.lineTo(-w,-w*.64);c.lineTo(-w,w*.64);c.closePath()
        c.fill();c.stroke();c.restore()
      }
      if(k>1.32)for(const v of g.traffic.people.values())dot(v.p,'#f8edc6',2)
    }
    // Parked cars stay selectable at walking scale. Zoom in for names.
    const walking=g.marker&&(this.mode==='walk'||this.mode==='wheelchair')&&this.zoom<1.65
    const vehicles=Object.values(g.vehicles)
    const crowded=Math.min(w,h)<365&&k<1.65&&vehicles.filter(({p:[x,y]})=>x>=left&&x<=right&&y>=up&&y<=down).length>12
    const selected=crowded&&(this.preview?.p||this.source?.motor?.p||g.marker)
    for(const b of vehicles){
      if(b.incident){
        dot(b.p,'#fa8651',5)
        label(b.p,carName(b)+' · '+({collision:'Crashed',breakdown:'Broken down',abandoned:'Out of fuel'})[b.incident],'#ffc07d',3)
        continue
      }
      const quiet=crowded&&b.parked&&(!selected||dist(b.p,selected)>.5)
      dot(b.p,walking?'#87a4ad':'#a4c7d5',quiet?2.15:b.parked&&!walking?5:3)
      if(b.parked&&!b.tow)label(b.p,carName(b),'#bde5ff',2,walking||quiet,!b.rolling&&b.id!==g.driving&&!g.driverOf?.(b.id))
    }
    for(const t of Object.values(g.caravans)){
      dot(t.p,'#f1bb6b',4)
      label(t.p,t.puller?'Touring caravan':'Parked caravan','#f8da9e',3,false,!t.puller)
    }
    const objective=g.objective({quests:true})
    if(g.partner&&!g.partner.ride&&(!objective.p||dist(g.partner.p,objective.p)>2)){
      const a=g.partner
      dot(a.p,'#9be2ae',5)
      label(a.p,a.name+(a.health?'':' · Needs help'),'#adf2c6',3)
    }
    const test=this.source?.run?.line
    if(test){
      const path=shape(test),last=test.at(-1)
      c.lineCap='round'
      c.strokeStyle='#4d1d12';c.lineWidth=6;c.stroke(path)
      c.strokeStyle='#ffb348';c.lineWidth=3.4;c.stroke(path)
      dot(last,'#ffb348',5)
      label(last,'Finish','#ffe99c',3)
    }
    for(const note of g.fieldNotes||[]){
      const colour=noteColours[note.kind]
      dot(note.p,colour,5)
      label(note.p,note.text,colour,3)
    }
    const postHint=g.postRun&&chartPosts(g,c,point,k,label)
    const atGoal=g.marker&&objective.p&&dist(g.marker,objective.p)*k<15
    if(objective.p){
      // A diamond still has visible corners beneath a coincident round
      // waypoint. Neither is the white heading arrow at the player.
      const [x,y]=point(objective.p)
      c.beginPath();c.moveTo(x,y-11);c.lineTo(x+11,y);c.lineTo(x,y+11);c.lineTo(x-11,y);c.closePath()
      c.fillStyle='#f29756';c.fill();c.strokeStyle='#11221d';c.lineWidth=1.5;c.stroke()
      label(objective.p,objective.title+(atGoal?' · '+(stairLabel(g,objective.p)||readableDistance(dist(g.p,g.marker))):''),'#ffae72',4)
    }
    if(g.marker){
      const plan=currentJourney(g)
      if(plan){
        for(const leg of plan.legs.slice(plan.cursor)){
          const riding=leg.role==='ride',cycling=leg.role==='park'
          c.setLineDash(riding||cycling?[]:[4,4])
          routeLine(leg.p,riding?'#f3b954':cycling?'#ff97c6':'#b1e1de',riding?3.5:2.5)
          c.setLineDash([])
          if(cycling){
            dot(leg.parking.p,'#ff97c6',5)
            label(leg.parking.p,'Bicycle parking'+(leg.parking.name?' · '+leg.parking.name:''),'#ffbbda',3)
          }
          if(leg.role==='lift'){
            dot(leg.from.p,'#ffd675',5)
            label(leg.from.p,'Lift '+leg.code+(leg.to.level>leg.from.level?' ↑ ':' ↓ ')+leg.to.label,'#ffdf9c',3)
          }
          if(!riding)continue
          for(const stop of [leg.from,leg.to]){
            dot(stop.p,'#f3b954',5)
            label(stop.p,[leg.ref,stop.name,stop.platform&&'Platform '+stop.platform].filter(Boolean).join(' · '),'#ffdf9c',3)
          }
        }
      }else{
        c.setLineDash(g.route?[]:[4,4])
        routeLine(g.route||[g.p,g.marker],'#b1e1de',3)
        c.setLineDash([])
      }
      dot(g.marker,'#d3fffb',6)
      const car=this.source?.ad||this.source?.motor
      if(!atGoal){
        const name=this.source?.airfield?.plane||(test?'Start':car?registration(car):this.pinName)
        label(g.marker,(name?name+' · ':'')+readableDistance(dist(g.p,g.marker)),'#d3fffb',5)
      }
    }
    drawLabels()
    const [x,y]=point(g.p)
    c.save();c.translate(x,y);c.rotate(g.camYaw)
    c.beginPath();c.moveTo(0,-12);c.lineTo(8,9);c.lineTo(0,5);c.lineTo(-8,9);c.closePath()
    c.fillStyle='#f3f1e4';c.strokeStyle='#122824';c.lineWidth=2;c.stroke();c.fill();c.restore()
    c.fillStyle='#0b242be6';c.fillRect(10,10,33,23);c.fillRect(11,h-42,bar+14,32)
    c.fillStyle='#eef0db';c.font='500 12px Mono';c.textAlign='left';c.fillText('N ↑',16,26)
    c.fillRect(18,h-18,metres*k,2);c.fillText(metres+' m',18,h-27)
    c.restore()
    this.stage=stage?stage.name+' '+stage.percent+'% · '+stage.trend:''
    this.controls.refresh(objective,labels)
    if($('mapLegend')){
      const parts=['<span><b aria-hidden="true">▲</b> You</span>']
      if(postHint)parts.push('<span><b class="mapDispatch" aria-hidden="true">◯</b> '+esc(postHint)+'</span>')
      if(objective.p)parts.push('<span><b class="mapGoal" aria-hidden="true">◆</b> Objective · '+
        esc(objective.title)+' · '+esc(stairLabel(g,objective.p)||relativePlace(g.p,objective.p))+'</span>')
      if(g.marker){
        parts.push('<span><b class="mapWaypoint" aria-hidden="true">●</b> Waypoint</span>')
        parts.push(g.route?'<span>Route</span>':'<span>Dashed line · direct bearing</span>')
      }
      if(g.route&&g.navigator?.path===g.route&&g.directions?.text)parts.push('<span>'+esc(g.directions.text)+'</span>')
      update('mapLegend',parts.join(''))
    }
    this.renderStatus()
  }
}
