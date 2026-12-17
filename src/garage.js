import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {fitSetup,setupName} from './tuning.js'
import {restoreTyres,flatCount} from './tyre-condition.js'
import {classics} from './classics.js'
import {vacantHitch,workshopTrailer} from './tow.js'
import {dirtLevel} from './road-dirt.js'
import {companies} from './companies.js'
import {carSpec} from './range.js'
import {fuelPercent} from './petrol.js'
import {visiblePaint} from './paint-range.js'
import {change} from './items.js'
import {roomFor} from './packing.js'
import {dist2,normal,dot,sub,hash} from './geo.js'

export const coats=[
  ['Cinnabar',0xbd402a],['Taxi',0xf6b636],['Parchment',0xe8dfbf],['Verdigris',0x3f9284],
  ['Kingfisher',0x4485b9],['Moss',0x6e8146],['Claret',0x803337],['Night',0x27333f]
]
export const liveries=['Enamel','Coachline','Rally',...companies.map(c=>c.name)]
export const depotCoats=[0,3,4,6,5,7,1,7]
export const canPaint=(g,v,brand)=>!!companies[brand]&&(v.operator===brand||!!g.shopVisits?.[brand])
const hold=[28,47,86,72,...classics.map(v=>v.hold)],extra=[18,24,32,26,...classics.map(v=>v.extra)]
export const luggageGain=v=>extra[v.model||0]
export const luggageLimit=v=>isBike(v)?coachPlan(v).capacity:hold[v.model||0]+(v.rack?luggageGain(v):0)
export const paintCode=v=>coats[v.finish]?16+(liveries[v.livery]?v.livery:0):
  companies[v.operator]?19+v.operator:visiblePaint(v)?16:v.model>=4?15:(hash(v.id)>>>8)%16

const speed=v=>Math.hypot(v.v||0,v.lateral||0)
function inBay(v,pump){
  const d=sub(v.p,pump.centre)
  return Math.abs(dot(d,pump.u))<2.09&&Math.abs(dot(d,normal(pump.u)))<4.22&&
    Math.abs(v.y-pump.y)<2.57&&!v.rolling&&!v.tumble
}
export function atPump(g){
  const v=g.vehicles[g.driving]
  if(!v||g.flight||g.board)return
  return g.space.nearby(v.p,'fixtures',6.6).find(f=>f.type==='garage'&&inBay(v,f))
}

// Both faces share the same underground stock. Resolve the vehicle anew on
// every operation so a saved selection can't service a different street.
export function garageVisit(g,pump){
  if(!pump||pump.type!=='garage'||g.flight||g.dead||g.board)return
  const driving=g.vehicles[g.driving]
  if(!g.space.nearby(g.p,'fixtures',6.6).includes(pump))return
  if(driving){
    if(!inBay(driving,pump)||speed(driving)>.35)return
  }else if(g.room||g.support||dist2(pump.p,g.p)>3.1**2||Math.abs(g.y+1-pump.y)>1.91||
    g.space.cast(g.p,g.y+1.17,pump.p,pump.y,.05)<.78)return
  const v=driving||Object.values(g.vehicles).filter(v=>inBay(v,pump)&&speed(v)<=.35)
    .sort((a,b)=>dist2(a.p,pump.p)-dist2(b.p,pump.p))[0]
  const stock=g.garages[pump.station]||{fuel:pump.reserve,repairs:pump.limit,paint:1}
  return {pump,v,stock,boot:v&&g.cache['boot/'+v.id]||{}}
}

// Re-check both the active pump and the car. A preview is disposable and
// can never fit a previous selection to the next car parked in this lane.
export function fitHandling(g,pump,id,steps){
  const v=garageVisit(g,pump)?.v
  if(!v||isBike(v)||v.id!==id||!fitSetup(v,steps))return false
  g.sound('craft')
  g.message(carSpec(v).name+' · '+setupName(v)+' setup fitted')
  if(!g.driving)g.gesture={name:'Fixing_Kneeling',length:1.14}
  return true
}

export const tankCount=amount=>(amount/100).toFixed(2)+' tanks'
function priceText(k,n){
  const name=k==='cell'?'battery':k==='parts'?'spare part':k==='coins'?'coin':k==='wood'?'timber':k
  return n+' '+name+((k==='parts'||k==='coins')&&n!==1?'s':'')
}
export function estimate(g,visit,job,finish,livery){
  if(!visit)return {error:'Move closer to the pump'}
  const {v,boot,stock}=visit
  if(!v&&job!=='can')return {error:'Park in the centre lane'}
  const bike=isBike(v)&&coachPlan(v)
  if(bike&&(!['can','fill','repair','paint','wash','charge'].includes(job)||job==='fill'&&(bike.pedal||bike.electric)))return {error:'Unavailable for this bike'}
  let error='',cost={},amount=0,label
  if(job==='charge'&&bike.electric){
    amount=100-v.fuel
    if(amount<.5)error='Battery full'
    label='Recharge battery'
    cost={cell:1}
  }else if(job==='fill'){
    amount=Math.min(100-v.fuel,stock.fuel)
    if(amount<.5)error=stock.fuel<.5?'Pump dry':'Tank full'
    label=error?'Fill tank':'Top up '+Math.round(amount)+'%'
  }else if(job==='can'){
    amount=44;label='Take fuel can'
    error=stock.fuel<44?'Needs 0.44 tanks':roomFor(g,{fuel:1})
  }else if(job==='tour'){
    label='Touring caravan'
    if(v.tow)error='Hitched'
    else if(stock.tour)error='Sold'
    else if(!vacantHitch(g,v))error='Clear space behind'
    cost={coins:6,parts:1}
  }else if(job==='wash'){
    label='Wash bodywork'
    if(dirtLevel(v)<.015)error='Clean'
  }else if(job==='repair'){
    label=bike?'Repair bike':v.flats?'Repair body & tyres':'Restore body & engine'
    if(!flatCount(v)&&v.hp>=99.99&&!v.dents?.some(Boolean))error='Good condition'
    else if(!stock.repairs)error='No spares left'
    cost={scrap:1,parts:1}
  }else if(job==='rack'){
    label='Luggage rack'
    if(v.rack)error='Rack fitted'
    cost={wood:2,wire:2,scrap:1}
  }else if(job==='tyres'){
    label=v.trail?'Road tyres':'All-terrain tyres'
    if(!v.spareSet)cost={parts:1,scrap:2}
  }else if(job==='paint'){
    label='Apply finish'
    if(!Number.isInteger(finish)||!coats[finish]||!Number.isInteger(livery)||!liveries[livery])error='Pick a finish'
    else if(livery>=3&&!canPaint(g,v,livery-3))error='Visit '+liveries[livery]
    else if(v.finish===finish&&v.livery===livery)error='Current finish'
    if(!stock.paint)cost={coins:2}
  }else return {error:'Unknown job'}
  // Pull workshop materials from the boot first, then the backpack.
  const pack={},bin={}
  for(const [key,count] of Object.entries(cost)){
    const fromBoot=Math.min(boot[key]||0,count)
    if(fromBoot)bin[key]=-fromBoot
    if(fromBoot<count)pack[key]=fromBoot-count
  }
  const missing=Object.entries(pack).find(([id,n])=>(g.bag[id]||0)+n<0)
  if(!error)error=missing?'Need '+priceText(missing[0],-(g.bag[missing[0]]||0)-missing[1]):roomFor(g,pack)
  const price=Object.entries(cost).map(([k,n])=>priceText(k,n)).join(' · ')
  return {amount,pack,bin,error,price,label}
}

export function serviceBay(g,pump,job,finish,livery){
  const visit=garageVisit(g,pump)
  const order=estimate(g,visit,job,finish,livery)
  if(order.error){g.message(order.error);return false}
  const {v,boot,stock}=visit
  if(job==='can'&&!g.give('fuel'))return false
  for(const [item,n] of Object.entries(order.pack))g.give(item,n)
  for(const [item,n] of Object.entries(order.bin))change(boot,item,n)
  if(job==='can'||job==='fill'){
    stock.fuel-=order.amount
    if(job==='fill')v.fuel+=order.amount
  }
  if(job==='charge')v.fuel=100
  if(job==='repair'){
    stock.repairs--;v.hp=100;v.dents=[0,0,0,0];restoreTyres(v)
  }
  if(job==='wash'||job==='paint')delete v.dirt
  if(job==='tour'){stock.tour=true;workshopTrailer(g,v,pump.station)}
  if(job==='rack')v.rack=true
  if(job==='tyres'){
    if(!v.spareSet)restoreTyres(v)
    v.spareSet=true;v.trail=!v.trail
  }
  if(job==='paint'){
    stock.paint=0;v.finish=finish;v.livery=livery
  }
  if(job!=='can')v.modified=true
  g.garages[pump.station]=stock
  g.sound(job==='fill'||job==='can'||job==='wash'?'pour':job==='paint'?'boot':'craft')
  if(!g.driving)g.gesture={name:'Fixing_Kneeling',length:1.14}
  if(job==='wash'){g.message('Bodywork washed');return true}
  if(job==='rack'||job==='repair'||job==='fill'&&order.amount>=20)g.train('drive',2)
  const report=job==='can'?'Fuel can packed':(isBike(v)?coachPlan(v).type.name:carSpec(v).name)+' · '+
    ({charge:'Charged',fill:'Tank '+fuelPercent(v)+'%',repair:'Restored',rack:'Boot '+(v&&luggageLimit(v))+' kg',
      tour:'Caravan hitched',tyres:order.label,paint:coats[finish]?.[0]+' '+liveries[livery]})[job]
  g.message(report)
  if(job!=='tyres'||order.price)g.log(pump.name+' · '+report)
  return true
}
