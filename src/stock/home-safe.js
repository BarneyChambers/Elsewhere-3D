import {hash,random,roll} from '../geo.js'

// One draw for the entire address, independent of furnishings, skill and
// search order. A ground-floor flat can qualify. An apartment lobby, shop,
// split-level extension, guest room and upstairs landing cannot.
const dwellings=new Set(['house','detached','semidetached_house','terrace','residential','apartments'])
export const safeChance=1/20
export const safePistols=['fw020','fw020','fw011','fw004']
export const safeRounds=[6,10]
export function wantsSafe(room){
  if(room.store||room.level||room.propertyId||room.hall||room.campus||room.abbey||room.subdivision)return false
  return dwellings.has(room.installation?.building)&&roll(room.salt,6381)<safeChance
}
export function homeSafe(f){
  return f.fitting==='gunSafe'&&f.kind==='gunSafe'&&typeof f.room==='string'&&f.id===f.room+'/interior/gunSafe/1'&&
    !f.storage&&!f.metro&&!f.reserve&&!f.pickup&&!f.stall&&!f.vehicle
}
export function safeStock(f,seed){
  const r=random(hash(f.id+'/sidearm',seed))
  return {[r.pick(safePistols)]:1,ammo:r.int(...safeRounds)}
}
