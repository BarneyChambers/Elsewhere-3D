import {outfits,rewards} from './professions.js'
import {presets} from './wardrobe/catalogue.js'
import {isWearable} from './infected-gear.js'

export const knownOccupation=id=>typeof id==='string'&&Object.hasOwn(outfits,id)
export const jobCount=Object.keys(outfits).length
export const sightingRange=60
const specialistCount=Object.keys(rewards).length

// One page per occupation, in order of last observation. Keep the visible
// clothing, never the actor, position, route, rolled pockets or stock.
function validEntry(row){
  return Array.isArray(row)&&row.length===4&&
    Number.isSafeInteger(row[0])&&row[0]>0&&
    Number.isInteger(row[1])&&row[1]>=0&&row[1]<=sightingRange&&
    Number.isInteger(row[2])&&(row[2]===0||presets[row[2]-1]?.id===row[2])&&
    (row[3]===null||isWearable(row[3]))
}
export function validOccupationBook(book){
  if(!book||typeof book!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(book)))return false
  const keys=Object.keys(book)
  return keys.length<=jobCount&&keys.every(key=>knownOccupation(key)&&validEntry(book[key]))
}

export function validRecoveries(ids){
  return Array.isArray(ids)&&ids.length<=specialistCount&&new Set(ids).size===ids.length&&
    [...ids].every(id=>typeof id==='string'&&Object.hasOwn(rewards,id))
}

// Only call after an actual transfer. A fallen actor can have left the
// simulation while the same belongings remain. A party mirror, a trade or
// the contents of a bag loaded from an older save cannot attest the source.
export function recoverBonus(g,f,id){
  if(g.serverReplica||g.seatId!=null||g.coopWorld||!g.bag[id]||
    !f.id?.startsWith('drop/')||f.id.startsWith('drop/party/'))return
  const drop=g.drops.find(d=>d.id===f.id),job=drop?.outfit
  if(!job||job!==f.outfit||!['infected','dropped'].includes(drop.kind)||drop.storage||
    rewards[job]?.id!==id||g.occupationRewards?.includes(job))return
  g.occupationRewards=[...(g.occupationRewards??[]),job]
  g.log('Recovered '+outfits[job].rare.name+' · Journal / Infected · '+g.occupationRewards.length+' of '+specialistCount)
}

// Keep print calls this only after validating its frame, then writes both
// the observation and the print in one checkpoint. Online notes are local
// to this visit, just like the player's own camera roll.
export function noteOccupation(g,seen,photo=false){
  if(!knownOccupation(seen?.job))return false
  const {job,range,preset,gear}=seen
  const row=[g.day,range,preset,gear]
  if(!validEntry(row))return false
  const previous=g.occupationBook?.[job]
  const changed=!previous||Object.keys(g.occupationBook).at(-1)!==job||row.some((v,i)=>v!==previous[i])
  if(changed){
    const book={...g.occupationBook}
    delete book[job]
    book[job]=row
    g.occupationBook=book
  }
  if(!photo){
    const count=Object.keys(g.occupationBook).length
    g.message((!previous?'Recorded ':changed?'Updated ':'Already recorded · ')+outfits[job].role+'  ·  Journal / Infected  ·  '+count+' of '+jobCount,3.8)
    g.sound('page')
    if(changed&&!g.serverReplica&&!g.coopWorld)g.onSave()
  }
  return true
}
