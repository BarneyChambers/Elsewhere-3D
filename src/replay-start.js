import {encounters,needsPursuit,postings} from './encounter-visits.js'
import {metroStart} from './underworld-visits.js'
import {legacyRules,standardRules} from './world-rules.js'
import {pointLimit} from './horde-rules.js'
import {canAdvanceHorde,seriesLength,stage} from './horde-series.js'
import {openingResult,openingComparison,validOpening} from './horde-timing.js'

// Capture only the launch request. Never use the current location as a
// substitute after travel and never give the record its own seed, nonce,
// kit, rules or mutable character state. A visit resolves against the
// shipped catalogue, including the floor and seat chosen on arrival.
export function rememberStart(g,{point,visit,previous},facing){
  if(g.benchmark||g.serverReplica||g.mode==='explore')return
  const start={town:g.town.slice(0,120)}
  if(visit)start.visit=visit
  else if(point){
    start.point=point.slice()
    if(Number.isFinite(facing))start.facing=facing
  }
  if(previous)start.previous={...previous}
  g.runStart=start
}

function visitSite(g,visit){
  if(typeof visit!=='string')return
  const site=encounters.lookup(visit)||metroStart(visit)
  if(site&&site.seed===g.seed&&site.mode===g.mode&&!needsPursuit(visit,g.rules)&&!g.round?.siege&&!g.round?.profile)return site
}

const only=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
const count=n=>Number.isSafeInteger(n)&&n>=0
const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=2**39
const point=p=>Array.isArray(p)&&p.length===2&&coordinate(p[0])&&coordinate(p[1])

// Previous marks are display-only. A new attempt replaces the last mark
// rather than nesting its predecessor or copying score into the series.
export function validRunStart(g){
  const s=g.runStart
  if(g.mode!=='horde'&&g.mode!=='survival'||!only(s,['town','point','visit','facing','previous'])||
    typeof s.town!=='string'||!s.town.trim()||s.town.length>120)return false
  if((s.visit==='nightfall')!==!!g.nightfall||postings.includes(s.visit)!==!!g.militaryStart)return false
  if(s.visit!==undefined&&(!visitSite(g,s.visit)||s.point!==undefined))return false
  if(s.point!==undefined&&!point(s.point))return false
  if(s.facing!==undefined&&(!s.point||!Number.isFinite(s.facing)||Math.abs(s.facing)>Math.PI*2))return false
  if(g.postcard!==undefined&&(g.mode!=='survival'||s.visit||s.point))return false
  const p=s.previous
  if(p===undefined)return true
  if(g.mode==='horde')return only(p,['clears','points','opening'])&&count(p.clears)&&count(p.points)&&
    p.points<=pointLimit(g.round?.profile,p.clears)&&
    (p.opening===undefined||validOpening(p.opening)&&(!p.opening.clean||p.clears>0))
  return only(p,['day','searched','kills'])&&count(p.day)&&p.day>0&&count(p.searched)&&count(p.kills)
}

function postcard(g,trips){
  const key=g.postcard
  if(g.mode!=='survival'||typeof key!=='string'||!trips||!Object.hasOwn(trips,key))return
  const source=trips[key]?.start
  if(!source||source.seed!==g.seed||source.outfit!==g.outfit||source.dna!==g.dna||source.human!==g.human||
    !!source.testKit!==g.testKit)return
  const rules=key==='broadcast'?standardRules:legacyRules
  if(key==='broadcast'&&source.nonce!==g.nonce||!Object.keys(rules).every(k=>g.rules?.[k]===rules[k]))return
  return {postcard:key,town:source.town}
}

export function replaySource(g,trips){
  if(g.benchmark||g.serverReplica||g.mode==='explore'||g.runStart&&!validRunStart(g))return
  if(g.postcard!==undefined)return postcard(g,trips)
  // Older saves can positively identify Nightfall. A generic military
  // flag cannot distinguish the five entry points at Glenfield.
  const s=g.runStart
  const visit=s?.visit||(!s&&g.nightfall?'nightfall':null)
  if(visit){
    const site=visitSite(g,visit)
    if(site)return {visit,point:site.point,town:site.destination}
  }else if(s)return {point:s.point?.slice()||null,town:s.town,...(s.facing!==undefined&&{facing:s.facing})}
}

// A living survivor can start a separate attempt only after a full set.
// Keep the same safety checks as Next horde, including on a return from
// Pause. An old round number alone is not a set of recorded results.
export function replaySet(g){
  if(g.mode==='horde'&&stage(g.round.number)===seriesLength&&
    g.round.series?.history.length===seriesLength&&canAdvanceHorde(g))return replaySource(g)
}

export function attemptMark(g){
  if(g.mode==='horde'){
    const opening=openingResult(g)
    return {clears:g.round.number-(g.round.cleared?0:1),points:g.round.series?.points||0,...(opening&&{opening})}
  }
  return {day:g.day,searched:g.stats.searched,kills:g.stats.kills}
}

export function attemptComparison(g){
  const p=g.runStart?.previous
  if(!p)return ''
  if(g.mode==='horde'){
    const {points}=attemptMark(g),difference=points-p.points
    const gap=Math.abs(difference).toLocaleString('en')
    const change=!difference?'Level on points':difference<0&&!g.dead?gap+' points to match':
      gap+(difference>0?' more':' fewer')+' points this time'
    const first=g.dead||g.round.number===1||stage(g.round.number)===seriesLength?openingComparison(g,p.opening):''
    return 'Last attempt · '+p.clears+(p.clears===1?' round':' rounds')+' cleared · '+p.points.toLocaleString('en')+' points · '+
      change+(first?' · '+first:'')
  }
  return 'Last attempt · Day '+p.day+' · '+p.kills+' infected down · '+p.searched+(p.searched===1?' search':' searches')
}
