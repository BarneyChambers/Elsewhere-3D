import {coachPlan} from './coach/plan.js'
import {isBike} from './cycles/catalogue.js'
import {motorTank} from './cycles/transmission.js'
import {range,series,carSpec,militarySpecs} from './range.js'
import {clamp} from './geo.js'

// Reference economy in UK mpg on a level road, tank litres and idling
// litres per hour. Rows use the permanent chassis IDs from car-models.
const families=[
  [35,55,.72],[32,60,.81],[25,75,.97],[26,72,.94],
  [19,68,1.35],[24,62,1.11],[23,78,1.07],[25,64,.96],[18,70,1.32],[41,45,.62]
]
const gallon=4.54609,mile=1609.344
const ratings=range.map(({model,tune,style,number})=>{
  const [base,capacity,idle]=families[model],stock=range[model].tune
  // Compare each production variant with its own parent. Driver-installed
  // tuning changes how it runs without resizing the tank or changing the rating.
  const mass=tune.kg/stock.kg-1,power=tune.power/stock.power-1
  const body=number<10?0:style==='city'?-.045:style==='cold'||style==='haul'?.1:0
  const demand=1+.46*mass+.22*power+.35*(tune.roof/stock.roof-1)+body
  const mpg=Math.round(base/demand*10)/10
  const litres=Math.round(capacity*(1+.45*mass+.12*power))
  return {mpg,litres,idle:idle*demand,perMetre:gallon/(mile*mpg),kg:tune.kg}
})
// The field trucks carry long-range tanks and their own kerb weights.
// Applying civilian fuel tables would charge for the generator as cargo.
const service=new Map()
for(const [type,mpg,litres,idle] of [
  ['troop',12.9,194,2.13],['power',10.7,209,2.38],
  ['carrier',15.8,128,1.61],['forklift',10.4,38,1.08]
]){
  const spec=militarySpecs[type]
  service.set(spec,{mpg,litres,idle,perMetre:gallon/(mile*mpg),kg:spec.kg})
}
export function petrolSpec(v){
  if(isBike(v))return motorTank(coachPlan(v))
  return v?.military&&service.get(carSpec(v))||ratings[series(v).number]
}
export const remainingLitres=v=>petrolSpec(v).litres*v.fuel/100
export const rangeKm=v=>remainingLitres(v)/petrolSpec(v).perMetre/1000
export const fuelPercent=v=>v.fuel>0&&v.fuel<.1?'<0.1':String(Math.round(v.fuel*10)/10)
export const tankText=v=>{
  const left=remainingLitres(v)
  return (left>0&&left<.1?'<0.1':left.toFixed(1))+' / '+petrolSpec(v).litres+' L'
}
export const averageMpg=v=>v.fuelLog?.litres>0&&v.fuelLog.metres>=100?
  v.fuelLog.metres*gallon/(mile*v.fuelLog.litres):null

// Called from a powered chassis step. Keep the exact fraction on the old
// 0–100 tank scale so pumps, portable cans and existing saves still agree.
export function spendPetrol(v,metres,dt,drag,kg,acceleration){
  if(!(v.hp>0&&v.fuel>0)||v.tumble)return
  const spec=petrolSpec(v)
  const speed=Math.abs(v.v),extraMass=kg/spec.kg-1
  // Acceleration excludes gravity. Climbing at constant speed takes more
  // work, while lifting off or braking can take consumption down to idle.
  const effort=acceleration*(v.v<0?-1:1)
  const air=.00035*Math.max(0,speed*speed-23*23)
  const highRevs=v.manual?.48*clamp(((v.rpm||0)-4800)/1600):0
  const demand=clamp(1+.56*effort+.32*(drag-1)+.54*extraMass+air+highRevs+
    .22*clamp((70-v.hp)/70)+.23*clamp((14-speed)/10),0,5)
  const road=metres*spec.perMetre*demand
  // Time is real simulation seconds. Apply the idle floor once,
  // including when spinning tyres loads the engine.
  const stationary=spec.idle*(1+2*(v.load||0)+32*(v.burnout||0))*dt/3600
  const available=v.fuel*spec.litres/100
  const litres=Math.min(Math.max(road,stationary),available)
  const log=v.fuelLog??={metres:0,litres:0}
  log.metres+=metres;log.litres+=litres
  v.fuel=litres===available?0:Math.max(0,v.fuel-litres*100/spec.litres)
}
