import {items} from './items.js'
import {materials} from './salvage.js'
import {craftPlan} from './craft-plan.js'

// Use one recipe at a time. A quote contains object IDs, never a
// client-supplied yield or price. Ordinary Make and Batch ignore salvage.
const order=(a,b)=>a.ids.length-b.ids.length||a.value-b.value||
  (a.code<b.code?-1:a.code>b.code?1:0)
const keep=4

function add(states,plan){
  const key=plan.need.join(',')
  const choices=states.get(key)??[]
  if(choices.some(p=>p.code===plan.code))return
  choices.push(plan)
  choices.sort(order)
  if(choices.length>keep)choices.pop()
  states.set(key,choices)
}

// Keep a few distinct ways to satisfy each remaining combination. A
// single return can supply several ingredients. Visit one copy at a time
// and only extend states that existed before that copy was considered.
function candidates(g,short){
  const keys=Object.keys(short),need=Object.values(short)
  const limit=need.reduce((a,b)=>a+b,0)
  if(!limit||limit>12||keys.some(k=>!materials.includes(k)))return []
  const states=new Map()
  add(states,{ids:[],need,value:0,code:''})
  for(const id of Object.keys(g.bag).sort()){
    const {salvage,value}=items[id]??{}
    if(!salvage)continue
    const amounts=keys.map(k=>salvage[k]||0)
    const useful=Math.max(...amounts.map((n,i)=>n?Math.ceil(need[i]/n):0))
    for(let copy=0;copy<Math.min(g.bag[id],useful);copy++){
      for(const prior of [...states.values()].flat()){
        const next=prior.need.map((n,i)=>Math.max(0,n-amounts[i]))
        if(next.every((n,i)=>n===prior.need[i]))continue
        const ids=[...prior.ids,id]
        add(states,{ids,need:next,value:prior.value+value,code:ids.join('.')})
      }
    }
  }
  return states.get(keys.map(()=>0).join(','))??[]
}

export function reclaimPlans(g,r,fire=g.atFire,bench){
  if(!r||r.custom||g.mode==='horde'&&r.trade)return []
  const short={}
  for(const [id,n] of Object.entries(r.cost)){
    const deficit=n-(g.bag[id]||0)
    if(deficit>0)short[id]=deficit
  }
  const plans=[]
  for(const {ids,code} of candidates(g,short)){
    const take={},given={},delta={}
    for(const id of ids){
      take[id]=(take[id]||0)+1
      delta[id]=-take[id]
      for(const [k,n] of Object.entries(items[id].salvage))given[k]=(given[k]||0)+n
    }
    // Never consume an object if the others already cover every shortage.
    if(ids.some(id=>Object.entries(items[id].salvage).every(([k,n])=>given[k]-n>=(short[k]||0))))continue
    const left={}
    for(const [id,n] of Object.entries(given)){
      delta[id]=n
      if(n>(short[id]||0))left[id]=n-(short[id]||0)
    }
    const token=[r.key??r.id,code,...Object.entries(short).flat()].join('~')
    const plan=craftPlan(g,r,1,fire,bench,delta)
    plans.push({...plan,token,take,left,short})
  }
  return plans.sort((a,b)=>Number(!!a.reason)-Number(!!b.reason))
}

export function confirmReclaim(g,token){
  if(typeof token!=='string'||!token.includes('~')||token.length>256)return false
  return g.craft(token.split('~',1)[0],1,token)
}
