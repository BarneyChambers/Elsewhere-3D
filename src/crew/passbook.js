import {dist2} from '../geo.js'
import {ticketRules,ticketVoices} from './ticket-story.js'
import {callIndex,meeting,validMeetings} from './meet-record.js'

const services=['Rail','Metro','Ferry','Waterbus','Monorail','Cable car','Funicular','Tram','People mover']
const transient=new WeakMap()
export const bookOf=a=>a.passbook??={}
export const localName=(g,name)=>short(name)||short(g.room?.name)||short(g.street)||short(g.town)||'Open ground'
const short=value=>typeof value==='string'?Array.from(value.replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu,' ').trim()).slice(0,96).join('').trimEnd():''
const key=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const day=n=>key(n)&&n>0
const title=s=>typeof s==='string'&&s.length>0&&s.length<=192&&s===short(s)
const row=(v,keys)=>v&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))&&
  Object.keys(v).every(k=>keys.includes(k))
const stop=(s,point)=>row(s,['p','y','name'])&&point(s.p)&&Number.isFinite(s.y)&&title(s.name)
const ride=s=>row(s,['from','to','kind','service','minutes','metres','day'])&&title(s.from)&&
  title(s.to)&&title(s.service)&&services.includes(s.kind)&&day(s.day)&&
  Number.isFinite(s.minutes)&&s.minutes>0&&Number.isFinite(s.metres)&&s.metres>0

// The optional book is private to the survivor, never part of shared stock.
// Both wire frames and native saves check the join to the preceding chapter.
export function validPassbook(a,point){
  const b=a.passbook
  if(b===undefined)return true
  if(a.joined!==true||typeof a.follow!=='boolean'||!Object.hasOwn(ticketVoices,a.outfit)||
    !row(b,['rides','watch','gift','event','favour','scout','ticket','meetings']))return false
  const {rides,watch,gift,event,favour,scout,ticket:t}=b
  const f=a.firstLight,complete=f?.stops?.length===3
  if(f&&(a.settled!==true||!['radio','relief'].includes(a.round?.ending)))return false
  if(rides!==undefined&&(!Array.isArray(rides)||!rides.length||rides.length>2||![...rides].every(ride)))return false
  if(watch!==undefined&&(!row(watch,['day','name','p','y','open','returned','station'])||!day(watch.day)||!title(watch.name)||
    watch.station!==undefined&&watch.station!==true||
    !point(watch.p)||!Number.isFinite(watch.y)||typeof watch.open!=='boolean'||
    watch.open&&a.follow||watch.returned!==undefined&&(watch.open||!day(watch.returned))))return false
  if(gift!==undefined&&(!a.settled||!row(gift,['day','key'])||!day(gift.day)||
    !['share','reserve','lightShare'].includes(gift.key)||gift.key==='lightShare'&&!complete||
    gift.key==='reserve'&&!['radio','relief'].includes(a.round?.ending)))return false
  if(!validMeetings(a,{row,day,title,stop,point}))return false
  if(event!==undefined&&!(event==='ride'&&rides||event==='back'&&watch?.returned||event==='gift'&&gift||
    event==='meeting'&&b.meetings?.history.length&&!meeting(a)))return false
  if(favour!==undefined&&(!key(favour,2)||!f?.stops?.[favour]&&f?.job?.cart!==favour))return false
  if(scout!==undefined&&(!stop(scout,point)||a.outfit!=='hiker'||favour!==undefined||f?.job?.route!=='lamp'))return false
  if(t===undefined)return true
  if(!complete||!row(t,['cart','day','name','route','ride','stop','elapsed','signed'])||
    !day(t.day)||!title(t.name)||!key(t.cart,2)||!['ride','local'].includes(t.route))return false
  if(t.stop!==undefined&&!stop(t.stop,point))return false
  if(t.route==='ride'){
    if(t.elapsed!==undefined||t.ride!==undefined&&(!rides||!ride(t.ride))||t.stop&&!t.ride)return false
    if(t.ride&&rides.length===1&&Object.keys(t.ride).some(k=>rides[0][k]!==t.ride[k]))return false
  }else if(t.ride!==undefined||!t.stop||!Number.isFinite(t.elapsed)||t.elapsed<0||t.elapsed>ticketRules.seconds)return false
  return t.signed===undefined||day(t.signed)&&!!t.stop&&(t.route==='ride'||t.elapsed===ticketRules.seconds)
}

export function clearMemory(a){
  if(a.memory)delete a.memory.event
  if(a.passbook)delete a.passbook.event
}

export function noteWatch(g,a,name,station=false){
  if(g.serverReplica||!a.joined||!day(g.day))return
  clearMemory(a)
  bookOf(a).watch={day:g.day,name:localName(g,name),p:a.p.slice(),y:a.y,open:true,...(station&&{station:true})}
}
export function endWatch(g,a){
  if(g.serverReplica)return
  const b=a.passbook,w=b?.watch
  if(!w?.open)return
  w.open=false
  if(a.follow&&dist2(a.p,w.p)<6**2&&Math.abs(a.y-w.y)<1.6){
    w.returned=g.day
    b.event='back'
  }
}
export function noteGift(g,a,key){
  clearMemory(a)
  const b=bookOf(a)
  b.gift={key,day:g.day};b.event='gift'
}

// Only the transfer that paid the fare can put a ticket in this pocket.
// The temporary boarding slip is consumed on the next arrival, even when
// there is no accompanying passenger. It is never saved or replicated.
export function paidLeg(g,to,landing){
  transient.delete(g)
  const a=g.partner
  if(g.serverReplica||!a?.joined||!a.follow||a.health<=0||!landing?.p)return
  const entry={from:localName(g,to.from||g.town),to:short(to.name),kind:to.kind,service:short(to.ref||to.via||to.kind),
    minutes:to.minutes,metres:to.metres,day:g.day}
  if(ride(entry))transient.set(g,{a,entry,p:landing.p.slice(),clock:g.clock})
}
export function arrived(g){
  const current=transient.get(g)
  transient.delete(g)
  const a=g.partner
  if(!current||g.serverReplica||!a?.travel||current.a!==a||!a.joined||!a.follow||a.health<=0||
    current.clock!==g.clock||dist2(current.p,g.p)>24**2)return
  const b=bookOf(a),entry=current.entry
  b.rides=[...(b.rides||[]).slice(-1),entry]
  b.event='ride'
  const t=b.ticket
  if(t?.route==='ride'&&!t.ride)t.ride={...entry}
}

// Repaint an open Crew page on a confirmed choice, never on every step
// of an actor, bearing lock or countdown. Preserve keyboard focus between
// those transitions even when the partner channel runs at full speed.
export function crewChanged(previous,next){
  const a=previous?.passbook,b=next?.passbook
  const s=previous?.firstLight,t=next?.firstLight
  const u=a?.ticket,v=b?.ticket
  return previous?.id!==next?.id||previous?.follow!==next?.follow||previous?.health!==next?.health||
    callIndex(previous)!==callIndex(next)||meeting(previous)?.phase!==meeting(next)?.phase||
    a?.event!==b?.event||a?.gift?.day!==b?.gift?.day||a?.rides?.at(-1)?.to!==b?.rides?.at(-1)?.to||
    a?.favour!==b?.favour||a?.scout?.p[0]!==b?.scout?.p[0]||a?.scout?.p[1]!==b?.scout?.p[1]||
    s?.stops.length!==t?.stops.length||s?.job?.route!==t?.job?.route||
    s?.job?.p[0]!==t?.job?.p[0]||s?.job?.p[1]!==t?.job?.p[1]||
    u?.cart!==v?.cart||u?.ride?.to!==v?.ride?.to||u?.route!==v?.route||u?.signed!==v?.signed||
    u?.stop?.p[0]!==v?.stop?.p[0]||u?.stop?.p[1]!==v?.stop?.p[1]||
    (u?.elapsed===ticketRules.seconds)!==(v?.elapsed===ticketRules.seconds)
}
