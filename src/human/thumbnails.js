import {profileNames,styleOptions} from '../../Elsewhere/characters/appearance.js'

// The order is part of the offline sprite sheet. Rebuild the WebP whenever
// profile recipes or style choices change. The runtime owns all loading.
export const tileColumns=8
export const tileSize=128
const seeds=Object.freeze({
  Civilian:345,Athlete:374,Lean:364,Heavy:405,Elder:319,Officer:306,
  Medic:302,Builder:338,Soldier:331,Office:393,Punk:310
})
export const profileSeed=name=>Object.hasOwn(seeds,name)?seeds[name]:undefined
const order=['profile','hair','brows','lashes','beard','top','bottom','outer','feet','hat']
export const thumbnailTiles=Object.freeze(order.flatMap(group=>
  (group==='profile'?profileNames:styleOptions[group]).map(id=>Object.freeze({group,id}))))
export const tileIndex=(group,id)=>thumbnailTiles.findIndex(t=>t.group===group&&t.id===id)
