import {dist,hash,readableDistance} from '../geo.js'
import {carts,lightRules,lockSeconds} from '../first-light-story.js'
import {findCrossing,stillClear} from '../first-light-sites.js'
import {keyName} from '../key-bindings.js'
import {phrase} from '../message-format.js'
import {bookOf,localName} from './passbook.js'
import {ticketRules,ticketVoices} from './ticket-story.js'

const helping=(a,j)=>!!j&&a.passbook?.favour===j.cart
export const coveredCall=(a,j)=>a.outfit==='fisherman'&&helping(a,j)
export const signalAngle=(g,j)=>g.partner.outfit==='female-mechanic'&&helping(g.partner,j)&&g.crouch&&
  Math.abs(g.speed)<.18?ticketRules.angle:lightRules.angle

// The compass already shows the actual arc. A short text equivalent tells
// players when they can use the support without relying on colour or sound.
export function dialNote(g,j){
  const a=g.partner
  if(!helping(a,j))return ''
  if(a.outfit==='fisherman')return phrase('crew.favour.quiet','One call only')
  if(a.outfit!=='female-mechanic')return ''
  return signalAngle(g,j)>lightRules.angle?phrase('crew.favour.wide','Braced ±{angle}°',{angle:ticketRules.angle}):
    phrase('crew.favour.knee','{key} Crouch and hold still',{key:keyName('crouch')})
}
const nearer=(g,j)=>Math.min(48,dist(g.p,j.p)-ticketRules.saving)
const offer=(a,job)=>a.outfit==='hiker'?job.route==='lamp':
  job.route==='radio'&&(a.outfit!=='fisherman'||job.lock<lockSeconds(a)/2)
const pick=(j,s)=>'lightShort'+j.cart+'/'+hash(s.p.join('/'))

export function favourAction(g,option,addresses,quietPost,eligible,clearPin){
  const a=g.partner,j=a.firstLight?.job,b=a.passbook,scout=b?.scout
  if(!j||b?.favour!=null||!offer(a,j)||!a.follow||!eligible(g,a))return false
  const accept=scout&&option===pick(j,scout)
  if(option!=='lightHelp'+j.cart&&!accept)return false
  if(g.serverReplica)return true
  g.clearMessage('crewAction')
  if(a.outfit==='hiker'){
    const limit=nearer(g,j)
    if(!accept){
      if(scout)return false
      const s=limit>14&&findCrossing(g,addresses,quietPost,limit)
      if(!s){
        g.message(phrase('crew.scout.none','No shorter safe route here. Your favour is still available.'),5,'crewAction')
        return false
      }
      s.name=localName(g,s.name)
      bookOf(a).scout=s
      g.message(phrase('crew.scout.found','{place} · {distance}. Talk again to accept the shorter walk.',
        {place:s.name,distance:readableDistance(dist(g.p,s.p))}),7)
      return true
    }
    clearPin(g,scout)
    delete b.scout
    if(dist(g.p,scout.p)>limit||!stillClear(g,scout,quietPost)){
      g.message(phrase('crew.scout.closed','That shortcut is no longer clear or shorter. Keep your favour.'),6)
      return true
    }
    clearPin(g,j)
    Object.assign(j,scout)
  }
  bookOf(a).favour=j.cart
  const line=phrase('crew.favour.log','{name} helped with {driver}’s crossing.',{name:a.name,driver:carts[j.cart].name})
  g.log(line)
  g.message(ticketVoices[a.outfit].help,5)
  return true
}

function effect(a){
  if(a.outfit==='hiker')return phrase('crew.favour.short','Scout a shorter route · save at least {metres} m',{metres:ticketRules.saving})
  if(a.outfit==='fisherman')return phrase('crew.favour.tap','Use taps instead of a second call')
  return phrase('crew.favour.brace','Fit a brace · crouch with {key} and hold still for ±{angle}°',
    {key:keyName('crouch'),angle:ticketRules.angle})
}

export function offerNote(a){
  if(a.passbook?.favour!=null)return ''
  if(a.outfit==='hiker')return phrase('crew.favour.hike','Your guide can scout a shortcut on one lamp run.')
  if(a.outfit==='fisherman')return phrase('crew.favour.hand','Your harbour hand can quiet one radio fix. Ask before halfway.')
  return phrase('crew.favour.tech','Your mechanic can brace the aerial on one radio fix.')
}

export function favourNote(g,reply,duty){
  const a=g.partner,j=a.firstLight?.job,b=a.passbook,who=ticketVoices[a.outfit]
  if(b?.favour!=null){
    if(helping(a,j)&&offer(a,j))return who.help
    return phrase('crew.favour.used','{name} used one favour for {driver}.',{name:a.name,driver:carts[b.favour].name})
  }
  const prompt=phrase('crew.favour.once','One favour across all three carts. It stays with the chosen cart.')
  if(!j||!offer(a,j)||!a.follow)return ''
  const s=b?.scout
  if(s){
    const label=phrase('crew.favour.take','Take the shortcut · {name} · {distance}',
      {name:s.name,distance:readableDistance(dist(g.p,s.p))})
    reply.push(duty(pick(j,s),label,'compass'))
  }else if(a.outfit!=='hiker'||nearer(g,j)>14)reply.push(duty('lightHelp'+j.cart,effect(a),'plus'))
  else return ''
  return prompt+' '+who.favour
}

export function favourHistory(a){
  const i=a.passbook?.favour
  if(i!=null)return phrase('crew.favour.history','{driver} · {help}',{driver:carts[i].name,help:ticketVoices[a.outfit].help})
  if(a.firstLight?.stops.length===3)return ''
  const on=a.outfit==='hiker'?phrase('crew.favour.lamp','For a lamp run'):phrase('crew.favour.radio','For a radio call')
  return phrase('crew.favour.ask','One favour left · {on} · {action}',{on,action:effect(a)})
}
