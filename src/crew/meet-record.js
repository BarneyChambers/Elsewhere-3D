import {dist2} from '../geo.js'
import {meetingRules} from './meet-story.js'

export const meeting=a=>a?.passbook?.meetings?.active
export const callIndex=a=>a?.passbook?.meetings?.sequence??0
export const campKind=type=>['lantern','workLight','lightMast','markerLamp'].includes(type)?'light':
  ['bedroll','stash','collector','fire'].includes(type)?type:''
const causes=['watch','station','gate','water','stairs','blocked','distance']
const phases=['walking','ready','closed','danger','flood','site','away','hurt']
const memories=['post','pack','round','radio','lamp','ticket','again']

// Store the agreement, never a path or a claimed position. The actor owns
// exactly one current plan. The last two decisions survive later calls.
export function validMeetings(a,{row,day,title,stop,point}){
  const book=a.passbook.meetings
  if(book===undefined)return true
  if(!row(book,['sequence','active','history'])||!Number.isSafeInteger(book.sequence)||book.sequence<1||
    !Array.isArray(book.history)||book.history.length>meetingRules.history||
    book.sequence<book.history.length*2+(book.active===undefined?0:1))return false
  for(const r of book.history){
    if(!row(r,['day','origin','site','cause','decision','echo','early'])||!day(r.day)||!title(r.origin)||
      !stop(r.site,point)||!causes.includes(r.cause)||!['walk','hold'].includes(r.decision)||
      r.early!==undefined&&r.early!==true||!a.settled&&!r.early)return false
    if(r.echo!==undefined){
      if(!row(r.echo,['kind','name'])||!memories.includes(r.echo.kind)||!title(r.echo.name))return false
      const kind=r.echo.kind
      if(r.early&&kind!=='post'&&kind!=='again'||kind==='ticket'&&!a.passbook.ticket?.signed||
        kind==='round'&&!a.round?.read?.length||(kind==='lamp'||kind==='radio')&&
        (!Array.isArray(a.firstLight?.stops)||!a.firstLight.stops.some(s=>s?.route===kind)))return false
    }
  }
  const t=book.active
  if(t===undefined)return true
  if(!row(t,['day','origin','site','cause','phase','anchor'])||!day(t.day)||!title(t.origin)||
    !stop(t.site,point)||!causes.includes(t.cause)||!phases.includes(t.phase)||
    a.follow||a.ride||a.travel||a.vault||a.approach||a.board||a.descent||a.support||
    !(a.health>0)||a.passbook.watch?.open)return false
  if(t.phase==='ready'&&(!point(a.p)||dist2(a.p,t.site.p)>.6**2||Math.abs(a.y-t.site.y)>.7))return false
  const anchor=t.anchor
  return anchor===undefined||!!(row(anchor,['id','type','p','y'])&&campKind(anchor.type)&&
    typeof anchor.id==='string'&&/^[A-Za-z0-9_./-]{1,80}$/.test(anchor.id)&&point(anchor.p)&&
    Number.isFinite(anchor.y)&&Math.abs(anchor.y-t.site.y)<.75&&Math.abs(dist2(anchor.p,t.site.p)-1.72**2)<.03)
}

export function stopMeeting(a){
  if(!meeting(a))return
  // A held companion can still be in the very same spot after cancelling.
  // Retire any unconfirmed replacement requests as well as the agreement.
  const book=a.passbook.meetings
  if(book.sequence<Number.MAX_SAFE_INTEGER)book.sequence++
  delete book.active
  a.speed=0
  a.velocity=[0,0]
  a.stuck=0
  a.trail=[]
}

// A past event may be close on the map but on another floor or behind a
// wall. Only remember a place the pair can actually see from this stop.
export function localEcho(g,a,site){
  const previous=a.passbook.meetings.history
  const seen=(kind,s)=>{
    if(!s?.name||!s.p||!Number.isFinite(s.y)||Math.abs(site.y-s.y)>.86||
      dist2(site.p,s.p)>6**2||!g.space.get(s.p))return
    if(g.space.cast(site.p,site.y+1.2,s.p,s.y+1.2,.052)<.992)return
    return {kind,name:s.name}
  }
  const ticket=a.passbook.ticket
  for(const r of previous){
    const prior=seen('again',r.site)
    if(prior)return prior
  }
  if(ticket?.signed){
    const signed=seen('ticket',ticket.stop)
    if(signed)return signed
  }
  for(const stop of a.firstLight?.stops||[]){
    const light=seen(stop.route,stop)
    if(light)return light
  }
  for(const i of a.round?.read||[]){
    const round=seen('round',a.round.sites[i])
    if(round)return round
  }
  return (a.settled&&seen('pack',a.home))||seen('post',a.post)
}
