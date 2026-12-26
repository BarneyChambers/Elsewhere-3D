import {pad2} from './geo.js'

// A new wave starts at full health. A checkpoint which predates these
// readings cannot say how long its player stayed unhurt, so omit them.
export function sampleRound(g,s){
  const t=s.timing
  if(!t)return
  const {size,start}=g.round,elapsed=g.time-start
  // Needs and exposure can also lower health without an impact.
  if(g.health<100)t.hit??=elapsed
  if(g.horde.pressure)t.near??=elapsed
  if(size>3&&g.horde.count>0&&g.horde.count<=3&&t.final===undefined){
    t.final=elapsed
    t.left=g.horde.count
  }
}

const seconds=value=>Math.floor(value+1e-6)
export function splitTime(value){
  const n=seconds(value)
  return Math.floor(n/60)+':'+pad2(n%60)
}

// Only a completed first round or an actual first wound can set a mark.
// Record whole game seconds, with no comparison for a sub-second walkover.
export function openingMark(row){
  if(!row?.timing||row.number!==1)return
  const clean=row.timing.hit===undefined
  if(clean&&!(row.duration>=1))return
  return {clean,seconds:seconds(clean?row.duration:row.timing.hit)}
}

export function openingResult(g){
  const r=g.round,s=r.series
  if(!s)return
  return s.opening||openingMark(s.history[0])||
    (r.number===1&&g.dead?openingMark({number:1,timing:s.timing}):undefined)
}

export function openingComparison(g,p){
  if(!p)return ''
  const now=openingResult(g)
  if(!now)return ''
  const a=splitTime(now.seconds),b=splitTime(p.seconds)
  if(now.clean)return p.clean?'Round 1 unhurt again · Cleared in '+a+' vs '+b+' last time':
    'Round 1 cleared unhurt · First damage at '+b+' last time'
  const hit='Round 1 · First damage at '+a
  if(p.clean)return hit+' · Last time you cleared unhurt in '+b
  const delta=now.seconds-p.seconds
  return hit+(delta?' · '+Math.abs(delta)+' s '+(delta>0?'later':'earlier')+' than last time':' both times')
}

const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
export function validOpening(o,time=Number.MAX_SAFE_INTEGER){
  return !!only(o,['clean','seconds'])&&typeof o.clean==='boolean'&&
    Number.isSafeInteger(o.seconds)&&o.seconds>=Number(o.clean)&&o.seconds<=time+1e-6
}

const splits=['near','hit','final']
export function validTiming(row,duration,size,finished=false){
  const t=row.timing
  if(t===undefined)return true
  if(!only(t,[...splits,'left',...(finished?['health']:[])])||!size||
    finished&&!(Number.isFinite(t.health)&&t.health>0&&t.health<=100))return false
  if((t.near!==undefined)!==!!row.peak||finished&&t.health<100&&t.hit===undefined)return false
  if(t.final===undefined?t.left!==undefined:size<=3||!Number.isInteger(t.left)||t.left<1||t.left>3)return false
  if(!finished&&t.left&&row.down<size-t.left)return false
  return splits.every(k=>t[k]===undefined||Number.isFinite(t[k])&&t[k]>=0&&t[k]<=duration+1e-6)
}

export function sameTiming(a,b){
  return !!a===!!b&&a?.left===b?.left&&splits.every(k=>a?.[k]===b?.[k])
}
