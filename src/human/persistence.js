import {decodeAppearance,validAppearance,stateDefaults,updateAppearanceState} from '../../Elsewhere/characters/appearance.js'
import {exerting,movingOnFoot} from '../condition-guide.js'
import {showerRunning} from '../shower.js'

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
    delete g.humanClock
    return
  }
  if(!validHumanSave({human:code,humanState:state}))throw Error('Invalid human appearance')
  g.human=code
  // Keep fractional progress. Repeatedly rounding after a five-second
  // checkpoint would otherwise prevent a slow-growing beard or scar.
  g.humanState=state?{...stateDefaults,...state}:decodeAppearance(code).state
  g.humanClock=g.clock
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

// Calendar time drives age-related and lasting effects. Physical time
// drives rain, exertion and washing. Skip the replica's prediction step.
export function advanceAppearance(g,dt){
  const s=g.humanState
  if(!s||g.dead||g.serverReplica)return
  const minutes=Math.max(0,g.clock-g.humanClock)
  g.humanClock=g.clock
  const shower=showerRunning(g),rinse=shower?dt*.4:g.swimming?dt*.06:0
  const outdoors=!g.room&&!g.flight&&!g.driving&&!g.passenger&&!g.pilot&&!g.trainTrip
  const rain=outdoors?g.rain||0:0
  const walking=movingOnFoot(g),effort=exerting(g)
  s.wetness=g.swimming||shower?1:clamp(s.wetness+dt*(rain>.08?rain*.095:g.atFire?-.045:-.009))
  s.sweat=clamp(s.sweat+dt*(effort?.03:g.swimming?.012:-.009)-rinse)
  s.dirt=clamp(s.dirt+(walking?dt*(effort?.0018:.00095)*(1+rain):0)-rinse)
  s.blood=clamp(s.blood+dt*((g.bleed||0)*.006-.00035)-rinse)
  s.wear=clamp(s.wear+(walking?dt*(effort?.00015:.00008):0))
  s.bruising=clamp(s.bruising-minutes/2160)
  s.beardGrowth=clamp(s.beardGrowth+minutes/10080)
  if(outdoors&&!g.dark&&rain<.08)s.sun=clamp(s.sun+Math.min(minutes,dt*2)/2160)
  if(g.mode==='survival'&&minutes){
    const deficit=(g.food??100)<25
    s.weightDelta=Math.max(-1,Math.min(1,s.weightDelta+(deficit?-minutes/28800:0)))
  }
  s.infection=g.infection>0?Math.min(5,Math.floor(g.infection*.06)):-1
}
