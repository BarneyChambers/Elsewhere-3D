import {validateGroup} from '../src/shared-state.js'

// The capture shares actor objects across the whole message. Keep an
// independent JSON save per seat but encode each shared actor only once.
function encodePlayer(player,cache){
  if(!cache||!player.enemies?.length)return JSON.stringify(player)
  const {enemies,...rest}=player
  const rows=enemies.map(z=>{
    let text=cache.get(z)
    if(!text){text=JSON.stringify(z);cache.set(z,text)}
    return text
  })
  return JSON.stringify(rest).slice(0,-1)+',"enemies":['+rows.join(',')+']}'
}

export function prepareCheckpoint(game,personal,shared){
  const roles=Object.keys(personal)
  if(!roles.length)throw Error('Invalid world membership.')
  validateGroup(game,personal,shared)
  const cache=roles.length>1?new WeakMap():null,rows={}
  for(const role of roles){
    const player=personal[role]
    rows[role]=player===null?null:{outfit:player.outfit,text:encodePlayer(player,cache)}
  }
  return {rows,sharedText:JSON.stringify(shared)}
}
