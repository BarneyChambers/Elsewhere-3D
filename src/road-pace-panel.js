import {esc,icon} from './icons.js'
import {keyText} from './control-labels.js'
import {canPace,paceState,paces} from './road-pace.js'
import {samePin} from './pace-arrival.js'

const length=m=>m>=10000?Math.floor(m/1000)+' km':m>=1000?(Math.floor(m/100)/10).toFixed(1)+' km':Math.floor(m)+' m'
const tone=s=>s.override?'':s.cue==='Brake'?' brake':s.cue?' lift':''
const road=s=>s.road.reason+(s.ahead>=4?' in '+Math.round(s.ahead)+' m':'')
const estimate=t=>t.short?(t.routed?'Route':'Pin')+' beyond range':t.charging?'Net charge':t.coasting?'Mostly coasting':
  t.range==null?'Measuring':(t.measured?'Est. ':'Rated ')+length(t.range)
const amount=(n,electric)=>electric?(n<.1?'<0.1':n.toFixed(1))+'%':
  n<1?(n<.001?'<1':Math.floor(n*1000))+' mL':n.toFixed(1)+' L'

export function paceBand(g){
  const s=paceState(g)
  if(!s)return ''
  const hold=(s.toggle?'Tap ':'Hold ')+keyText('gas')+' / RT'
  const cue=s.override||[s.cue,road(s)].filter(Boolean).join(' · ')||
    (g.speed<.3?hold:s.pedal>=.005?'Throttle '+Math.round(s.pedal*100)+'%':'Coasting')
  const pin=samePin(g,s)?icon('pin',15):''
  return '<div class="paceBand'+tone(s)+'"><em>'+s.profile.name+' '+s.road.cap+pin+'</em>'+
    '<span>'+cue+'</span><span class="paceRange'+(s.trip.short?' low':'')+'">'+estimate(s.trip)+'</span></div>'
}
function arrival(g,s){
  if(!s)return ''
  const armed=samePin(g,s)
  const explanation=armed&&s.returnId?'Roadside return · Brake early to leave space between vehicles.':
    armed?'The throttle eases on a direct approach. Brake to stop. Moving the pin cancels this.':
    g.marker?'Ease into a direct approach. You still brake to stop.':'Mark a destination on the map first.'
  return '<div class="paceArrival"><button type="button" data-do="road:pace-pin" aria-pressed="'+armed+'"'+
    (g.marker?'':' disabled')+'>'+icon('pin',15)+' Ease near pin · '+(armed?'On':'Off')+'</button>'+
    '<span>'+explanation+'</span></div>'
}

function report(s){
  const t=s.trip
  const rate=trip=>trip.rate.toFixed(1)+(s.electric?'% / km':' L/100 km')+' over '+length(trip.distance)
  const cost=t.measured?rate(t):t.charging?'Net charge over '+length(t.distance):t.coasting?'Mostly coasting · Range pending':
    t.distance<100?'Measuring the first 100 m':'No net consumption'
  const range=t.measured?' · Est. range '+length(t.range):''
  const goal=t.routed?' · Route '+length(t.pin)+' remaining':' · Pin '+length(t.pin)+' direct'
  const pin=t.reserve==null?(t.routed?goal:''):goal+' · About '+amount(Math.abs(t.reserve),s.electric)+(t.short?' short':' to spare')
  const stop=t.short?(s.electric?' · Pack a spare battery':' · Plan a fuel stop'):''
  const previous=s.previous?'<p>Previous '+s.previous.name+' · '+esc(rate(s.previous.trip))+'</p>':''
  return '<p class="paceTrip'+(t.short?' low':'')+'">'+esc(amount(t.left,s.electric)+' left · '+cost+range+pin+stop)+'</p>'+previous
}
export function pacePanel(g,v,settings){
  if(!canPace(g,v))return ''
  const s=paceState(g)
  const toggle=settings?.toggleForward??s?.toggle
  const choice=(id,label)=>'<button type="button" data-do="road:pace-'+id+'" aria-pressed="'+
    ((s?.profile.id||'off')===id)+'">'+label+'</button>'
  return '<section class="pacePanel" aria-label="Road pace"><header><strong>Road pace</strong>'+
    '<span>km/h · '+keyText('pace')+' on or off</span></header>'+
    '<div role="group" aria-label="Road pace in kilometres per hour">'+choice('off','Off')+
    paces.map(p=>choice(p.id,p.name+' '+p.kph)).join('')+'</div>'+
    '<p>'+(toggle?'Tap ':'Hold ')+keyText('gas')+(toggle?' or hold RT.':' or RT.')+' The limiter eases the throttle for poor grip and hills. '+
    '<b>Lift</b> means '+(toggle?'tap again or release RT':'release the throttle')+'. You steer and <b>brake</b>.</p>'+
    arrival(g,s)+(s?report(s):'')+'</section>'
}
