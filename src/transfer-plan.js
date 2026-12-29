import {needsRelayPart} from './mission-rules.js'
import {autoWear,items,weight} from './items.js'
import {fits,packingAfter,roomFor} from './packing.js'
import {packAt} from './food/freshness.js'
import {phrase} from './message-format.js'
import {shoppingPlan} from './shopping.js'
import {wornSlots} from './wardrobe/loadout.js'

export const transferLimit=10000
export const validAmount=n=>Number.isSafeInteger(n)&&n>=1&&n<=transferLimit
// Exact single takes can wear an item immediately. Bulk pickups and
// stacks of two or more must fit as cargo, even with an empty wear slot.
export function moveProjection(g,source,id,n,deposit=false){
  g=packAt(g)
  const wear=!deposit&&n===1&&autoWear(g,id,source)
  const equip=wear?{...g.equip,[items[id].slot]:id}:g.equip
  return {...packingAfter(g,{[id]:deposit?-n:n},equip),wear}
}
export function transferPlan(g,source,contents,id,deposit=false,budget){
  const blocked=reason=>({available:0,max:0,reason})
  if(!source||!contents||!Object.hasOwn(items,id))return blocked('Source unavailable')
  if(deposit&&!source.storage)return blocked('This container cannot store items')
  g=packAt(g)
  const available=(deposit?g.bag:contents)[id]
  if(!Number.isSafeInteger(available)||available<1)return blocked('Item no longer available')
  let max=Math.min(available,transferLimit),reason=available>transferLimit?'Move up to '+transferLimit+' at once':''
  if(deposit){
    if(id===g.loan){
      const free=Math.max(0,available-(g.loanCount??1))
      if(free<max){max=free;reason='Return borrowed items to the playtest rack'}
    }
    if(source.capacity&&items[id].weight>0){
      const space=Math.max(0,Math.floor((source.capacity+.00001-(budget?.storageLoad??weight(contents)))/items[id].weight))
      if(space<max){max=space;reason=source.companion?'Their pack is full':'Storage weight limit'}
    }
    // Stowing the last copy can also remove the worn bag and all its slots.
    if(max===available&&items[id].slot&&g.equip[items[id].slot]===id&&roomFor(g,{[id]:-max})){
      max--
      reason='Empty some pockets before stowing worn gear'
    }
  }else{
    const estimate=budget?.incoming?.(id,max)
    let fit=estimate?.max??fits(g,id,max)
    if(!fit&&autoWear(g,id,source)&&!moveProjection(g,source,id,1).reason)fit=1
    if(fit<max){
      reason=estimate?.max===fit?estimate.reason:roomFor(g,{[id]:fit+1})||'Backpack full'
      max=fit
    }
  }
  return {available,max,reason}
}

// Resolve at the moment of transfer. Selecting an exact quantity never
// silently collects fewer units after another survivor edits the stash.
export function moveAmount(g,f,id,n,deposit=false){
  if(!validAmount(n)||!f||!Object.hasOwn(items,id))return 0
  g.prepareTransfer(f.id)
  const plan=transferPlan(g,f,g.cache[f.id],id,deposit)
  if(n>plan.max){
    g.message(!plan.available&&plan.reason?plan.reason:n>plan.available?'Quantity changed · '+plan.available+' available':plan.reason||'Choose a smaller quantity')
    return 0
  }
  const last=g.messages.at(-1)
  const moved=!deposit&&n===1&&autoWear(g,id,f)?g.wearFrom(f,id,'auto'):g.transfer(f,id,n,deposit,true)
  if(!moved&&last===g.messages.at(-1))g.message(g.coopWorld?.pending?.size?'Waiting for supplies':'Move closer and try again')
  return moved
}

const isClothing=id=>!!items[id].costume||wornSlots.includes(items[id].slot)
export const validScope=scope=>scope==null||scope==='supplies'||scope==='clothing'||scope==='needed'

// Subtract pending receipts as well as the actual pack. Repeating a
// request before the guest hears back must not exceed a list target.
export function neededItems(g){
  const needed=new Map()
  if(!g.shopping?.length)return needed
  for(const {id,left} of shoppingPlan(g).need.values())if(left)needed.set(id,left)
  for(const {id,n,set} of g.coopWorld?.pending?.values()??[]){
    if(set)for(const key of Object.keys(set.swatches))reserve(needed,key,1)
    else reserve(needed,id,n)
  }
  return needed
}

function reserve(needed,id,count){
  const open=needed.get(id)||0,n=Math.min(open,count)
  if(n<open)needed.set(id,open-n)
  else needed.delete(id)
  return n
}

export function listedUnits(needed,bag){
  let units=0
  for(const [id,n] of Object.entries(bag))units+=reserve(needed,id,n)
  return units
}

export function inScope(id,scope,needed){
  if(!Object.hasOwn(items,id))return false
  if(scope==='needed')return !!needed?.has(id)
  return scope==null||scope==='clothing'&&isClothing(id)||scope==='supplies'&&!isClothing(id)
}
export function lootCounts(sources){
  let supplies=0,clothing=0
  for(const {bag} of sources)for(const id in bag){
    if(!Object.hasOwn(items,id))continue
    if(isClothing(id))clothing++
    else supplies++
  }
  return {supplies,clothing}
}

// Take one of each green relay item first, even when the two parts are in
// different containers. Extra copies must not fill the last pocket or use
// up the weight allowance before the other part. Pack ordinary layers last
// so a row of clothes cannot bury food, medicine or a worker's rare find.
export function pickupOrder(g,sources,scope){
  const first=[],rest=[],clothing=[],picked=new Set()
  const needed=scope==='needed'?neededItems(g):null
  for(const f of sources)for(const [id,stock] of Object.entries(g.cache[f.id]||{})){
    if(!inScope(id,scope,needed))continue
    const n=needed?reserve(needed,id,stock):stock
    if(!n)continue
    if(!picked.has(id)&&needsRelayPart(g,id)&&Number.isSafeInteger(n)&&n>0){
      picked.add(id)
      first.push([f,id,1])
      if(n>1)rest.push([f,id,n-1])
    }else if(isClothing(id)&&!items[id].exclusive&&!items[id].costume)clothing.push([f,id,n])
    else rest.push([f,id,n])
  }
  return first.concat(rest,clothing)
}

// Do not issue a denial for every row in a full pack. Keep the first
// actionable limit, and do not count pending guest receipts as shortages.
// A dedicated owner can veto its own stack at the point of transfer.
// This callback is local to the host. Wire data never supplies a function.
export function takeStacks(g,sources,scope,allowStack){
  let moved=0,left=0,reason=''
  const pending=g.coopWorld?.pending
  const before=pending?.size??0
  for(const [f,id,n] of pickupOrder(g,sources,scope)){
    const prior=g.messages.at(-1)
    const block=roomFor(packAt(g),{[id]:1})
    const accepted=block||allowStack&&!allowStack(f,id,n)?0:g.transfer(f,id,n)
    moved+=accepted
    left+=n-accepted
    if(accepted<n&&!reason)reason=block||(!accepted&&prior!==g.messages.at(-1)?g.messages.at(-1).text:roomFor(g,{[id]:1}))||'Source out of reach or empty'
  }
  const waiting=pending?.size>before||scope==='needed'&&pending?.size
  return {moved,left,reason,waiting}
}

export function takeContainer(g,f,scope,allowStack){
  if(!validScope(scope))return 0
  g.prepareTransfer(f.id)
  const {moved,left,reason,waiting}=takeStacks(g,[f],scope,allowStack)
  if(waiting)g.message('Waiting for supplies')
  else if(!moved&&!left)g.message(scope==='needed'?'Nothing on the list here':'No supplies left')
  else if(left)g.message(phrase('inventory.leftIn','Took {moved} · {left} left in {source}',{moved,left,source:f.name||'storage'})+(reason?' · '+reason:''))
  else g.message('Took '+moved+' item'+(moved===1?'':'s'))
  return moved
}
