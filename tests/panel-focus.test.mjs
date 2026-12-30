import test from 'node:test'
import assert from 'node:assert/strict'
import {controlId,cyclePanel,preparePanel,restorePanel,rememberGuide,rememberPanel,rememberSettings,watchOverflow} from '../src/panel-focus.js'

function mock(t){
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={activeElement:null}
  const pane={scrollLeft:0,scrollTop:0}
  const host={dataset:{},items:[],contains:el=>host.items.includes(el),
    querySelectorAll:q=>q.includes('button')?host.items:[pane]}
  function add(dataset={},source){
    const el={dataset,tabIndex:0,tagName:'BUTTON',getClientRects:()=>[1],id:'',
      closest:q=>source&&q==='[data-source-id]'?{dataset:{sourceId:source}}:null,
      focus(){document.activeElement=this},getBoundingClientRect(){return {}},parentElement:host}
    host.items.push(el)
    return el
  }
  return {host,pane,add}
}
test('a reordered exchange keeps the same shop and product, and a lost one goes back to the pack',t=>{
  const {host,add}=mock(t)
  host.dataset.panelKind='exchange'
  const note={hidden:true}
  host.querySelector=q=>q==='[data-counter-change]'?note:null
  add({do:'buy:apple',offer:'a'},'West').focus()
  const state=rememberPanel(host)
  host.items=[]
  add({do:'buy:pear'},'West')
  const same=add({do:'buy:apple',offer:'b'},'West')
  restorePanel(host,state)
  assert.equal(document.activeElement,same)
  assert.ok(note.hidden)
  same.disabled=true
  add({do:'buy:apple',offer:'a'},'East')
  const parent=add({do:'pack'})
  restorePanel(host,state)
  assert.equal(document.activeElement,parent)
  assert.equal(note.hidden,false)
})

test('a departed map target cannot pass keyboard focus to its replacement',t=>{
  const {host,add}=mock(t)
  host.dataset.panelKind='exchange'
  add({do:'counterMap:original'}).focus()
  const restore=preparePanel(host,'exchange')
  host.items=[]
  add({do:'counterMap:new'})
  const parent=add({do:'pack'})
  restore()
  assert.equal(document.activeElement,parent)
})

test('Tab uses native order inside a modal and wraps both ends including reverse',t=>{
  const {host,add}=mock(t)
  const first=add({do:'close'}),middle=add({option:'volume'}),last=add({do:'settings'})
  const hidden=add({do:'hidden'});hidden.getClientRects=()=>[]
  let traps=0
  const tab=(shiftKey=false,code='Tab')=>cyclePanel(host,{code,shiftKey,preventDefault(){traps++}})
  assert.ok(tab())
  assert.equal(document.activeElement,first)
  tab(true)
  assert.equal(document.activeElement,last)
  tab()
  assert.equal(document.activeElement,first)
  middle.focus()
  tab(true)
  assert.equal(traps,3)
  assert.ok(!tab(false,'Escape'))
  host.hidden=true
  assert.ok(!tab())
})
test('inventory focus belongs to the source and stack, even after changing sort order and indices',t=>{
  const {host,add,pane}=mock(t)
  const before=add({inv:'take:3:water'},'locker-A')
  before.focus();pane.scrollTop=144
  const state=rememberPanel(host)
  host.items=[];pane.scrollTop=0
  add({inv:'take:3:water'},'locker-B')
  const desired=add({inv:'take:1:water'},'locker-A')
  assert.equal(controlId(before),controlId(desired))
  restorePanel(host,state)
  assert.equal(document.activeElement,desired)
  assert.equal(pane.scrollTop,144)
  const c=add({inv:'pick:ammo',cell:'8'}),d=add({inv:'pick:ammo',cell:'12'})
  assert.notEqual(controlId(c),controlId(d))
})
test('new sheets start at a visible control and deleted rows retain the nearest surviving control',t=>{
  const {host,add}=mock(t)
  const restore=preparePanel(host,'loot')
  const close=add({do:'close'}),lost=add({do:'take:wood'})
  restore()
  assert.equal(document.activeElement,close)
  lost.focus()
  const render=preparePanel(host,'loot')
  host.items.pop()
  const replacement=add({do:'take:food'})
  render()
  assert.equal(document.activeElement,replacement)
  const update=preparePanel(host,'craft')
  update()
  assert.equal(document.activeElement,close)
})

test('returning from Credits restores the live guide, its reading position and the invoking button',t=>{
  const {host,pane,add}=mock(t)
  const credits=add({do:'credits'})
  pane.querySelector=selector=>selector==='[data-do="credits"]'?credits:null
  pane.scrollTop=792
  host.firstElementChild=pane
  host.replaceChildren=sheet=>{host.firstElementChild=sheet}
  const back=rememberGuide(host)
  host.dataset.panelKind='credits'
  host.replaceChildren({scrollTop:20})
  pane.scrollTop=0
  back()
  assert.equal(host.firstElementChild,pane)
  assert.equal(host.dataset.panelKind,'guide')
  assert.equal(pane.scrollTop,792)
  assert.equal(document.activeElement,credits)
})

test('a vanished quantity button returns to its remaining item before the next row',t=>{
  const {host,add}=mock(t)
  for(const verb of ['take','stow']){
    host.items=[]
    const main=add({do:verb+':empty'}),qty=add({do:verb+'Amount:empty'})
    qty.closest=q=>q.includes('.amountRow')?{querySelector:()=>main}:null
    add({do:verb+':wire'})
    qty.focus()
    const saved=rememberPanel(host)
    host.items=[]
    add({do:verb+':cell'})
    add({do:verb+':wire'})
    const remaining=add({do:verb+':empty'})
    restorePanel(host,saved)
    assert.equal(document.activeElement,remaining)
  }
})

test('taking the last row cannot focus Stow, a disabled action or an adjacent quantity',t=>{
  const {host,add,pane}=mock(t)
  for(const verb of ['take','stow']){
    host.items=[]
    add({do:verb+':wire'},'boot')
    add({do:verb+'Amount:wire'},'boot')
    add({do:verb+':water'},'boot').focus()
    pane.scrollTop=618
    const saved=rememberPanel(host)
    host.items=[];pane.scrollTop=0
    const wire=add({do:verb+':wire'},'boot')
    add({do:verb+'Amount:wire'},'boot')
    add({do:verb+':water'},'boot').disabled=true
    add({do:(verb==='take'?'stow':'take')+':water'},'boot')
    restorePanel(host,saved)
    assert.equal(document.activeElement,wire)
    assert.equal(pane.scrollTop,618)
    const last=rememberPanel(host)
    host.items=[]
    add({do:verb+':wire'},'other')
    const close=add({do:'close'})
    restorePanel(host,last)
    assert.equal(document.activeElement,close)
  }
})
test('selection in a reindexed nearby container follows its next take and skips Equip',t=>{
  const {host,add}=mock(t)
  add({inv:'take:1:boots'},'north').focus()
  add({inv:'wear:1:boots'},'north')
  add({inv:'take:1:cloth'},'north')
  const state=rememberPanel(host)
  host.items=[]
  add({inv:'take:1:boots'},'south')
  add({inv:'wear:1:boots'},'south')
  const row=add({inv:'take:0:cloth'},'north')
  restorePanel(host,state)
  assert.equal(document.activeElement,row)
})
test('a newly enabled bag cannot steal focus from the next existing stow row',t=>{
  const {host,add}=mock(t)
  add({do:'stow:satchel'}).disabled=true
  add({do:'stow:water'}).focus()
  add({do:'stow:cloth'})
  const state=rememberPanel(host)
  host.items=[]
  add({do:'stow:satchel'})
  const cloth=add({do:'stow:cloth'})
  restorePanel(host,state)
  assert.equal(document.activeElement,cloth)
})

test('an emptied stack reveals the replacement selection without jumping to another section',t=>{
  const {host,add,pane}=mock(t)
  add({inv:'pick:water',cell:'0'})
  const action=add({inv:'stack:water'})
  action.closest=q=>q==='.invActions'?{}:null
  action.focus()
  pane.scrollTop=21
  const saved=rememberPanel(host)
  host.items=[]
  const beans=add({inv:'pick:beans',cell:'1'})
  beans.classList={contains:name=>name==='selected'}
  host.scrollHeight=1100;host.clientHeight=500
  host.getBoundingClientRect=()=>({top:0,bottom:500})
  beans.getBoundingClientRect=()=>({top:-100,bottom:-40})
  let revealed=false
  beans.scrollIntoView=()=>{revealed=true}
  add({inv:'pick:sword'})
  restorePanel(host,saved)
  assert.equal(document.activeElement,beans)
  assert(revealed)
  assert.equal(pane.scrollTop,21)
})

test('scroll hints follow overflow after scrolling, resizing and replacing the sheet',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'ResizeObserver')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'ResizeObserver',old);else delete globalThis.ResizeObserver})
  const visible=new Set()
  let resize,scroll,stopped=false
  const list={clientHeight:100,scrollHeight:180,scrollTop:0,isConnected:true,querySelector:()=>null,
    parentElement:{toggleAttribute(key,on){if(on)visible.add(key);else visible.delete(key)}},
    addEventListener(name,fn){assert.equal(name,'scroll');scroll=fn}}
  globalThis.ResizeObserver=class{
    constructor(fn){resize=fn}
    observe(el){assert.equal(el,list)}
    disconnect(){stopped=true}
  }
  watchOverflow(list)
  assert.ok(visible.has('data-more'))
  assert.equal(list.tabIndex,0)
  list.scrollTop=79.8;scroll()
  assert.ok(visible.has('data-overflow')&&!visible.has('data-more'))
  list.scrollTop=0;scroll()
  assert.ok(visible.has('data-more'))
  list.clientHeight=180;resize()
  assert.equal(visible.size,0)
  assert.equal(list.tabIndex,-1)
  list.parentElement=null;scroll()
  list.isConnected=false;resize()
  assert(stopped)
})

test('settings returns to diagnostics or reset with both disclosure states and scroll intact',t=>{
  const {host,pane,add}=mock(t),query=host.querySelectorAll
  let groups
  host.querySelectorAll=s=>s==='details.audioMix'?groups:query(s)
  host.querySelector=s=>host.items.find(item=>s==='[data-do="'+item.dataset.do+'"]')
  for(const [command,open] of [['runtime',[true,true]],['defaults',[false,true]],['keyboard',[true,false]]]){
    host.items=[]
    add({do:'close'}).focus()
    add({do:command})
    pane.scrollTop=865
    groups=open.map(value=>({open:value}))
    const restore=rememberSettings(host,command)
    host.items=[]
    add({do:'close'}).focus()
    const returned=add({do:command})
    pane.scrollTop=0
    groups=[{open:false},{open:false}]
    restore()
    assert.deepEqual(groups.map(group=>group.open),open)
    assert.equal(document.activeElement,returned)
    assert.equal(pane.scrollTop,865)
  }
})

function changingRows(t,children,height){
  const old=Object.getOwnPropertyDescriptor(globalThis,'ResizeObserver')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'ResizeObserver',old);else delete globalThis.ResizeObserver})
  const observed=new Map(),hints=new Set()
  globalThis.ResizeObserver=class{
    constructor(fn){this.fn=fn}
    observe(item){observed.set(item,this.fn)}
  }
  const page={children,isConnected:true,clientHeight:height,scrollHeight:height,scrollTop:0,
    parentElement:{toggleAttribute(key,on){if(on)hints.add(key);else hints.delete(key)}},
    querySelector:()=>({}),addEventListener(name,fn){this[name]=fn}}
  return {observed,hints,page}
}

test('adding Continue or enlarging the title updates the hint without adding a tab stop',t=>{
  const brand={},menu={}
  const {observed,hints,page:title}=changingRows(t,[brand,menu],200)
  watchOverflow(title,{watchChildren:true})
  assert.equal(hints.size,0)
  title.scrollHeight+=40;observed.get(menu)()
  assert(hints.has('data-more'))
  title.scrollTop=40;title.scroll()
  assert(!hints.has('data-more'))
  title.scrollHeight+=30;observed.get(brand)()
  assert(hints.has('data-more'))
  assert(!Object.hasOwn(title,'tabIndex'))
})

test('studio hints follow changing trait rows even when the panel size stays fixed',t=>{
  const rows={}
  const {observed,hints,page}=changingRows(t,[rows],575)
  page.tabIndex=0
  watchOverflow(page,{watchChildren:true})
  page.scrollHeight+=118;observed.get(rows)()
  assert(hints.has('data-more'))
  page.scrollTop=118;page.scroll()
  assert(!hints.has('data-more'))
  page.scrollTop=0;page.scroll()
  assert(hints.has('data-more'))
  page.scrollHeight=page.clientHeight;observed.get(rows)()
  assert.equal(hints.size,0)
  assert.equal(page.tabIndex,0)
})

test('shopping quantities keep keyboard focus when the count and list order change',t=>{
  const {host,add}=mock(t)
  const step=(id,from,to)=>{
    const control=add({do:`shopping:recipe~${id}~${from}~${to}`})
    control.getAttribute=()=>to>from?'Increase mix':'Decrease mix'
    return control
  }
  step('orchard-apple',1,2).focus()
  const state=rememberPanel(host)
  host.items=[]
  step('orchard-pear',2,3)
  step('orchard-apple',2,1)
  const desired=step('orchard-apple',2,3)
  restorePanel(host,state)
  assert.equal(document.activeElement,desired)
})
