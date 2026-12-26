import {actionKeys,quickAidItem} from './action-bar.js'
import {guardCost} from './combat.js'
import {keyName} from './key-bindings.js'
import {items} from './items.js'
import {carePlan} from './care.js'
import {sickLimit,feverLimit,canRelieve} from './condition-guide.js'
import {exposureRates} from './climate.js'
import {withinExitSpeed,roadSpeed} from './chassis.js'
import {bikeType} from './cycles/catalogue.js'

const handsFree=g=>!g.board&&!g.rideBoard&&!g.placement&&!g.glasses&&!g.passenger&&!g.trainTrip&&!g.flight&&!g.pilot&&!g.helm
const canDodge=g=>!g.driving&&!g.seat&&!g.vault&&!g.air&&!g.swimming&&!g.evading&&g.stamina>=18&&g.time>=g.evadeAgain
const hint=(text,action,condition)=>({text,key:action?keyName(action):'',condition})
const dressings={bandage:'Bandage',wrap:'Cloth wrap',plasters:'Plasters',gauze:'Gauze',fieldPad:'Pressure pad',kit:'First aid kit',rescueRoll:'Rescue roll'}

// Differentiate partial bleeding control from a dressing that can stop
// the wound. The shortcut may change with a drawn gun or a driver's seat.
function directAid(g){
  const bleeding=g.bleed>0
  if(!handsFree(g))return
  const id=quickAidItem(g)
  if(!id)return bleeding?g.bag.cloth?hint('Check wrap recipe','craft','Bleeding'):hint('Find a dressing',null,'Bleeding'):null
  const plan=carePlan(g,items[id])
  if(!plan?.useful||!bleeding&&!plan.stats.health)return
  const action=g.equip.gun||g.driving?'heal':'dress'
  const label=bleeding?(g.bleed+plan.stats.bleed>0?'Slow bleeding':'Stop bleeding'):'Heal'
  return hint(dressings[id],action,label)
}

export function bleedingHint(g,settings){
  if(!g.bleed)return ''
  if(settings.hints===false)return 'Bleeding'
  const aid=directAid(g)
  return !aid?'Bleeding':['Bleeding',aid.key,aid.text].filter(Boolean).join(' · ')
}

// The metabolism integrator also checks warmth direction. Entering a
// shelter at zero warmth brings the exposure warning to an immediate end.
export function activeDrains(g){
  if(g.mode==='explore'||g.benchmark)return ''
  let causes=''
  if(g.bleed>0)causes+='Bleeding'
  if(g.infection>=feverLimit)causes+=' Fever'
  if(g.water<=0)causes+=' Dehydration'
  if(g.warmth<=0&&exposureRates(g).warmth<=0)causes+=' Exposure'
  if(g.food<=0)causes+=' Starvation'
  if(g.illness>sickLimit)causes+=' Illness'
  return causes.trim()
}

const responses={
  Fever:['infection','Find an inhibitor'],Illness:['illness','Find salts'],
  Starvation:['food','Find food'],Dehydration:['water','Find clean water'],
  Exposure:['warmth','Get indoors']
}
function relief(g,cause){
  if(cause==='Bleeding')return directAid(g)
  const [field,fallback]=responses[cause]
  const helps=id=>canRelieve(g,items[id],field)
  const index=g.actionBar?.findIndex((id,i)=>!(g.driving&&actionKeys[i]==='KeyG')&&helps(id))??-1
  if(index>=0)return hint(items[g.actionBar[index]].name,'slot'+(index+1))
  const packed=Object.keys(g.bag).find(helps)
  if(packed)return hint(items[packed].name,'pack')
  return hint(cause==='Exposure'&&g.swimming?'Leave the water':fallback)
}

export function damageAdvice(g,kind,drains){
  if(kind==='air'&&g.pilot){
    if(g.pilot.airborne)return hint('Land before first aid')
    if(Math.abs(g.pilot.v)>.78)return hint('Stop before first aid')
    return hint('Exit for first aid','disembark')
  }
  if(!handsFree(g))return
  if(kind==='fire')return hint('Leave the flames')
  if(g.bleed>0)return directAid(g)
  if(!kind)return drains?relief(g,drains.split(' ')[0]):undefined
  if(kind==='impact'||kind.startsWith('car')){
    const v=g.vehicles[g.driving]
    if(!v)return
    if(v.tumble)return v.tumble.rest&&roadSpeed(v)<=.12?hint('Right vehicle','recover'):hint('Wait for it to settle')
    if(!v.hp)return withinExitSpeed(v)?hint('Exit to repair','exit','Disabled'):hint('Coast to a stop',null,'Disabled')
    const bike=bikeType(v)
    if(v.fuel===0&&!bike?.pedal){
      const battery=bike?.unit==='battery'
      if(!withinExitSpeed(v))return hint('Coast to a stop')
      if(battery)return g.bag.cell?hint('Exit to fit battery','exit'):hint('Find a battery')
      return g.bag.fuel||g.bag.roadTin?hint('Exit to refuel','exit'):hint('Find fuel')
    }
    return hint(kind==='impact'?'Check vehicle at a stop':bike?'Ride clear':'Drive clear')
  }
  if(kind==='shot')return canDodge(g)?hint('Dodge to cover','dodge'):hint('Break line of sight')
  if(kind==='blast'||kind==='air')return directAid(g)??hint('Move clear')
  if(g.driving||g.seat||g.vault||g.evading||g.swimming||g.air||g.effects?.toss)return
  if(g.equip.gun)return canDodge(g)?hint('Dodge away','dodge'):hint('Make space')
  if(kind==='parry'&&g.melee.counter?.until>g.time)return
  if(g.stamina<guardCost.guard)return hint('Back off to rest')
  // A toggle key would *lower* a guard that is already raised.
  if(g.focus){
    if(kind==='biteLate')return hint('Guard sooner next time')
    if(kind==='biteStrike')return hint('Guard between strikes')
    if(kind==='biteStun')return hint('Make space')
    if(kind==='biteFlank')return hint('Turn to face the blow')
    return canDodge(g)?hint('Dodge away','dodge'):hint('Face the threat')
  }
  if(kind==='biteLate')return hint('Guard earlier','guard')
  if(kind==='biteStrike')return hint('Guard between strikes','guard')
  if(kind==='biteStun')return hint('Make space')
  if(kind==='biteFlank')return hint('Turn and guard','guard')
  return hint('Face and guard','guard')
}
