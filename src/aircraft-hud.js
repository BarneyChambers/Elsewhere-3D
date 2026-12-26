import {airframes} from './airframes.js'
import {landingSurvey} from './rotorcraft.js'
import {dist,heading,readableDistance,sub} from './geo.js'
import {esc} from './icons.js'
import {keyName,cap} from './control-labels.js'
import {powerBar} from './motor-dash.js'

// Draw the stick on every presented frame, even between HUD text updates.
export function drawFlightStick(el,v,i,settings){
  const yoke=i.yoke
  const hide=!v||!settings.flightMouse||i.looking||!yoke.active(v,i.w)||
    !!v.mount&&!yoke.x&&!yoke.y
  if(el.hidden!==hide)el.hidden=hide
  if(hide)return
  const x=Math.round(yoke.x*50),y=-Math.round(yoke.y*50)
  if(el.lastX===x&&el.lastY===y&&el.nose===v.nose)return
  el.lastX=x;el.lastY=y;el.nose=v.nose
  el.className=v.nose?'nose':''
  el.firstElementChild.lastElementChild.setAttribute('transform','translate('+x+' '+y+')')
}

const pair=(a,b)=>keyName(a)+' / '+keyName(b)
const keyGrid=keys=>keys.filter(Boolean).map(([name,key])=>'<div>'+name+' <kbd>'+esc(key)+'</kbd></div>').join('')

function panel(v,speed,state,warning,height,climb,approach=''){
  return '<div class="dash aircraftDash">'+approach+'<strong>'+speed+'</strong><small>km/h</small>'+
    '<section><label class="'+(warning?'alert':'')+'">'+esc(state)+'</label>'+
    powerBar(v.throttle)+'</section>'+
    '<div class="dashHealth"><span class="gauge">'+height+' m AGL</span>'+
    '<span class="gauge">'+(climb>0?'+':'')+climb+' m/s</span></div></div>'
}

// Show a bearing back to the departure pad even when the mast has
// streamed out. A new takeoff fixes a new point of return.
function homeBearing(v){
  const p=v.takeoff?.p||v.standPos
  if(!p||!v.p)return ''
  const metres=dist(p,v.p)
  if(metres<4)return 'Over departure point'
  const degrees=Math.round(heading(sub(p,v.p))*180/Math.PI+360)%360
  return 'Return '+String(degrees).padStart(3,'0')+'°  ·  '+readableDistance(metres)
}

function approachGauge(g,v,d){
  const surface=landingSurvey(g,v,d)
  if(!surface)return ''
  const speed=Math.hypot(v.v,v.slip||0)
  const brake=speed>2.3?'Brake ≈ '+Math.ceil(speed*speed/(2*d.brake))+' m':'Hover speed'
  return '<div class="skidCheck'+(surface==='Clear'?'':' alert')+'"><i></i>Below · '+surface+
    '<span>'+brake+'</span></div>'
}

function rotorHud(v,d,mouse,motion,g){
  const speed=Math.hypot(v.v,v.slip||0)*3.6,warning=v.waiting?'Loading':v.caution
  const state=warning||(!v.airborne?v.throttle<.6?'Starting':'Ready':v.hover?speed>2?'Braking':'Landing':
    v.climb>1?'Climb':v.climb<-.6?'Descent':speed<1?'Hover':v.v<0?'Reverse':'Cruise')
  const gauge=panel(v,Math.round(speed),state,warning,Math.round(v.agl||0),Math.round(v.climb),approachGauge(g,v,d))
  const keys=[['Lift / descend',pair('climb','descend')],['Forward / back',pair('thrust','brake')],
    ['Turn',pair('bankLeft','bankRight')],['Brake to hover',keyName('taxiReverse')],
    v.airborne?[v.hover?'Cancel landing':'Land here',keyName('taxi')]:null,
    v.airborne?['Cruise power',pair('powerUp','powerDown')]:null,mouse?['Look around','Hold RMB']:null,
    [mouse?'Centre controls':'Centre view',keyName('centre')],[v.nose?'Chase view':'Nose view',keyName('nose')],
    ['Map',keyName('map')],v.airborne?null:['Get out',keyName('disembark')]]
  let hint
  if(v.waiting)hint='Holding position  ·  Loading terrain'
  else if(v.caution==='Too fast')hint='Hold '+keyName('taxiReverse')+' to brake before landing'
  else if(v.caution)hint=v.caution+'  ·  Climb and find level, dry ground'
  else if(!v.airborne)hint='Hold '+keyName('climb')+' to lift off  ·  Release to hover'
  else if(v.hover)hint='Landing assist  ·  '+keyName('taxi')+' to cancel'
  else{
    const course=Math.round(v.yaw*180/Math.PI)
    hint='HDG '+String((course%360+360)%360).padStart(3,'0')+'°'
    const home=homeBearing(v)
    if(home)hint+='  ·  '+home
    if(!motion&&Math.abs(v.bank)>.07)hint+='  ·  Bank '+Math.round(Math.abs(v.bank)*180/Math.PI)+'° '+(v.bank<0?'left':'right')
  }
  const guide=!v.airborne&&!v.waiting&&!v.caution?'<div class="action">'+cap('climb')+' Lift off</div>':''
  return {title:d.name+'  ·  Helicopter',hint,gauge,hints:keyGrid(keys),guide}
}

export function aircraftHud(v,mouse=1,motion=true,g){
  const d=airframes[v.type]
  if(d.rotor)return rotorHud(v,d,mouse,motion,g)
  const rotation=Math.round(d.rotate*3.6)
  const stall=v.airborne&&v.v<d.rotate*.89
  const speed=Math.round(v.v*3.6),height=Math.round(v.agl||0),climb=Math.round(v.climb)
  const warning=v.waiting?'Loading terrain':stall?'Stall':v.airborne&&v.climb<-4&&height<30?'Flare':null
  const state=warning||(v.taxi?v.taxiPaused?'Taxi paused':v.reverseSteps?'Pushback':'Taxi assist':v.airborne?climb>1?'Climb':climb<-1?'Descent':'Cruise':
    v.v>=d.rotate?'Lift off':speed<0?'Reverse':speed===0?'Parked':v.v<8?'Taxi':'Takeoff')
  const lift=mouse===-1?'pull back':'mouse up'
  const hint=v.waiting?'Holding position':stall?keyName('centre')+' to centre · Hold '+keyName('thrust')+' to regain speed':
    warning?keyName('centre')+' to centre · Tap '+keyName('climb')+' to soften touchdown':
    v.airborne?(mouse?'Mouse to bank · '+lift+' to climb':keyName('climb')+' to climb · '+keyName('descend')+' to descend'):
    v.taxi?'Runway '+v.route.ref+'  ·  '+keyName('taxi')+(v.taxiPaused?' to resume':' to pause'):
    (v.route?'Runway '+v.route.ref:keyName('thrust')+' + '+(mouse?lift:keyName('climb')))+' · Lift at '+rotation+' km/h'
  const gauge=panel(v,speed,state,warning,height,climb)
  const keys=[['Throttle',keyName('thrust')],['Brake',keyName('brake')],[v.airborne?'Bank':'Steer',pair('bankLeft','bankRight')],
    ['Climb / descend',pair('climb','descend')],v.airborne?['Cruise power',pair('powerUp','powerDown')+' or scroll']:null,
    mouse?['Look around','Hold RMB']:null,v.airborne?null:['Reverse',keyName('taxiReverse')],
    [mouse?'Centre controls':'Centre view',keyName('centre')],[v.nose?'Chase view':'Nose view',keyName('nose')],
    ['Map',keyName('map')],v.airborne?null:['Get out',keyName('disembark')]]
  const angle=Math.round((v.bank||0)*180/Math.PI)
  const bank=motion||!v.airborne?'':angle?' · Bank '+Math.abs(angle)+'° '+(angle<0?'left':'right'):' · Wings level'
  return {title:d.name,hint:hint+bank,gauge,hints:keyGrid(keys),
    guide:v.route&&!v.taxi?'<div class="action">'+cap('taxi')+' '+(v.route.pushback?'Push back and taxi':'Taxi')+' to '+esc(v.route.ref)+'</div>':''}
}
