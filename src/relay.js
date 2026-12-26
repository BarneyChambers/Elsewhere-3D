import {missionRules,relayParts as parts,relayStages,relayDefence,relayShipment} from './mission-rules.js'
import {keyName} from './key-bindings.js'
import {add,sub,unit,facing,dist,dist2,dot,random,hash,heading,readableDistance} from './geo.js'
import {withinReach} from './vicinity.js'
import {clearOfStation,connectRelay} from './arrival.js'
import {exitRoute,hasRider} from './vehicle-access.js'
import {isBike} from './cycles/catalogue.js'
import {dismountParty} from './cycles/access.js'

const relay=missionRules.relay
const describe=ids=>ids.map(id=>relay.parts[id].request).join(' and ')

// A spare stays in the mast's service panel. It can power this relay, but
// cannot be taken away, sold, or used to refill the torch.
function supplies(g){
  const m=g.mission
  const missing=parts.filter(id=>!g.bag[id]&&!m.spares?.[id])
  const stash=g.cache[m.cache]
  const cached=m.cache&&m.cachePos?missing.filter(id=>!stash||stash[id]):[]
  return {missing,cached,p:cached.length?m.cachePos:m.tower}
}

// Walking distance in metres on the local map. Switching regions never
// silently abandons the objective the player is working on.
const radioRange=relay.radioRange
export function remoteSignal(g,plan){
  if(g.mode!=='survival'||g.flight||g.mission?.phase>=relayStages.complete)return null
  const m=g.mission
  const p=m?.phase<relayStages.defend?(plan||supplies(g)).p:m?.tower
  if(p&&dist2(g.p,p)<=radioRange**2)return null
  return {p,retune:!m||m.phase<relayStages.defend}
}

// A pin can be in radio range but cut off by a canal or a courtyard.
// Honour the retry offered at landing without hiding the current HUD goal.
export function journalSignal(g){
  const remote=remoteSignal(g)
  if(!remote&&g.relayConnected===false&&g.mode==='survival'&&!g.flight&&g.mission?.phase<relayStages.defend)
    return {retune:true}
  return remote
}

export const holdingSignal=g=>dist2(g.p,g.mission.tower)<relayDefence.radius**2

export function relayGoal(g){
  const m=g.mission,plan=m?.phase<relayStages.defend&&supplies(g)
  const remote=remoteSignal(g,plan)
  if(m?.phase===relayStages.defend){
    // The simulation admits all distances strictly below 41 m. Show
    // completed metres here so the last metre inside never reads as out.
    const metres=Math.floor(dist(g.p,m.tower)),limit=relayDefence.radius-1
    const range=holdingSignal(g)?'Stay within '+limit+' m':'Paused · Return within '+limit+' m'
    const locate=remote?' · '+keyName('journal')+' to locate':''
    return {title:'Hold the signal',hint:Math.ceil(m.timer)+' s left · '+range+locate,...(!remote&&{p:m.tower,metres})}
  }
  if(remote)return {title:m?'Relay out of range':'Find a signal',
    hint:keyName('journal')+(remote.retune?'  ·  Tune a local relay':'  ·  Locate the active relay')}
  if(!plan)return
  const {missing,cached,p}=plan
  if(!missing.length)return {title:'Restore the relay',hint:'Install the fuse and battery',p}
  if(cached.length){
    const rest=missing.filter(id=>!cached.includes(id))
    return {title:'Collect '+describe(cached),hint:(m.cacheName||'Relay supplies')+
      (rest.length?' · Mast has '+describe(rest):''),p}
  }
  return {title:'Recover '+describe(missing),hint:keyName('use')+'  ·  Mast service panel  ·  '+keyName('journal')+' for details',p}
}

// Only the journal needs this search. Keep the HUD focused on a guaranteed
// source even when the player's own parts are locked away or out of reach.
function storedPart(g,id){
  let nearest=Infinity,location=''
  function consider(f,name=f.name,key=f.id){
    if(!g.cache[key]?.[id])return
    const d=dist(g.p,f.p)
    if(d>=nearest||d>radioRange)return
    nearest=d
    const octant=Math.round(heading(sub(f.p,g.p))*4/Math.PI)
    const direction=['N','NE','E','SE','S','SW','W','NW'][(octant+8)%8]
    location=name+' ('+(d<1?'here':readableDistance(d)+' '+direction)+')'
  }
  for(const f of g.drops)if(f.kind==='dropped')consider(f)
  for(const f of g.structures)if(f.storage)consider(f)
  for(const car of Object.values(g.vehicles))consider(car,'Car boot','boot/'+car.id)
  for(const camper of Object.values(g.caravans))consider(camper,'Caravan')
  if(g.partner?.joined)consider(g.partner,g.partner.name+'’s pack')
  return location
}

export function relayNote(g){
  if(g.mode!=='survival'||g.flight||g.mission?.phase!==relayStages.collect)return ''
  const {missing,cached}=supplies(g)
  const lines=[]
  if(cached.length)lines.push('Collect '+describe(cached)+' from '+(g.mission.cacheName||'the marked supplies')+'.')
  const rest=missing.filter(id=>!cached.includes(id))
  if(rest.length){
    for(const id of rest){
      const source=storedPart(g,id)
      if(source)lines.push(relay.parts[id].name+' · '+source+'.')
    }
    lines.push('The mast has '+describe(rest)+'. Press '+keyName('use')+' at the mast to open the service panel. Its spares stay there. Press '+keyName('use')+' again to start the broadcast.')
  }
  return lines.join(' ')
}

export function checkSupplies(g){
  const m=g.mission
  if(g.mode!=='survival'||!m)return
  // Older retuned saves could contain explicit undefined fields, which
  // are invalid in native world files.
  if(Object.hasOwn(m,'cache')&&!m.cache){delete m.cache;delete m.cachePos;delete m.cacheName}
  if(m.phase>=relayStages.defend)return
  const {missing,p}=supplies(g)
  // Clear a route to the old objective only. Keep unrelated player pins.
  const previous=p===m.tower?m.cachePos:m.phase===relayStages.ready&&m.tower
  if(g.marker&&previous&&dist2(g.marker,previous)<.04){
    g.marker=g.route=g.directions=null
  }
  if(m.phase===relayStages.ready){
    m.secured=true
    if(missing.length){
      m.phase=relayStages.collect
      g.message('Relay still needs '+describe(missing))
    }
  }else if(!missing.length){
    m.phase=relayStages.ready
    g.message('Relay supplies secured · Fuse and battery',3.35,'relay')
    if(!m.secured)g.log('Restore the relay at the red beacon.')
    m.secured=true
  }
}

export function relayPrompt(g){
  if(g.mode==='survival'&&g.mission.phase===relayStages.defend)return null
  if(g.mode==='survival'&&g.mission.phase===relayStages.answer)return 'Answer the broadcast'
  if(g.mode==='survival'&&g.mission.phase<relayStages.defend){
    const {missing,cached}=supplies(g)
    if(!missing.length)return 'Install parts and start broadcast'
    if(!cached.length)return 'Open mast service panel'
  }
  return 'Tune emergency radio'
}

export function installRelay(g){
  const m=g.mission,{missing,cached}=supplies(g)
  if(cached.length){
    g.message('Collect '+describe(cached)+' from '+(m.cacheName||'the marked supplies'))
    return false
  }
  if(missing.length){
    if(dist2(g.p,m.tower)>3.47**2){
      g.message('Recover '+describe(missing)+' at the mast')
      return false
    }
    // Opening the panel is a separate interaction so it never starts a
    // defence unexpectedly. Always take the marked supplies first.
    m.spares??={}
    for(const id of missing)m.spares[id]=true
    g.checkMission()
    g.message('Found '+describe(missing)+' in the mast · Interact again to start broadcasting',5)
    g.sound('radio')
    return false
  }
  for(const id of parts)if(!m.spares?.[id])g.give(id,-1)
  delete m.spares
  m.phase=relayStages.defend
  return true
}

function mastSite(g,r,forward){
  const s=g.space
  let reserve
  for(let i=0;i<36;i++){
    const dir=i<24?facing(g.camYaw+r(-.61,.61)):facing(r(-Math.PI,Math.PI))
    const q=s.safeSpot(add(g.p,dir,r(80,132)),2.31,true,14)
    if(!q||!clearOfStation(s,q))continue
    // Keep the mast clear of the highway and reject steep cuts.
    const h=s.height(q)
    if([[1,0],[-1,0],[0,1],[0,-1]].some(v=>{
      const side=add(q,v,1.26)
      return !s.get(side)||s.water(side)||Math.abs(s.height(side)-h)>.42
    }))continue
    const road=s.road(q)
    if(!road||road.d>8.4)return q
    if(!reserve&&road.d>5.4)reserve=q
  }
  if(reserve)return reserve
  const last=s.safeSpot(add(g.p,forward,47),1.5,true,40)
  if(last&&clearOfStation(s,last))return last
}

// A street cabinet can be outdoors and dry but still hidden behind its
// own geometry. Check the same standing-height reach used by E and Tab.
function accessible(space,f){
  for(let i=0;i<12;i++){
    const p=add(f.p,facing(i*Math.PI/6),1.6)
    if(!space.get(p)||space.water(p)||space.room(p))continue
    const y=space.ground(p)
    if(!space.solid(p,y,.36)&&withinReach({space,p,y},f))return true
  }
  return false
}

// A player facing the radio can be closer to the cabinet than the usual
// drop distance. Keep the parcel on the same side and test the loot ray.
export function relayReward(g){
  const a=g.space
  let spot=g.p
  for(const step of [0,1,-1,2,-2,3,-3,4]){
    const p=add(g.p,facing(g.yaw+step*Math.PI/4),.72)
    if(!a.get(p)||a.water(p,g.y))continue
    const y=a.ground(p,g.y)
    if(Math.abs(y-g.y)>.5||a.solid(p,y,.28,.7)||!withinReach(g,{p,y:y+.12}))continue
    spot=p
    break
  }
  return g.addDrop(spot,'cache',null,{...relay.reward})
}

export function siteRelay(g,origin){
  const s=g.space,previous=g.mission
  const forward=facing(g.camYaw),r=random(hash(g.seed,g.nonce))
  const tower=mastSite(g,r,forward)
  if(!tower)return false
  // A searched cache keeps its contents and the bonus is never issued
  // twice. Until both parts are found the journal points to local loot.
  const claimed=previous&&(previous.claimed||Object.hasOwn(g.cache,previous.cache))
  const equipped=parts.every(id=>g.bag[id])
  let cache
  if(!claimed&&!equipped){
    const score=f=>dist(f.p,g.p)+(1-dot(forward,unit(sub(f.p,g.p))))*28
    // A marked relief shipment can be in roadside cargo or luggage. When
    // there is no suitable site, place its own case beside a safe route.
    const post=f=>g.postcard==='broadcast'&&f.post&&!f.room
    cache=s.nearby(g.p,'containers',75).filter(f=>(relayShipment(f)||post(f))&&
      !Object.hasOwn(g.cache,f.id)&&dist2(f.p,g.p)>5**2&&!s.water(f.p))
      .sort((a,b)=>score(a)-score(b)).find(f=>accessible(s,f))
    if(!cache){
      const p=s.safeSpot(add(g.p,forward,11),.44,true,24)||s.safeSpot(g.p,.44,true,70)
      if(!p)return false
      cache={p,kind:relay.fallback,id:'signal/box',name:'Relay supplies',y:s.height(p)+.4}
    }
  }
  // A failed tune must leave the old broadcast, piles, route and marker
  // intact. Stage only the candidate mission and its reserved case.
  const drops=previous?.cache==='signal/box'&&!Object.hasOwn(g.cache,previous.cache)?
    g.drops.filter(d=>d.id!==previous.cache):g.drops.slice()
  if(cache?.id==='signal/box')drops.push(cache)
  const mission={phase:equipped?relayStages.ready:relayStages.collect,tower,y:s.height(tower),timer:relayDefence.seconds,claimed:!!claimed,
    ...(cache&&{cache:cache.id,cachePos:cache.p,shipment:relayShipment(cache),
      cacheName:cache.post?cache.name:cache.id==='signal/box'?'Relay supplies':'Relay supplies · '+(cache.name||'Cargo')}),
    ...((previous?.secured||equipped)&&{secured:true})}
  const plan={mission,drops}
  if(origin&&!connectRelay(g,plan,origin))return false
  if(previous&&g.marker&&[previous.cachePos,previous.tower].some(p=>p&&dist2(g.marker,p)<.04)){
    g.marker=g.route=g.directions=null
  }
  g.drops=plan.drops
  g.mission=mission
  return true
}

// A seated survivor occupies a solid vehicle. Probe from the same dry
// landing as a normal exit, without moving either occupant.
function radioOrigin(g){
  if(!g.driving)return g
  const v=g.vehicles[g.driving]
  if(!v)return
  const pair=hasRider(g,v)
  const p=(isBike(v)?dismountParty(g,v,null,pair):exitRoute(g,v,{pair}))?.p
  if(p)return {p,y:g.space.ground(p,v.y)}
}

export function retune(g){
  if(!journalSignal(g)?.retune||g.dead)return false
  const origin=radioOrigin(g)
  if(!origin||g.swimming||!siteRelay(g,origin)){
    g.message('No clear route to the relay. Try tuning from open ground on land.',4)
    return false
  }
  g.relayConnected=true
  g.reindex()
  g.updateContext()
  g.log('Tuned to a local relay near '+(g.street||g.town)+'.')
  g.sound('radio')
  g.message('Local signal found · '+g.objective().title,4)
  g.onSave()
  return true
}
