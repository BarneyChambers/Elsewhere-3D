// All times are in game minutes. The journal and damage integration share
// thresholds, including the strict inequality at the illness boundary.
export const illnessRecovery=.12,infectionGrowth=.031
export const sickLimit=45,feverLimit=99.9,healingLimit=55
export const recoveryFood=49,recoveryWater=42
const active=g=>g.mode!=='explore'&&!g.benchmark
export const canRecover=g=>g.food>recoveryFood&&g.water>recoveryWater&&g.infection<healingLimit&&
  !g.bleed&&g.warmth>0&&g.illness<=sickLimit

export function consumptionWarning(g,item){
  if(!item?.risk)return ''
  const projected=Math.min(100,g.illness+item.risk)
  const effect=active(g)&&projected>sickLimit?
    'Health will fall for up to '+Math.ceil((projected-sickLimit)/illnessRecovery)+' min without treatment.':
    active(g)?'Health starts falling above '+sickLimit+'.':'Illness damage is off in this mode.'
  const advice=item.id==='dirty'?'Purify it over a fire.':item.id==='spoiled'?'Use it for compost.':'Cook it first.'
  return 'Illness will rise to '+Math.ceil(projected)+' / 100. '+effect+' '+advice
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
  if(g.energy<18)advice.push('Low energy limits your stamina to '+Math.round(g.staminaLimit)+'. Sleep somewhere safe.')
  if(active(g)&&g.health<100)advice.push(canRecover(g)?'Health is recovering. Medical supplies can speed it up.':
    'Natural healing needs food above '+recoveryFood+', water above '+recoveryWater+' and infection below '+healingLimit+'. Stop bleeding and other ongoing damage first.')
  return advice
}
