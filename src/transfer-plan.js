import {needsRelayPart} from './mission-rules.js'
import {autoWear,items,weight} from './items.js'
import {fits,roomFor} from './packing.js'

export const transferLimit=10000
export const validAmount=n=>Number.isSafeInteger(n)&&n>=1&&n<=transferLimit
export function transferPlan(g,source,contents,id,deposit=false){
  const blocked=reason=>({available:0,max:0,reason})
  if(!source||!contents||!Object.hasOwn(items,id))return blocked('Source unavailable')
  if(deposit&&!source.storage)return blocked('This container cannot store items')
  const available=(deposit?g.bag:contents)[id]
  if(!Number.isSafeInteger(available)||available<1)return blocked('Item no longer available')
  let max=Math.min(available,transferLimit),reason=available>transferLimit?'Move up to '+transferLimit+' at once':''
  if(deposit){
    if(id===g.loan){
      const free=Math.max(0,available-(g.loanCount??1))
      if(free<max){max=free;reason='Return borrowed items to the playtest rack'}
    }
    if(source.capacity&&items[id].weight>0){
      const space=Math.max(0,Math.floor((source.capacity+.00001-weight(contents))/items[id].weight))
      if(space<max){max=space;reason=source.companion?'Their pack is full':'Storage weight limit'}
    }
    // Stowing the last copy can also remove the worn bag and all its slots.
    if(max===available&&roomFor(g,{[id]:-max})){
      max--
      reason='Empty some pockets before stowing worn gear'
    }
  }else{
    const fit=fits(g,id,max)
    if(fit<max){
      reason=roomFor(g,{[id]:fit+1})||'Backpack full'
      max=fit
    }
  }
  return {available,max,reason}
}

// Resolve at the moment of transfer. Selecting an exact quantity never
// silently collects fewer units after another survivor edits the stash.
export function moveAmount(g,f,id,n,deposit=false){
  if(!validAmount(n)||!f||!Object.hasOwn(items,id))return 0
  g.checkStorage(f.id)
  if(!deposit&&n===1&&autoWear(g,id,f))return g.wearFrom(f,id,'auto')
  const plan=transferPlan(g,f,g.cache[f.id],id,deposit)
  if(n>plan.max){
    g.message(!plan.available&&plan.reason?plan.reason:n>plan.available?'Quantity changed · '+plan.available+' available':plan.reason||'Choose a smaller quantity')
    return 0
  }
  const last=g.messages.at(-1)
  const moved=g.transfer(f,id,n,deposit)
  if(!moved&&last===g.messages.at(-1))g.message(g.coopWorld?'Waiting for supplies':'Move closer and try again')
  return moved
}

// Take one of each green relay item first, even when the two parts are in
// different containers. Extra copies must not fill the last pocket or use
// up the weight allowance before the other part. Preserve all other order.
export function pickupOrder(g,sources){
  const first=[],rest=[],picked=new Set()
  for(const f of sources)for(const [id,n] of Object.entries(g.cache[f.id]||{})){
    if(!Object.hasOwn(items,id))continue
    if(!picked.has(id)&&needsRelayPart(g,id)&&Number.isSafeInteger(n)&&n>0){
      picked.add(id)
      first.push([f,id,1])
      if(n>1)rest.push([f,id,n-1])
    }else rest.push([f,id,n])
  }
  return first.concat(rest)
}

export function takeContainer(g,f){
  g.checkStorage(f.id)
  let moved=0,left=0
  for(const [,id,n] of pickupOrder(g,[f])){
    const accepted=g.transfer(f,id,n)
    moved+=accepted
    left+=n-accepted
  }
  if(!moved&&!left)g.message('No supplies left')
  else if(left)g.message('Took '+moved+' · '+left+' left in '+(f.name||'storage'))
  else g.message('Took '+moved+' item'+(moved===1?'':'s'))
  return moved
}
