import {itemMass} from './appraisal.js'
import {items,weight} from './items.js'
import {esc} from './icons.js'
import {phrase} from './message-format.js'
import {packAt} from './food/freshness.js'
import {moveProjection,transferPlan,validAmount} from './transfer-plan.js'
import {stackNote} from './wardrobe/recovery.js'
import {menuActionFor,navigateMenu} from './input-keys.js'

export function readAmount(value,max){
  if(!/^[1-9][0-9]{0,4}$/.test(value))return 0
  const count=Number(value)
  return validAmount(count)&&count<=max?count:0
}

export function amountHint(g,source,contents,id,n,deposit,available){
  const mass=items[id].weight*n
  const {slots,limit,load,capacity,wear,reason}=moveProjection(g,source,id,n,deposit)
  if(reason)return {reason}
  const amount=itemMass(mass),left=available-n
  const from=deposit?phrase('inventory.packLeft','{amount} · {left} left in your backpack',{amount,left}):
    phrase('inventory.containerLeft','{amount} · {left} left in the container',{amount,left})
  const after=phrase('inventory.packAfter','Pack after · {slots} / {limit} slots · {load} / {capacity} kg',
    {slots,limit,load:load.toFixed(2),capacity})
  const storage=source.capacity?phrase('inventory.storageAfter','Storage after · {load} / {capacity} kg',
    {load:(weight(contents)+(deposit?mass:-mass)).toFixed(2),capacity:source.capacity}):''
  return {wear,text:[from,after,storage].filter(Boolean).join('\n')}
}

export function chooseAmount(g,source,contents,id,deposit,commit){
  const host=document.getElementById('panel')
  if(!host||host.hidden||host.querySelector('dialog[open]')||!Object.hasOwn(items,id))return
  const dlg=document.createElement('dialog'),verb=deposit?'Stow':'Take'
  const title=verb+' '+items[id].name
  const cached=Object.hasOwn(g.cache,source.id)
  // An unopened source can have a procedural preview. Once opened, the
  // whole live container is authoritative, including hidden filter rows.
  const quote=()=>{
    const stock=g.cache[source.id]??(cached?null:contents)
    if(g.cache[source.id])g.checkStorage(source.id)
    return {stock,...transferPlan(g,source,stock,id,deposit)}
  }
  const plan=quote()
  dlg.className='moveQuantity'
  dlg.setAttribute('aria-labelledby','moveTitle')
  dlg.setAttribute('aria-describedby','moveLimit')
  dlg.innerHTML=`<form novalidate>
    <div class="eyebrow">${esc(source.name||'Supplies')} · <span id="moveRoom"></span></div>
    <h2 id="moveTitle">${esc(title)}</h2>
    <div id="moveLimit"></div>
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
  const render=(plan=quote())=>{
    const pack=packAt(g),stack=stackNote(pack,source,id,deposit)
    const remaining=deposit?(source.capacity?phrase('inventory.storageRoom','{amount} free in storage',
      {amount:itemMass(Math.max(0,source.capacity-weight(plan.stock||{})))}):'Storage'):
      phrase('inventory.packRoom','{amount} free in pack',{amount:itemMass(Math.max(0,pack.capacity-pack.load))})
    dlg.querySelector('#moveRoom').textContent=remaining
    const {available,max}=plan
    dlg.querySelector('#moveLimit').textContent=[phrase('inventory.fits','{available} available · {max} fit',{available,max}),plan.reason,stack].filter(Boolean).join(' · ')
    field.max=max
    const n=readAmount(field.value,max)
    const preview=n?amountHint(pack,source,plan.stock,id,n,deposit,available):{}
    submit.disabled=!n||!!preview.reason
    field.setAttribute('aria-invalid',String(submit.disabled))
    submit.textContent=preview.wear?phrase('inventory.takeEquip','Take and equip'):n?verb+' '+n:verb
    hint.textContent=n?preview.reason||preview.text:max===1?phrase('inventory.one','Only one fits · enter 1 or choose Max'):
      max?'Enter a whole number from 1 to '+max:plan.reason
    for(const b of dlg.querySelectorAll('[data-adjust]'))
      b.disabled=!max||(b.dataset.adjust==='-1'?n===1:n===max)
    return submit.disabled?0:n
  }
  const close=()=>{dlg.close();dlg.remove()}
  dlg.oncancel=e=>{e.preventDefault();close()}
  dlg.onkeydown=e=>{
    e.stopPropagation()
    // A held Enter may have opened this very dialog.
    if(e.repeat&&(e.code==='Enter'||e.code==='NumpadEnter')){e.preventDefault();return}
    const action=menuActionFor('menu',e)
    if(navigateMenu(dlg,action,e))return
    if(action?.id==='back'){e.preventDefault();close()}
  }
  dlg.onkeyup=e=>e.stopPropagation()
  dlg.querySelector('[data-cancel]').onclick=close
  dlg.querySelector('form').onsubmit=e=>{
    e.preventDefault()
    const n=render()
    if(!n||!dlg.open)return
    close()
    commit(n)
  }
  dlg.onclick=e=>{
    const k=e.target.closest('[data-adjust]')?.dataset.adjust
    if(!k)return
    const plan=quote()
    field.value=k==='max'?plan.max:Math.max(1,Math.min(plan.max,(readAmount(field.value,plan.max)||0)+Number(k)))
    render(plan)
  }
  field.oninput=()=>render()
  host.append(dlg)
  render(plan)
  dlg.showModal()
  if(plan.max){field.focus();field.select()}
  else dlg.querySelector('[data-cancel]').focus()
}
