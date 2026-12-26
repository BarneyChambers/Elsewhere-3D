import {dist2,hash} from '../geo.js'
import {keyName} from '../key-bindings.js'
import {formatMessage,phrase} from '../message-format.js'
import {carts,firstLightEnding} from '../first-light-story.js'
import {sameLevel} from '../first-light-sites.js'
import {crewReady} from '../first-light.js'
import {findHandover} from './handovers.js'
import {bookOf,localName} from './passbook.js'
import {requests,ticketEndings,ticketRules} from './ticket-story.js'

const {radius,seconds,noise}=ticketRules
const name=i=>carts[i].name
const active=(g,a)=>a.follow&&crewReady(g,a)
const at=(g,p,y,s)=>dist2(p,s.p)<=radius**2&&g.space.get(s.p)&&sameLevel(g.space,p,y,s)
const close=(g,a,s)=>at(g,a.p,a.y,s)&&sameLevel(g.space,g.p,g.y,a)
const standing=g=>Math.abs(g.speed)<.18&&Math.abs(g.partner.speed)<.18&&!g.partner.attack&&!g.interaction&&!g.placement
const waiting=t=>t.route==='local'&&t.elapsed<seconds
const ready=(g,a,s)=>at(g,g.p,g.y,s)&&close(g,a,s)

// Bind a press to this driver and this exact handover. A second tap on
// Move or Sign cannot operate on the new point installed by the first.
export function order(t,step){
  const state=t.stop?[...t.stop.p,t.stop.y]:t.ride?[t.ride.day,t.ride.to,t.ride.service]:[t.day,t.name]
  return 'return'+step+t.cart+'/'+hash([t.route,...state].join('/'))
}
function clearPin(g,stop){
  if(stop&&g.marker&&dist2(g.marker,stop.p)<.01)g.marker=g.route=g.routePlan=g.directions=null
}
const notify=(g,text)=>g.message(text,7,'crewTicket')
export const handoverText=t=>formatMessage(requests[t.cart][t.route],{place:t.stop.name})
export function ticketAction(g,option,addresses,quietPost){
  const a=g.partner,t=a.passbook?.ticket
  if(typeof option!=='string'||!option.startsWith('return')||t?.signed||!firstLightEnding(a))return false
  const i=t?t.cart:carts.findIndex((_,index)=>option==='returnOpen'+index)
  if(i<0)return false
  const walk=t&&!t.ride&&!t.stop&&option===order(t,'Walk')
  const desk=t?.ride&&!t.stop&&option===order(t,'Desk')
  const move=t?.stop&&option===order(t,'Move')
  const board=t?.elapsed===0&&option===order(t,'Board')
  const sign=t?.stop&&!waiting(t)&&option===order(t,'Sign')
  if(t&&!walk&&!desk&&!move&&!board&&!sign)return false
  if(g.serverReplica)return true
  g.clearMessage('crewAction')
  if(!active(g,a)){
    g.message(phrase('crew.ticket.dry','Stand on dry ground together and ask your companion to follow.'),6,'crewAction')
    return false
  }
  if(!t){
    bookOf(a).ticket={cart:i,route:'ride',name:localName(g),day:g.day}
    const task=phrase('crew.ticket.chosen','{driver} · {title} · Travel together or talk again for a local crossing.',
      {driver:name(i),title:requests[i].title})
    g.log(task);notify(g,task)
  }else if(board){
    clearPin(g,t.stop)
    delete t.stop
    delete t.elapsed
    t.route='ride'
    notify(g,phrase('crew.ticket.board','Take a scheduled service with {name} to stamp the ticket.',{name:a.name}))
  }else if(sign){
    if(!ready(g,a,t.stop))return false
    const end=ticketEndings[t.route]
    t.signed=g.day
    clearPin(g,t.stop)
    g.train(end.skill,end.points)
    g.log(end.title+' · '+handoverText(t))
    g.log(name(i)+' · '+requests[i].reply)
    notify(g,end.title+' · '+requests[i].reply+' · '+keyName('journal')+' Crew')
  }else{
    const site=findHandover(g,t,addresses,quietPost)
    if(!site){
      g.message(phrase('crew.ticket.blocked','No clear crossing from here. Move onto an open street together and try again. Your progress is safe.'),7,'crewAction')
      return false
    }
    if(walk){t.route='local';t.elapsed=0}
    clearPin(g,t.stop)
    t.stop=site
    const step=phrase('crew.ticket.take','{driver} · Walk together to {place} · {key} Crew',
      {driver:name(i),place:site.name,key:keyName('journal')})
    g.log(step);notify(g,step)
  }
  g.sound('page')
  return true
}

// Only the local route makes noise. Leaving, taking a different service,
// moving the post or resuming a save never repeats its first pulse.
export function tickTicket(g,dt){
  const a=g.partner,t=a?.passbook?.ticket
  if(!t||t.signed||!waiting(t)||!(dt>0)||g.serverReplica||!active(g,a)||!standing(g)||!ready(g,a,t.stop))return
  const start=!t.elapsed
  t.elapsed=t.elapsed+dt>=seconds-1e-8?seconds:t.elapsed+dt
  if(start){
    if(g.mode==='survival')g.horde.hear(g.p,noise)
    g.sound('radio')
  }
  if(!waiting(t))notify(g,phrase('crew.ticket.heard','Answer received. Talk to {name} at the crossing to sign.',{name:a.name}))
  if(start||!waiting(t))g.onSave()
}

export function ticketGoal(g){
  const a=g.partner,t=a.passbook?.ticket
  if(!t)return null
  if(t.signed)return g.mode==='explore'?null:{
    title:ticketEndings[t.route].title,hint:phrase('crew.ticket.done','{driver} replied · {key} Crew · Day {day}',
      {driver:name(t.cart),key:keyName('journal'),day:g.day})}
  const title=phrase('crew.ticket.heading','The return ticket · {driver}',{driver:name(t.cart)})
  if(!a.follow)return {title,hint:phrase('crew.ticket.follow','Ask {name} to follow',{name:a.name}),p:a.p}
  if(!t.stop){
    const hint=t.ride?phrase('crew.ticket.arrived','Ask {name} for a handover on dry ground',{name:a.name}):
      phrase('crew.ticket.either','Board together or ask {name} for a local crossing',{name:a.name})
    return {title,hint,p:a.p}
  }
  const s=t.stop
  if(!active(g,a))return {title,hint:phrase('crew.ticket.pause','Paused · Stand on dry ground together'),p:s.p}
  if(!at(g,g.p,g.y,s))return {title,hint:s.name+' · '+keyName('journal')+' Crew',p:s.p}
  if(!close(g,a,s))return {title,hint:phrase('crew.ticket.closer','Bring {name} closer on this side',{name:a.name}),p:a.p}
  if(waiting(t)){
    const hint=standing(g)?phrase('crew.ticket.timing','Listening · Hold still · {time} s left',{time:Math.ceil(seconds-t.elapsed)}):
      phrase('crew.ticket.stop','Stand still together to make the call')
    return {title,hint}
  }
  return {title,hint:phrase('crew.ticket.sign','Talk to {name} here to sign the ticket',{name:a.name}),p:a.p}
}

export function canSign(g,t){
  return !!t.stop&&!t.signed&&!waiting(t)&&active(g,g.partner)&&ready(g,g.partner,t.stop)
}
