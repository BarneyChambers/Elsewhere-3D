import {splitExpiry,validExpiry} from './food/freshness.js'
import {alignPosts} from './relief/book.js'
import {rewindPrivate} from './coop-clock.js'
import {validFabrics} from './wardrobe/recovery.js'
import {splitDyes} from './wardrobe/fabric-stack.js'
import {validateSurvivor} from './survivor-save.js'
import {skies} from './climate.js'
import {items} from './items.js'
import {saveRaidState,clearScar} from './raid-state.js'

// A survivor is personal, even when it belongs to the current simulation
// leader. Only this explicit subset of the world may reach the other seat.
const version=1
const sharedFields=['version','seed','nonce','mode','clock','climateControl','weatherFlow','open','cache',
  'storedExpiry','regrowth','finishedShelves','killed']
const record=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const keys=(v,fields)=>record(v)&&Object.keys(v).length===fields.length&&fields.every(k=>Object.hasOwn(v,k))
const id=k=>typeof k==='string'&&/^[A-Za-z0-9_.,:+/#@|=() ~-]{1,256}$/.test(k)&&k!=='prototype'&&!Object.hasOwn(Object.prototype,k)
const mirror=k=>k.startsWith('drop/party/')
const container=k=>id(k)&&!/^((drop|boot|tour|camp|crew)\/|signal\/box$)/.test(k)&&!k.endsWith('/exchange')&&!k.endsWith('/breadBox')&&
  !/\/interior\/(6|fridge\/\d+)$/.test(k)
const publicStock=(s,k)=>container(k)&&k!==s.mission?.cache&&!Object.hasOwn(s.fridges,k)
const minute=n=>Number.isFinite(n)&&n>=0&&n<=1e9
const sameWorld=(g,s)=>s.seed===g.seed&&s.nonce===g.nonce&&s.mode===g.mode
const select=(o,keep)=>Object.fromEntries(Object.entries(o).filter(([k])=>keep(k)))
const all=(o,check)=>record(o)&&Object.entries(o).every(([k,v])=>id(k)&&check(k,v))
function check(ok){
  if(!ok)throw Error('Invalid multiplayer checkpoint. The previous save is intact.')
}
function validateShared(g,s){
  // Keep reading the original checkpoint shape. The optional swatches
  // belong only to shared container stacks, never to the host's outfit.
  const fabrics=record(s)&&Object.hasOwn(s,'storedFabrics')
  check(keys(s,fabrics?[...sharedFields,'storedFabrics']:sharedFields)&&s.version===version&&sameWorld(g,s)&&minute(s.clock))
  const c=s.climateControl
  check(c===null||g.mode==='explore'&&keys(c,['sky','rate'])&&(c.sky===''||skies.includes(c.sky))&&
    Number.isFinite(c.rate)&&c.rate>=0&&c.rate<=60)
  check(Array.isArray(s.weatherFlow)&&s.weatherFlow.length===2&&s.weatherFlow.every(n=>Number.isFinite(n)&&Math.abs(n)<=65536))
  check(Array.isArray(s.open)&&s.open.every(id)&&new Set(s.open).size===s.open.length)
  check(all(s.killed,(_,at)=>minute(at)))
  check(all(s.cache,(k,bag)=>container(k)&&all(bag,(item,n)=>Object.hasOwn(items,item)&&Number.isSafeInteger(n)&&n>0&&n<=10000)))
  if(fabrics)check(all(s.storedFabrics,(k,rows)=>Object.hasOwn(s.cache,k)&&validFabrics(rows,s.cache[k])))
  check(all(s.storedExpiry,(k,dates)=>Object.hasOwn(s.cache,k)&&all(dates,(item,until)=>
    Object.hasOwn(items,item)&&validExpiry(until,items[item].perish?s.cache[k][item]:0,minute))))
  check(all(s.regrowth,(k,until)=>Object.hasOwn(s.cache,k)&&!Object.keys(s.cache[k]).length&&minute(until)))
  check(all(s.finishedShelves,(k,day)=>Object.hasOwn(s.cache,k)&&k.endsWith('/shelf')&&Number.isSafeInteger(day)&&
    day>0&&day<=1+Math.floor(s.clock/1440)))
}

// Used before committing and after reading a server checkpoint. Validate
// independently, since these two records can have different authors and ages.
export function validateCheckpoint(game,personal,shared){
  if(shared!=null)validateShared(game,shared)
  if(personal===null)return
  check(record(personal)&&sameWorld(game,personal)&&personal.outfit&&personal.slot===undefined&&personal.prints===undefined)
  validateSurvivor(personal,game.seed)
  check(record(personal.fridges)&&record(personal.finishedShelves)&&record(personal.harvest)&&
    record(personal.storedExpiry)&&record(personal.killed)&&Array.isArray(personal.closed)&&personal.closed.every(id))
  check(!personal.drops.some(f=>mirror(f.id))&&
    ![personal.cache,personal.storedExpiry,personal.storedFabrics||{}].some(o=>Object.keys(o).some(mirror)))
}

export function checkpoint(g,leader){
  const s=g.snapshot(),dirty=leader?null:g.coopDirty
  const scope=k=>publicStock(s,k)
  const personalKey=k=>!mirror(k)&&(!scope(k)||dirty?.stock.has(k))
  const doors=new Set(s.open)
  const personal=g.dead||s.health<=0?null:{
    ...s,cache:select(s.cache,personalKey),storedExpiry:select(s.storedExpiry,personalKey),
    storedFabrics:select(s.storedFabrics||{},personalKey),
    harvest:{...s.harvest,regrowth:select(s.harvest.regrowth,personalKey)},
    finishedShelves:select(s.finishedShelves,personalKey),
    drops:s.drops.filter(f=>!mirror(f.id)),
    killed:leader?select(s.killed,k=>!id(k)):s.killed,
    open:s.open.filter(k=>!id(k)||dirty?.doors.has(k)),
    closed:[...dirty?.doors||[]].filter(k=>!doors.has(k))
  }
  if(personal){
    delete personal.prints
    delete personal.occupationBook
    delete personal.occupationRewards
    delete personal.slot
  }
  const shared=leader?{
    version,seed:s.seed,nonce:s.nonce,mode:s.mode,clock:s.clock,climateControl:s.climateControl??null,
    weatherFlow:s.weatherFlow,open:s.open.filter(id),killed:select(s.killed,id),
    cache:select(s.cache,scope),storedExpiry:select(s.storedExpiry,k=>scope(k)&&Object.hasOwn(s.cache,k)),
    regrowth:select(s.harvest.regrowth,scope),finishedShelves:select(s.finishedShelves,scope)
  }:undefined
  if(shared&&s.storedFabrics){
    const colours=select(s.storedFabrics,k=>scope(k)&&Object.hasOwn(shared.cache,k))
    if(Object.keys(colours).length)shared.storedFabrics=colours
  }
  validateCheckpoint(g,personal,shared)
  // Game.snapshot() deliberately reuses live inventory and actor references.
  // Keep pending writes independent of later play, including travel saves.
  return structuredClone(leader?{personal,shared}:{personal})
}

function localChanges(s){
  return {stock:new Set(Object.keys(s.cache).filter(k=>publicStock(s,k))),doors:new Set([...s.open,...s.closed])}
}

// Shared rows already use the leader's calendar. Align the private seat
// before installing those rows, including on a live change of authority.
export function adoptRoomClock(g,clock,previous){
  if(clock<g.clock){
    rewindPrivate(g,clock,previous,publicStock)
    const day=1+Math.floor(clock/1440)
    if(g.clock>=day*1440)for(const k in g.finishedShelves)
      g.finishedShelves[k]=Math.min(g.finishedShelves[k],day)
    if(g.stats.broadcast!==undefined)g.stats.broadcast=Math.min(g.stats.broadcast,Math.floor(clock/360))
  }
  g.clock=clock
  if(g.postRun)alignPosts(g)
}

// Private stock rows send quantities. A withdrawal leaves the newest
// portions in place. A refill with unknown dates must not inherit a
// previous harvest's batches. Actual pickups carry the leader's receipt.
export function remainingDates(dates,before,after){
  if(!dates)return
  let left
  for(const [item,expiry] of Object.entries(dates)){
    const total=before?.[item],n=after[item]
    if(n&&n<=total)(left??={})[item]=splitExpiry(expiry,total,total-n).left
  }
  return left
}

// Both a private checkpoint and an immediate solo export use Game.snapshot.
// The displayed guards carry poses only. Save the visitor's complete local
// groups and retire confirmed deaths on the copy, leaving live play alone.
export function guestRaids(local,killed){
  if(!local)return
  const copy={raids:saveRaidState(local),killed}
  retireRaids(copy)
  return copy.raids
}

// A newer leader checkpoint can know the fate of a resident who was
// still standing in the other seat's private save. Never keep both the
// living record and its death, including a remembered off-screen injury.
function retireRaids(g){
  const killed=id=>Object.hasOwn(g.killed,id)
  const escape=g.traffic?.escape
  if(escape&&killed('driver/'+escape.id)&&g.traffic.retireGetaway(escape.id))g.reindex(false)
  if(g.roadLife)g.roadLife.agents=g.roadLife.agents.filter(a=>!a.getaway||!killed('driver/'+a.id))
  const r=g.raids
  if(!r)return
  if(r.shared){
    for(const id of r.shared.scars.keys())if(killed(id))clearScar(r.shared,id)
    for(const a of r.actors.values())if(a.hp>0&&killed(a.id)){
      a.hp=0;a.state='dead';a.deathAt=g.time
    }
  }else{
    for(const group of r.groups)group.members=group.members.filter(a=>!killed(a.id))
    r.groups=r.groups.filter(group=>group.members.length)
    r.scars=r.scars.filter(([id])=>!killed(id))
    if(!r.groups.length&&!r.scars.length)delete g.raids
  }
}

// A follower can act beyond the leader's streamed area. Keep those changes
// until a live row replaces them. In a conflict a take must not refill a bag.
function merge(g,shared,dirty,live){
  const s=structuredClone(shared)
  adoptRoomClock(g,s.clock)
  const open=new Set(s.open),old=g.space?.open||new Set(g.open)
  for(const set of [dirty?.doors,live?.doors])if(set)for(const k of set){
    if(old.has(k))open.add(k)
    else open.delete(k)
  }
  for(const k of old)if(!id(k))open.add(k)
  if(g.space){
    g.space.open=open
    g.navVersion++
  }else g.open=[...open]
  for(const [k,stock] of Object.entries(s.cache)){
    if(!publicStock(g,k)||live?.stock.has(k))continue
    let bag=stock,dates=s.storedExpiry[k]
    if(dirty?.stock.has(k)&&Object.hasOwn(g.cache,k)){
      const dyes=s.storedFabrics?.[k]
      bag={}
      for(const [item,total] of Object.entries(stock)){
        const n=Math.min(g.cache[k][item]||0,total)
        if(!n)continue
        bag[item]=n
        if(n<total&&dyes?.[item])dyes[item]=splitDyes(dyes[item],total,total-n).left
      }
      dates=remainingDates(dates,stock,bag)
    }
    g.cache[k]=bag
    const colours=select(s.storedFabrics?.[k]??{},item=>Object.hasOwn(bag,item))
    if(Object.keys(colours).length)(g.storedFabrics??={})[k]=colours
    else if(g.storedFabrics)delete g.storedFabrics[k]
    if(dates)g.storedExpiry[k]=dates
    else delete g.storedExpiry[k]
    if(s.regrowth[k]!==undefined)g.harvest.regrowth[k]=s.regrowth[k]
    else if(!dirty?.stock.has(k)||Object.keys(bag).length)delete g.harvest.regrowth[k]
    if(s.finishedShelves[k])g.finishedShelves[k]=s.finishedShelves[k]
  }
  Object.assign(g.killed,s.killed)
  retireRaids(g)
  if(g.injuredInfected)for(const key in s.killed)delete g.injuredInfected[key]
  // Do not resurrect an actor from the other player's older personal save.
  g.enemies=g.enemies.filter(z=>z.hp<=0||!Object.hasOwn(g.killed,z.id))
  if(s.climateControl)g.climateControl=s.climateControl
  else delete g.climateControl
  g.weatherFlow=s.weatherFlow
  if(g.space)g.localWeather=null
}

export function restoreCheckpoint(game,personal,shared){
  validateCheckpoint(game,personal,shared)
  if(!personal)return null
  const saved=structuredClone(personal)
  if(shared)merge(saved,shared,localChanges(saved))
  delete saved.closed
  return validateSurvivor(saved,game.seed)
}

// A fresh character inherits the world before generation. On handoff the
// existing character and every live interaction newer than the save survive.
export function applyShared(g,shared,personal){
  if(!shared)return
  validateCheckpoint(g,personal??null,shared)
  if(personal)g.coopDirty=localChanges(personal)
  merge(g,shared,g.coopDirty,g.coopLive)
  g.coopLive?.doors.clear()
  g.coopLive?.stock.clear()
}
