import {clamp,dot,facing,normal,turn} from '../geo.js'
import {isBike} from '../cycles/catalogue.js'
import {handling} from '../tuning.js'
import {runningGear,suspension} from '../vehicle-surface.js'
import {driveStep} from '../chassis.js'
import {looseStep,resolveContact} from '../car-impact.js'
import {stripSurface} from '../road-grip.js'
import {beginDrive,captureStep,crashes,followThrough,recordingLimit} from './record.js'
import {course,slopes,strips,stripFinish,testVehicle,testWorld} from './trial.js'

export const fractions=[25,50,75,100,125]
export const brakes=[-1,0,.3,.6,1]
export const referenceRun={speed:100,brake:-1,road:-1,grade:-1}

export function canRematch(cut){
  const s=cut?.strike
  return !!s&&!!s.hit&&!isBike(cut.car)&&isBike(cut.bike)&&cut.car.id!==cut.bike.id&&
    Number.isFinite(cut.closing)&&cut.closing>=.44&&
    [s.long,s.lateral,s.spin,...cut.slope,...Object.values(s.hit)].every(Number.isFinite)
}
function valid(cut,choice){
  return canRematch(cut)&&choice&&fractions.includes(choice.speed)&&brakes.includes(choice.brake)&&
    Number.isInteger(choice.road)&&choice.road>=-1&&choice.road<strips.length&&
    Number.isInteger(choice.grade)&&choice.grade>=-1&&choice.grade<slopes.length
}

// Keep the recorded front and side axes even in reverse. Only the sign of
// the longitudinal grade is relative to the direction of travel.
export function matchCourse(cut){
  const s=cut.strike
  const forward=facing(cut.contact.car.yaw),side=normal(forward),sign=s.long<0?-1:1
  const material=stripSurface(s.ground,s.finish)
  const wet=clamp(s.wet),snow=clamp(s.snow)
  const finish=material?(s.finish&&s.finish!=='Mixed'?s.finish:material):'asphalt'
  const weather=snow>.48?'Snow':wet>.25?'Wet':'Dry'
  const label=weather+' · '+finish+(material&&s.finish!=='Mixed'?'':' proxy')
  // A steep break in the ground at a wall is not a runnable hillside.
  const rise=dot(cut.slope,forward)*sign,bank=dot(cut.slope,side)
  const scale=.28/Math.max(.28,Math.hypot(rise,bank))
  return {forward,side,sign,material:material||'asphalt',wet,snow,label,rise:rise*scale,bank:bank*scale,limited:scale<1}
}

// Branch at the real contact, before the first impulse. A straight run-up
// would miss a turning sideswipe and change the lever on a grazing hit.
// This world owns every mutable object. Only two fresh vehicles, no cargo,
// other traffic or live game callbacks, are placed on the contact plane.
export function runRematch(cut,choice=referenceRun){
  if(!valid(cut,choice))return
  const {speed,road,brake,grade}=choice
  const {car,bike}=cut.contact,s=cut.strike,ratio=speed/100
  if(cut.closing*ratio<.44)return
  const ref=matchCourse(cut)
  const {side,forward,sign}=ref
  const rise=grade<0?ref.rise:slopes[grade][1],bank=grade<0?ref.bank:slopes[grade][2]
  const space=course(road<0?ref.material:stripFinish(road),rise,bank,sign,true)
  const delta=[bike.x-car.x,bike.z-car.z]
  const a=testVehicle(cut.car,[0,0],0)
  const b=testVehicle(cut.bike,[dot(delta,side),-dot(delta,forward)],turn(car.yaw,bike.yaw))
  a.v=s.long*ratio;a.lateral=s.lateral*ratio;a.spin=s.spin*ratio
  a.steer=car.steer;a.wheelAngle=car.wheelAngle
  a.rack=cut.car.rack;a.chains=cut.car.chains
  a.heaveSpeed=a.v*rise*sign+a.lateral*bank
  a.pitchRate=a.rollRate=0
  b.tip=bike.tip;b.crank=cut.bike.crank
  const g=testWorld(a,b,space,road<0?ref.wet:Number(road===1),road<0?ref.snow:Number(road===2))
  suspension(space,a,runningGear(a))
  const dt=1/120
  g.time=dt
  const recording=beginDrive(g,a,dt,dt)
  resolveContact(g,a,{...s.hit,entity:b.id,other:b},handling(a))
  space.reposition(a)
  looseStep(g,dt)
  captureStep(recording,g,a)
  const result=crashes(g)[0]
  if(!result)return
  const keys={}
  while(g.time<recordingLimit+followThrough+1){
    if(result.ended&&(result.ended!=='At rest'||g.time>=result.start+result.end+followThrough))break
    keys.jump=brake>=0&&g.time-result.start>=brake
    g.time+=dt
    driveStep(g,keys,dt)
  }
  // No invented approach before a test which begins at contact.
  result.frames=result.frames.slice(result.frames.indexOf(result.contact))
  return result
}

export function openRematch(source,index,prior,choice){
  if(!canRematch(source))return
  choice??={...referenceRun,...(source.closing>=.88?{speed:50}:{brake:0})}
  if(!valid(source,choice))return
  const same=prior?.source===source
  const base=same?prior.list[1]:runRematch(source)
  if(!base)return
  const test=runRematch(source,choice)
  if(!test)return
  const street=same?prior.list[0]:{...source,frames:source.frames.slice(source.frames.indexOf(source.contact))}
  return {source,index,list:[street,base,test],choice:{...choice}}
}
