import {carts,firstLightEnding} from '../first-light-story.js'
import {formatMessage} from '../message-format.js'
import {missionRules} from '../mission-rules.js'
import {items} from '../items.js'
import {ticketRules,ticketVoices} from './ticket-story.js'
import {canSign} from './ticket.js'
import {meeting,localEcho} from './meet-record.js'
import {meetVoices} from './meet-story.js'
import {atMeeting,paused} from './meet-order.js'
import {dist2} from '../geo.js'

export function reunionStory(a,r){
  const v=meetVoices[a.outfit]
  const start=r.early?v.before:formatMessage(v[r.cause],{origin:r.origin})
  return start+(r.echo?' '+formatMessage(v[r.echo.kind],{place:r.echo.name}):'')
}
export function reunionReply(a,r){
  return formatMessage(meetVoices[a.outfit][r.decision],{place:r.site.name})
}

function reunionWords(g,a){
  const order=meeting(a),v=meetVoices[a.outfit]
  if(order){
    if(paused(order))return v.paused
    if(!atMeeting(g,a,order))return formatMessage(v.moving,{place:order.site.name})
    return reunionStory(a,{...order,early:!a.settled,echo:localEcho(g,a,order.site)})
  }
  if(a.passbook?.event!=='meeting'||a.firstLight?.job||a.round?.call||
    a.passbook.ticket&&!a.passbook.ticket.signed)return
  const record=a.passbook.meetings.history[0]
  if(record.day===g.day&&a.follow===(record.decision==='walk')&&dist2(g.p,record.site.p)<7**2&&
    Math.abs(g.y-record.site.y)<1.2)return reunionReply(a,record)
}

export function deliveryName(a,trade){
  const key=a.passbook.gift.key
  const item=key==='lightShare'?firstLightEnding(a).supply:
    key==='reserve'?missionRules.lastRound.reserve[a.round.ending]:trade.supply
  return items[item].name.toLowerCase()
}

// Long-term memories stay in Crew. The next conversation has room for
// just one line, so danger, the current task and today's news take turns.
// Rendering never clears an event, changes the book or rolls a new line.
export function reaction(g,a,trade){
  const v=ticketVoices[a.outfit],b=a.passbook,t=b?.ticket
  const f=a.firstLight,m=a.memory
  if(m?.event==='rescued'&&m.rescues>1)return v.rescued
  const here=reunionWords(g,a)
  if(here)return here
  if(!a.follow&&a.settled){
    if(f?.job)return
    if(t&&!t.signed)return formatMessage(v.waiting,{driver:carts[t.cart].name})
    const place=b?.watch?.open?b.watch.name:g.room?.name||g.street||g.town
    return formatMessage(v.watch,{place})
  }
  if(b?.event==='back'&&b.watch.returned===g.day&&a.settled)return formatMessage(v.back,{place:b.watch.name})
  if(b?.event==='gift'&&b.gift.day===g.day)return formatMessage(v.gift,{item:deliveryName(a,trade)})
  if(f?.job)return
  if(t?.ride&&!t.stop)return formatMessage(v.arrive,{stop:t.ride.to})
  if(b?.event==='ride'){
    const leg=b.rides.at(-1),first=b.rides.length===1
    const familiar=!first&&(b.rides[0].from===leg.to||b.rides[0].to===leg.to)
    if(leg.day===g.day)return formatMessage(first?v.ride:familiar?v.familiar:v.change,{service:leg.service,stop:leg.to})
  }
  if(t){
    if(canSign(g,t))return formatMessage(v.ready,{driver:carts[t.cart].name})
    if(t.route==='local'&&t.elapsed<ticketRules.seconds)return formatMessage(v.listening,{place:t.stop.name})
    if(!t.signed)return formatMessage(v.issue,{driver:carts[t.cart].name})
    if(g.day===t.signed+1)return v.tomorrow
    return formatMessage(t.route==='ride'?v.rideEnd:v.localEnd,{place:t.stop.name})
  }
  if(f?.stops.length<carts.length&&f.stops.at(-1)?.late){
    return formatMessage(v.late,{driver:carts[f.stops.length-1].name})
  }
}
