import {airframes} from './airframes.js'
import {esc} from './icons.js'
import {keyName,cap} from './control-labels.js'
import {powerBar} from './motor-dash.js'

// Draw the stick on every presented frame, even between HUD text updates.
export function drawFlightStick(el,v,i,settings){
  const yoke=i.yoke
  const hide=!v||!settings.flightMouse||i.looking||!yoke.active(v,i.w)
  if(el.hidden!==hide)el.hidden=hide
  if(hide)return
  const x=Math.round(yoke.x*50),y=-Math.round(yoke.y*50)
  if(el.lastX===x&&el.lastY===y&&el.nose===v.nose)return
  el.lastX=x;el.lastY=y;el.nose=v.nose
  el.className=v.nose?'nose':''
  el.firstElementChild.lastElementChild.setAttribute('transform','translate('+x+' '+y+')')
}

export function aircraftHud(v,mouse=1,motion=true){
  const d=airframes[v.type],rotation=Math.round(d.rotate*3.6)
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
  const gauge='<div class="dash aircraftDash"><strong>'+speed+'</strong><small>km/h</small>'+
    '<section><label class="'+(warning?'alert':'')+'">'+state+'</label>'+
    powerBar(v.throttle)+'</section>'+
    '<div class="dashHealth"><span class="gauge">'+height+' m AGL</span>'+
    '<span class="gauge">'+(climb>0?'+':'')+climb+' m/s</span></div></div>'
  const pair=(a,b)=>keyName(a)+' / '+keyName(b)
  const keys=[['Throttle',keyName('thrust')],['Brake',keyName('brake')],[v.airborne?'Bank':'Steer',pair('bankLeft','bankRight')],
    ['Climb / descend',pair('climb','descend')],v.airborne?['Cruise power',pair('powerUp','powerDown')+' or scroll']:null,
    mouse?['Look around','Hold RMB']:null,v.airborne?null:['Reverse',keyName('taxiReverse')],
    [mouse?'Centre controls':'Centre view',keyName('centre')],[v.nose?'Chase view':'Nose view',keyName('nose')],
    ['Map',keyName('map')],v.airborne?null:['Get out',keyName('disembark')]]
  const angle=Math.round((v.bank||0)*180/Math.PI)
  const bank=motion||!v.airborne?'':angle?' · Bank '+Math.abs(angle)+'° '+(angle<0?'left':'right'):' · Wings level'
  return {title:d.name,hint:hint+bank,gauge,hints:keys.filter(Boolean).map(([name,key])=>'<div>'+name+' <kbd>'+esc(key)+'</kbd></div>').join(''),
    guide:v.route&&!v.taxi?'<div class="action">'+cap('taxi')+' '+(v.route.pushback?'Push back and taxi':'Taxi')+' to '+esc(v.route.ref)+'</div>':''}
}
