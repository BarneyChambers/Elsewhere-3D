import {airframes} from './airframes.js'
import {esc} from './icons.js'
import {clamp} from './geo.js'

export function aircraftHud(v){
  const d=airframes[v.type],rotation=Math.round(d.rotate*3.6)
  const stall=v.airborne&&v.v<d.rotate*.89
  const speed=Math.round(v.v*3.6),height=Math.round(v.agl||0),climb=Math.round(v.climb)
  const warning=v.waiting?'Loading terrain':stall?'Stall':v.airborne&&v.climb<-4&&height<30?'Flare':null
  const state=warning||(v.taxi?v.taxiPaused?'Taxi paused':v.reverseSteps?'Pushback':'Taxi assist':v.airborne?climb>1?'Climb':climb<-1?'Descent':'Cruise':
    v.v>=d.rotate?'Lift off':speed<0?'Reverse':speed===0?'Parked':v.v<8?'Taxi':'Takeoff')
  const hint=v.waiting?'Holding position':stall?'Hold W · Release Space to regain speed':warning?'Release C · Tap Space to soften touchdown':
    v.airborne?'Space to climb · C to descend':v.taxi?'Runway '+v.route.ref+(v.taxiPaused?'  ·  T to resume':'  ·  T to pause'):
    (v.route?'Runway '+v.route.ref:'Hold W + Space')+' · Lift at '+rotation+' km/h'
  const gauge='<div class="dash aircraftDash"><strong>'+speed+'</strong><small>km/h</small>'+
    '<section><label class="'+(warning?'alert':'')+'">'+state+'</label>'+
    '<div class="tach"><i style="width:'+Math.round(clamp(v.throttle)*100)+'%"></i></div></section>'+
    '<div class="dashHealth"><span class="gauge">'+height+' m AGL</span>'+
    '<span class="gauge">'+(climb>0?'+':'')+climb+' m/s</span></div></div>'
  const keys=[['Throttle','W'],['Brake','S'],['Steer','A / D'],['Climb','Space'],['Descend','C'],
    v.airborne?null:['Reverse','Z'],['Centre view','R'],[v.nose?'Chase view':'Nose view','V'],['Map','M'],v.airborne?null:['Get out','E']]
  return {title:d.name,hint,gauge,hints:keys.filter(Boolean).map(([name,key])=>'<div>'+name+' <kbd>'+key+'</kbd></div>').join(''),
    guide:v.route&&!v.taxi?'<div class="action"><kbd>T</kbd> '+(v.route.pushback?'Push back and taxi':'Taxi')+' to '+esc(v.route.ref)+'</div>':''}
}
