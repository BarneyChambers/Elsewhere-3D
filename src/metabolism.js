import {clamp} from './geo.js'
import {climateAt,exposureRates,consumption,evolveClimate,MINUTES_PER_SECOND} from './climate.js'
import {recover} from './wellbeing.js'
import {advanceGarments} from './garment-care.js'
import {campContact} from './camp-contact.js'
import {exerting,illnessRecovery,infectionGrowth,sickLimit,feverLimit,healingLimit,recoveryFood,recoveryWater,normalEnergy} from './condition-guide.js'
const untilEmpty=(amount,rate)=>amount<=0?0:rate>0?amount/rate:Infinity

// For a live step a single fire that covers the whole interval is
// enough. The outlook asks for the last reachable fire to burn out.
export function campHeat(g,through=Infinity){
  let until=0
  for(const b of g.structures){
    if(b.type!=='fire'||b.until<=g.clock||b.until<=until||!campContact(g,b,g,'heat'))continue
    until=b.until
    if(until>=through)break
  }
  return until
}

// Needs change at fixed rates within one weather slice. Only charge damage
// while a condition is active, even when it starts or clears mid-slice.
// Return the time lived so every other timer stops at the same instant.
function advanceHealth(g,start,minutes,food,water,warmth,trace){
  if(g.mode==='explore'||g.benchmark)return minutes
  const hunger=untilEmpty(g.food,food),thirst=untilEmpty(g.water,water)
  const cold=warmth>0?Infinity:untilEmpty(g.warmth,-warmth)
  const recovery=(g.illness-sickLimit)/illnessRecovery
  const fever=g.infection?(feverLimit-g.infection)/infectionGrowth:Infinity
  const healing=Math.min(untilEmpty(g.food-recoveryFood,food),untilEmpty(g.water-recoveryWater,water),
    g.infection?(healingLimit-g.infection)/infectionGrowth:Infinity)
  // The common case needs no list of damage transitions per frame.
  if(!g.bleed&&recovery<=0&&Math.min(hunger,thirst,cold,fever)>=minutes){
    if(healing>0)g.health=Math.min(100,g.health+.023*Math.min(minutes,healing))
    return minutes
  }
  let from=0
  for(const end of [hunger,thirst,cold,recovery,fever,healing,minutes].sort((a,b)=>a-b)){
    if(end<=from)continue
    const harm=Number(from>=hunger)+Number(from>=thirst)*1.8+Number(from>=cold)+Number(from<recovery)*.71+Number(from>=fever)*3
    const rate=harm*.37+g.bleed*.48
    if(rate>0){
      // A short illness can hurt and then heal inside a single step.
      // Comparing the two endpoints would hide the loss and its cause.
      if(trace)trace.harm(start+from,g.bleed?'bleed':from>=thirst?'water':from>=hunger?'food':
        from>=cold?'warmth':from<recovery?'illness':'infection',Math.max(0,g.health-rate*(end-from)))
      if(g.health<=rate*(end-from)+1e-12){
        const lived=Math.min(end,from+g.health/rate)
        g.health=0
        g.deathCause||=[
          g.bleed&&'Blood loss',from>=thirst&&'Dehydration',from>=hunger&&'Starvation',
          from>=cold&&'Exposure',from<recovery&&'Illness',from>=fever&&'Infection'
        ].filter(Boolean).join(' · ')
        return lived
      }
      g.health-=rate*(end-from)
    }else if(from<healing)g.health=Math.min(100,g.health+.023*(end-from))
    if(end===minutes)break
    from=end
  }
  return minutes
}

// One weather slice for both real time and a personal forecast. Only the
// live game advances shared shelters, sends notices or spends supplies.
export function advanceVitals(g,minutes,activity,worldStep,trace,target){
  let heated
  if(!g.room&&activity!=='travel'){
    const end=target??g.clock+minutes
    const until=g.heatedUntil??campHeat(g,end)
    heated=until>=end||!!g.hob
    // Count the heat up to (and including) the last fraction of fuel.
    // Advance all other timers with the same two intervals.
    if(!heated&&until>g.clock){
      const lived=advanceSlice(g,until-g.clock,activity,worldStep,true,trace,target===undefined?undefined:until)
      if(g.health<=0)return lived
      return lived+advanceSlice(g,end-g.clock,activity,worldStep,false,trace,target)
    }
  }
  return advanceSlice(g,minutes,activity,worldStep,heated,trace,target)
}

function advanceSlice(g,minutes,activity,worldStep,heated,trace,target){
  const start=g.clock
  // Adding a rounded interval back to its start can miss an expiry.
  // Settle a complete step at its original deadline, never past death.
  const end=target??start+minutes
  const requested=minutes
  g.clock=end
  const running=activity==='awake'&&exerting(g)
  const {warmth,thirst}=exposureRates(g,running,activity,heated)
  const rate=activity==='sleep'?0:g.rules?.needs??1
  const food=rate*(consumption.food+(running?.0033:0))
  const water=rate*(consumption.water+thirst+(running?.0065:0))
  minutes=advanceHealth(g,start,minutes,food,water,warmth,trace)
  if(trace){
    const report=(key,rate)=>{
      const offset=untilEmpty(g[key],rate)
      if(offset<=minutes)trace.empty(start+offset,key)
    }
    report('food',food);report('water',water)
    if(warmth<=0)report('warmth',-warmth)
  }
  g.clock=minutes===requested?end:start+minutes
  recover(g,minutes,activity)
  const smoke=worldStep?.(g,start)??0
  advanceGarments(g,start,activity,heated)
  evolveClimate(g,minutes/MINUTES_PER_SECOND)
  g.food=Math.max(0,g.food-minutes*food)
  g.water=Math.max(0,g.water-minutes*water)
  // Time awake carries no energy cost. A survivor can recover while
  // walking or travelling, including after loading a depleted save.
  // Keep explicit costs (such as steady aim) and preserve any boost
  // above the normal starting reserve from food or a voluntary nap.
  if(g.energy<normalEnergy&&activity!=='sleep'&&activity!=='exercise'&&!running&&
      (activity!=='awake'||!g.focus))g.energy=Math.min(normalEnergy,g.energy+Math.max(0,minutes-smoke)*.1)
  g.mood=clamp(g.mood+minutes*(g.room?.015:climateAt(g).dark?-.038:-.006),0,100)
  g.warmth=clamp(g.warmth+warmth*minutes,0,100)
  g.pain=Math.max(0,g.pain-.076*minutes)
  g.illness=Math.max(0,g.illness-illnessRecovery*minutes)
  if(g.infection>0)g.infection=Math.min(100,g.infection+minutes*infectionGrowth)
  return minutes
}
