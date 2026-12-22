import test from 'node:test'
import assert from 'node:assert/strict'
import {controlId,cyclePanel,preparePanel,restorePanel,rememberPanel,rememberSettings} from '../src/panel-focus.js'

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
