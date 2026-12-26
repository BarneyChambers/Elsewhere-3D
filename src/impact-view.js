import {esc} from './icons.js'
import {guardCost} from './combat.js'
import {currentHits,lastImpact,vehicleHit,viewSector} from './incoming-hit.js'
import {activeDrains,damageAdvice} from './damage-guide.js'

const memory=new WeakMap()
const labels={
  bite:'Infected hit',shot:'Raider shot',fire:'Fire',blast:'Explosion',air:'Aircraft impact',
  guard:'Guarded',parry:'Parried',carBite:'Infected',carShot:'Raider shot',carBlast:'Explosion',impact:'Impact'
}
const guardMiss={biteFlank:'Outside guard',biteSpent:'Guard exhausted',biteLate:'Late guard',
  biteStrike:'Mid-strike',biteStun:'Staggered'}
const compass=['North','NE','East','SE','South','SW','West','NW']
const spoken={NE:'North east',SE:'South east',SW:'South west',NW:'North west'}
const directions=['Ahead','Front right','Right','Rear right','Behind','Rear left','Left','Front left']
const blocked=h=>!h.loss
const newest=h=>h.id+'@'+Math.round(h.at*1000)

function bearing(hit,side,mode){
  if(mode===2||hit.side<0)return {sector:-1,direction:''}
  return {sector:side,direction:mode===1?compass[hit.side]:directions[side]}
}
const visibleKind=(kind,mode)=>mode===2&&kind==='biteFlank'?'bite':kind
const sameSource=(a,b)=>a===b||a.startsWith('bite')&&b.startsWith('bite')

// Stack repeated contacts from one sector. Keep a fresh damaging hit
// visible through a guard and show a second side during a crossfire.
export function impactGroups(g,settings){
  const hits=currentHits(g)
  if(!hits)return
  const groups=[]
  for(let i=hits.length-1;i>=0;i--){
    const h=hits[i]
    if(g.time-h.at>(blocked(h)?1.8:3.4))continue
    const kind=visibleKind(h.kind,settings.captionDirection)
    const place=bearing(h,viewSector(g,h.side,h),settings.captionDirection)
    // A missed guard and the ensuing stagger are one source on the
    // card. Keep the latest explanation, count and actual combined loss.
    const prior=groups.find(a=>a.direction===place.direction&&sameSource(a.kind,kind))
    if(prior){prior.count++;prior.loss+=h.loss;continue}
    groups.push({...h,kind,...place,count:1})
  }
  if(!groups.length)return
  if(blocked(groups[0])){
    const harm=groups.findIndex(h=>h.loss&&g.time-h.at<1.35)
    if(harm>0)groups.unshift(...groups.splice(harm,1))
  }
  // In text-only play the first two rows are the entire directional
  // warning. Don't let a block on the same side hide fresh crossfire.
  if(groups.length>2&&groups[0].direction===groups[1].direction){
    const other=groups.findIndex(h=>h.loss&&h.direction&&h.direction!==groups[0].direction&&g.time-h.at<1.35)
    if(other>1)groups.splice(1,0,...groups.splice(other,1))
  }
  return groups
}

const wedge='M-27 -62Q0 -74 27 -62L20 -57Q0 -64 -20 -57Z'
const notch='M-10 -58L0 -55L10 -58L0 -46Z'
const shield='M-10 -59L0 -62L10 -59V-54Q10 -48 0 -43Q-10 -48 -10 -54Z'
function arcs(groups){
  const marked=new Set()
  let parts=''
  for(const h of groups){
    if(h.sector<0||marked.has(h.sector))continue
    marked.add(h.sector)
    const path=blocked(h)?wedge+shield:wedge+notch
    parts+='<path class="'+(blocked(h)?'stopped':'landed')+'" transform="rotate('+h.sector*45+')" d="'+path+'"/>'
    if(marked.size===4)break
  }
  return parts?'<svg viewBox="-72 -72 144 144" class="impactArcs" focusable="false">'+parts+'</svg>':''
}

function describe(h){
  const amount=h.loss?'−'+(h.loss/10)+(vehicleHit(h.kind)?'% vehicle':' HP'):'−'+guardCost[h.kind]*h.count+' stamina'
  const label=(labels[h.kind]||labels.bite)+(h.count>1?' ×'+h.count:'')
  return {label,amount}
}
export function contactSummary(h,settings){
  const kind=visibleKind(h.kind,settings.captionDirection)
  const {direction}=bearing(h,h.relative,settings.captionDirection)
  return {kind,direction,missed:guardMiss[kind],...describe({...h,kind,count:1})}
}
function hitLine(h){
  const {label,amount}=describe(h)
  const cost=h.loss?'Lost '+(h.loss/10)+(vehicleHit(h.kind)?' percent vehicle condition':' health'):
    'Used '+guardCost[h.kind]*h.count+' stamina'
  const summary=[labels[h.kind]||labels.bite,h.count>1?h.count+' times':'',
    spoken[h.direction]||h.direction,cost].filter(Boolean)
  const html='<div class="impactLine'+(blocked(h)?' stopped':'')+'"><b>'+label+'</b>'+
    (h.direction?'<span>'+h.direction+'</span>':'')+
    '<strong>'+amount+'</strong></div>'
  return {html,text:summary.join(', ')}
}

function ongoingLine(causes){
  const list=causes.split(' ')
  const label=list[0]+(list.length>1?' +'+(list.length-1):'')
  return {html:'<div class="impactLine"><b>'+label+'</b><strong>Losing HP</strong></div>',
    text:list.join(', ')+', losing health'}
}

// An ongoing condition is reported once, then only after a meaningful
// further loss. Warnings do not occupy the sight for an entire illness.
function ongoing(g,state,causes,immediate,covered){
  if(!causes){state.cause='';return false}
  if(immediate){
    // Direct first aid already covers a fresh wound. A separate new
    // need may wait for that advice to clear, then gets its full time.
    if(causes==='Bleeding'&&covered){
      state.cause=causes;state.since=g.time;state.hp=g.health;state.quiet=true
    }else if(causes===state.cause&&!state.quiet&&g.time-state.since<1.8){
      // Interrupted before half of the reading time. Resume once the
      // immediate threat clears, provided the same need still exists.
      state.cause=''
    }
    return false
  }
  if(causes!==state.cause||g.time<state.since||
    g.time-state.since>=12&&(state.hp-g.health>=5||state.hp>15&&g.health<=15)){
    state.cause=causes
    state.since=g.time
    state.hp=g.health
    state.quiet=false
  }
  return !state.quiet&&g.time-state.since<3.6
}

function reply(advice){
  if(!advice)return {html:'',text:''}
  const {condition,key,text}=advice
  return {html:'<div class="impactAdvice">'+(condition?'<span>'+esc(condition)+'</span>':'')+
    (key?'<kbd>'+esc(key)+'</kbd>':'')+esc(text)+'</div>',text:[condition,text,key].filter(Boolean).join(', ')}
}

function drawReport(g,settings,state){
  const groups=impactGroups(g,settings)
  const drains=activeDrains(g)
  const primary=groups?.[0]
  const urgent=primary&&settings.hints!==false?damageAdvice(g,primary.kind,drains):null
  const delayed=ongoing(g,state,drains,!!primary,!!urgent?.condition)
  if(!primary&&!delayed)return
  const first=primary?hitLine(primary):ongoingLine(drains)
  const second=groups?.[1]?hitLine(groups[1]):undefined
  const advice=primary?urgent:settings.hints===false?null:damageAdvice(g,null,drains)
  const action=reply(advice)
  const missed=guardMiss[primary?.kind]
  const hidden=!!settings.impactMode||settings.captionDirection===2
  const compass=hidden||!groups?'':arcs(groups)
  const card='<div class="impactCard'+(primary&&blocked(primary)?' stopped':'')+'">'+
    first.html+(second?.html||'')+(missed?'<b class="guardMiss">'+missed+'</b>':'')+action.html+'</div>'
  // The second row dropping out of a group is not a new attack.
  const token=groups?newest(lastImpact(g)??primary):'ongoing'+state.since
  const more=groups?.length>2?groups.slice(2).reduce((n,h)=>n+h.count,0):0
  const notice=[first.text,second?.text,more&&more+' more contact'+(more>1?'s':''),missed,action.text].filter(Boolean).join('. ')
  const treating=!!(g.bleed&&advice?.condition)
  return {html:compass+card,notice,token,treating,aid:treating?action.text:'',
    prompt:primary?newest(primary):token,key:advice?.key}
}

export function showImpacts(g,settings,update,hidden=false){
  const state=memory.get(g)??{spoken:-Infinity}
  const allowed=!hidden&&!g.benchmark&&!g.photo&&!g.flight&&!g.trainTrip&&!g.dead&&g.health>0&&settings.impactMode!==2
  const view=allowed?drawReport(g,settings,state):null
  if(!view){
    if(!allowed){state.cause='';state.token=''}
    if(state.visible!==false){
      update('impacts','')
      update('impactNotice','')
      state.visible=false
    }
    if(!memory.has(g))memory.set(g,state)
    return false
  }
  memory.set(g,state)
  update('impacts',view.html)
  // A held camera turn may change the visual text, but is not another
  // strike. Avoid a live region reading all eight sectors on a turn.
  // The same notice must not keep instructing a player to press a
  // shortcut that was just spent, remapped or disabled.
  const stale=state.key&&state.token===view.token&&state.prompt===view.prompt&&state.key!==view.key
  if(stale||state.direction!==settings.captionDirection||state.hints!==settings.hints||state.aid!==view.aid||
    view.token!==state.token&&(!state.visible||g.time-state.spoken>=.78||g.time<state.spoken)){
    update('impactNotice',esc(view.notice))
    state.token=view.token
    state.spoken=g.time
    state.direction=settings.captionDirection
    state.hints=settings.hints
    state.aid=view.aid
    state.prompt=view.prompt
    state.key=view.key
  }
  state.visible=true
  return view
}
