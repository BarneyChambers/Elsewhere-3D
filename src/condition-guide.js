import {expiredCount} from './food/freshness.js'
import {phrase} from './message-format.js'

// All times are in game minutes. The journal and damage integration share
// thresholds, including the strict inequality at the illness boundary.
export const illnessRecovery=.12,infectionGrowth=.031
export const sickLimit=45,feverLimit=99.9,healingLimit=55
export const recoveryFood=49,recoveryWater=42
export const normalEnergy=90
const active=g=>g.mode!=='explore'&&!g.benchmark

// Chassis speed, deck travel and river drift are not a walking stride.
// A survivor standing on a moving support must also be moving their feet.
export function movingOnFoot(g){
  if(!(g.speed>.36)||g.driving||g.passenger||g.pilot||g.helm||g.flight||g.trainTrip||
    g.board||g.rideBoard||g.seat||g.swimming)return false
  return !g.support||!!g.velocity&&Math.hypot(...g.velocity)>.36
}
export function exerting(g){
  if(g.driving){
    const v=g.vehicles?.[g.driving]
    return !!(g.speed>.36&&v?.pedalling&&v.load>.01)
  }
  // The normal walk reaches 3.03 m/s. Keep a margin above it for
  // movement impulses and still count a deliberate slow, crouched run.
  return movingOnFoot(g)&&!!(g.sprint||g.speed>3.4)
}
export const canRecover=g=>g.food>recoveryFood&&g.water>recoveryWater&&g.infection<healingLimit&&
  !g.bleed&&g.warmth>0&&g.illness<=sickLimit

const dehydrates=(g,item)=>item.water<0&&g.water+item.water<=0
// Both the urgent HUD hint and the longer outlook must point at usable
// supplies. A salty ration must not trade starvation for dehydration.
export function canRelieve(g,item,key){
  if(!(item?.[key]>0)||item.risk||item.ingredient||dehydrates(g,item))return false
  const n=g.bag[item.id]
  if(!n||expiredCount(g.perishable?.[item.id],n,g.clock)===n)return false
  return item.group==='Provisions'||item.group==='Care'&&(!item.site||g.wellbeing?.[item.site]>0)
}

export function consumptionWarning(g,item){
  if(!item)return ''
  const n=g.bag?.[item.id],lost=expiredCount(g.perishable?.[item.id],n,g.clock)
  if(lost&&lost===n)return phrase('food.stale.all','This stack has spoiled. Use it for compost.')
  const warnings=[]
  if(lost)warnings.push(phrase('food.stale.some','{lost} spoiled. {left} still usable.',{lost,left:n-lost}))
  if(active(g)&&g.water>0&&dehydrates(g,item))
    warnings.push(phrase('food.salt','This serving will leave you dehydrated. Drink first.'))
  if(!item.risk)return warnings.join(' ')
  const projected=Math.min(100,g.illness+item.risk)
  const effect=active(g)&&projected>sickLimit?
    'Health will fall for up to '+Math.ceil((projected-sickLimit)/illnessRecovery)+' min without treatment.':
    active(g)?'Health starts falling above '+sickLimit+'.':'Illness damage is off in this mode.'
  const advice=item.id==='dirty'?'Purify it over a fire.':item.id==='spoiled'?'Use it for compost.':'Cook it first.'
  warnings.push('Illness will rise to '+Math.ceil(projected)+' / 100. '+effect+' '+advice)
  return warnings.join(' ')
}

function feverTime(minutes){
  if(minutes<60)return minutes+' in-game minute'+(minutes===1?'':'s')
  const total=Math.round(minutes/60),days=Math.floor(total/24),hours=total%24
  const day=days+' in-game day'+(days===1?'':'s')
  const hour=hours+(days?' ':' in-game ')+'hour'+(hours===1?'':'s')
  return days?day+(hours?' and '+hour:''):hour
}

export function conditionAdvice(g){
  const advice=[]
  if(!active(g))advice.push('Passive survival damage and natural healing are off in this mode.')
  if(g.bleed)advice.push('Bleeding prevents sleep. Use a bandage, a cloth wrap or a first aid kit. Pressure dressings and rescue rolls also stop bleeding.')
  if(g.infection){
    if(g.infection>=feverLimit)advice.push(active(g)?'Fever is draining health. Treat it immediately.':'Severe infection.')
    else advice.push('Infection grows. Fever begins in about '+feverTime(Math.ceil((feverLimit-g.infection)/infectionGrowth))+'.')
    advice.push('Herbal salve removes 11 infection. An inhibitor removes 65. An inhibitor patch removes 28. Reach zero to stop it growing.')
  }
  if(g.illness){
    const severe=g.illness>sickLimit
    advice.push((severe&&active(g)?'Illness is draining health. ':'Illness fades over time. ')+
      'Electrolyte salts remove 48. Travel drops remove 28. Untreated symptoms clear in about '+Math.ceil(g.illness/illnessRecovery)+' min.')
  }
  if(g.warmth<18)advice.push('Cold exposure. Leave the water, go indoors or stand by a lit fire. Herbal tea also warms you.')
  if(g.food<18||g.water<18)advice.push('Eat or drink before a reserve reaches zero. Clean water and cooked food avoid illness.')
  if(g.pain>0)advice.push('Pain slows movement. Rest or use pain relief.')
  if(g.energy<18)advice.push('Low energy limits your stamina to '+Math.round(g.staminaLimit)+'. Lower your weapon and walk to recover. Camp coffee works faster.')
  if(active(g)&&g.health<100)advice.push(canRecover(g)?'Health is recovering. Medical supplies can speed it up.':
    'Natural healing needs food above '+recoveryFood+', water above '+recoveryWater+' and infection below '+healingLimit+'. Stop bleeding and other ongoing damage first.')
  return advice
}
