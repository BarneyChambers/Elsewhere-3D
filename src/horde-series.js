import {add,dist,dist2,facing,heading,pad2,readableDistance,sub} from './geo.js'
import {keyName} from './key-bindings.js'
import {seriesLength,stage,waveLimit,pointLimit} from './horde-rules.js'
import {advanceCourier,courierStop,deliveryProgress,stopHeight,validDelivery,validLeg} from './horde-courier.js'
import {advanceBreakout,escaped,escapeOrder,escapeProgress,signalReady,validBreakout,sameBreakout,enoughTravel} from './horde-breakout.js'
import {sampleRound,openingMark,validOpening,validTiming,sameTiming} from './horde-timing.js'

export {seriesLength,stage}
export const streakGap=3,bonusAmmo=600
export const challengeNames={standard:'Standard',hold:'Hold the line',clock:'Beat the clock',chain:'Streak',courier:'Courier',breakout:'Breakout'}
export const knownChallenge=id=>typeof id==='string'&&Object.hasOwn(challengeNames,id)
export const radius=number=>30-2*stage(number)
export const deadline=number=>360-14*stage(number)
export const streakTarget=(number,size)=>Math.min(size,6+2*stage(number))
export function roundTime(duration){
  const seconds=Math.max(0,Math.ceil(duration-1e-6))
  return Math.floor(seconds/60)+':'+pad2(seconds%60)
}

// These are proposals only. The wave's single admission path still checks
// terrain, visibility, spacing and the flood. On a cramped site the caller
// can use the ordinary spread to fill any remaining places.
export function formation(g,random,attempt){
  const turn=g.camYaw,level=stage(g.round.number)
  switch(g.round.series?.choice){
    case 'hold':return add(g.p,facing(turn+random(-Math.PI,Math.PI)),random(23,49-level))
    case 'clock':return add(g.p,facing(turn+Math.PI+random(-.52,.52)),random(36-level,61-level))
    case 'chain':return add(g.p,facing(turn+(attempt%2?2.18:-2.18)+random(-.32,.32)),random(35-level,58-level))
    case 'breakout':{
      const lane=g.round.series.breakout.lane,exit=lane?heading(sub(lane.exit,g.p)):turn
      return add(g.p,facing(exit+Math.PI+random(-1.38,1.38)),random(30-level*.6,53))
    }
    case 'courier':{
      const {home,pickup}=g.round.series.delivery
      const axis=heading(sub(pickup,home))
      return add(g.p,facing(axis+(attempt%2?1:-1)*random(1.18,2.41)),random(39-level,61-level))
    }
  }
}

// The player can leave the debrief and come back from Pause. Keep these
// checks shared by both routes so an unsafe seat never loses its occupant.
export function roundRestriction(g){
  if(g.flight)return 'Land before calling the next horde.'
  if(g.helm)return 'Go ashore before calling the next horde.'
  if((g.pilot||g.driving)&&(!g.space.get(g.p)||g.space.water(g.p)))
    return 'Stay here and move inland before calling the next horde. Keep your vehicle and score.'
  if(g.board||g.trainTrip||g.vault||g.air&&!g.pilot)return 'Finish moving before calling the next horde.'
  if(g.space.metro(g.p,g.y))return 'Return to the surface before calling the next horde.'
}

export function canAdvanceHorde(g){
  return g.mode==='horde'&&!g.benchmark&&g.ready&&!g.needsRally&&!g.dead&&g.health>0&&
    g.round.cleared&&g.round.size>0&&Number.isSafeInteger(g.round.number+1)&&
    !g.enemies.some(z=>z.hp>0)&&!roundRestriction(g)
}

export function recoverBetweenRounds(g){
  g.health=g.stamina=g.food=g.water=g.energy=g.warmth=g.mood=g.charge=100
  g.bleed=g.pain=g.infection=g.illness=0
  Object.assign(g.wellbeing,{hands:0,chest:0,legs:0,stress:0,strain:0})
  // A final melee swing, the old crowd's pressure and a sounding lure
  // belong to the previous wave, even if the player continues immediately.
  g.melee.reset(g)
  g.damage=g.stagger=g.cooldown=g.handBusy=0
  g.gesture=g.lure=null
  g.horde.noise=null
  g.horde.attackWait=g.horde.tangle=g.horde.alerted=g.horde.pressure=0
  g.horde.nearest=Infinity
  g.horde.closest=null
}

export function nextSeries(previous,choice='standard'){
  return {choice,history:previous?.history||[],points:previous?.points||0,...(previous?.opening&&{opening:previous.opening}),
    ...(choice==='breakout'&&{breakout:{runs:[],timeouts:0}}),
    peak:0,down:0,chain:0,best:0,extent:0}
}

export function bonusMet(row){
  switch(row?.choice){
    case 'clock':return row.duration<=deadline(row.number)+1e-6
    case 'hold':return row.extent<=radius(row.number)**2
    case 'chain':return row.best>=streakTarget(row.number,row.size)
    case 'courier':return row.leg==='delivered'
    case 'breakout':return escaped(row.breakout,row.number)
    default:return false
  }
}
export const earned=row=>row.size*(bonusMet(row)?2:1)

export function roundOrder(choice,number,size){
  switch(choice){
    case 'clock':return 'Clear the wave in '+roundTime(deadline(number))+' or less'
    case 'hold':return 'Stay within '+radius(number)+' m of the start until clear'
    case 'chain':return 'Down '+streakTarget(number,size)+' in a row, at most '+streakGap+' s apart'
    case 'courier':return 'Collect and return on foot before the last kill. Stay 1 s at each stop.'
    case 'breakout':return escapeOrder(number)
    default:return 'Defeat all infected'
  }
}

// Called only after the new street has actually admitted a wave. A failed
// rally cannot spend a reward, move the hold point or start a second clock.
export function callHorde(g){
  const r=g.round,s=r.series??=nextSeries()
  if(g.health===100)s.timing={}
  if(s.choice==='hold')s.anchor=g.p.slice()
  if(r.number===1)return
  const previous=s.history.at(-1)
  let supplies=''
  if(bonusMet(previous)){
    const extra=bonusAmmo-g.bag.ammo
    supplies=extra<=0?' · Ammo stocked':g.give('ammo',extra)?' · +'+extra+' ammo':' · No room for bonus ammo'
  }
  const order=roundOrder(s.choice,r.number,r.size)
  g.message('Round '+r.number+' · '+order+supplies,5,'horde')
}

function liveStreak(g,s){
  return g.time-s.at<=streakGap+1e-6?s.chain:0
}

// A single sample after crowd simulation covers melee, dismounted and
// mounted weapons, vehicle impacts and simultaneous explosions. No second
// actor walk or wall-clock timer is needed.
export function trackSeries(g,dt){
  const r=g.round
  if(g.benchmark||r.cleared||!r.size)return
  const s=r.series??=nextSeries(),down=r.size-g.horde.count
  if(g.horde.pressure>s.peak)s.peak=g.horde.pressure
  sampleRound(g,s)
  if(down>s.down){
    s.chain=liveStreak(g,s)+down-s.down
    s.down=down;s.at=g.time
    const target=streakTarget(r.number,r.size)
    if(s.choice==='chain'&&s.best<target&&s.chain>=target)
      g.message('Streak reached · Clear the wave to double your points',4,'horde')
    s.best=Math.max(s.best,s.chain)
  }
  if(s.choice==='breakout')advanceBreakout(g)
  else if(s.choice==='courier')advanceCourier(g,dt)
  else if(s.choice==='hold'){
    const limit=radius(r.number)**2,range=dist2(s.anchor,g.p)
    if(s.extent<=limit&&range>limit)g.message('Left the zone · Clear for base points',4,'horde')
    s.extent=Math.max(s.extent,range)
  }else if(s.choice==='clock'){
    const left=deadline(r.number)-(g.time-r.start)
    if(left< -1e-6&&left+dt>= -1e-6)g.message('Time up · Clear for base points',4,'horde')
  }
}

export function finishSeries(g){
  const {number,size,duration,series:s}=g.round
  const {choice,peak,best,extent}=s
  const row={number,size,choice,duration,peak,best,extent}
  if(choice==='courier')row.leg=s.delivery.leg
  if(choice==='breakout'){
    delete s.breakout.attempt
    delete s.breakout.lane
    row.breakout={runs:s.breakout.runs.map(run=>({...run})),timeouts:s.breakout.timeouts}
  }
  if(s.timing)row.timing={...s.timing,health:g.health}
  // Keep just the opening split once the row falls out of the last ten.
  if(s.history.length===seriesLength){
    const first=openingMark(s.history[0])
    if(first)s.opening=first
  }
  s.history=[...s.history,row].slice(-seriesLength)
  s.points+=earned(row)
  g.log('Round '+number+' · '+challengeNames[choice]+' · '+size+' down in '+roundTime(duration)+' · +'+earned(row)+' points')
}

export function challengeProgress(g){
  const r=g.round,s=r.series
  if(r.cleared||!s)return ''
  const missed='Bonus missed · Clear the wave'
  switch(s.choice){
    case 'courier':return deliveryProgress(g)
    case 'breakout':return escapeProgress(g)
    case 'clock':{
      const left=deadline(r.number)-(g.time-r.start)
      return left< -1e-6?missed:roundTime(left)+' to clear'
    }
    case 'hold':
      return s.extent>radius(r.number)**2?missed:'Stay within '+radius(r.number)+' m'
    case 'chain':{
      const target=streakTarget(r.number,r.size)
      if(s.best>=target)return 'Streak reached · Clear the wave'
      const current=liveStreak(g,s),gap=current?Math.max(0,Math.ceil(s.at+streakGap-g.time)):streakGap
      return current+'/'+target+' in a row · '+gap+' s'
    }
    default:return ''
  }
}

const bearings=['N','NE','E','SE','S','SW','W','NW']
export const direction=(p,q)=>bearings[(Math.round(heading(sub(q,p))*4/Math.PI)+8)%8]
export function finalPursuit(g){
  const r=g.round,h=g.horde
  if(g.mode!=='horde'||g.benchmark||g.dead||g.flight||r.cleared||!h.count)return
  if(h.underground)return {label:'Return to the surface'}
  if(h.count===h.unplaced?.length)return {label:'Move inland to an open street'}
  if(h.count>3||g.time-(r.series?.at??r.start)<6)return
  const z=h.closest
  if(!(z?.hp>0))return
  const p=z.p,y=z.floorY??g.space.height(p),gap=y-g.y,d=dist(g.p,p)
  if(d<4&&Math.abs(gap)<2)return
  const which=h.count===1?'Last':'Nearest'
  const vertical=Math.abs(gap)<2?'':gap>0?' · above':' · below'
  return {p,y,label:which+(d>=1?' '+direction(g.p,p):'')+vertical}
}
export function pursuitNote(g){
  const cue=finalPursuit(g)
  return cue?cue.label+(cue.p?' · '+readableDistance(dist(g.p,cue.p)):''):''
}

export function hordeObjective(g){
  const r=g.round,s=r.series
  if(r.cleared)return {title:'Horde cleared',hint:'Round '+r.number+'  ·  '+keyName('back')+' for next horde'}
  const hint=challengeProgress(g),pace=r.profile==='practice'?'75% speed · ':''
  const b=s?.breakout
  if(b&&!escaped(b,r.number)){
    const obj={title:'Breakout · '+g.horde.count+' left',hint:pace+hint}
    if(b.lane)return {...obj,escapeLane:b.lane.exit}
    const z=g.horde.closest
    if(!b.attempt&&!g.horde.underground&&z?.hp>0&&!signalReady(g))
      return {...obj,kind:'pursuer',p:z.p,y:z.floorY??g.space.height(z.p)}
    return obj
  }
  const d=s?.delivery,stop=courierStop(d)
  if(stop){
    const street=g.horde.underground?'Return to the surface':hint+(d.held?'':' · '+direction(g.p,stop))
    return {title:'Courier · '+g.horde.count+' left',hint:pace+street,kind:d.leg==='pickup'?'pickup':'deliver',
      p:stop,y:stopHeight(d)}
  }
  const cue=finalPursuit(g)
  if(cue){
    const title=(hint?challengeNames[s.choice]:'Defeat all infected')+' · '+g.horde.count+' left'
    return {title,hint:pace+(hint?hint+' · ':'')+cue.label,...(cue.p&&{kind:'pursuer',p:cue.p,y:cue.y})}
  }
  if(!hint)return {title:'Defeat all infected',hint:pace+(r.size-g.horde.count)+' down  ·  '+g.horde.count+' active'}
  const obj={title:challengeNames[s.choice]+' · '+g.horde.count+' left',hint:pace+hint}
  if(s.anchor&&s.extent<=radius(r.number)**2&&dist2(s.anchor,g.p)>2**2)obj.p=s.anchor
  return obj
}

const int=(n,limit)=>Number.isSafeInteger(n)&&n>=0&&n<=limit
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
const metrics=(v,size)=>knownChallenge(v.choice)&&int(v.peak,size)&&int(v.best,size)&&
  Number.isFinite(v.extent)&&v.extent>=0&&(v.choice==='hold'||v.extent===0)

// Legacy saves have no series. For newer ones, check the scoring inputs
// and the chronology together. When a row ages out, its points stay banked.
export function validSeries(r,time,limit,point,checkpoint){
  const s=r.series
  if(!only(s,['choice','history','points','peak','down','chain','best','extent','anchor','at','delivery','timing','opening','breakout'])||
    !metrics(s,r.size)||!int(s.down,r.size)||!int(s.chain,s.best)||s.best>s.down||
    !Array.isArray(s.history)||s.history.length>seriesLength||!int(s.points,Number.MAX_SAFE_INTEGER))return false
  if(s.down?!(s.chain&&Number.isFinite(s.at)&&s.at>=r.start&&s.at<=time):s.at!==undefined)return false
  if(s.choice==='hold'&&r.size?!point(s.anchor):s.anchor!==undefined)return false
  if(s.choice==='courier'?!validDelivery(s.delivery,point,r.number,r.duration??time-r.start):s.delivery!==undefined)return false
  if(s.choice==='breakout'?!r.size||!validBreakout(s.breakout,r.number,r.duration??time-r.start,!r.cleared&&point,checkpoint):
    s.breakout!==undefined)return false
  if(!validTiming(s,r.duration??time-r.start,r.size))return false
  if(s.opening!==undefined&&(r.number-(r.cleared?0:1)<=seriesLength||!validOpening(s.opening,time)))return false
  let n=r.number-(r.cleared?0:1)-s.history.length,total=0
  let escapes=r.cleared?0:s.breakout?.runs.length||0
  if(n<0)return false
  const maxPrior=s.history.length===seriesLength?pointLimit(r.profile,n):0
  for(const row of s.history){
    if(!only(row,['number','size','choice','duration','peak','best','extent','leg','timing','breakout'])||
      (row.choice==='courier'?!validLeg(row.leg,row.number,row.duration):row.leg!==undefined)||
      (row.choice==='breakout'?!validBreakout(row.breakout,row.number,row.duration,null,checkpoint):row.breakout!==undefined)||
      row.number!==++n||!int(row.size,Math.min(limit,waveLimit(r.profile,n)))||!row.size||!metrics(row,row.size)||
      !Number.isFinite(row.duration)||row.duration<0||row.duration>time||!validTiming(row,row.duration,row.size,true))return false
    total+=earned(row)
    if(row.breakout)escapes+=row.breakout.runs.length
  }
  if(escapes&&!enoughTravel(checkpoint,s,escapes))return false
  if(s.points<total||s.points>total+maxPrior)return false
  if(!r.cleared)return true
  const last=s.history.at(-1)
  return !!last&&s.down===r.size&&last.size===r.size&&last.duration===r.duration&&
    last.choice===s.choice&&last.peak===s.peak&&last.best===s.best&&last.extent===s.extent&&last.leg===s.delivery?.leg&&
    sameBreakout(last.breakout,s.breakout)&&sameTiming(last.timing,s.timing)
}
