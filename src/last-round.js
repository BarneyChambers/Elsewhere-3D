import {add,dist2,facing,hash,readableDistance} from './geo.js'
import {formatMessage} from './message-format.js'
import {missionRules} from './mission-rules.js'
import {walkingRoute} from './walking-route.js'
import {clearMemory,endWatch} from './crew/passbook.js'

const rules=missionRules.lastRound
const near=(p,q,d)=>dist2(p,q)<=d*d
const awake=(g,a)=>a.health>0&&g.health>0&&!g.dead&&!g.driving&&!g.flight&&!a.ride&&
  !g.swimming&&!(a.immersion>.34)&&!g.vault&&!a.vault&&!g.board&&!a.board
const clear=(g,p,y,site)=>Math.abs(y-site.y)<=1.26&&g.space.cast(p,y+1.2,site.p,site.y+1.2,.05)>.99
const atStop=(g,a,site)=>near(g.p,site.p,3.5)&&near(a.p,site.p,7)&&
  clear(g,g.p,g.y,site)&&clear(g,a.p,a.y,site)
const pending=r=>r.read.includes(0)?1:0

function setting(kind){
  if(['home','house','flats','apartments','residential'].includes(kind))return 'home'
  if(['factory','works','garage','warehouse','depot','farm','industrial','workshop'].includes(kind))return 'works'
  if(['clinic','school','library','hospital','police','fire','civic','church','station'].includes(kind))return 'civic'
  return 'business'
}

// Pick destinations once, while the original sectors are present. Never
// rebuild the story from a different town or a later order of streamed tiles.
function stops(g,addresses,avoid,count){
  const picked=[],used=avoid.slice(),s=g.space
  let budget=3200
  function consider(p,y,name,kind){
    if(!Number.isFinite(y)||!name||!near(g.p,p,126)||near(g.p,p,8))return
    if(used.some(q=>near(q.p,p,14)))return
    const site={p:p.slice(),y,name,kind}
    const reach=(q,h)=>clear(g,q,h,site)
    const route=walkingRoute(s,g.p,g.y,p,reach,Math.min(680,budget))
    budget-=route.visits
    if(!route.points)return
    used.push(site);picked.push(site)
  }
  for(const door of addresses){
    if(budget<1100||picked.length===count)break
    consider(door.p,door.y,door.name,setting(door.kind))
  }
  // Open ground keeps an address-less start playable. A shorter approach
  // is cheaper to verify if a closed door exhausted the street search.
  const angle=hash(g.seed+'|'+g.partner.id)%360*Math.PI/180
  for(let i=0;i<24&&budget>0&&picked.length<count;i++){
    const u=facing(angle+i*2.4),distance=[36,23,15][i%3]
    const p=s.safeSpot(add(g.p,u,distance),.52,true,4)
    if(!p||s.water(p)||s.room(p))continue
    const road=s.road(p),named=road?.name&&road.d<14
    const side=Math.abs(u[0])>Math.abs(u[1])?u[0]>0?'East':'West':u[1]>0?'South':'North'
    consider(p,s.ground(p),named?road.name:side+' trail by '+g.town,named?'street':'trail')
  }
  return picked.length===count?picked:null
}
export function roundNote(a,index){
  const r=a.round
  if(!r?.read.includes(index))return null
  const {kind,name}=r.sites[index]
  return formatMessage(rules.notes[kind][index],{place:name})
}

export function roundGoal(g){
  const a=g.partner,r=a.round
  if(!r||r.ending)return null
  if(r.call){
    const seconds=Math.max(1,Math.ceil(rules.seconds-r.call.elapsed))
    const close=onAir(g,a,r.call)
    const hint=close?'Stay together on foot  ·  '+seconds+' s':'Bring '+a.name+' to the radio  ·  '+seconds+' s left'
    return {title:close?'On air at 88.4 FM':'Resume the call',hint,p:r.call.p}
  }
  if(r.read.length===2)return {title:'Choose how to help',hint:'Talk to '+a.name+' about the night shelter',p:a.p}
  if(!a.follow&&!near(a.p,g.p,7))return {title:'Collect '+a.name,hint:'Ask them to follow you on the last round',p:a.p}
  const site=r.sites[pending(r)]
  return {title:'Last round  ·  '+r.read.length+' / 2',hint:site.name+'  ·  Approach on foot together',p:site.p}
}

export function recall(a,kind,town){
  if(kind==='rescued')clearMemory(a)
  const memory=a.memory??={}
  if(kind==='rescued')memory.rescues=(memory.rescues||0)+1
  if(kind==='travel')memory.town=town
  memory.event=kind
}

function finish(g,a,ending){
  const r=a.round
  delete r.call
  r.ending=ending
  clearMemory(a)
  r.day=g.day
  const result=ending==='radio'?'The shelter answered on 88.4 FM.':'The relief crew collected your food and water.'
  g.log(a.name+'  ·  '+result)
  g.message('Last round complete  ·  '+result,7)
  g.sound(ending==='radio'?'radio':'take')
  // A handover runs inside a contact action, which already schedules a
  // checkpoint. The radio concludes autonomously during an update.
  if(ending==='radio')g.onSave()
}

// Commands originate in the contact panel. Recheck every state change on
// the owner, including late commands following a reconnect or a second click.
export function roundAction(g,option,addresses){
  const a=g.partner,r=a.round
  if(!a.joined||!a.settled||!awake(g,a)||r?.ending)return false
  if(option==='round'&&!r||option==='redirect'&&r&&r.read.length<2){
    if(g.serverReplica)return true
    const sites=stops(g,addresses(g,true),r?.sites||[],r?1:2)
    if(!sites){g.message('No clear path here. Walk onto an open street or trail together and ask again.',6);return false}
    if(!r)a.round={sites,read:[]}
    else r.sites[pending(r)]=sites[0]
    endWatch(g,a)
    a.follow=true;a.trail=[];a.stuck=0
    const target=sites[0].name
    g.log((r?'New stop on the last round':'Started the last round')+'  ·  '+target)
    g.message('Walk together to '+target+'  ·  Both stops are in Crew',6)
    g.sound('page')
    return true
  }
  if(r?.read.length!==2)return false
  if(option==='silence'&&r.call){
    if(g.serverReplica)return true
    delete r.call
    g.message('Radio off  ·  Both notes kept')
    return true
  }
  if(r.call)return false
  if(g.serverReplica)return option==='transmit'||option==='deliver'
  if(option==='transmit'){
    r.call={p:g.p.slice(),y:g.y,elapsed:0}
    g.log('Started a call to the night shelter. Stay together within '+rules.radius+' m.')
    g.message('Stay together for '+rules.seconds+' seconds  ·  The radio carries',5)
    g.sound('radio')
    return true
  }
  if(option==='deliver'){
    const cargo=Object.entries(rules.cargo)
    if(!cargo.every(([k,n])=>g.bag[k]>=n)||!g.exchange(Object.fromEntries(cargo.map(([k,n])=>[k,-n])))){
      g.message('Bring spring water and tinned beans, or use the radio instead.',5)
      return false
    }
    finish(g,a,'relief')
    return true
  }
  return false
}
function onAir(g,a,call){
  return awake(g,a)&&near(g.p,call.p,rules.radius)&&near(a.p,call.p,rules.radius)&&
    clear(g,g.p,g.y,call)&&clear(g,a.p,a.y,call)
}

export function tickRound(g,dt){
  const a=g.partner,r=a?.round
  if(!r||r.ending||g.serverReplica||!awake(g,a)||!(dt>0))return
  if(r.call){
    const call=r.call
    if(!onAir(g,a,call))return
    const end=Math.min(rules.seconds,call.elapsed+dt)
    for(let at=Math.ceil(call.elapsed/rules.pulse)*rules.pulse;at<end;at+=rules.pulse){
      if(g.mode==='survival')g.horde.hear(call.p,rules.noise)
      g.sound('radio')
    }
    call.elapsed=end
    if(end>=rules.seconds-1e-8)finish(g,a,'radio')
    return
  }
  if(r.read.length===2)return
  for(let i=0;i<r.sites.length;i++){
    if(r.read.includes(i)||!atStop(g,a,r.sites[i]))continue
    r.read.push(i)
    clearMemory(a)
    const note=roundNote(a,i)
    g.log(note);g.sound('page')
    const hint=r.read.length===2?'Talk to '+a.name:'Next stop in Crew'
    g.message(note+'  ·  '+hint,7)
    g.onSave()
    break
  }
}

export function roundDistance(g,index){
  return readableDistance(Math.sqrt(dist2(g.p,g.partner.round.sites[index].p)))
}
