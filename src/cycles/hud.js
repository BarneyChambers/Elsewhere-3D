import {driveReadout} from '../road-tests.js'
import {withinBootSpeed,withinExitSpeed} from '../chassis.js'
import {coastDisplay} from '../coast-run.js'
import {paceBand} from '../road-pace-panel.js'
import {readableDistance} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {powerBar} from '../motor-dash.js'
import {icon,esc} from '../icons.js'
import {keyText} from '../control-labels.js'
import {fuelPercent} from '../petrol.js'
import {redline} from './transmission.js'
import {luggageName} from './access.js'

export function bikeInstruments(g,v){
  const p=coachPlan(v)
  const gear=p.gears===1?p.fixed?'F':p.electric?'D':p.pedal?'1':'A':(v.manual?'M':'')+(v.gear||1)
  const rpm=Math.round(Math.abs(v.rpm||0)),turns= p.pedal?108:redline(p)
  const state=!v.hp?'Disabled':!p.pedal&&!v.fuel?p.electric?'Flat battery':'Empty tank':v.pushing?'Walking back':
    p.electric&&v.regen>0?'Regen':v.brake?'Braking':p.pedal?v.sprinting?'Sprint':g.exhausted?'Recovering':v.pedalling?'Pedalling':g.speed>.3?'Coasting':'Ready':
      v.roadLabel||v.surface||'Ready'
  const gauge=(id,name,value,text=Math.ceil(value))=>'<span class="gauge '+(value<20?'alert':'')+'" aria-label="'+name+' '+text+'%">'+icon(id,16)+text+'%</span>'
  const level=p.pedal?gauge('bolt','Stamina',g.stamina):
    gauge(p.electric?'bolt':'fuel',p.electric?'Charge':'Fuel',v.fuel,esc(fuelPercent(v)))
  return '<div class="dash riding">'+coastDisplay(g.roadClock)+paceBand(g)+'<strong>'+Math.round(g.speed*3.6)+'</strong><small>km/h</small><b>'+gear+'</b>'+
    '<section><label>'+esc(state)+'</label>'+powerBar(rpm/turns)+'</section>'+
    '<small class="cadence">'+rpm+' rpm<br>'+(p.pedal?(v.watts||0)+' W':p.electric&&v.regen>0?'+'+(v.regen/1000).toFixed(1)+' kW':Math.round(Math.abs(v.bank||0)*180/Math.PI)+'° lean')+
    '</small><div class="dashHealth">'+level+gauge('craft','Condition',v.hp)+'</div></div>'
}
export function rideDisplay(v,clock){
  const p=coachPlan(v),tilt=v.bank||0
  const degrees=Math.round(tilt*180/Math.PI)
  const slope=Math.round(Math.tan(v.pitch||0)*100)
  const wheel=(speed,r)=>Math.round(Math.abs(speed)*30/(Math.PI*r))
  const field=(label,n,unit)=>'<div><small>'+label+'</small><strong>'+n+'</strong> '+unit+'</div>'
  const lean=Math.max(-69,Math.min(degrees,69))
  const caption=p.pedal?'Cycle computer':'Ride computer'
  return '<header>'+caption+'<small>'+keyText('loads')+'</small></header><article class="bikeMeasurements">'+
    field('Gradient',slope>0?'+'+slope:slope,'%')+field('Lean',degrees,'°')+
    field('Wheel',wheel(v.v,p.rr),'rpm')+field('Grip',Math.round((v.grip||0)*100),'%')+
    '<svg viewBox="-42 -42 84 84" width="79" height="79" fill="none" stroke="#d6e1de99">'+
    '<path d="M-36 10a36 36 0 0 1 72 0M0-29v6M-29-11l5 3M29-11l-5 3M-40 23h80"/>'+
    '<g transform="rotate('+lean+' 0 22)"><path d="M0 22V-16 M-11-6H11" stroke="#ffb049" stroke-width="4"/>'+
    '<circle cy="-16" r="5" fill="#ffb049" stroke="none"/></g></svg></article>'+
    '<footer><span>'+esc(v.roadLabel||v.surface||'Road')+'</span><span>'+readableDistance(v.metres||0)+'</span></footer>'+
    (clock?'<div class="roadClock">'+esc(driveReadout(clock))+'</div>':'')
}

export function bikeKeys(g,v){
  const p=coachPlan(v),pad=g.padHints
  const key=(label,k)=>'<div>'+label+' <kbd>'+k+'</kbd></div>'
  const drive=(id,button)=>pad?button:keyText(id)
  const input=key(p.pedal?'Pedal':'Throttle',drive('gas','RT'))+key('Steer',pad?'LS':keyText('steerLeft')+' '+keyText('steerRight'))+
    (p.pedal?key('Sprint',drive('pedal','B')):'')+key('Brake',drive('handbrake','A'))+
    key('Brake / back up',drive('reverse','LT'))
  const gears=p.gears>1?key(v.manual?'Auto':'Manual',drive('gearbox','X'))+
    (v.manual?key('Shift',pad?'LB RB':keyText('downshift')+' '+keyText('upshift')):''):''
  const aux=key(p.pedal?'Bell':'Horn',drive('horn','L3'))+key('Lights',drive('lights','↑'))+
    key(g.cockpit?'Chase view':'Rider view',drive('cockpit','Y'))+key('Look back',drive('rear','R3'))
  const luggage=withinBootSpeed(v)?key(luggageName(p),keyText('boot')):''
  const stop=withinExitSpeed(v)&&!v.airborne?key('Dismount',keyText('exit'))+
    (p.sidecar?'':key('Park upright',keyText('stand'))):''
  const pace=!p.pedal&&v.hp&&v.fuel&&g.speed<.35?key('Road pace',keyText('pace')):''
  return input+gears+aux+pace+luggage+stop
}
