import {nightWatch} from './night-watch.js'
import {nightKit} from './stock/night-kit.js'
import {nightPanel} from './stock/night-panel.js'
import {items,recipeFor} from './items.js'
import {stamp} from './inventory-art.js'
import {esc,icon} from './icons.js'
import {readableDistance} from './geo.js'
import {assemblyPlan,stepStatus} from './assembly.js'
import {canExpand} from './material-plan.js'
import {stationName,routeAdvice,orderLines,alternativePart} from './recipe-choices.js'
import {craftPlan,craftLimit} from './craft-plan.js'
import {reclaimPlans} from './reclaim.js'
import {shoppingPlan,listLimit,targetLimit,targetCount,listOutfit} from './shopping.js'
import {fieldLink} from './gather-guide.js'

const step=(kind,id,n,next,label,face,disabled=false)=>
  `<button class="invButton" data-do="shopping:${kind}~${id}~${n}~${next}" aria-label="${esc(label)}"${disabled?' disabled':''}>${face}</button>`
export function trackControls(g,kind,id,count=1){
  const n=targetCount(g,kind,id),r=kind==='recipe'?recipeFor(id):null
  const name=items[r?.id??id].name
  if(!n){
    if(g.shopping?.length>=listLimit)return '<small>List full · remove a target first</small>'
    const amount=count>1?' · '+count+' batches':''
    return step(kind,id,0,count,'Track '+name+' '+kind+amount,icon('star',16)+' Track '+kind+amount)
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

function goal(g,row,forecast){
  const {kind,id,n,expand}=row
  const {complete,route,shop}=forecast
  const recipe=kind==='recipe',r=recipe?recipeFor(id):null
  const product=r?.id??id,name=items[product].name
  let action='data-look="'+id+'"'
  let hint=(g.bag[id]||0)+' / '+n+' carried'
  if(recipe){
    const plan=craftPlan(g,r)
    const reclaimed=plan.missing&&reclaimPlans(g,r).some(p=>!p.reason)
    const check=shop&&stepStatus(g,{recipe:r,count:n},shop)
    const size=reclaimed?1:check?.size??n
    const ready=!check?'Unavailable':reclaimed?'Ready with salvage':check.reason||(size<n?'Ready for '+size+' of '+n+' batches':'Ready to make')
    const choice=r.variant||r.edition
    // The finished product may still need parts that are in the plan.
    // Show its position instead of telling the player to go looking for them.
    const index=complete&&check?.reason?route.findIndex(o=>o.step.key===id):-1
    const scheduled=index>0?'Planned step '+(index+1)+' of '+route.length:ready
    hint=(choice?choice+' · ':'')+scheduled
    action='data-do="supplyRecipe:'+id+'" data-recipe-count="'+size+'"'
  }
  return `<li class="listGoal">
    <button ${action}>${stamp(product)}
      <span><small>${recipe?'Make '+n*r.n:'Find'}</small>${esc(name)}
      <small>${esc(hint)}</small></span>${icon('arrow',16)}</button>
      ${trackControls(g,kind,id)}
      ${canExpand(row,g.mode)?`<div class="planParts"><button class="invButton" data-do="shopping:expand~${kind}~${id}~${n}~${expand?0:1}"
        aria-pressed="${!!expand}" aria-label="Plan from scratch for ${esc(name)}">${icon(expand?'check':'craft',16)} Plan from scratch</button></div>`:''}</li>`
}

function made(g,receipt,finished){
  // The list hides world messages. Show the result here while the local
  // or confirmed pack still agrees, including after a co-op correction.
  if(!receipt||g.prepared?.[receipt.id]!==receipt.made||!g.bag[receipt.id])return ''
  const {id,total}=receipt
  const label=esc(items[id].name)+' × '+total
  return `<div class="orderResult">
    <p role="status">${icon('check',16)} Made ${label}</p>
    ${finished?`<button class="listLine" data-do="supplyInspect:${id}">${stamp(id)}<span>View in pack<small>${esc(items[id].name)}</small></span>${icon('arrow',16)}</button>`:''}
  </div>`
}

function offer(g,plan,forecast){
  const choice=forecast.offer
  const hint=routeAdvice(g,plan,forecast)
  const advice=hint?'<p role="status">'+esc(hint)+'</p>':''
  if(!choice)return advice
  const {token,id,cost,total}=choice
  const parts=cost.map(([key,n])=>esc(items[key].name)+' × '+n)
  const label=esc(items[id].name)+' × '+total
  return `<section class="craftOffer" aria-live="polite">
    <small>Next craft</small>
    <div>${stamp(id)}<strong>${label}</strong></div>
    <p>Uses ${parts.join(' · ')}</p>
    <button class="invButton gold" data-do="assemble:${token}" aria-label="Make ${label}">${icon('craft',17)} Make ${label}</button>
  </section>`+advice
}

function making(g,plan,forecast){
  if(!plan.steps.length)return ''
  const steps=orderLines(g,plan,forecast)
  const lines=steps.map(({key,recipe:r,count,size,ready,note},i)=>{
    const station=stationName(r)
    const mark=ready?icon('craft',16):icon('arrow',16)
    const choice=r.variant||r.edition
    return `<li><button class="listLine stepLine" data-do="supplyRecipe:${key}" data-recipe-count="${size??Math.min(count,craftLimit)}">
      ${stamp(r.id)}<span><small>${i+1} · ${station} · ${count} ${count===1?'batch':'batches'}</small>
        ${esc(items[r.id].name)} × ${count*r.n}${choice?' · '+esc(choice):''}
        <small class="${ready?'stepReady':''}">${esc(note)}</small>
      </span>${mark}</button></li>`
  })
  return `<h2>Make in order <small>${steps.length} ${steps.length===1?'step':'steps'}</small></h2>
    <ol>${lines.join('')}</ol>`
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

function stopRow(stop,i){
  const parts=stop.matches.map(({id,from,parcel,clue})=>{
    const detail=parcel?' · Parcel':from?' · From '+items[from].name:''
    return `<span>${stamp(id)}${esc(items[id].name+detail+(clue?' · '+clue:''))}</span>`
  })
  const location=stop.vehicle?' · Open '+stop.vehicle:''
  return `<li class="supplyStop">
    <small>Stop ${i+1} · ${readableDistance(Math.sqrt(stop.distance))} away${location}</small>
    <h4>${esc(stop.name||'Unsearched supplies')}</h4>
    <div>${parts.join('')}</div>
    <button class="invButton gold" data-stop="${i}" aria-label="Mark stop ${i+1} on map">${icon('pin',15)} Mark on map</button>
  </li>`
}

export function stopList(stops,near){
  return `<div class="stopOptions">
    <button class="invButton" aria-pressed="${near}" data-near="1">Short walk</button>
    <button class="invButton" aria-pressed="${!near}" data-near="0">Wider search</button>
  </div>
  <p>${near?'Favour shorter trips between stops.':'Weigh the chances of finding the quantities you need against the walk.'}
    Check each place for the items below. Stock varies.</p>
  <ol>${stops.map(stopRow).join('')}</ol>`
}

const coins=n=>n+(n===1?' coin':' coins')
function shopList(run){
  const {total,available,reserve,missing}=run
  const budget=total+' of '+coins(available)+(reserve?' · '+reserve+' set aside':'')
  const info=!run.stops.length?'No listed items within budget.':missing?
    missing+(missing===1?' supply still needed.':' supplies still needed.'):'All remaining supplies covered.'
  return `<p>${budget} · ${info} Trade at each counter. Check pack space before leaving. Offers change at midnight.</p>
    <ol>${run.stops.map(({name,lines,total,distance},i)=>`<li class="supplyStop">
      <small>Stop ${i+1} · ${readableDistance(Math.sqrt(distance))} away · ${coins(total)}</small>
      <h4>${esc(name)}</h4><div>${lines.map(({id,n,price})=>`<span>${stamp(id)}${esc(items[id].name)} × ${n} · ${coins(n*price)}</span>`).join('')}</div>
      <button class="invButton gold" data-mark-shop="${i}">${icon('pin',15)} Mark shop</button>
    </li>`).join('')}</ol>`
}

export function shoppingPage(g,leads,parcels,stops=[],state={},run){
  const plan=shoppingPlan(g)
  const forecast=assemblyPlan(g,plan)
  const {rows,need,missing,steps}=plan
  const watch=nightWatch(g)
  const kit=watch&&state.nightOpen&&nightKit(g,plan)
  const night=watch?`<button data-toggle-night class="invButton" aria-pressed="${!!kit}">${icon(kit?'back':'clock',16)} ${kit?'Supplies':'Night kit'}</button>`:''
  const shops=!kit&&run?.listed&&state.shopsOpen
  const price=run?.listed?`<button data-toggle-shops class="invButton">${icon(shops?'back':'map',16)}
    ${shops?'Supplies':'Shop route · '+coins(run.total)}</button>`:''
  const route=!kit&&!shops&&stops.length&&state.stopsOpen
  const toggle=stops.length?`<button data-toggle-stops class="invButton">${icon(route?'back':'map',16)}
    ${route?'Supplies':'Supply run · '+stops.length+(stops.length===1?' stop':' stops')}</button>`:''
  const lines=[...need.values()].sort((a,b)=>Number(!!b.left)-Number(!!a.left))
  const supplies=state.listSide==='materials'
  return `<div class="supplyBody shoppingBody" data-side="${supplies?'materials':'targets'}">
    <div class="shoppingViews" role="group" aria-label="Shopping list view">
      <button data-side="targets" aria-pressed="${!supplies}" aria-controls="listTargets">My list</button>
      <button data-side="materials" aria-pressed="${supplies}" aria-controls="listMaterials">Supplies</button>
    </div>
    <section id="listTargets" class="invPane invScroll listTargets" aria-label="Your targets">
      <h2>Shopping list <small>${rows.length} / ${listLimit}</small></h2>
      ${made(g,state.receipt,!forecast.offer)}
      <p>Track an item to keep it on hand. A tracked recipe counts down as you make each batch.</p>
      ${fieldLink(g)}
      <ul>${rows.map(row=>goal(g,row,forecast)).join('')}</ul>
      ${alternativePart(g,plan,forecast)}
      ${offer(g,plan,forecast)}
      ${rows.some(row=>row.expand)?'<p>From scratch uses what you have first. Find a part ready-made to skip its recipe.</p>':''}
      ${!rows.length?'<button class="invButton gold" data-switch-list>Find an item</button>':''}
    </section>
    <section id="listMaterials" class="invPane invScroll listMaterials" aria-label="Combined supplies">
      <header><h2>${kit?'Night kit':shops?'Shop route':route?'Supply run':missing?'Still needed':steps.length?'Materials ready':need.size?'All packed':'Supplies'}
        <small>${!kit&&!route&&!shops&&missing?missing+' of '+need.size:''}</small></h2>${night}${toggle}${price}</header>
      ${state.updated?'<p role="status">A stop changed. Check the new suggestions before marking one.</p>':''}
      ${kit?nightPanel(g,kit):shops?shopList(run):route?stopList(stops,state.near):`<p>Quantities include your item targets and all recipe ingredients. Choose a supply to check its sources.</p>
      ${!missing?making(g,plan,forecast):''}
      <ul>${lines.map(row=>line(g,row,leads,parcels)).join('')}</ul>
      ${missing?making(g,plan,forecast):''}`}
    </section></div>`
}
