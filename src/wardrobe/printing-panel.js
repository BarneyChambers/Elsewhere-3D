import {esc} from '../icons.js'
import {items} from '../items.js'
import {stamp,packStamp} from '../inventory-art.js'
import {dyes,transfers} from './dyestuff.js'
import {printFabric,printPlan} from './printing.js'
import {dyeKey,dyeLots} from './fabric-stack.js'
import {dyeName} from './fabric-picker.js'

export function printButton(g,id){
  if(!printFabric(g,id))return ''
  return `<button data-do="finishItem:${id}" class="invButton">Dye or print</button>`
}

function options(g,table,key,current){
  return Object.entries(table).map(([id,[name,color]])=>{
    const n=g.bag[id]||0,ink=key==='ink'
    const shape=ink?`<i style="background:#${color.toString(16).padStart(6,'0')}"></i>`:stamp(id)
    const label=esc(name+' · '+n+' in pack')
    return `<button type="button" data-${key}="${id}" title="${label}" aria-label="${label}"
      aria-pressed="${current===id}">${shape}${n?' <b>'+n+'</b>':''}</button>`
  }).join('')
}

function fabricOptions(g,plan,f){
  if(!f.spares)return ''
  const choices=dyeLots(f,g.bag[plan.id]).map(d=>{
    const key=dyeKey(d)
    return `<button data-print-lot="${key}" aria-pressed="${key===plan.key}">
      <i style="background:#${key.slice(0,6)}"></i>${dyeName(d)} × ${d.n}</button>`
  })
  return `<div class="fabricChoices"><small>Choose one copy</small><div>${choices.join('')}</div></div>`
}

export function printPage(g,plan){
  const {id,ink,sheet,wearing,supplies,missing,reason,token,result}=plan
  const name=esc(items[id].name)
  const f=printFabric(g,id)
  const line=kind=>kind?esc(items[kind].name):'Original'
  const cost=supplies.map(k=>`<div>${stamp(k)}<span>${line(k)}</span>${missing.includes(k)?
    '<button data-do="printRecipe:'+k+'">Recipe</button>':'<b>× 1</b>'}</div>`).join('')
  const apply=reason?`<span>${reason}</span>`:
    `<button class="invButton gold" data-do="printCloth:${token}">Apply to one${wearing?' · worn':''}</button>`
  return `<div class="studyTitle">${packStamp(g,id,undefined,undefined,result)}
      <div><small>Dye or print · Preview</small><h2>${name}</h2></div></div>
    <div class="clothDesk">
      ${fabricOptions(g,plan,f)}
      <h3>Colour <span>${line(ink)}</span></h3>
      <div class="inkSet" role="group" aria-label="Dyes">${options(g,dyes,'ink',ink)}</div>
      <h3>Print <span>${line(sheet)}</span></h3>
      <div class="printSet" role="group" aria-label="Transfers">${options(g,transfers,'sheet',sheet)}</div>
      <p>${supplies.length?'One copy · '+(wearing?'Currently worn':'In pack')+' · '+dyeName(result):
        'Try a finish. Numbers show how many supplies you carry.'}</p>
      <div class="clothCost">${cost}</div>
      <footer>${apply}<button class="invButton" data-print-reset>Undo preview</button></footer>
      <p>See a tailor, check a sewing table or make supplies. Applying a finish spends the materials and replaces the old finish.</p>
    </div>`
}

export function firstPrint(g,id){
  const f=printFabric(g,id)
  if(f)return printPlan(g,id,dyeKey(f))
}
