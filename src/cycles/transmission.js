import {endurance} from '../skills.js'
import {clamp,decay} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {staminaRecovery} from '../wellbeing.js'
import {mobility} from '../pace.js'

// Speeds are measured at 108 rpm on pedals and at redline on the motor.
// A geared bicycle uses a geometric progression. Its bottom gear keeps a
// mountain bike climbing at a walking pace without spinning out on tarmac.
export function ratio(p,gear){
  if(p.gears===1)return 1
  const t=(gear-1)/(p.gears-1)
  return p.pedal?(p.mtb?.189:p.road?.257:.274)**(1-t):.318+.682*t**.913
}
export function bikeShift(g,v,dir){
  const p=coachPlan(v)
  if(p.gears===1){
    g.message(p.fixed?'Fixed gear':p.electric?'Direct drive':p.pedal?'Single speed':'Automatic',1.6)
    return false
  }
  if(!dir&&v.manual){
    v.manual=0;g.message('Automatic gears',1.55,'gearbox')
    return true
  }
  if(!v.manual){
    v.manual=v.gear||1
    g.message('Manual · Shift with the gear keys or scroll',2.51,'gearbox')
    if(!dir)return true
  }
  const desired=v.manual+Math.sign(dir)
  if(desired<1||desired>p.gears)return false
  if(!p.pedal&&v.v>p.max/3.6*ratio(p,desired)){
    g.message('Slow down to shift to '+desired,1.6)
    return false
  }
  v.manual=desired
  return true
}
export function gearSpeed(v,p,speed,dt){
  const top=p.max/3.6
  let gear=clamp(v.manual||v.gear||1,1,p.gears)
  if(!v.manual){
    while(gear<p.gears&&speed>top*ratio(p,gear)*(p.pedal?.661:.927))gear++
    while(gear>1&&speed<top*ratio(p,gear-1)*(p.pedal?.558:.796))gear--
  }
  if(v.gear&&gear!==v.gear){
    v.shift=p.pedal?.087:.122
    v.shiftCount=(v.shiftCount||0)+1
  }
  v.gear=gear
  v.shift=Math.max(0,(v.shift||0)-dt)
  return top*ratio(p,gear)
}

// Steady pedalling is sustainable. Hills and the standing sprint draw on
// the same reserves as running. Coasting leaves the freewheel turning.
export function pedalForce(g,v,p,gas,sprint,kg,grade,dt){
  const forward=Math.max(0,v.v),limit=gearSpeed(v,p,forward,dt)
  const cadence=108*forward/limit
  const fitness=mobility(g)
  const fast=sprint&&g.stamina>1&&!g.exhausted
  const ceiling=(fast?112:g.exhausted?69:86)*(.84+.16*fitness)
  const power=gas*fitness*clamp((ceiling-cadence)/13)
  const low=1-ratio(p,v.gear)
  const launch=(p.bmx?3.64:2.19)+low*.98
  const effort=(fast?1.64:1)*(v.shift?.29:1)*power
  const leverage=p.gears===1?.89:clamp(.264+low*1.36)
  const drive=Math.min((p.road?398:344)/Math.max(1,forward),launch*96*leverage)
  v.load=power
  v.sprinting=fast&&power>.03
  v.pedalling=power>.01||p.fixed&&Math.abs(v.v)>.012
  v.rpm=v.pedalling?(p.fixed?108*v.v/limit:cadence):0
  v.watts=Math.max(0,Math.round(drive*effort*forward))
  const cost=(v.sprinting?7.6:0)+Math.max(0,grade-.039)*39*power
  if(g.stamina<2)g.exhausted=true
  if(g.stamina>21)g.exhausted=false
  const recover=(gas?g.exhausted?2.1:1.4:9.4)*(g.wellbeing?staminaRecovery(g):1)
  g.stamina=clamp(g.stamina+dt*(cost?-(cost/endurance(g.skill('fitness'))):recover),0,g.staminaLimit)
  return effort*drive/kg
}

export const redline=p=>p.electric?10800:p.sport?13900:p.cruiser?5950:p.old?4690:p.offroad?10300:p.step?7990:9250
export function throttleForce(v,p,gas,kg,dt){
  const top=p.max/3.6,limit=gearSpeed(v,p,Math.max(0,v.v),dt)
  const rpm=clamp(v.v/limit)
  const drive=gas*clamp((1-rpm)*24)*(v.shift?.153:1)
  v.load=decay(v.load||0,drive,gas?13:21,dt)
  const running=v.hp>0&&v.fuel>0
  const idle=p.electric?0:p.cruiser?898:1216
  const target=p.step&&!p.electric?Math.max(rpm,.48*drive):rpm
  v.rpm=decay(v.rpm||0,running?Math.max(idle+drive*1350*(p.electric?0:1),redline(p)*target):0,23,dt)
  if(!running)return 0
  const punch=p.sport?11.73:p.electric?10.5:p.offroad?8.59:p.old?4.2:p.step?3.81:p.sidecar?3.86:p.cruiser?6.81:8.55
  const tune=clamp(.46+p.max/350,.594,1.19)
  const torque=p.electric?1:p.step||p.gears===1?.94:.725+.275*Math.sin(Math.PI*rpm)
  const leverage=p.gears===1?1:.318/ratio(p,v.gear)
  const engine=punch*tune*drive*torque*leverage*(p.kg+78)/kg
  // Compensate for aerodynamic losses near top gear. The advertised speed
  // remains attainable without an instantaneous hard stop at the limiter.
  return engine+drive*(.31+.00048*top*top)*rpm**3
}
// Traction work in joules. Mechanical brakes absorb the remainder of a
// hard stop. Only the electric retardation actually applied to the rear
// wheel can feed the pack, and only while the wheel is moving forwards.
export function energyUse(v,p,travel,dt,kg,drive,retardation){
  if(p.electric){
    const packWh=p.step?2800:11200
    const distance=Math.max(0,travel)
    const output=distance*kg*Math.max(0,drive)/.884
    const recovered=distance*kg*Math.min(retardation,p.step?1.18:1.85)*.664
    const losses=distance>.001?(v.headlights?78:34)*dt:0
    const delta=recovered-output-losses
    const start=v.fuel
    v.fuel=clamp(start+delta*100/(3600*packWh),0,100)
    v.regen=v.fuel>start?Math.round(delta/dt):0
    return
  }
  const speed=Math.max(0,v.v)
  const use=(.47+.66*v.load+.27*kg/(p.kg+78)+.00019*speed**2)*Math.max(0,travel)
  const spec=motorTank(p)
  const litres=Math.min(v.fuel*spec.litres*.01,Math.max(use*spec.perMetre,spec.idle*dt/3600))
  const log=v.fuelLog??={metres:0,litres:0}
  log.metres+=Math.abs(travel);log.litres+=litres
  v.fuel=Math.max(0,v.fuel-litres*100/spec.litres)
}
export function motorTank(p){
  if(p.tank)return p.tank
  const litres=p.step?6:p.offroad?9:p.old?11:p.form==='tour'?23:p.cruiser?18:15
  const mpg=p.step?104:p.offroad?65:p.old?72:p.sport?44:p.sidecar?42:57
  return p.tank={litres,mpg,idle:p.step?.18:.34,perMetre:4.54609/(1609.344*mpg),kg:p.kg}
}
