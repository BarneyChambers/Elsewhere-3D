import {items} from '../../src/items.js'
import {occupationRoster,rewards} from '../../src/professions.js'
import {atLeast,combineChances,compareChances,quantities} from '../../src/stock/search-chances.js'
import {workplaces} from '../../src/stock/sources.js'
import {validateContent} from '../content-validation.mjs'

const path={
  Specialist:s=>s.departments.specialties,
  Harvest:s=>s.harvests,
  Vehicle:s=>s.transport.vehicleStock
}
const tableFor=(data,source)=>path[source.type](data.supply)[source.key]
const assigned=(rows,key)=>Object.keys(rows).filter(k=>rows[k]===key)
const pretty=s=>s.replaceAll('_',' ').replace(/([a-z])([A-Z])/g,(_,a,b)=>a+' '+b.toLowerCase())

function detail(data,{key,type,table,profile}){
  if(type==='Clothing')return workplaces[key]+'. Includes the chance of a clean set at an eligible site.'
  if(profile)return 'A fresh handful and the fitting’s own extra draw. Separate deliveries and personal effects can add more.'
  if(type==='Harvest'){
    const next=Object.entries(table.regrowth).map(([id,n])=>items[id].name+' × '+n)
    return 'First harvest.'+(next.length?' Regrows '+next.join(', ')+'.':'')
  }
  const {departments,transport,companies}=data.supply
  let names
  if(type==='Vehicle'){
    names=[...assigned(transport.bodyLoads,key),...assigned(transport.cycleLoads,key)]
    const brand=transport.companyRuns.indexOf(key)
    if(brand!==-1)names.push(companies[brand].name)
  }else{
    const {venueLines,businessLines,freightLines,fittingsByLine}=departments
    names=[...assigned(venueLines,key),...assigned(businessLines,key),...assigned(freightLines,key)]
    for(const [line,overrides] of Object.entries(fittingsByLine)){
      for(const part of assigned(overrides,key))names.push(line+' / '+part)
    }
  }
  return [...new Set(names.map(pretty))].join(' · ')
}

// Work on a copy of the catalogue. The roll engine and its selector cache
// always describe the live data, even while the designer tries new weights.
export function study(data){
  const sources=new Map(),byItem=new Map(),drafts=new Map()
  function include(entry,id,p){
    const {type,key,name,table,profile,availability}=entry
    const ref=type+'/'+key
    if(!sources.has(ref)){
      const description=entry.description??detail(data,entry)
      const source={ref,type,key,name,description,profile,availability,goods:new Map()}
      if(table)source.original=tableFor(data,source)
      sources.set(ref,source)
    }
    const source=sources.get(ref)
    source.goods.set(id,p)
    if(!byItem.has(id))byItem.set(id,[])
    byItem.get(id).push(source)
  }
  for(const id of Object.keys(items)){
    for(const entry of compareChances(id))include(entry,id,entry.p==null?null:entry.p*entry.availability)
  }
  for(const {outfits,near} of occupationRoster.groups)for(const job of outfits){
    const entry={type:'Pockets',key:job.id,name:job.role,description:near}
    for(const [i,id] of job.loot.entries())include(entry,id,occupationRoster.weights[i]/100)
    if(job.rare)include(entry,rewards[job.id].id,1)
  }
  const current=source=>drafts.get(source.ref)??source.original??source.profile
  function revise(source,{id,bundle,chance},value){
    if(!source.original)throw Error('Choose a weighted source.')
    const table=structuredClone(current(source))
    if(chance){
      if(!Number.isFinite(value)||value<=0||value>100)throw Error('Enter a percentage above 0 and up to 100.')
      table.extra.chance=value/100
    }else{
      if(!Number.isSafeInteger(value)||value<1||value>1000)throw Error('Use a whole weight from 1 to 1000.')
      if(Number.isInteger(bundle)&&Object.hasOwn(table.extra.choices,bundle))table.extra.choices[bundle].weight=value
      else if(Object.hasOwn(table.stock,id))table.stock[id]=value
      else throw Error('Choose an existing draw.')
    }
    if(JSON.stringify(table)===JSON.stringify(source.original))drafts.delete(source.ref)
    else drafts.set(source.ref,table)
  }
  function exportDraft(){
    const out=structuredClone(data)
    for(const [ref,table] of drafts)Object.assign(tableFor(out,sources.get(ref)),structuredClone(table))
    validateContent(out)
    return out
  }
  // Reopen only this catalogue and only the three kinds of values the
  // controls below can author. Reject unrelated changes before replacing
  // the current draft. Never add unknown fields to the inventory.
  function reopen(next){
    const expected=structuredClone(data),edits=new Map()
    for(const source of sources.values()){
      if(!source.original)continue
      const table=tableFor(expected,source),incoming=tableFor(next,source)
      if(!incoming)throw Error('This draft is missing '+source.name+'.')
      for(const id of Object.keys(table.stock))table.stock[id]=incoming.stock[id]
      table.extra.chance=incoming.extra.chance
      for(const [i,choice] of table.extra.choices.entries())choice.weight=incoming.extra.choices[i].weight
      if(JSON.stringify(table)!==JSON.stringify(source.original))edits.set(source.ref,table)
    }
    if(JSON.stringify(expected)!==JSON.stringify(next))throw Error('Choose a matching draft with only weights and bundle rates changed.')
    validateContent(expected)
    drafts.clear()
    for(const [ref,table] of edits)drafts.set(ref,table)
  }
  return {sources,byItem,drafts,current,revise,exportDraft,reopen}
}

export function forecast(source,table,id,skill,count,goal){
  if(!Number.isInteger(skill)||skill<0||skill>10||!Number.isInteger(count)||count<1||count>12||
    !Number.isInteger(goal)||goal<1||goal>24)throw Error('Check the skill, search count and target quantity.')
  if(!source.goods.has(id))throw Error('Unknown source item')
  const p=source.goods.get(id)
  const row=table?quantities(table,id,skill):[1-p,p]
  let combined=row
  for(let n=1;n<count;n++)combined=combineChances(combined,row)
  while(combined.length>1&&combined.at(-1)===0)combined.pop()
  return {one:atLeast(row,goal),chance:atLeast(combined,goal),distribution:combined,
    mean:combined.reduce((sum,p,k)=>sum+p*k,0)}
}
