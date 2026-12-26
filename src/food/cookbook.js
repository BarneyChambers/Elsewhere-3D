import {preserves} from './preserves.js'
import {firstExpiry,packAt} from './freshness.js'
import {items} from '../items.js'
import {maxBatch} from '../craft-plan.js'
import {foods,nutrients,foodGroups,missingGroups} from './nutrition.js'

const preserving=new Set(['orchard','driedfish','relish','jam','marmalade','pickles','chutney','beetPickle',
  'chilliOil','jamBerry','raisins',...Object.keys(preserves)])
const labels={all:'All dishes',ready:'Ready',short:'One short',first:'Use first',preserve:'Preserve',balance:'Balance diet'}
export const mealFilter=key=>Object.hasOwn(labels,key)?key:'all'

function nextExpiry(g,r){
  let first
  for(const id of Object.keys(r.cost)){
    const time=firstExpiry(g.perishable?.[id])
    if(!g.bag[id]||!items[id].perish||!(time>g.clock))continue
    if(!first||time<first.time)first={id,time}
  }
  return first
}

export function keepsFor(minutes){
  const value=Math.max(0,Math.ceil(minutes))
  return value<=90?value+' min':Math.floor(value/60)+' h '+String(value%60).padStart(2,'0')+' min'
}

// Receive already-searched cooking plans. Preserve their order within
// each selection, using it to break ties when ingredients expire together.
export function mealChoices(g,all,key){
  g=packAt(g)
  const filter=mealFilter(key),missing=missingGroups(g)
  const target=missing.length?missing:nutrients
  const sets={all,ready:[],short:[],first:[],preserve:[],balance:[]}
  for(const s of all){
    const ready=!s.reason||!s.missing&&maxBatch(g,s.r)>0
    if(ready)sets.ready.push(s)
    if(s.missing===1)sets.short.push(s)
    const fresh=nextExpiry(g,s.r)
    if(fresh)sets.first.push({...s,fresh})
    if(preserving.has(s.r.id))sets.preserve.push({...s,fresh,ready})
    if(!items[s.r.id].ingredient&&target.every(group=>foodGroups(s.r.id).includes(group)))sets.balance.push(s)
  }
  sets.first.sort((a,b)=>a.fresh.time-b.fresh.time)
  sets.preserve.sort((a,b)=>Number(b.ready)-Number(a.ready)||(a.fresh?.time??Infinity)-(b.fresh?.time??Infinity))
  const first=sets.first[0]?.fresh
  const hints={
    all:missing.length?'Missing from your diet · '+missing.map(k=>foods[k][0]).join(' · '):'Balanced diet · All three groups covered',
    ready:'Dishes you can make here with what you carry.',
    short:'One ingredient type left to find. Check quantities before heading out.',
    first:first?'Use '+items[first.id].name+' within '+keepsFor(first.time-g.clock)+'. Soonest expiry first.':
      'No matching recipes use perishables from your pack.',
    preserve:'Keeps without cooling. Ready dishes first, then earliest expiry. Eat a jarred serving to get its crock back.',
    balance:missing.length?'Covers what you need · '+missing.map(k=>foods[k][0]).join(' · '):
      'Your diet is balanced. These meals renew all three groups.'
  }
  const choices=Object.entries(labels).map(([id,label])=>({id,label,count:sets[id].length}))
  return {choices,filter,hint:hints[filter],list:sets[filter]}
}
