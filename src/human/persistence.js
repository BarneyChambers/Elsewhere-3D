import {decodeAppearance,validAppearance,stateDefaults,updateAppearanceState} from '../../Elsewhere/characters/appearance.js'
import {MINUTES_PER_SECOND,hasCalendar} from '../climate.js'
import {exerting,movingOnFoot} from '../condition-guide.js'
import {showerRunning} from '../shower.js'
import {canGrowBeard} from './wardrobe.js'

// A saved code identifies the original adult. Symptoms, clothing wear and
// time outdoors belong to this playthrough and cannot rewrite the code.
export function validHumanSave({human,humanState}){
  if(human===undefined)return humanState===undefined
  if(!validAppearance(human))return false
  if(humanState===undefined)return true
  try{updateAppearanceState(humanState);return true}catch{return false}
}

export function equipHuman(g,code,state){
  if(code===undefined){
    delete g.human
    delete g.humanState
    delete g.growsBeard
    return
  }
  if(!validHumanSave({human:code,humanState:state}))throw Error('Invalid human appearance')
  const person=decodeAppearance(code)
  g.human=code
  g.growsBeard=canGrowBeard(person.style)
  // Keep fractional progress. Repeatedly rounding after a five-second
  // checkpoint would otherwise prevent a slow-growing beard or scar.
  g.humanState=state?{...stateDefaults,...state}:person.state
  if(!g.growsBeard)g.humanState.beardGrowth=0
}

const clamp=x=>Math.max(0,Math.min(1,x))
export function markInjury(g,loss){
  const s=g.humanState
  if(!s||!(loss>0))return
  s.bruising=clamp(s.bruising+loss*.035)
  s.blood=clamp(s.blood+loss*.017)
  s.scarring=clamp(s.scarring+Math.max(0,loss-5)*.005)
  s.wear=clamp(s.wear+loss*.004)
}

// Sleep, transit and other actions may save before another frame runs.
// Apply only the minutes actually lived, even on a fatal interval. Setting
// a scenario's clock or adopting a room clock must not age the survivor.
export function advanceAppearanceTime(g,minutes){
  const s=g.humanState
  if(!s||g.dead||g.serverReplica)return
  s.bruising=clamp(s.bruising-minutes/2160)
  if(g.growsBeard)s.beardGrowth=clamp(s.beardGrowth+minutes/10080)
  if(g.mode==='survival'&&g.food<25)s.weightDelta=Math.max(-1,s.weightDelta-minutes/28800)
  s.infection=g.infection>0?Math.min(5,Math.floor(g.infection*.06)):-1
}

// Physical time drives rain, exertion and washing. Only unbound exploration
// can bypass Survival.advance for accelerated time. Calendar retries and
// refused frames have no additional exposure to daylight.
export function advanceAppearance(g,dt,step){
  const s=g.humanState
  if(!s||g.dead||g.serverReplica)return
  const bound=hasCalendar(g)
  const rate=!bound&&g.mode==='explore'?g.climateControl?.rate??1:1
  const minutes=bound?(step?.fresh?step.deltaMs/60000:0):dt*MINUTES_PER_SECOND*rate
  if(rate!==1)advanceAppearanceTime(g,minutes)
  const shower=showerRunning(g),rinse=shower?dt*.4:g.swimming?dt*.06:0
  const outdoors=!g.room&&!g.flight&&!g.driving&&!g.passenger&&!g.pilot&&!g.trainTrip
  const rain=outdoors?g.rain||0:0
  const walking=movingOnFoot(g),effort=exerting(g)
  s.wetness=g.swimming||shower?1:clamp(s.wetness+dt*(rain>.08?rain*.095:g.atFire?-.045:-.009))
  s.sweat=clamp(s.sweat+dt*(effort?.03:g.swimming?.012:-.009)-rinse)
  s.dirt=clamp(s.dirt+(walking?dt*(effort?.0018:.00095)*(1+rain):0)-rinse)
  s.blood=clamp(s.blood+dt*((g.bleed||0)*.006-.00035)-rinse)
  s.wear=clamp(s.wear+(walking?dt*(effort?.00015:.00008):0))
  if(outdoors&&!g.dark&&rain<.08)s.sun=clamp(s.sun+Math.min(minutes,dt*2)/2160)
}
