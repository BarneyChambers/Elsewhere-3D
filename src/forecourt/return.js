import {button,esc} from '../icons.js'
import {registration,carName} from '../motor-record.js'
import {phrase} from '../message-format.js'
import {counterOrder} from '../road-counter.js'
import {rescueCar,recoveryNeeds} from '../road-rescue.js'
import {roadJob} from '../road-recovery.js'
import {flatCount} from '../tyre-condition.js'
import {isBike} from '../cycles/catalogue.js'
import {coachPlan} from '../coach/plan.js'
import {items} from '../items.js'
import {orders} from './orders.js'

const canWalkBack=needs=>!needs.strip&&!needs.draw&&!needs.charge

// Use the same read-only diagnosis as the walk on the storage sheet.
// No guessed condition for a missing car and no opening its luggage.
export function returnOrder(g,pump){
  if(!g.roadReturn)return
  const v=rescueCar(g)
  if(!v)return
  const needs=recoveryNeeds(g,v),ready=canWalkBack(needs)
  const order=!ready&&counterOrder(g,v,pump)
  const parts=[],stored=!v.sealed&&g.cache['boot/'+v.id]
  const held=id=>(g.bag[id]||0)+(stored?.[id]||0)
  let priority
  if(needs.repair){
    if(needs.repair==='kit')parts.push(phrase('pit.haveKit','Repair kit ready'))
    else if(needs.repair==='wrench'&&held('scrap'))parts.push(phrase('pit.haveWrench','Wrench and scrap ready'))
    else if(needs.repair==='patch'&&Object.entries(roadJob('patch').cost).every(([id,n])=>held(id)>=n))
      parts.push(phrase('pit.havePatch','Field repair ready'))
    else{
      parts.push(order?phrase('pit.disabled','Disabled'):phrase('pit.repairRequired','Disabled · Check repair kit or field bundle'))
      priority='kit'
    }
  }
  if(needs.charge){
    parts.push(phrase('pit.batteryRequired','Needs a battery'))
    priority??='cell'
  }else if(isBike(v)&&coachPlan(v).electric&&v.fuel<10)parts.push(phrase('pit.haveCell','Battery ready'))
  if(needs.draw){
    if(!order)parts.push(phrase('pit.petrolRequired','Check fuel cans'))
  }else if(needs.petrol)parts.push(phrase('pit.haveFuel','Fuel ready'))
  if(!isBike(v)&&flatCount(v)&&!held('service')){
    if(held('spare'))parts.push(phrase('pit.haveWheel','Spare wheel ready'))
    else{
      parts.push(phrase('pit.flat','Puncture · Check spare wheel'))
      priority??='wheel'
    }
  }
  if(order){
    // A bundle may supply the wire for the next purchase, or reduce
    // bulk enough to carry a can. Follow the same order as the map.
    const route=order.items.split('.').filter(Boolean)
    priority=route[0]
    if(priority==='can')parts.push(phrase('pit.onlyFuel','Take a fuel can · No repair case needed'))
    else{
      const names=route.map(key=>key==='can'?items.fuel.name:key==='lash'?
        phrase('pit.fieldBundle','Field repair bundle'):items[orders[key].part].name)
      parts.push(phrase('pit.suggest','At this pump · {order}',{order:names.join(' → ')}))
    }
  }
  const message=[carName(v),...parts].join(' · ')
  const back=ready?button('road:plan',phrase('pit.walk','Walk back to {plate}',{plate:registration(v)}),'map','roadBack'):''
  return {v,ready,priority,order,draw:needs.draw,card:'<aside class="pitReturn"><p>'+esc(message)+'</p>'+back+'</aside>'}
}

export function orderWarning(g,visit,trip,q){
  if(q.error)return ''
  if(trip?.ready&&!canWalkBack(recoveryNeeds({bag:q.after.bag,cache:g.cache},trip.v)))
    return phrase('pit.returnRisk','This order spends repair materials needed at {plate}.',{plate:registration(trip.v)})
  const {v,pump,stock}=visit
  if(trip?.order&&q.key!==trip.priority){
    // Price the remainder against the bag and stock this order would
    // leave. Changing to an equally viable kit deserves no warning.
    const then=Object.create(g)
    then.bag=q.after.bag
    then.garages={[pump.station]:{...stock,repairs:stock.repairs-1}}
    if(!canWalkBack(recoveryNeeds(then,trip.v))&&!counterOrder(then,trip.v,pump))
      return phrase('pit.orderRisk','After this order the pump cannot cover the return to {plate}.',{plate:registration(trip.v)})
  }
  return v&&stock.repairs===1&&(v.hp<99.99||flatCount(v)||v.dents?.some(Boolean))?
    phrase('pit.lastBay','Last case. Packing it uses the last full repair for the vehicle in this lane.'):''
}
