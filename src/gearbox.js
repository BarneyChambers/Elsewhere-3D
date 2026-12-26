import {bikeShift} from './cycles/transmission.js'
import {isBike,isPedal} from './cycles/catalogue.js'
import {clamp,mix,decay} from './geo.js'
import {handling} from './tuning.js'

// Road speed at the end of each ratio as a fraction of final drive.
// Engine braking, overrun protection and the instruments share the same range.
const ratios=[0,.208,.384,.573,.735,.881,1.05]
const upshift=.874
const throwTime=.14,returnTime=.47
const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function selector(v){
  const t=v.throwAge
  if(t==null||!v.manual||t>=returnTime)return 0
  return ease(t/.145)*(1-ease((t-.249)/.221))
}
export function lever(v){
  const t=v.throwAge
  if(t==null||!v.manual||t>=returnTime)return 0
  return (v.throwDir||0)*ease((t-.123)/.071)*(1-ease((t-.208)/.122))
}
export function clutch(v){
  return v.manual&&v.throwAge!=null?ease(v.throwAge/.084)*(1-ease((v.throwAge-.164)/.121)):0
}
export function resetShift(v){
  delete v.throwAge;delete v.throwDir;delete v.nextGear
  v.shift=0
}
function gearFor(speed,cap,before){
  let gear=clamp(before,1,6)
  while(gear<6&&speed>cap*ratios[gear]*upshift)gear++
  while(gear>1&&speed<cap*ratios[gear-1]*.79)gear--
  return gear
}
function blocked(g,v,gear){
  const top=(v.speedLimit||handling(v).max)*ratios[gear]
  if(v.v<=top*.999)return false
  g.message('Too fast for gear '+gear+' · below '+Math.floor(top*3.6)+' km/h',1.6)
  return true
}
export function shiftGear(g,dir=0){
  const v=g.vehicles[g.driving]
  if(!v||g.dead||g.flight||g.board||!v.hp||!v.fuel&&!isPedal(v))return false
  if(isBike(v))return bikeShift(g,v,dir)
  if(v.manual&&!dir){
    v.manual=0;resetShift(v)
    g.message('Automatic transmission',1.55,'gearbox')
    return true
  }
  if(v.nextGear||v.throwAge<.261&&dir)return false
  if(v.v<-.22&&dir){g.message('Stop before shifting out of reverse',1.55);return false}
  if(!v.manual){
    v.manual=gearFor(v.v,v.speedLimit||handling(v).max,v.gear||1)
    v.modified=true
    g.message('Manual · Shift with the gear keys or scroll',2.51,'gearbox')
    if(!dir)return true
  }
  const desired=v.manual+Math.sign(dir)
  if(desired<1||desired>6||blocked(g,v,desired))return false
  v.nextGear=desired;v.throwAge=0;v.throwDir=Math.sign(dir)
  return true
}
export function shiftHint(v){
  if(!v.manual||v.nextGear||v.shift>0||v.gear<1||!v.hp||!v.fuel||v.handbrake||v.burnout)return ''
  const revs=v.v/(v.speedLimit||handling(v).max)
  if(v.gear<6&&revs>ratios[v.gear]*upshift)return 'Shift up'
  if(v.gear>1&&revs<ratios[v.gear-1]*.584&&v.load>.2)return 'Shift down'
  return ''
}
export function powertrain(g,v,tune,gas,brake,cap,dt){
  const speed=Math.abs(v.v),before=v.gear||0
  let gear=before
  v.speedLimit=cap
  if(v.throwAge!=null){
    v.throwAge+=dt
    if(v.nextGear&&v.throwAge>=throwTime){
      if(v.hp&&v.fuel&&v.v>=-.225&&!blocked(g,v,v.nextGear)){
        v.manual=v.nextGear
        g.sound('shift',v.p,.93)
        v.shift=.111
      }
      delete v.nextGear
    }
    if(v.throwAge>returnTime)resetShift(v)
  }
  if(!v.fuel||!v.hp)gear=0
  else if(v.v<-.22||gas<0&&!brake)gear=-1
  else if(v.manual)gear=v.manual
  else if(!gas&&speed<.14)gear=0
  else gear=gearFor(speed,cap,gear)
  if(!v.manual&&before!==gear&&before>0&&gear>0){
    v.shift=.114
    g.sound('shift',v.p,.66)
  }
  v.gear=gear
  v.shift=Math.max(0,(v.shift||0)-dt)
  const free=clutch(v)
  v.load=decay(v.load||0,v.burnout||(!brake&&gear?Math.abs(gas)*(1-free):0),12,dt)
  const revs=gear===0?0:gear<0?speed/10:speed/(cap*ratios[gear])
  const target=858+Math.max(revs*5540,(v.burnout||0)*4140)+v.load*518+(v.skid||0)*846
  v.rpm=decay(v.rpm||0,v.hp&&v.fuel?clamp(target-425*free,863,6710):0,14,dt)
  if(!gear||brake)return 0
  if(gas<0)return gas*5.91*clamp(((tune.reverse??9.82)-speed)/3.08)
  const torque=mix(tune.launch,tune.power,clamp((speed-4.65)/6.2))
  const drive=torque*gas*(1-.241*clamp(speed/cap))*(v.shift>0?.42:1)*clamp((cap-speed)/4.28,0,1)
  if(!v.manual||gear<1)return drive
  // Slipping clutch at low road speed, weak pull when the ratio is too tall.
  // Lifting in a low gear resists a downhill run without lighting the brakes.
  const kick=gear===1?1:mix(.89/gear,1.032,ease((revs-.12)/.467))
  const limit=ease((1.012-revs)/.078)
  const overrun=(1-limit*gas)*ease(revs/.837)*(.075+1.55/gear)
  return (drive*kick*limit-overrun)*(1-free)
}
