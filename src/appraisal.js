import {shoppingPlan,listMatch} from './shopping.js'
import {areas} from './care.js'
import {needsRelayPart} from './mission-rules.js'
import {items,recipes} from './items.js'
import {isPaper} from './finds.js'
import {slotBonus,storedCount} from './packing.js'
import {bidFor,localCounter,marketDay,tradable} from './trade.js'

// The price is the exchange's bid for one unit. Away from a counter use the
// ordinary bid, never the buying price or a bonus from a distant market.
export function priceContext(g){
  const counter=localCounter(g),plan=g.shopping?.length?shoppingPlan(g):null
  return counter?{counter,ticket:marketDay(g,counter),plan}:{ticket:{},plan}
}

const ingredients=new Set(recipes.flatMap(r=>Object.keys(r.cost)))
const benefits={dirty:'Boil first',spoiled:'Compost',empty:'Refill',cell:'Power',fuse:'Relay part',token:'Relay log',
  radio:'Signal',matches:'Fire',wood:'Building',soap:'First aid',scrap:'Repairs',parts:'Repairs',
  line:'Fishing',worms:'Fishing',seed:'Planting',ammo:'Reserve',lure:'Decoy',book:'Training',fuel:'Vehicle',
  service:'Repairs',wrench:'Repairs',firstbox:'First aid',watch:'Alarm',scarf:'Warmth',rag:'Salvage'}

function need(g,i){
  if(needsRelayPart(g,i.id))return 'Relay needs it'
  if(g.bleed&&(i.bleed||i.id==='firstbox'))return 'For bleeding'
  if(g.infection&&i.infection)return 'For infection'
  if(g.illness&&i.illness)return 'For sickness'
  if(i.site&&g.wellbeing?.[i.site])return 'Treat '+areas[i.site][0].toLowerCase()
  if(i.site)return ''
  if(i.strain&&g.wellbeing?.strain>45)return 'Ease strain'
  if(i.stress&&g.wellbeing?.stress>45)return 'Ease stress'
  if(g.health<50&&i.heal)return 'Heal now'
  if(g.pain>45&&i.pain)return 'Pain relief'
  if(g.warmth<35&&(i.warmth>0||['coat','scarf'].includes(i.id)&&g.equip[i.slot]!==i.id))return 'Warm up'
  if(i.risk||i.ingredient)return ''
  if(g.water<35&&i.water>0)return 'Water +'+i.water
  if(g.food<35&&i.food>0)return 'Food +'+i.food
  if(g.energy<25&&i.energy>0)return 'Energy +'+i.energy
  return ''
}

function purpose(g,i,price,wanted){
  if(i.exclusive||i.costume)return ['gold','Super rare']
  if(i.id==='coins')return ['gold','Currency']
  if(i.risk)return ['warning',benefits[i.id]||'Cook first']
  const urgent=need(g,i)
  if(urgent)return ['need',urgent]
  const extra=slotBonus(i.id)-slotBonus(g.equip[i.slot])
  if(extra>0)return ['need','+'+extra+' slots']
  if(wanted)return ['gold','Wanted here']
  if(i.salvage)return ['use','Salvage']
  if(price>=5)return ['gold','Valuable']
  if(isPaper(i.id))return ['use','Journal']
  if(i.group==='Care')return ['use','First aid']
  if(benefits[i.id])return ['use',benefits[i.id]]
  if(i.ingredient)return ['use','Cooking']
  if(i.slot||i.place||!price)return ['use',i.place?'Camp':'Gear']
  if(price<=1)return ['low','Low resale']
  if(ingredients.has(i.id))return ['use','Crafting']
  return ['use',i.group==='Provisions'?'Food':'Trade']
}

export const itemMass=kg=>kg<.1?Math.round(kg*1000)+' g':kg.toFixed(2)+' kg'
const coins=n=>n+(n===1?' coin':' coins')
export function appraise(g,id,context){
  const {ticket,counter}=context,i=items[id],cash=id==='coins'
  const unit=cash?1:tradable(id)?bidFor(ticket,id):0
  const wanted=ticket.wanted===id
  const [tone,label]=purpose(g,i,unit,wanted)
  const rate=unit/i.weight
  const price=cash?'Currency':!unit?'No resale':(counter?'Sells for ':'Worth ')+coins(unit)+' each'
  // A price is still useful for comparison if a local till just ran dry.
  const limit=counter&&unit&&!cash?Math.floor(ticket.float/unit):Infinity
  const status=!limit?'Till too low':wanted?'Wanted here':''
  const match=listMatch(context.plan,id)
  const tracking=!match?'':match.component?'List · saves a craft':match.direct?'List · need '+match.n:
    'List · yields '+items[match.id].name+' × '+match.n
  return {unit,rate,tone,label,cash,price,status,limit,tracking}
}

export function saleSummary(g,id,value){
  const {label,unit,rate,price,cash,status}=value
  if(cash)return coins(g.bag[id])+' to spend'
  if(!unit)return label+' · '+price
  const n=storedCount(id,g.bag,g.equip,g.testKit,g.loan,g.loanCount)
  const line=[label,coins(unit)+(g.bag[id]>1?' each':''),Math.round(rate)+' coins/kg']
  if(n>1&&value.limit>0)line.push(n>value.limit?'Till covers '+value.limit+' of '+n:coins(unit*n)+' total')
  if(!n)line.push('Equipped')
  if(status&&status!==label)line.push(status)
  return line.join(' · ')
}

// Keep contents grouped so a drag back into storage always targets the
// original container. Sorting only changes presentation, never pickup order.
export function lootOrder(sources,valueOf,sort){
  const ordered=sources.map(({bag},index)=>{
    const ids=Object.keys(bag).filter(id=>items[id])
    if(sort)ids.sort((a,b)=>valueOf(b)[sort]-valueOf(a)[sort])
    return {index,ids,top:sort&&ids.length?valueOf(ids[0])[sort]:0}
  })
  return sort?ordered.sort((a,b)=>b.top-a.top):ordered
}
