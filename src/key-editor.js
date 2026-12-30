import {esc} from './icons.js'
import {bindings,layouts,shortcutOf,shortcutLabel} from './key-bindings.js'
import {controlActions,controlGroups,contextNames,menuContexts} from './control-actions.js'
import {actionDetails,bindControlSearch} from './control-guide.js'
import {menuActionFor,navigateMenu} from './input-keys.js'
import {cyclePanel} from './panel-focus.js'

const button=(id,label,primary=false)=>'<button type="button" class="button'+(primary?' primary':'')+'" data-bind="'+id+'">'+label+'</button>'
const fullKey=key=>shortcutLabel(key,bindings.layout,true)
const titleOf=action=>action.title+' · '+action.name
export function assignmentIssue(result){
  if(result.error)return result.error
  const names=result.conflicts.slice(0,4).map(({action,context})=>action.name+' ('+contextNames[context]+')')
  if(result.conflicts.length>4)names.push('and '+(result.conflicts.length-4)+' more')
  return 'Already used by '+names.join(', ')+'. '+(result.canSwap?'Swap the two keys or choose another.':'Choose a different key or change those shortcuts first.')
}

function contextList(action){
  if(action.contexts.length===Object.keys(contextNames).length)return 'All screens'
  if(action.contexts.length===menuContexts.size&&action.contexts.every(id=>menuContexts.has(id)))return 'All menus'
  return action.contexts.map(k=>contextNames[k]).join(' · ')
}

export function editorContent(settings){
  const notes=actionDetails(settings)
  const row=({id,name})=>'<div class="bindingRow" data-action="'+id+'"><div>'+esc(name)+
    (notes[id]?'<span>'+esc(notes[id])+'</span>':'')+'</div><div class="bindingKeys">'+
    '<button type="button" data-key-slot="0"></button><button type="button" data-key-slot="1"></button>'+
    '<button type="button" data-key-reset aria-label="'+esc('Reset '+name)+'">Reset</button></div></div>'
  return '<header><h2 id="keyEditorTitle">Keyboard</h2>'+button('done','Done',true)+'</header>'+
    '<p>Choose an action and press a new key. You can also add a second key. Changes apply on this device. '+
    'Escape always goes back. Tab moves between controls and Enter activates buttons.</p>'+
    '<label class="setting"><span>Keyboard labels</span><select id="keyLayout">'+
    Object.entries(layouts).map(([k,v])=>'<option value="'+k+'"'+(bindings.layout===k?' selected':'')+'>'+esc(v)+'</option>').join('')+
    '</select></label><p class="note">Choose the printed labels on your keyboard. Key positions stay the same.</p>'+
    '<section class="controlGuide"><label>Find a control<input id="controlSearch" type="search" placeholder="Try map, dodge or steer"></label>'+
    '<div class="note" role="status" id="controlCount"></div>'+
    '<div id="keyNotice" role="status" aria-atomic="true"></div>'+
    controlGroups.map(({title,actions})=>'<details class="controlGroup"><summary>'+esc(title)+'</summary>'+
      actions.map(row).join('')+'</details>').join('')+'</section>'+
    '<div class="actions">'+button('defaults','Reset all keys')+button('done','Done',true)+'</div>'
}

// Keep focus on the same button, even when a swap changes a second row.
// A modal nested inside the editor gives capture its own Escape boundary.
export function editKeys(host,settings,save,finish,focusAction){
  if(host.querySelector('dialog[open]'))return
  const dialog=document.createElement('dialog')
  dialog.className='sheet keyEditor'
  dialog.setAttribute('aria-labelledby','keyEditorTitle')
  dialog.innerHTML=editorContent(settings)
  host.append(dialog)
  const find=s=>dialog.querySelector(s)
  const notice=find('#keyNotice')
  const conflict=document.createElement('div')
  conflict.className='resetConflict'
  function clearConflict(){
    conflict.parentElement?.querySelector('[data-key-reset]').removeAttribute('aria-describedby')
    conflict.remove()
  }
  const close=()=>{bindings.endRemap();dialog.close();dialog.remove();finish()}
  function render(){
    for(const row of dialog.querySelectorAll('[data-action]')){
      const id=row.dataset.action
      const action=controlActions.get(id)
      const changed=bindings.changed(id)
      row.classList.toggle('changed',changed)
      for(const el of row.querySelectorAll('[data-key-slot]')){
        const slot=Number(el.dataset.keySlot)
        const label=bindings.label(id,slot,true)
        el.textContent=label||'+ Add'
        el.setAttribute('aria-label',titleOf(action)+' · '+(slot?'Second':'Main')+' key · '+(label||'Add'))
      }
      row.querySelector('[data-key-reset]').disabled=!changed
    }
  }
  function applied(message){
    clearConflict()
    render()
    notice.textContent=save(bindings.save())?message:'Applied for this visit. This browser cannot save your changes.'
  }
  // A new notice can move the opener after the browser saves its position.
  // Native dialog focus restoration does not scroll an already focused key.
  function reveal(el){
    el.focus({preventScroll:true})
    el.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  function reset(row,swap){
    const id=row.dataset.action
    const result=bindings.reset(id,swap)
    if(result.ok){
      applied(controlActions.get(id).name+' reset.')
      reveal(row.querySelector('button'))
      return
    }
    clearConflict()
    notice.textContent=''
    conflict.innerHTML='<div id="resetIssue" role="status"></div>'+
      (result.canSwap?button('swapBack','Undo swap',true):'')
    row.append(conflict)
    const [other]=result.conflicts
    find('#resetIssue').textContent=result.canSwap?
      other.action.name+' uses '+bindings.label(other.action.id,other.slot,true)+'.':assignmentIssue(result)
    const resetButton=row.querySelector('[data-key-reset]')
    resetButton.setAttribute('aria-describedby','resetIssue')
    resetButton.focus({preventScroll:true})
    row.scrollIntoView({block:'nearest'})
  }
  function ask(opener,id,slot){
    const action=controlActions.get(id)
    const original=action&&bindings.label(id,slot,true)
    const modal=document.createElement('dialog')
    modal.className='sheet keyCapture'
    modal.setAttribute('aria-labelledby','captureTitle')
    modal.setAttribute('aria-describedby','captureHint')
    modal.innerHTML=action?
      '<div class="eyebrow">'+esc(action.title)+'</div><h3 id="captureTitle">'+esc(action.name)+'</h3>'+
      '<p class="note">'+esc(contextList(action))+'</p>'+
      '<p id="captureHint">Press a key or a Shift combination. Escape cancels. Use Tab to reach the buttons.</p>'+
      '<div tabindex="0" role="group" aria-describedby="captureHint" id="listenKey">Waiting for a key…</div>'+
      '<div id="captureStatus" role="status" aria-atomic="true"></div><div class="actions">'+
      button('cancel','Cancel')+(slot&&original?button('remove','Remove second key'):'')+
      (action.contexts.some(k=>menuContexts.has(k))?'':button('tab','Use Tab')+button('reverse','Use Shift + Tab'))+
      button('retry','Try again')+button('swap','Swap keys',true)+'</div>':
      '<h3 id="captureTitle">Reset all keys?</h3><p id="captureHint">Remove your custom keys and restore the default shortcuts. Keyboard labels stay the same.</p>'+
      '<div class="actions">'+button('cancel','Cancel')+button('reset','Reset all keys',true)+'</div>'
    dialog.append(modal)
    const cancel=(accepted=false)=>{
      if(accepted)bindings.endRemap()
      else bindings.cancelRemap()
      modal.close();modal.remove();reveal(opener)
    }
    const get=s=>modal.querySelector(s)
    const listen=get('#listenKey')
    const status=get('#captureStatus')
    const swap=get('[data-bind=swap]'),retry=get('[data-bind=retry]')
    let proposed=null,shift=null
    function ready(){
      bindings.capturing=true
      proposed=shift=null
      swap.hidden=retry.hidden=true
      status.textContent=''
      listen.textContent='Waiting for a key…'
      listen.focus()
    }
    function choose(key,exchange=false){
      bindings.capturing=false
      const result=bindings.assign(id,slot,key,exchange)
      if(result.ok){
        applied(action.name+' · '+(key?fullKey(key):'Second key removed'))
        cancel(true)
        return
      }
      proposed=key
      listen.textContent=fullKey(key)||'Choose a key'
      status.textContent=assignmentIssue(result)
      swap.hidden=!result.canSwap
      retry.hidden=false
      retry.focus()
    }
    modal.oncancel=e=>{e.preventDefault();cancel()}
    modal.onkeydown=e=>{
      e.stopPropagation()
      if(e.code==='Escape'){e.preventDefault();cancel();return}
      if(e.code==='Tab'){shift=null;cyclePanel(modal,e);return}
      if(!listen||e.target!==listen)return
      if(e.repeat){e.preventDefault();return}
      if(e.code==='ShiftLeft'||e.code==='ShiftRight'){shift=e.code;return}
      shift=null
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing){
        status.textContent='Choose a key without Ctrl, Alt or a system modifier.'
        return
      }
      e.preventDefault()
      choose(shortcutOf(e))
    }
    modal.onkeyup=e=>{
      e.stopPropagation()
      if(shift===e.code&&e.target===listen){
        shift=null
        choose('ShiftLeft')
      }
    }
    modal.onclick=e=>{
      e.stopPropagation()
      const op=e.target.closest('[data-bind]')?.dataset.bind
      if(op==='cancel')cancel()
      if(op==='reset'){bindings.reset();applied('Default keys restored.');cancel(true)}
      if(op==='remove')choose('')
      if(op==='tab'||op==='reverse')choose(op==='tab'?'Tab':'Shift+Tab')
      if(op==='retry')ready()
      if(op==='swap'&&proposed)choose(proposed,true)
    }
    modal.showModal()
    if(listen)ready()
  }
  dialog.oncancel=e=>{e.preventDefault();close()}
  dialog.onkeydown=e=>{
    e.stopPropagation()
    // Holding the button that opened practice must not start a rebind.
    if(focusAction&&e.repeat&&['Enter','NumpadEnter','Space'].includes(e.code)){e.preventDefault();return}
    if(cyclePanel(dialog,e))return
    const action=menuActionFor('menu',e)
    if(navigateMenu(dialog,action,e))return
    if(action?.id==='back'){e.preventDefault();close()}
  }
  dialog.onkeyup=e=>e.stopPropagation()
  dialog.onclick=e=>{
    const el=e.target.closest('button')
    if(!el)return
    const row=el.closest('[data-action]')
    if(el.dataset.bind==='done')close()
    if(el.dataset.bind==='defaults')ask(el)
    if(el.hasAttribute('data-key-slot'))ask(el,row.dataset.action,Number(el.dataset.keySlot))
    if(el.hasAttribute('data-key-reset'))reset(row,false)
    if(el.dataset.bind==='swapBack')reset(row,true)
  }
  find('#keyLayout').onchange=e=>{
    bindings.layout=e.target.value
    applied('Labels updated.')
  }
  const search=find('#controlSearch')
  search.addEventListener('input',clearConflict)
  bindControlSearch(dialog)
  render()
  if(bindings.recovered)notice.textContent='Some shortcuts could not be restored. Default keys are active.'
  dialog.showModal()
  if(controlActions.has(focusAction)){
    const row=find('[data-action="'+focusAction+'"]')
    row.closest('details').open=true
    const key=row.querySelector('[data-key-slot="0"]')
    key.focus({preventScroll:true})
    row.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'})
    key.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
    return
  }
  // Keep the heading and instructions visible at large menu scales.
  const fits=search.getBoundingClientRect().bottom+6<=dialog.getBoundingClientRect().bottom
  const first=fits?search:find('header button')
  first.focus({preventScroll:true})
}
