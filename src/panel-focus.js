// Keep a logical control across replacement of the sheet. No DOM nodes
// need to survive a render, and menu history stays out of survivor saves.
const selector='button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary,a[href],[tabindex]'
const panes='.sheet,.journalPage,.list,.invScroll,.wearGrid,.locker,.invFacts,.recipeDetails,.motorList,.tabs'
const controls=host=>Array.from(host.querySelectorAll(selector)).filter(el=>
  !el.disabled&&el.tabIndex>=0&&!el.closest('[inert],[hidden]')&&el.getClientRects().length)
const fields=['do','inv','option','key','slot','cell','map','back','id']

// Native scrollbars can disappear between gestures. Keep the visible cue
// in sync with the actual panel, including zoom and restored scroll offsets.
export function watchOverflow(list,{watchChildren=false}={}){
  if(!list?.parentElement)return
  const scrollOnly=!list.querySelector('button:enabled')
  const update=()=>{
    // Focus can queue a scroll just before a new panel replaces this sheet.
    if(!list.parentElement)return
    const room=list.scrollHeight-list.clientHeight
    if(scrollOnly)list.tabIndex=room>1?0:-1
    list.parentElement.toggleAttribute('data-overflow',room>1)
    list.parentElement.toggleAttribute('data-more',room-list.scrollTop>1)
  }
  list.addEventListener('scroll',update)
  const observer=new ResizeObserver(()=>list.isConnected?update():observer.disconnect())
  observer.observe(list)
  // A title can gain Continue or a save receipt can wrap without resizing the viewport.
  if(watchChildren)for(const child of list.children)observer.observe(child)
  update()
}

export function controlId(el){
  const data=el.dataset
  const zone=el.closest?.('[data-source-id]')?.dataset.sourceId
  const label=[el.id||'',el.tagName,zone||'']
  if(data.inv&&/^(deposit|storeAmount):/.test(data.inv))label.push(el.closest?.('.depositRow')?.dataset.item||'')
  for(const k of fields)if(data[k]!==undefined){
    // Vicinity rows sort by distance or price. Removing a drop can change
    // every later numeric index. Keep the real source identity instead.
    if(k==='do'&&data.do.startsWith('shopping:')&&el.getAttribute('aria-label')){
      // Keep + and − on the same target while the guarded counts change.
      label.push(k,...data.do.split('~').slice(0,2),el.getAttribute('aria-label'))
      continue
    }
    const value=zone&&k==='inv'?data[k].replace(/^(take|carry|wear|outfit|deposit|amount|storeAmount):\d+/,'$1'):data[k]
    label.push(k,value)
  }
  if(label.length===3&&!el.id)label.push(el.getAttribute('aria-label')||el.name||el.textContent.trim().slice(0,70))
  return JSON.stringify(label)
}

// Credits is a temporary detour from a long, interactive guide. Keep the
// sheet only for this visit, including paged results and disclosure state.
export function rememberGuide(host){
  const sheet=host.firstElementChild,top=sheet.scrollTop
  return ()=>{
    host.dataset.panelKind='guide'
    host.replaceChildren(sheet)
    sheet.scrollTop=top
    sheet.querySelector('[data-do="credits"]').focus({preventScroll:true})
  }
}

// A raw button index crosses into the opposite column when a source
// empties, or lands on Qty/Equip when the next row has extra actions.
function column(el){
  if(el.dataset.do?.startsWith('take:'))return 'searchRows'
  if(el.dataset.do?.startsWith('stow:'))return 'stowRows'
  if(el.dataset.inv?.startsWith('take:'))return 'nearList'
}
const sourceId=el=>el.closest?.('[data-source-id]')?.dataset.sourceId
function rowPosition(items,main){
  const list=column(main)
  if(!list)return
  const source=sourceId(main)
  const siblings=items.filter(el=>column(el)===list&&sourceId(el)===source)
  const index=Math.max(0,siblings.indexOf(main))
  return {list,source,index,after:siblings[index+1]&&controlId(siblings[index+1]),
    before:siblings[index-1]&&controlId(siblings[index-1])}
}
function nextStack(host,items,{list,source,index,after,before}){
  const siblings=items.filter(el=>column(el)===list&&sourceId(el)===source)
  // Stowing one stack can re-enable a previously blocked worn bag above
  // it. Prefer the same visible neighbours over the newly shifted index.
  if(siblings.length)return after&&siblings.find(el=>controlId(el)===after)||
    before&&siblings.find(el=>controlId(el)===before)||siblings[Math.min(index,siblings.length-1)]
  const pane=host.querySelector?.('#'+list)
  if(pane&&list==='nearList'){
    pane.tabIndex=-1
    pane.setAttribute('role','group')
    pane.setAttribute('aria-label','Vicinity')
  }
  return pane||items.find(el=>el.dataset.do==='close')
}

export function rememberPanel(host){
  const el=document.activeElement
  if(!host?.contains?.(el))return null
  const items=controls(host)
  const caret=typeof el.selectionStart==='number'?[el.selectionStart,el.selectionEnd]:null
  // Qty disappears at one unit. Prefer the same stack's main button even
  // when another source or a new sort order has moved the row.
  const row=el.closest?.('.amountRow,.vicRow,.depositRow')
  const main=row?.querySelector('.searchItem,.vicTake,.deposit')
  const item=host.querySelector?.('.invFacts')?.dataset.item
  const counter=host.dataset?.panelKind==='exchange'&&/^(counterMap|buyList|buy|sell):/.test(el.dataset.do)
  return {key:controlId(el),counter,index:Math.max(0,items.indexOf(main||el)),caret,
    stack:main&&main!==el?controlId(main):null,row:rowPosition(items,main||el),
    inspect:!!el.closest?.('.invActions')||el.dataset.inv?.startsWith('pick:')||main?.dataset.inv?.startsWith('deposit:'),
    item,batches:item&&host.querySelector('.foodDates')?.open,
    scroll:[...host.querySelectorAll(panes)].map(p=>[p.scrollLeft,p.scrollTop])}
}
export function restorePanel(host,state,first=true){
  if(!host?.querySelectorAll||host.hidden)return
  if(!state&&!first)return
  const sameItem=state?.item&&state.item===host.querySelector?.('.invFacts')?.dataset.item
  if(sameItem&&state.batches){
    const batches=host.querySelector('.foodDates')
    if(batches)batches.open=true
  }
  const items=controls(host)
  const exact=state&&items.find(el=>controlId(el)===state.key)
  // Losing a whole stack also removes its inspection controls. A raw
  // index could now point at a shoulder slot or even an action-bar key.
  const lostOffer=!exact&&state?.counter&&host.dataset?.panelKind==='exchange'
  if(lostOffer){
    const note=host.querySelector?.('[data-counter-change]')
    if(note)note.hidden=false
  }
  const next=exact||lostOffer&&items.find(el=>el.dataset.do==='pack')||state?.stack&&items.find(el=>controlId(el)===state.stack)||
    state?.row&&nextStack(host,items,state.row)||
    state?.inspect&&items.find(el=>el.dataset.inv?.startsWith('pick:')&&el.classList?.contains('selected'))||
    items[Math.min(state?.index||0,items.length-1)]
  if(!next)return
  next.focus({preventScroll:true})
  if(exact&&state.caret&&typeof next.selectionStart==='number')next.setSelectionRange(...state.caret)
  if(state?.scroll){
    host.querySelectorAll(panes).forEach((p,i)=>{
      if(!sameItem&&p.classList?.contains('invFacts'))return
      const pair=state.scroll[i]
      if(pair){p.scrollLeft=pair[0];p.scrollTop=pair[1]}
    })
  }
  // A deleted row or narrower viewport can put the nearest control offscreen.
  const r=next.getBoundingClientRect()
  // At large text sizes the panel host itself can scroll past the grid.
  for(let p=next.parentElement;p;p=p.parentElement){
    const vertical=p.scrollHeight>p.clientHeight,horizontal=p.scrollWidth>p.clientWidth
    if(vertical||horizontal){
      const box=p.getBoundingClientRect()
      if(vertical&&(r.top<box.top-1||r.bottom>box.bottom+1)||horizontal&&(r.left<box.left-1||r.right>box.right+1)){
        next.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
        break
      }
    }
    if(p===host)break
  }
}
export function preparePanel(host,id,returnTo){
  const same=host.dataset?.panelKind===id&&!host.hidden
  const saved=returnTo||(same?rememberPanel(host):null)
  if(host.dataset)host.dataset.panelKind=id
  return ()=>restorePanel(host,saved,!same)
}

// Restore the open groups before measuring the saved scroll position.
// Some browsers leave the last field focused when a button is tapped.
export function rememberSettings(host,command){
  host.querySelector('[data-do="'+command+'"]')?.focus({preventScroll:true})
  const state=rememberPanel(host)
  const groups=Array.from(host.querySelectorAll('details.audioMix'),group=>group.open)
  return ()=>{
    host.querySelectorAll('details.audioMix').forEach((group,i)=>{group.open=groups[i]})
    restorePanel(host,state)
  }
}

// An alternate shortcut has no native Tab action, so move focus explicitly.
export function movePanelFocus(host,reverse){
  if(!host||host.hidden)return
  const items=controls(host)
  if(!items.length)return
  const at=items.indexOf(document.activeElement)
  const next=at<0?(reverse?-1:0):(at+(reverse?-1:1))%items.length
  items.at(next).focus()
}

// Tab remains native except at the edge of an open modal. Escape and
// the visible close action always remain available to leave the sheet.
export function cyclePanel(host,e){
  if(e.code!=='Tab'||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented||!host||host.hidden)return false
  const items=controls(host)
  const index=items.indexOf(document.activeElement)
  if(index===-1||(e.shiftKey?index===0:index===items.length-1)){
    e.preventDefault()
    items.at(e.shiftKey?-1:0)?.focus()
  }
  return true
}
