import {dist2,dot,normal,sub} from './geo.js'
import {roadSpeed,withinExitSpeed} from './chassis.js'
import {hasSidecar,isBike} from './cycles/catalogue.js'
import {bicycleParking,dismountParty} from './cycles/access.js'
import {saddleRoute} from './cycles/mount.js'
import {cap} from './control-labels.js'
import {entryRoute,exitChoices,hasRider} from './vehicle-access.js'

const screens=new WeakMap()
const where=side=>side===1?'right':'left'

// Only warn about live infected on the same deck with an unobstructed
// approach to the landing. A quiet label is never a promise of safety.
function exposed(g,v,q){
  for(const z of g.enemies||[]){
    if(z.hp<=0||z.ragdoll||dist2(q,z.p)>3.4**2)continue
    const y=z.floorY??g.space.ground(z.p,v.y)
    if(Math.abs(y-v.y)<=1.1&&g.space.cast(q,v.y+.87,z.p,y+.87,.129)>.995)return true
  }
  return false
}

// Advice can be shared by the key guide and the prompt. Never use this
// short-lived preview to move an actor. The action surveys the bay again.
function preview(g,v,mode){
  const old=screens.get(g)
  const pair=(mode==='driver'||mode==='bike')&&(hasRider(g,v)||g.peers?.some(a=>a.passenger===v.id))
  if(old&&old.v===v&&old.mode===mode&&old.pair===pair&&g.time>=old.time&&g.time-old.time<.193&&
     dist2(old.p,g.p)<.24**2&&dist2(old.car,v.p)<.12**2&&Math.abs(old.yaw-v.yaw)<.08)return old
  const info={v,mode,pair,p:g.p.slice(),car:v.p.slice(),yaw:v.yaw,time:g.time}
  if(mode==='driver'||mode==='guest'){
    const {right,left}=exitChoices(g,v,pair)
    for(const door of [right,left]){
      if(!door)continue
      door.exposed=exposed(g,v,door.p)
      if(door.rider?.side===door.side)door.exposed||=exposed(g,v,door.rider.p)
    }
    Object.assign(info,{right,left})
  }else if(mode==='bike'){
    info.landing=dismountParty(g,v,bicycleParking(g,v),pair)
    info.exposed=info.landing&&exposed(g,v,info.landing.p)
  }else if(mode==='saddle')info.entry=saddleRoute(g,v)
  else info.entry=entryRoute(g,v,g,mode==='ride')
  screens.set(g,info)
  return info
}
export function approachHint(g,v,rider=false){
  if(!v||v.tip||v.tumble||v.hp<=0||v.fuel<=0||!g.space||!v.u)return ''
  if(isBike(v)&&!hasSidecar(v)){
    const {entry}=preview(g,v,'saddle')
    if(!entry)return 'No clear path to saddle'
    return entry.side*dot(sub(g.p,v.p),normal(v.u))<-.071?'Walk round to saddle':''
  }
  const {entry}=preview(g,v,rider?'ride':'enter')
  if(hasSidecar(v)){
    if(!entry)return 'No clear path to '+(rider?'sidecar':'saddle')
    return entry.path?'Walk round to '+(rider?'sidecar':'saddle'):''
  }
  if(!entry)return 'No clear path to door'
  const across=entry.side*dot(sub(g.p,v.p),normal(v.u))<0
  if(entry.path&&across)return 'Walk round to '+where(entry.side)+' door'
  return entry.limit<1.18?'Tight gap on '+where(entry.side):''
}
function label(door){
  const text=where(door.side)
  return text+(door.exposed?' · <strong>infected</strong>':door.limit<1.18?' · tight':door.rider?.side===door.side?' · one by one':'')
}
export function departureHint(g){
  const b=g.board||g.rideBoard
  if(!b?.exit||b.elapsed>=0)return ''
  return (g.board?'Passenger':'Driver')+' first · follow through '+where(b.side)+' door'
}
export function doorControls(g,hints=true){
  const id=g.driving||g.passenger
  const v=g.vehicles[id],rider=!!g.passenger
  if(!v||v.tumble||!g.space||!v.u)return ''
  if(rider&&(roadSpeed(v)>.35||v.airborne||v.rolling||Math.abs(v.spin||0)>=.25))return 'Passenger · wait for a stop'
  if(v.airborne||!withinExitSpeed(v))return ''
  const b=rider?g.rideBoard:g.board
  const leave=cap(rider?'leave':'exit')
  if(isBike(v)&&!rider){
    if(b&&!b.exit&&b.progress<.7&&(!hasRider(g,v)||g.partner?.approach))return leave+' Turn back · Mounting'
    if(roadSpeed(v)>.35||Math.abs(v.spin||0)>.25)return ''
    const {landing,exposed}=preview(g,v,'bike')
    if(!landing)return 'No room to dismount'
    return exposed?leave+' Dismount · <strong>infected</strong>':''
  }
  if(hasSidecar(v))return leave+(b?.progress<.7?' Turn back · boarding sidecar':' Leave sidecar')
  if(b&&!b.exit&&b.progress<.7){
    if(b.elapsed<0)return leave+' Cancel · waiting for driver'
    const cancel=rider||!hasRider(g,v)||g.partner?.approach
    return (cancel?leave+' Turn back · ':'')+(b.approach<1?'Approaching ':'Boarding on ')+where(b.side)
  }
  if(!rider&&(roadSpeed(v)>.35||Math.abs(v.spin||0)>.25))return ''
  const {right,left}=preview(g,v,rider?'guest':'driver')
  if(!right&&!left)return rider?'Doors blocked · ask the driver to move':'Doors blocked · move or use Stuck? in Pause'
  if(rider)return leave+' Exit '+label(left||right)
  if(!right||!left)return leave+' Exit '+label(right||left)+' · '+(right?'left':'right')+' blocked'
  if(!hints&&!right.exposed&&!left.exposed)return ''
  return leave+' Exit '+label(right)+' &nbsp; '+cap('stand')+' Exit '+label(left)
}
