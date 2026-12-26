import {dist,readableDistance} from '../geo.js'
import {button,esc,identifier} from '../icons.js'
import {stamp} from '../inventory-art.js'
import {skills} from '../items.js'
import {keyName} from '../key-bindings.js'
import {formatMessage,phrase} from '../message-format.js'
import {carts,firstLightEnding} from '../first-light-story.js'
import {requests,ticketEndings,ticketRules} from './ticket-story.js'
import {canSign,handoverText,order} from './ticket.js'
import {deliveryName} from './reactions.js'

const {radius,seconds,noise}=ticketRules
const day=value=>phrase('crew.ticket.day','Day {value}',{value})
const title=()=>phrase('crew.ticket.title','The return ticket')
const stampIds=['milkPitcher','silverThimble','porridge']
const driver=t=>carts[t.cart].name
const name=t=>requests[t.cart].title
const lead=t=>driver(t)+' · '+name(t)
const invitation=a=>phrase('crew.ticket.invite','{name} has three messages from breakfast. Choose one together. You can travel by public transport or finish on foot.',
  {name:a.name})
const local=g=>g.mode==='survival'?
  phrase('crew.ticket.localRisk','A local call lasts {time} s. The first signal can draw infected up to {distance} m away.',{time:seconds,distance:noise}):
  phrase('crew.ticket.localTime','A local call lasts {time} s.',{time:seconds})
const details=s=>phrase('crew.ticket.leg','{kind} · {service} · {minutes} min · {distance}',{
  kind:s.kind,service:s.service,minutes:Math.round(s.minutes*100)/100,distance:readableDistance(s.metres)})
const station=s=>phrase('crew.ticket.stamp','Stamped at {place} · {when}',{place:s.to,when:day(s.day)})
const reward=t=>phrase('crew.ticket.reward','{skill} practice earned · {when}',{
  skill:skills[ticketEndings[t.route].skill],when:day(t.signed)})
function advice(g,t){
  const a=g.partner
  if(t.signed)return ticketEndings[t.route].title+' · '+reward(t)
  if(!a.follow)return phrase('crew.ticket.follow','Ask {name} to follow',{name:a.name})
  if(!t.stop){
    if(t.ride)return station(t.ride)+'. '+phrase('crew.ticket.desk','Talk to {name} on open ground for a short walk to a handover. You can change services first.',{name:a.name})
    return phrase('crew.ticket.pick','Take a scheduled service together, then talk to {name} for a quiet handover. Or ask now for a local crossing.',{name:a.name})+' '+local(g)
  }
  if(canSign(g,t))return phrase('crew.ticket.sign','Talk to {name} here to sign the ticket',{name:a.name})
  const approach=phrase('crew.ticket.walk','Walk together to {place}. Stay within {distance} m on the same side.',{place:t.stop.name,distance:radius})
  const end=phrase('crew.ticket.finish','Talk to {name} there to sign.',{name:a.name})
  if(t.route==='ride'||t.elapsed===seconds)return approach+' '+end
  const wait=phrase('crew.ticket.still','Stand still for {time} s more. Walking pauses the call.',{time:Math.ceil(seconds-t.elapsed)})
  return approach+' '+wait+' '+(t.elapsed===0?local(g)+' ':'')+end
}

export function ticketOptions(g,reply,duty){
  const a=g.partner,t=a.passbook?.ticket
  if(!t){
    if(!a.follow)return phrase('crew.ticket.together','Ask {name} to follow to read three messages from breakfast.',{name:a.name})
    for(const [i,r] of requests.entries()){
      const label=phrase('crew.ticket.accept','Take {driver}’s message · {subject}',{driver:carts[i].name,subject:r.title})
      reply.push(duty('returnOpen'+i,label,['drop','book','food'][i]))
    }
    return title()+' · '+invitation(a)+' '+phrase('crew.ticket.read','Read the messages in {key} Crew.',{key:keyName('journal')})
  }
  if(!t.signed&&a.follow){
    if(t.stop){
      if(canSign(g,t))reply.push(duty(order(t,'Sign'),phrase('crew.ticket.signHere','Sign for {driver}',{driver:driver(t)}),'check',true))
      reply.push(button('crewMap:ticket',phrase('crew.ticket.pin','Find {place}',{place:t.stop.name}),'pin'))
      reply.push(duty(order(t,'Move'),phrase('crew.ticket.replace','Find another crossing nearby'),'map'))
      if(t.elapsed===0)reply.push(duty(order(t,'Board'),phrase('crew.ticket.switch','Switch to public transport'),'compass'))
    }else if(t.ride){
      reply.push(duty(order(t,'Desk'),phrase('crew.ticket.findDesk','Find a handover nearby'),'compass',true))
    }else reply.push(duty(order(t,'Walk'),phrase('crew.ticket.findWalk','Find a local crossing · {time} s call',{time:seconds}),'radio'))
  }
  const intro=!t.signed&&!t.stop&&!t.ride?requests[t.cart].request+' ':''
  return lead(t)+' · '+intro+advice(g,t)
}

function paper(a,i,t){
  const r=requests[i],s=a.firstLight.stops[i]
  const crossing=formatMessage(r[s.route],{place:s.name})
  const date=t?day(t.day)+' · '+t.name:carts[i].load
  const result=t?.signed?'<p class="receiptReply">'+esc(handoverText(t))+'</p><p>'+esc(r.reply)+'</p>':''
  return '<article class="returnSlip" data-cart="'+i+'"><div><span aria-hidden="true">'+stamp(stampIds[i])+'</span>'+
    '<div><small>'+esc(carts[i].name+' · '+date)+'</small><h4>'+esc(r.title)+'</h4></div></div>'+
    '<p>'+esc(r.request)+'</p><p class="receiptSource">'+esc(crossing+(s.late?' '+r.late:''))+'</p>'+result+'</article>'
}

// Keep the first stamped service on the signed slip, even after its entry
// has fallen off the last two rows of the companion's everyday ledger.
function proof(t){
  const leg=t.ride
  if(leg){
    const seats=phrase('crew.ticket.seats','Two passengers · {kind}',{kind:leg.kind})
    const journey=phrase('crew.ticket.time','{minutes} min · {distance}',{
      minutes:Math.round(leg.minutes*100)/100,distance:readableDistance(leg.metres)})
    return '<div class="crewStub"><div><b>'+identifier(leg.service)+'</b><small>'+esc(day(leg.day))+'</small></div>'+
      '<div><small>'+esc(seats)+'</small><span>'+identifier(leg.from)+' → '+identifier(leg.to)+'</span>'+
      '<small>'+esc(journey)+'</small></div></div>'
  }
  if(t.route!=='local')return ''
  const heard=t.elapsed===seconds
  const label=heard?phrase('crew.ticket.answered','Answer received'):phrase('crew.ticket.listening','Local call')
  const amount=phrase('crew.ticket.seconds','{elapsed} / {total} s',{elapsed:Math.floor(t.elapsed),total:seconds})
  return '<div class="crewStub crewLocal"><div>'+stamp('radio')+'</div><div><b>'+esc(label)+'</b>'+
    '<progress aria-label="'+esc(label)+'" value="'+t.elapsed+'" max="'+seconds+'"></progress><small>'+esc(amount)+'</small></div></div>'
}

export function ticketJournal(g){
  const a=g.partner
  if(!firstLightEnding(a))return ''
  const t=a.passbook?.ticket
  const heading='<section class="lastRound crewTickets"><h3>'+esc(title())+'</h3>'
  if(!t)return heading+'<p>'+esc(invitation(a))+'</p><div class="returnChoices">'+
    requests.map((_,i)=>paper(a,i)).join('')+'</div></section>'
  const status=t.signed?ticketEndings[t.route].title:lead(t)
  const pin=t.stop?button('crewMap:ticket',t.stop.name+' · '+readableDistance(dist(g.p,t.stop.p)),'pin'):''
  const move=t.stop&&!t.signed?'<p class="note">'+esc(phrase('crew.ticket.reroute','Talk to {name} to move a blocked crossing. You keep any progress.',{name:a.name}))+'</p>':''
  return heading+'<div class="returnSpread">'+paper(a,t.cart,t)+'<div><strong>'+esc(status)+'</strong>'+proof(t)+
    '<p>'+esc(t.signed?reward(t):advice(g,t))+'</p>'+pin+move+'</div></div></section>'
}

function bookName(a){
  if(a.outfit==='hiker')return phrase('crew.book.guide','Walk book')
  if(a.outfit==='fisherman')return phrase('crew.book.tally','Harbour tally')
  return phrase('crew.book.pass','Depot pass')
}
export function rideJournal(g,trade){
  const a=g.partner,b=a.passbook
  if(!b?.watch&&!b?.gift&&!b?.rides)return ''
  const rows=(b.rides||[]).map(leg=>'<li><b>'+identifier(leg.from)+' → '+identifier(leg.to)+'</b><small>'+
    esc(day(leg.day)+' · '+details(leg))+'</small></li>').join('')
  const again=b.watch?.returned?phrase('crew.book.returned','Met again on day {day}.',{day:b.watch.returned}):''
  const watch=b.watch?'<p>'+esc(phrase('crew.book.watch','{when} · Stood watch at {place}',{when:day(b.watch.day),place:b.watch.name})+' '+again)+'</p>'+
    button('crewMap:watch',phrase('crew.book.visit','Find the watch post · {distance}',{distance:readableDistance(dist(g.p,b.watch.p))}),'pin'):''
  const gift=b.gift?'<p>'+esc(phrase('crew.book.gift','{when} · Packed a delivery of {item}',{when:day(b.gift.day),item:deliveryName(a,trade)}))+'</p>':''
  return '<section class="lastRound crewLedger"><h3>'+esc(a.name+' · '+bookName(a))+'</h3>'+
    (rows?'<ol>'+rows+'</ol>':'')+watch+gift+'</section>'
}

export function ticketPreview(g,to){
  const a=g.partner,t=a?.passbook?.ticket
  if(!t||t.route!=='ride'||t.ride)return ''
  const copy=a.follow&&a.health>0?phrase('crew.preview.stamp','Arrive together at {place} to stamp {driver}’s ticket. Talk to {name} after your last change.',
    {place:to.name,driver:driver(t),name:a.name}):phrase('crew.preview.solo','Your companion is staying here. Travelling alone leaves {driver}’s ticket unstamped.',{driver:driver(t)})
  return '<p class="crewJourney">'+esc(copy)+'</p>'
}
