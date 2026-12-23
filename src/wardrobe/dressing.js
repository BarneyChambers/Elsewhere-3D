import {offerAction} from '../action-bar.js'
import {hash} from '../geo.js'
import {change,items} from '../items.js'
import {roomFor} from '../packing.js'
import {uniformStock} from '../stock/workwear.js'
import {obstructingGear,wornSlots} from './loadout.js'
import {takeFabric,removeDyes} from './recovery.js'
import {firstDye,dyeKey} from './fabric-stack.js'

// Only use documented garments from one real source. Do not include a
// worker's pocket contents, loose rewards or a second hat in a staff drawer.
export function outfitPieces(fabrics,bag){
  const equip={}
  for(const id in fabrics){
    const slot=items[id]?.slot
    if(!bag[id]||!wornSlots.includes(slot)||equip[slot]||obstructingGear(equip,id,slot))continue
    equip[slot]=id
  }
  return Object.values(equip)
}

// Each confirmation describes an exact set and its dyes. The authoritative
// game recomputes the contents, fit and capacity when the action arrives.
export function outfitPlan(g,f,bag){
  const fabrics=g.storedFabrics?.[f.id]??(f.workwear&&!Object.hasOwn(g.cache,f.id)&&uniformStock(f,g.seedInt))
  if(!fabrics)return
  const ids=outfitPieces(fabrics,bag).filter(id=>g.equip[items[id].slot]!==id)
  if(ids.length<2)return
  const equip={...g.equip},delta={}
  let replacements=0,mass=0
  for(const id of ids){
    const {slot,weight}=items[id]
    if(equip[slot])replacements++
    equip[slot]=id
    delta[id]=1
    mass+=weight
  }
  const key=hash(JSON.stringify(ids.map(id=>[id,fabrics[id].color,fabrics[id].pattern,g.equip[items[id].slot]]))).toString(36)
  return {key,ids,equip,mass,replacements,reason:roomFor(g,delta,equip)}
}

// One capacity check precedes one inventory change. A shirt can go on
// with a jacket that makes space for what the player was wearing before.
export function putOnSet(g,f,key){
  const bag=g.cache[f.id],plan=bag&&outfitPlan(g,f,bag)
  if(!plan||plan.key!==key){g.message('Outfit changed · check the pieces');return 0}
  if(plan.reason){g.message(plan.reason);return 0}
  const {ids,equip}=plan
  if(g.coopWorld?.requestLoot(f,plan,1,'outfit'))return 0
  for(const id of ids){
    change(bag,id,-1)
    change(g.bag,id,1)
    takeFabric(g,f.id,id,1,true)
    offerAction(g,id)
  }
  g.equip=equip
  g.sound('wear')
  g.message('Equipped '+ids.length+' pieces'+(plan.replacements?' · previous gear in pack':''))
  g.cleanDrop(f)
  return ids.length
}

// The private room sends a compact selection of the occupied slots. The
// leader derives each ID from its own stock, including held reservations,
// and can refuse the whole change if one piece has already gone.
const sourceKey=(ids,fabrics)=>hash(JSON.stringify(ids.map(id=>[id,fabrics[id].color,fabrics[id].pattern])))>>>0
const bit=id=>2**wornSlots.indexOf(items[id].slot)
export const maxSelection=2**wornSlots.length-1
export function requestedSet(fabrics,{ids,key}){
  const swatches=Object.fromEntries(ids.map(id=>[id,firstDye(fabrics[id])]))
  const selection=ids.reduce((n,id)=>n+bit(id),0)
  return {selection,swatches,stamp:sourceKey(ids,swatches),key}
}
export function confirmedPieces(bag,fabrics,request){
  const {selection,stamp}=request
  const ids=outfitPieces(fabrics,bag).filter(id=>Math.floor(selection/bit(id))%2)
  if(ids.length<2||ids.reduce((n,id)=>n+bit(id),0)!==selection)return
  if(sourceKey(ids,fabrics)===stamp)return ids
}

// A receipt can arrive after leaving a building, or after the guest has
// filled their pack. Store the entire paid set together if it no longer fits.
export function receiveSet(g,f,{swatches,key}){
  const bag=g.cache[f.id]??={}
  let rows=g.storedFabrics[f.id]??={}
  for(const id in swatches){
    bag[id]??=1
    if(!rows[id]||dyeKey(rows[id])!==dyeKey(swatches[id]))rows[id]=swatches[id]
  }
  if(putOnSet(g,f,key))return
  const loose={}
  for(const id in swatches){
    loose[id]=1
    change(bag,id,-1)
    rows=removeDyes(rows,id,(bag[id]||0)+1,1)
  }
  if(rows)g.storedFabrics[f.id]=rows
  else delete g.storedFabrics[f.id]
  g.cleanDrop(f)
  const drop=g.addDrop(g.p,'dropped',null,loose)
  g.storedFabrics[drop.id]=swatches
  g.message('Your gear changed · outfit left together at your feet')
}
