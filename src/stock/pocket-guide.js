import {occupationRoster,outfits,rewards} from '../professions.js'
import {infectedMeleeChance} from './equipment.js'
import {items} from '../items.js'
import {stamp} from '../inventory-art.js'
import {esc} from '../icons.js'

// Show the public roll, never a peek at a living actor or a reroll of a
// searched body. The guide and the search panel read the same percentages.
const location=new Map(),sources=new Map()
for(const {outfits:jobs,near} of occupationRoster.groups)for(const job of jobs){
  location.set(job.id,near)
  for(const [i,id] of job.loot.entries()){
    if(!sources.has(id))sources.set(id,[])
    sources.get(id).push({job,percent:occupationRoster.weights[i]})
  }
}
for(const rows of sources.values())rows.sort((a,b)=>b.percent-a.percent)

export function pocketLink(f,id){
  if(f?.kind!=='infected')return false
  const job=outfits[f.outfit]
  return !!job?.loot&&(job.loot.includes(id)||!!id&&rewards[job.id]?.id===id)
}

function contents(job,selected){
  const row=(id,rate)=>{
    const link=selected?'data-piece="'+id+'"':'data-do="findGoods:'+id+'"'
    return `<button class="invButton" ${link}${id===selected?' aria-current="true"':''}>
      ${stamp(id)}<span>${esc(items[id].name)}</span><strong>${rate}</strong></button>`
  }
  const bonus=rewards[job.id]
  return `<div class="pocketGuide">
    <p>${esc(location.get(job.id))}</p>
    ${job.loot.map((k,i)=>row(k,occupationRoster.weights[i]+'%')).join('')}
    ${bonus?row(bonus.id,'Bonus'):''}
  </div>`
}

export function pocketOdds(f){
  const job=f?.kind==='infected'&&outfits[f.outfit]
  if(!job?.loot)return ''
  return `<details class="pocketOdds"><summary>${esc(job.role)} · Pocket odds</summary>
    <p>One pocket item per person. Clothing and gear are separate. ${infectedMeleeChance*100}% also carry a melee weapon.</p>
    ${contents(job)}</details>`
}

export function pocketSources(id){
  const rows=sources.get(id)
  if(!rows)return ''
  const list=rows.map(({job,percent})=>`<details class="pocketOdds">
    <summary>${esc(job.role)} · ${percent}%${job.rare?' · Rare':''}</summary>
    ${contents(job,id)}</details>`)
  return `<details class="pocketSources"><summary>Who carries this? (${list.length})</summary>
    <p>These odds apply once you find someone in that job. Each carries one pocket item, plus any visible gear.</p>
    ${list.join('')}</details>`
}
