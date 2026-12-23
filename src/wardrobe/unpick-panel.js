import {esc} from '../icons.js'
import {items} from '../items.js'
import {itemMass} from '../appraisal.js'
import {packStamp,stamp} from '../inventory-art.js'
import {unpickLots} from './unpick.js'
import {dyeName} from './fabric-picker.js'

export function unpickButton(g,id){
  if(!unpickLots(g,id).length)return ''
  return `<button data-do="unpickItem:${id}" class="invButton">Unpick</button>`
}

export function unpickPage(g,plan){
  if(!plan)return '<p>No spare left. Return to the backpack to choose another item.</p>'
  const {id,choices,lot,worn,stock,reason,token}=plan
  const title=esc(items[id].name)
  const options=choices.map(({key,dye,count})=>dye?
    `<button type="button" data-show-dye="${key}" aria-pressed="${lot.key===key}" title="#${key.slice(0,6)}">
        <i style="background:#${key.slice(0,6)}"></i>${esc(dyeName(dye))} × ${count}</button>`:'')
  const shades=choices.length>1?`<div class="fabricChoices"><small>Choose a spare</small><div>${options.join('')}</div></div>`:''
  const cost=Object.entries(stock).map(([k,n])=>`<div>${stamp(k)}<span>${esc(items[k].name)}</span><b>× ${n}</b></div>`).join('')
  const confirm=reason?`<span>${esc(reason)}</span>`:
    `<button class="invButton gold" data-do="unpick:${token}">Unpick one</button>`
  return `<div class="studyTitle">${packStamp(g,id,undefined,undefined,lot.dye)}
      <div><small>Unpick · Preview</small><h2>${title}</h2></div></div>
    <div class="clothDesk">
      ${shades}
      <h3>Use one <span>${lot.dye?esc(dyeName(lot.dye)):title} · ${itemMass(items[id].weight)}</span></h3>
      <h3>Recover</h3><div class="clothCost">${cost}</div>
      <p>This takes apart one garment permanently.${worn?' You keep the one you’re wearing.':''}</p>
      <footer>${confirm}<button class="invButton" data-do="close">Cancel</button></footer>
    </div>`
}
