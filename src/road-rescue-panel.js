import {button,esc} from './icons.js'
import {heading,sub} from './geo.js'
import {facingText} from './map-bearing.js'
import {keyName} from './key-bindings.js'
import {roadSketch} from './road-sketch.js'
import {registration} from './motor-record.js'
import {markRoadCar} from './road-recovery.js'
import {roadTitle} from './road-trail.js'
import {rescueCar,recoveryNeeds,recoveryPrice,recoveryWalk,startRecovery} from './road-rescue.js'

const previews=new WeakMap()
let serial=0
const metres=m=>m<.5?'Here':Math.round(m)+' m'
const when=(app,f)=>!app.game||app.online&&!app.online.dedicated?null:rescueCar(app.game,f)
function view(app,f,car){
  const v=previews.get(app)
  return v?.game===app.game&&v.car===car&&v.f===f&&v.data===app.data&&v.panel===app.panelId?v:null
}

function instruction(leg,needs){
  const {job}=leg.road
  if(job==='wreck')return 'Strip for 3 scrap + 1 wire. Uses the spare.'
  if(job==='counter')return leg.order.labels.join(' · ')+(leg.order.repairs?' · Uses '+leg.order.repairs+' bay repair'+(leg.order.repairs===1?'':'s'):'')
  if(job==='donor')return 'Fill 1 L tin with 1 scrap.'
  return (needs.take?'Take 1 scrap from storage and plan again.':needs.use.join(' · ')||'Collect vehicle')
}
function stopRow(leg,needs,i){
  const {job}=leg.road,spec=recoveryPrice(job,needs)
  const end=leg.p.at(-1)
  const turn=facingText(heading(sub(leg.aim,end))).replace(/^Facing /,'Face ')
  const lab=[turn,spec&&spec.seconds.toFixed(1)+' s · '+spec.noise+' m noise',
    leg.load!=null&&leg.load.toFixed(1)+' / '+leg.capacity.toFixed(1)+' kg'].filter(Boolean)
  return '<li><b>'+(i+1)+'</b><div><strong>'+esc((leg.name||roadTitle(job))+' · '+metres(leg.metres))+'</strong> <kbd>'+esc(keyName(job==='wreck'||job==='counter'?'use':'boot'))+'</kbd> '+
    esc(instruction(leg,needs))+'<small>'+esc(lab.join(' · '))+'</small></div></li>'
}
function planSheet(g,v){
  const {trip,car,token}=v,{legs,needs,blocked,pack,missing,metres:m,seconds}=trip
  const first=legs[0]
  const distance=m?(blocked?'Partial walk':'Recovery walk')+' · '+metres(m)+' · ~'+Math.ceil(seconds)+' s':'Recovery walk'
  const notice=[v.warning,pack,missing,blocked&&!pack&&'No local path to '+roadTitle(blocked).toLowerCase()+'.',
    first&&!first.metres&&'At the first stop. Complete the job before setting out.'].filter(Boolean)
  const rows=legs.map((l,i)=>stopRow(l,needs,i)).join('')
  const follow=first?.metres&&!blocked&&!missing&&!trip.counter&&legs.length>1&&!g.serverReplica&&!g.roadSeat
  const link=follow?button('road:follow-'+token,(g.roadReturn?'Guide':'Save return & guide')+' all '+legs.length+' stops','pin','primary'):''
  const lead=first?.metres?button('road:walk-'+token,(g.roadReturn?'Walk to ':'Save return & walk to ')+roadTitle(first.road.job).toLowerCase()+(follow?' only':''),'pin',follow?'':'primary'):''
  const alt=!trip.counter&&first&&first.road.job!=='back'?button('road:other-'+token,trip.avoid?'Nearest stop':'Try another '+(first.road.job==='donor'?'donor':'wreck'),'map'):''
  const shops=trip.counter||needs.draw||needs.strip||needs.charge?button('road:shop-'+token,trip.counter?'Check salvage route':'Check nearby counters','craft'):''
  const find=g.roadReturn?'Find ':'Save return & find '
  const options=shops+(blocked||pack||needs.charge?button('road:repairs',find+'repairs','map'):'')+
    (blocked&&needs.petrol?button('road:stock',find+'fuel','fuel'):'')
  return '<section class="rescueTrip" aria-label="Recovery walk" tabindex="-1"><header><strong>'+esc(distance)+'</strong><span>'+esc(registration(car))+'</span></header>'+
    (notice.length?'<p role="status">'+esc(notice.join(' · '))+'</p>':'')+
    (rows?'<div class="rescueTrace">'+(v.chart??=roadSketch(g,trip))+'<ol>'+rows+'</ol></div>':'')+
    '<div class="roadLinks">'+link+lead+alt+options+button('road:fold','Close plan','back')+'</div>'+
    '<p>'+esc((trip.counter?'Check stock on arrival. Choose each order at the pump. ':follow?'Guidance moves on when you finish each job. ':first?.metres?'Pin first stop only. ':'')+
      keyName('journal')+' → Cars to recheck. Standard times. Traffic and infected may change.')+'</p></section>'
}

export function rescueTools(app,f){
  const g=app.game
  if(!g?.roadReturn&&!f?.vehicle)return ''
  const car=when(app,f)
  if(!car)return ''
  const v=view(app,f,car),needs=recoveryNeeds(g,car)
  if(!v&&(app.panelId==='garage'||!g.roadReturn&&!needs.use.length))return ''
  const html=v?planSheet(g,v):button('road:plan','Plan recovery walk · '+registration(car),'map','roadBack')
  return f?html:'<div class="roadPanel rescueBook">'+html+'</div>'
}

export function rescueAction(app,key,render){
  const g=app.game
  if(app.panelId!=='loot'&&app.panelId!=='garage'&&(app.panelId!=='journal'||app.group!=='Cars'))return
  const f=app.panelId==='loot'?app.data:undefined
  if(f&&!f.vehicle&&f.kind!=='car')return
  const car=when(app,f)
  if(!car)return
  const v=view(app,f,car)
  const show=(trip,warning)=>{
    if(trip)previews.set(app,{game:g,trip,car,f,data:app.data,panel:app.panelId,token:++serial,warning})
    else previews.delete(app)
    render(app)
    globalThis.document?.querySelector(trip?'.rescueTrip':'[data-do="road:plan"]')?.focus()
  }
  if(key==='plan'){
    const salvage=recoveryWalk(g,f)
    if(salvage?.blocked||salvage?.missing){
      const station=recoveryWalk(g,f,{job:'counter'})
      if(station?.legs.length===2)return show(station)
    }
    return show(salvage)
  }
  if(!v)return
  if(key==='fold')return show()
  if(key==='repairs'||key==='stock'){
    if(!g.roadReturn){
      if(!markRoadCar(g,f))return
      app.save()
    }
    app.show('map')
    return key==='repairs'?app.map.findRepairs():app.map.findFuel(true)
  }
  if(key==='shop-'+v.token){
    const next=recoveryWalk(g,f,v.trip.counter?undefined:{job:'counter'})
    if(next?.counter&&!next.legs.length)return show(recoveryWalk(g,f),'No reachable counter covers the trip with your supplies and pack space.')
    return show(next)
  }
  const first=v.trip.legs[0]
  if(!first)return
  if(key==='other-'+v.token){
    const avoid=v.trip.avoid?undefined:{job:first.road.job,p:first.aim}
    const next=recoveryWalk(g,f,avoid)
    if(next?.legs.length)return show(next)
    return show(recoveryWalk(g,f),'No other nearby stop on a clear path.')
  }
  const linked=key==='follow-'+v.token
  if(!linked&&key!=='walk-'+v.token)return
  const leg=startRecovery(g,f,v.trip,linked)
  if(!leg)return show(recoveryWalk(g,f),'The route changed. Check the next stop.')
  previews.delete(app)
  g.message(roadTitle(leg.road.job)+' · '+metres(leg.metres)+' · Follow the walking line',4,'road')
  if(!app.online)app.save()
  app.resume()
}
