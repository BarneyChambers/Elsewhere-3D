import {esc,icon} from '../icons.js'
import {clockText} from '../finds.js'
import {stamp} from '../inventory-art.js'
import {items} from '../items.js'
import {listLimit,targetLimit} from '../shopping.js'

function action(g,kit){
  if(!kit.token)return kit.rows.some(r=>r.state==='listed')?'<strong>Shortages on your list</strong>':'<strong>Supplies covered</strong>'
  const extra=kit.goals.filter(row=>!row.prior).length
  const slots=extra+(g.shopping?.length||0)-listLimit
  if(slots>0)return '<strong>Free '+slots+(slots===1?' list slot':' list slots')+' to track these supplies.</strong>'
  if(kit.goals.some(row=>row.n>targetLimit(row.kind)))return '<strong>Repair some windows before planning the rest.</strong>'
  return `<button class="invButton gold" data-do="shopping:${kit.token}">${icon('star',16)} Track shortages · ${kit.goals.length}</button>`
}

function row({id,n,title,note,state},goals){
  const make=goals.some(goal=>goal.id===id&&goal.kind==='recipe')
  const select=make?'data-do="supplyRecipe:'+id+'"':'data-look="'+id+'"'
  const status=state==='packed'?'Ready':state==='listed'?'Listed':make?'Make':'Find'
  return `<li><button class="listLine ${state==='packed'?'listDone':''}" ${select}>
    ${stamp(id)}<span><small>${esc(title)} · ${status}</small>${esc(items[id].name)}${n>1?' × '+n:''}
    <small>${esc(note)}</small></span>${icon(state==='packed'?'check':'arrow',16)}</button></li>`
}

export function nightPanel(g,kit){
  const {watch,dawn,rows,goals,meals}=kit
  const packed=Object.entries(meals.packed).map(([id,n])=>`<button data-look="${id}">${stamp(id)}${esc(items[id].name)} × ${n}</button>`)
  const time=watch.night?'After dark':'Sunset '+clockText(watch.end)
  return `<div class="nightKit">
    <div class="throughDawn">
      <small>${time} · Dawn ${clockText(dawn)}</small>
      ${action(g,kit)}
    </div>
    <p>Check the front door and ground-floor windows. Lights stop new spawns here. Infected can still walk in.</p>
    <ul>${rows.map(r=>row(r,goals)).join('')}</ul>
    <h2>Through dawn</h2>
    <p>Start with ${meals.target.food} food and ${meals.target.water} water to stay above the recovery levels while awake indoors. Allow more for running or heat.</p>
    ${packed.length?`<small>Set aside from your pack</small><div class="nightRations">${packed.join('')}</div>`:''}
    ${!packed.length&&!Object.keys(meals.more).length?'<p>Your food and water levels already cover this estimate.</p>':''}
    <p>Counts safe portions that keep until dawn. Leaves ingredients for your listed recipes.</p>
  </div>`
}
