import {items,recipeFor} from './items.js'
import {stamp} from './inventory-art.js'
import {esc,icon} from './icons.js'
import {readableDistance} from './geo.js'
import {craftPlan} from './craft-plan.js'
import {reclaimPlans} from './reclaim.js'
import {shoppingPlan,listLimit,targetLimit,targetCount,listOutfit} from './shopping.js'

const step=(kind,id,n,next,label,face,disabled=false)=>
  `<button class="invButton" data-do="shopping:${kind}~${id}~${n}~${next}" aria-label="${esc(label)}"${disabled?' disabled':''}>${face}</button>`
export function trackControls(g,kind,id){
  const n=targetCount(g,kind,id),r=kind==='recipe'?recipeFor(id):null
  const name=items[r?.id??id].name
  if(!n){
    if(g.shopping?.length>=listLimit)return '<small>List full · remove a target first</small>'
    return step(kind,id,0,1,'Track '+name+' '+kind,icon('star',16)+' Track '+kind)
  }
  return `<div class="listSteps" role="group" aria-label="${esc(name)} on shopping list">
    ${step(kind,id,n,n-1,'Decrease '+name,'−',n<=1)}
    <strong aria-live="polite">${n} ${r?(n===1?'batch':'batches'):'wanted'}</strong>
    ${step(kind,id,n,n+1,'Increase '+name,'+',n>=targetLimit(kind))}
    ${step(kind,id,n,0,'Stop tracking '+name,icon('x',17))}</div>`
}

export function trackSet(g,name){
  const set=listOutfit(name)
  if(!set)return ''
  const missing=set.ids.filter(id=>!targetCount(g,'item',id)).length
  if(!missing)return '<small>Outfit on your list</small>'
  if(missing+(g.shopping?.length||0)>listLimit)return '<small>Make room for '+missing+' pieces on your list</small>'
  return `<button class="invButton" data-do="shopping:set~${set.index}">${icon('star',16)} Track outfit</button>`
}

function goal(g,{kind,id,n}){
  const recipe=kind==='recipe',r=recipe?recipeFor(id):null
  const product=r?.id??id,name=items[product].name
  const action=recipe?'data-do="supplyRecipe:'+id+'"':'data-look="'+id+'"'
  let hint=(g.bag[id]||0)+' / '+n+' carried'
  if(recipe){
    const plan=craftPlan(g,r)
    const reclaimed=plan.missing&&reclaimPlans(g,r).some(p=>!p.reason)
    const ready=reclaimed?'Ready with salvage':plan.reason||'Ready to make'
    const choice=r.variant||r.edition
    hint=(choice?choice+' · ':'')+ready
  }
  return `<li class="listGoal">
    <button ${action}>${stamp(product)}
      <span><small>${recipe?'Make '+n*r.n:'Find'}</small>${esc(name)}
      <small>${esc(hint)}</small></span>${icon('arrow',16)}</button>
      ${trackControls(g,kind,id)}</li>`
}

function line(g,{id,wanted,held,left},leads,parcels){
  const parcel=parcels.get(id),lead=parcel??leads.get(id)
  const alternate=left&&Object.keys(g.bag).find(k=>g.bag[k]&&items[k]?.salvage?.[id])
  const hint=!left?'In your pack':alternate?'In '+items[alternate].name:
    lead?(parcel?'Parcel · ':'Possible · ')+lead.name+' · '+readableDistance(Math.sqrt(lead.distance)):'View sources'
  return `<li><button data-look="${id}" class="listLine ${left?'':'listDone'}">
    ${stamp(id)}<span>${esc(items[id].name)}<small>${esc(hint)}</small></span>
    <strong>${held} / ${wanted}</strong>${icon(left?'arrow':'check',16)}</button></li>`
}

export function shoppingPage(g,leads,parcels){
  const {rows,need,missing}=shoppingPlan(g)
  const lines=[...need.values()].sort((a,b)=>Number(!!b.left)-Number(!!a.left))
  return `<div class="supplyBody shoppingBody">
    <section class="invPane invScroll" aria-label="Your targets">
      <h2>Shopping list <small>${rows.length} / ${listLimit}</small></h2>
      <p>Track an item to keep it on hand. A tracked recipe counts down as you make each batch.</p>
      <ul>${rows.map(row=>goal(g,row)).join('')}</ul>
      ${!rows.length?'<button class="invButton gold" data-switch-list>Find an item</button>':''}
    </section>
    <section class="invPane invScroll" aria-label="Combined supplies">
      <h2>${missing?'Still needed':need.size?'All packed':'Supplies'} <small>${missing?missing+' of '+need.size:''}</small></h2>
      <p>Quantities include your item targets and all recipe ingredients. Choose a supply to check its sources.</p>
      <ul>${lines.map(row=>line(g,row,leads,parcels)).join('')}</ul>
    </section></div>`
}
