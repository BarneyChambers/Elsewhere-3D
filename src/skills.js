// The simulation and the journal read the same curves. Keep this file
// independent of items, actors and the renderer so saved XP needs no UI.
export const carryBonus=level=>level*.6
export const endurance=level=>1+.035*level
export const campIntegrity=level=>145+5*level
export const healing=level=>1+level*.035
export const mealBonus=level=>level
export const extraDraw=level=>level*.048
export const crouchNoise=level=>1-level*.025
export const strikeBonus=(level,shove=false)=>level*(shove?.4:1.87)
export const wrenchGain=level=>14+level
export const xpFor=level=>8*level*level

const rounded=n=>String(Math.round(n*100)/100)
const gain=n=>'+'+rounded(n)
const effects={
  fitness:l=>gain(carryBonus(l))+' kg capacity. Running and cycling cost '+rounded(100/endurance(l))+'% of base stamina.',
  craft:l=>'New camp structures start with '+campIntegrity(l)+' health.',
  care:l=>gain((healing(l)-1)*100)+'% health from healing supplies.',
  cook:l=>gain(mealBonus(l))+' mood from cooked meals with a food group.',
  forage:l=>rounded(extraDraw(l)*100)+'% chance of an extra draw from a fresh stash. Excludes woodland and infected.',
  stealth:l=>rounded((1-crouchNoise(l))*100)+'% less noise while moving crouched.',
  fight:l=>gain(strikeBonus(l))+' base melee damage. Shoves gain '+rounded(strikeBonus(l,true))+'.',
  drive:l=>'Wrench repairs restore up to '+wrenchGain(l)+' points. The repair limit is 65%.'
}
const training={
  fitness:'Run, pedal or exercise.',
  craft:'Make equipment or camp supplies.',
  care:'Dress a wound or treat a companion.',
  cook:'Prepare meals or make coffee.',
  forage:'Harvest crops, gather or fish.',
  stealth:'Move while crouching.',
  fight:'Defeat infected in melee or time a parry.',
  drive:'Drive or service a vehicle.'
}
export function skillProgress(key,xp,level){
  const base=xpFor(level),next=xpFor(level+1),complete=level>=10
  return {
    effect:effects[key](level),train:training[key],
    next:complete?null:effects[key](level+1),
    remaining:complete?0:Math.ceil(next-xp),
    percent:complete?100:Math.max(0,Math.min(100,100*(xp-base)/(next-base)))
  }
}
