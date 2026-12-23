import {items} from '../items.js'
import {roomFor} from '../packing.js'
import {offcuts} from './offcuts.js'
import {pocketLots} from './pocket-lots.js'
import {dyeKey,withDye} from './fabric-stack.js'

export function unpickLots(g,id){
  return offcuts[id]&&g.loan!==id?pocketLots(g,id):[]
}

// A quote always refers to a particular spare. The active copy and its
// colour stay protected when the player chooses another swatch.
export function unpickPlan(g,id,key){
  const choices=unpickLots(g,id)
  const lot=key===undefined?choices[0]:choices.find(x=>x.key===key)
  if(!lot)return
  const stock=offcuts[id],delta={[id]:-1,...stock}
  const worn=g.equip[items[id].slot]===id
  const dye=g.fabrics?.[id]
  const token=[id,lot.key??'',g.bag[id],lot.count,Number(worn),dye?dyeKey(dye):''].join('~')
  const reason=g.dead||g.health<=0||g.benchmark||g.trainTrip||g.swimming||g.air||g.flight||g.driving||g.pilot||g.helm||
    g.passenger||g.board||g.attack||g.horde?.nearest<2.16?'Find a safe place on foot':roomFor(g,delta)
  return {id,choices,lot,worn,stock,delta,reason,token}
}

export function unpick(g,token){
  if(typeof token!=='string'||token.length>160)return false
  const [id,key]=token.split('~')
  const plan=unpickPlan(g,id,key||undefined)
  if(!plan||plan.token!==token||plan.reason)return false
  if(!withDye(g,id,plan.lot.key,()=>g.exchange(plan.delta)))return false
  g.sound('craft')
  g.message('Unpicked '+items[id].name+' · '+Object.entries(plan.stock).map(([k,n])=>items[k].name+' × '+n).join(' · '))
  return true
}
