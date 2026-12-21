import {itemMass} from './appraisal.js'
import {items,weight} from './items.js'
import {esc} from './icons.js'
import {transferPlan,validAmount} from './transfer-plan.js'
import {stackNote} from './wardrobe/recovery.js'
import {menuActionFor,navigateMenu} from './input-keys.js'

export function readAmount(value,max){
  if(!/^[1-9][0-9]{0,4}$/.test(value))return 0
  const count=Number(value)
  return validAmount(count)&&count<=max?count:0
}

export function chooseAmount(g,source,contents,id,deposit,commit){
  const host=document.getElementById('panel')
  if(!host||host.hidden||host.querySelector('dialog[open]')||!Object.hasOwn(items,id))return
  const dlg=document.createElement('dialog'),verb=deposit?'Stow':'Take'
  const plan=transferPlan(g,source,contents,id,deposit),item=items[id]
  const title=verb+' '+item.name
  const stack=stackNote(g,source,id,deposit)
  const remaining=deposit?(source.capacity?itemMass(Math.max(0,source.capacity-weight(contents||{})))+' free':'Storage'):
    itemMass(Math.max(0,g.capacity-g.load))+' free'
  dlg.className='moveQuantity'
  dlg.setAttribute('aria-labelledby','moveTitle')
  dlg.setAttribute('aria-describedby','moveLimit')
  dlg.innerHTML=`<form novalidate>
    <div class="eyebrow">${esc(source.name||'Supplies')} · ${remaining}</div>
    <h2 id="moveTitle">${esc(title)}</h2>
    <div id="moveLimit">${plan.available} available · ${plan.max} fit${plan.reason?' · '+esc(plan.reason):''}${stack?'<br>'+esc(stack):''}</div>
    <label for="moveNumber">Quantity</label>
    <div class="countAdjust">
      <button type="button" data-adjust="-1" aria-label="Decrease by one">−</button>
      <input type="number" step="1" inputmode="numeric" id="moveNumber" value="${plan.max?1:0}" min="1" max="${plan.max}" aria-describedby="moveHint" required>
      <button type="button" data-adjust="1" aria-label="Increase by one">+</button>
      <button type="button" data-adjust="max">Max</button>
    </div>
    <div id="moveHint" role="status"></div>
    <div class="countActions"><button type="button" data-cancel>Cancel</button><button type="submit" class="confirmCount">${verb}</button></div>
  </form>`
  const field=dlg.querySelector('input'),submit=dlg.querySelector('[type="submit"]')
  const hint=dlg.querySelector('#moveHint')
  const render=()=>{
    const n=readAmount(field.value,plan.max)
    submit.disabled=!n
    field.setAttribute('aria-invalid',String(!n))
    submit.textContent=n?verb+' '+n:verb
    hint.textContent=n?itemMass(item.weight*n)+' · '+(plan.available-n)+' left in '+(deposit?'your backpack':'the container'):
      plan.max?'Enter a whole number from 1 to '+plan.max:plan.reason
    for(const b of dlg.querySelectorAll('[data-adjust]'))
      b.disabled=!plan.max||(b.dataset.adjust==='-1'?n===1:n===plan.max)
  }
  const close=()=>{dlg.close();dlg.remove()}
  dlg.oncancel=e=>{e.preventDefault();close()}
  dlg.onkeydown=e=>{
    e.stopPropagation()
    const action=menuActionFor('menu',e)
    if(navigateMenu(dlg,action,e))return
    if(action?.id==='back'){e.preventDefault();close()}
  }
  dlg.onkeyup=e=>e.stopPropagation()
  dlg.querySelector('[data-cancel]').onclick=close
  dlg.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const n=readAmount(field.value,plan.max)
    if(!n||!dlg.open){render();return}
    close()
    commit(n)
  }
  dlg.onclick=e=>{
    const k=e.target.closest('[data-adjust]')?.dataset.adjust
    if(!k)return
    field.value=k==='max'?plan.max:Math.max(1,Math.min(plan.max,(readAmount(field.value,plan.max)||0)+Number(k)))
    render()
  }
  field.oninput=render
  host.append(dlg)
  render()
  dlg.showModal()
  if(plan.max){field.focus();field.select()}
  else dlg.querySelector('[data-cancel]').focus()
}
