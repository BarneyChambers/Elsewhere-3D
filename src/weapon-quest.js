import {dist2} from './geo.js'
import {guns} from './field-kit.js'
import {relativePlace} from './map-bearing.js'
import {blades} from './melee-kit.js'
import {homeEntry,toolChance} from './stock/equipment.js'
import {surfaceEquipment} from './stock/locations.js'
import {reachRadius,withinReach} from './vicinity.js'
import {relayCache} from './arrival.js'
import {relayStages,relayShipment} from './mission-rules.js'
import {keyName} from './key-bindings.js'

export const weaponSteps=['Find a melee weapon','Find a gun']
const eligible=g=>g.mode==='survival'&&!g.testKit&&!g.benchmark

// These are personal milestones, even when another survivor shares the loot.
// Search previews and rejected transfers never pass through this hook.
export function foundWeapon(g,slot,restoring=false){
  if(slot!=='blade'&&slot!=='gun'||!eligible(g))return
  const key=slot==='blade'?'foundMelee':'foundGun'
  if(g.stats[key])return
  g.stats[key]=true
  if(restoring||g.mission?.phase>=relayStages.defend)return
  if(g.stats.foundMelee&&g.stats.foundGun){
    g.log('Before nightfall · Found a melee weapon and a gun.')
    g.message('Before nightfall complete · Take ammo and find shelter',5,'weapons')
  }else if(slot==='blade'){
    g.message('Melee weapon found · Next, find a gun',3.5,'weapons')
  }
}

// Cache the shortlist, never the contents. The HUD asks every frame while
// the map, streaming and co-op can all change the available stops.
const leads=new WeakMap()
function candidates(g){
  const prior=leads.get(g)
  if(prior?.space===g.space&&prior.version===g.navVersion&&dist2(g.p,prior.p)<16**2&&
    prior.until>g.time)return prior.list
  const list=g.space.nearby(g.p,'containers',320).filter(f=>
    !f.reserve&&!f.vehicle&&(!f.military||f.military==='arms')&&surfaceEquipment(f))
  leads.set(g,{list,space:g.space,version:g.navVersion,p:g.p.slice(),until:g.time+2})
  return list
}

function hasWeapon(bag,gun){
  for(const k in bag)if(bag[k]>0&&(gun?Object.hasOwn(guns,k):k==='sword'||Object.hasOwn(blades,k)))return true
  return false
}

// Vicinity can show an entire trunk without opening it. Remember misses
// for this survivor while the fitting is loaded, without spending a search.
const misses=new WeakMap()
export function observeVicinity(g,rows){
  if(!eligible(g)||g.stats.foundMelee)return
  for(const {f,bag} of rows){
    if(!surfaceEquipment(f)||hasWeapon(bag,false))continue
    if(!misses.has(g))misses.set(g,new WeakSet())
    misses.get(g).add(f)
  }
}

// Only signed issue points and a confirmed shipment can promise a gun.
// A household is a search lead. Don't open it or reveal a private safe.
function lead(g,gun){
  const m=g.mission,missed=misses.get(g)
  let best,limit=Infinity
  if(gun&&m?.cachePos&&m.cache&&!m.claimed){
    const distance=dist2(g.p,m.cachePos),close=distance<=reachRadius**2
    const parcel=(close||m.shipment==null)&&relayCache(g.space,g)
    const armed=g.cache[m.cache]?hasWeapon(g.cache[m.cache],true):m.shipment??(parcel&&relayShipment(parcel))
    if(armed&&(!close||parcel)){
      best={...parcel,id:m.cache,p:m.cachePos,name:m.cacheName||'Relay supplies'}
      // Prefer a nearby signed armoury over returning to the radio trail.
      limit=Math.max(60**2,distance)
    }
  }
  for(const f of candidates(g)){
    const inside=f.room&&f.room===g.room?.id
    if(!inside&&g.space.blocked.has(f.room))continue
    const known=g.cache[f.id]
    let distance=inside?0:dist2(g.p,f.p)
    if(distance>=limit)continue
    if(known){
      if(!hasWeapon(known,gun))continue
    }else if(!f.military){
      if(gun){
        if(f.issue!=='police'&&f.issue!=='sporting')continue
      }else if(missed?.has(f))continue
      else if(f.issue!=='rescue'){
        if(f.issue)continue
        // Rank by walking distance per chance of a find. This favours
        // home entrances over the much lower odds on most shop shelves.
        distance/=toolChance(f)**2
      }
    }
    if(distance<limit){best=f;limit=distance}
  }
  for(const f of g.drops){
    const distance=dist2(g.p,f.p)
    if(distance>=limit||distance>18**2||f.story||Math.abs(g.y-f.y)>2.1)continue
    if((f.kind==='infected'||f.kind==='raider')&&hasWeapon(g.cache[f.id],gun)){
      best=f;limit=distance
    }
  }
  return best
}

function directions(g,f,gun){
  const outside=f.room&&g.room?.id!==f.room
  const room=outside&&g.space.room(f.p)
  const p=room?.door&&room.id===f.room?room.door:f.p
  const home=homeEntry(f)
  const building=f.issue==='police'?'Police station':f.issue==='sporting'?'Gun shop':
    f.issue==='rescue'?'Fire station':''
  const issue=f.issue&&f.issueName
  let place=outside?room?.name||f.name:issue||f.name
  if(outside&&building&&!place?.toLowerCase().includes(building.toLowerCase()))
    place=place?building+' · '+place:building
  let action
  if(outside){
    if(dist2(g.p,p)<3.5**2)action=g.space.open.has(f.room)?'Go inside':'Face the door · '+keyName('use')+' Open'
    else if(home)action='Check the trunk or bag by the door'
    else if(issue)action='Look for the '+issue.toLowerCase()
    else action='Search the shelves and workbenches'
  }else if(withinReach(g,f,g.room)){
    const take=gun?(g.cache[f.id]&&!g.cache[f.id].ammo?'Take the gun':'Take gun and ammo'):
      home?'Check the trunk or bag':'Check for a melee weapon'
    action=keyName('quickPack')+' · Vicinity · '+take
  }else if(home)action='Approach the trunk or bag by the door'
  else if(issue)action='Move closer to the '+issue.toLowerCase()
  else action=gun?'Get close to collect the gun and ammo':'Move closer to search'
  const bearing=relativePlace(g.p,p)
  return {p,source:f.id,place,bearing,action,hint:[place,bearing,action].join(' · ')}
}

export function weaponQuest(g){
  if(!eligible(g)||g.mission?.phase>=relayStages.defend)return
  const {foundMelee,foundGun}=g.stats
  if(foundMelee&&foundGun)return
  const f=lead(g,foundMelee)
  const step=foundMelee?1:0
  return {kind:'weapon',step,title:weaponSteps[step],
    ...(f?directions(g,f,foundMelee):{hint:foundMelee?'Look for a police locker or gun shop':'Search home entrances or fallen infected'})}
}
