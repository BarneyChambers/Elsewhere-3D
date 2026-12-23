import test from 'node:test'
import assert from 'node:assert/strict'
import {editorContent,assignmentIssue,editKeys} from '../src/key-editor.js'
import {controlActions} from '../src/control-actions.js'
import {bindings} from '../src/key-bindings.js'
import {ariaKeys,keyText,compactKey} from '../src/control-labels.js'
import {settingsContent} from '../src/panels.js'
import {actionDetails,bindControlSearch,controlGuide} from '../src/control-guide.js'
import {actionSlots,helpKeys,mainMenu} from '../src/hud.js'
import {binding} from '../src/action-bar.js'
import {ammoReadout} from '../src/vitals.js'
import {aircraftHud} from '../src/aircraft-hud.js'
import {mapControls} from '../src/map-controls.js'
import {world} from './fixture.mjs'

test('settings exposes a searchable editor with main, alternate and reset for every action',()=>{
  assert.match(settingsContent({}),/data-do="keyboard"/)
  const editor=editorContent({})
  const ids=Array.from(editor.matchAll(/data-action="(.*?)"/g),m=>m[1])
  assert.deepEqual(ids,[...controlActions.keys()])
  for(const token of ['data-key-slot="0"','data-key-slot="1"','data-key-reset'])
    assert.equal(editor.split(token).length-1,ids.length)
  assert.match(editor,/Escape always goes back/)
  assert.match(editor,/Keyboard labels/)
  assert.match(editor,/Reset all keys/)
})

test('the editor starts at a visible control and wraps Tab in the frontmost dialog only',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  const control=()=>({tabIndex:0,closest:()=>null,getClientRects:()=>[1],addEventListener(){},
    focus(){document.activeElement=this}})
  const top=control(),bottom=control(),search=control(),listen=control(),cancel=control()
  const dialog=(elements,items)=>({
    setAttribute(){},showModal(){},close(){},remove(){},append(){},
    querySelector:s=>elements[s]||{},querySelectorAll:s=>s.includes('button')?items:[],
    getBoundingClientRect:()=>({bottom:600})
  })
  const editor=dialog({'header button':top,'#controlSearch':search},[top,search,bottom])
  const capture=dialog({'#listenKey':listen},[listen,cancel])
  const dialogs=[editor,editor,capture]
  globalThis.document={createElement:tag=>tag==='dialog'?dialogs.shift():{}}
  const open=()=>editKeys({querySelector:()=>null,append(){}},{})
  search.getBoundingClientRect=()=>({bottom:410})
  open()
  assert.equal(document.activeElement,search)
  search.getBoundingClientRect=()=>({bottom:640})
  open()
  assert.equal(document.activeElement,top)
  function tab(host,shiftKey,want){
    let prevented=false
    host.onkeydown({target:document.activeElement,code:'Tab',shiftKey,stopPropagation(){},preventDefault(){prevented=true}})
    assert(prevented)
    assert.equal(document.activeElement,want)
  }
  tab(editor,true,bottom)
  tab(editor,false,top)
  const key={...control(),scrollIntoView(options){this.revealed=options.block},
    dataset:{keySlot:'0'},hasAttribute:s=>s==='data-key-slot',
    closest:s=>s==='button'?key:{dataset:{action:'journal'}}}
  editor.onclick({target:key})
  assert.equal(document.activeElement,listen)
  tab(capture,true,cancel)
  tab(capture,false,listen)
  capture.onkeydown({code:'Escape',stopPropagation(){},preventDefault(){}})
  assert.equal(document.activeElement,key)
  assert.equal(key.revealed,'nearest')
})

test('conflict feedback names the action, actual context, swap and recovery options',()=>{
  const valid=bindings.assign('forward',0,'KeyA')
  assert.match(assignmentIssue(valid),/Step left \(On foot\).*Swap/)
  const many=bindings.assign('hud',0,'KeyW')
  assert.match(assignmentIssue(many),/On foot.*Driving.*Aircraft.*different key/)
  assert.match(assignmentIssue(bindings.assign('pack',0,'Escape')),/Escape/)
})

test('Team finds the Journal and arrow names follow displayed main and secondary keys',t=>{
  t.after(()=>bindings.load())
  const input={},status={},notes=actionDetails({})
  const rows=Array.from(controlActions.values(),({id,name})=>({
    id,get textContent(){return [name,notes[id],bindings.label(id),bindings.label(id,1)].join(' ')}
  }))
  const group={open:false,querySelector:()=>({textContent:'Controls'}),querySelectorAll:()=>rows}
  bindControlSearch({querySelector:s=>s==='#controlSearch'?input:status,querySelectorAll:()=>[group]})
  function results(query){
    input.value=query
    input.oninput()
    return rows.filter(row=>!row.hidden).map(row=>row.id)
  }
  assert(bindings.assign('journal',0,'KeyB',true).ok)
  assert.deepEqual(results('Team'),['journal'])
  assert.match(controlGuide({}),/data-action="journal"><div>Journal<span>[^<]*Team[^<]*<\/span><\/div><div><kbd>B<\/kbd>/)
  assert.match(editorContent({}),/data-action="journal"><div>Journal<span>[^<]*Team/)
  assert.equal(results('arrow').length,16)
  for(const [name,symbol] of [['Left','←'],['Right','→'],['Up','↑'],['Down','↓']]){
    assert.equal(results(symbol).length,4)
    assert.deepEqual(results(name+' arrow'),results(symbol))
  }
  assert(bindings.assign('lookLeft',0,'Numpad4').ok)
  assert(bindings.assign('forward',1,'ArrowLeft').ok)
  assert.deepEqual(results('left arrow'),['modelLeft','opticLeft','forward','west'])
  assert(group.open)
  results('')
  assert(!group.open)
})

test('the title screen separates Multiplayer from the in-world Journal shortcut for Team',t=>{
  const page=Object.getOwnPropertyDescriptor(globalThis,'document'),files=globalThis.GAME_FILES
  t.after(()=>{
    bindings.load()
    if(page)Object.defineProperty(globalThis,'document',page)
    else delete globalThis.document
    if(files)globalThis.GAME_FILES=files
    else delete globalThis.GAME_FILES
  })
  const nodes={home:{querySelectorAll:()=>[]},menu:{},'home-footer':{}}
  globalThis.document={getElementById:id=>nodes[id]}
  globalThis.GAME_FILES={build:'01234567'}
  mainMenu(null,{})
  assert.match(nodes.menu.innerHTML,/data-do="multiplayer"/)
  assert.match(nodes['home-footer'].innerHTML,/In a solo world · Journal \(J\) → Team/)
  assert(bindings.assign('journal',0,'KeyB',true).ok)
  mainMenu(null,{})
  assert.match(nodes['home-footer'].innerHTML,/In a solo world · Journal \(B\) → Team/)
})

test('HUD, action strip and accessible inventory refresh without changing items or reloading',t=>{
  t.after(()=>bindings.load())
  const g=world({mode:'explore'})
  const baseline=actionSlots(g)
  const contents=g.actionBar.slice()
  assert(bindings.assign('slot1',0,'Numpad1').ok)
  assert(bindings.assign('clear1',0,'Numpad2').ok)
  assert.notEqual(actionSlots(g),baseline)
  assert.match(actionSlots(g),/<b>N1<\/b>/)
  assert.match(actionSlots(g,true),/Clear with Num 2/)
  assert.equal(binding(g,g.actionBar[0]),'Num 1')
  bindings.layout='fr'
  assert.match(actionSlots(g),/<b>é<\/b>/)
  assert.match(actionSlots(g,true),/&quot;/)
  assert.deepEqual(g.actionBar,contents)
  bindings.load()
  assert.equal(actionSlots(g),baseline)
})

test('driving starts with the current accelerator, steering and brake bindings',t=>{
  t.after(()=>bindings.load())
  const car={v:0},g={driving:'car',vehicles:{car},speed:0}
  const keys=()=>helpKeys(g).replace(/<[^>]+>/g,'')
  assert.match(keys(),/^Accelerate WSteer A DBrake \/ reverse S/)
  for(const [i,id] of ['gas','steerLeft','steerRight','reverse'].entries())assert(bindings.assign(id,0,'Numpad'+i).ok)
  assert.match(keys(),/^Accelerate Num 0Steer Num 1 Num 2Brake \/ reverse Num 3/)
  g.cockpit=true
  assert.match(keys(),/^Accelerate Num 0Steer Num 1 Num 2Brake \/ reverse Num 3/)
  g.padHints=true
  assert.match(keys(),/^Accelerate RTSteer LSBrake \/ reverse LT/)
})

test('boot and exit hints return at the same speeds as the actions, including sideways motion',()=>{
  const car={v:0},g={driving:'car',vehicles:{car},speed:0}
  for(const [v,side,boot,exit] of [[0,0,true,true],[.35,0,true,true],[.35,.1,false,true],
    [1.48,0,false,true],[1.49,0,false,false],[-15,0,false,false],[0,-15,false,false],[.1,0,true,true]]){
    car.v=v;car.lateral=side;g.speed=Math.hypot(v,side)
    assert.equal(helpKeys(g).includes('Boot'),boot)
    assert.equal(helpKeys(g).includes('Get out'),exit)
    assert.equal(helpKeys({...g,padHints:true}).includes('Get out'),exit)
  }
  car.airborne=true
  assert(!helpKeys(g).includes('Get out'))
})

test('current action captions appear consistently on every surface, including shifted alternatives',t=>{
  t.after(()=>bindings.load())
  for(const [id,code] of [['aim','Numpad7'],['reload','Numpad3'],['climb','KeyL'],['sight','Numpad1'],
    ['north','KeyW'],['pin','Numpad4'],['hazards','Numpad0'],['handbrake','Numpad6'],['back','Numpad9']]){
    assert(bindings.assign(id,0,code).ok,id)
  }
  const avatar={stagger:0,equip:{gun:'courier'},loaded:{courier:0},bag:{courier:1,ammo:12},gunOptics:{}}
  assert.match(ammoReadout(avatar).message,/<kbd>Num 3<\/kbd> Reload/)
  assert.match(helpKeys(avatar),/Tap Num 7/)
  assert.match(helpKeys({driving:'car',vehicles:{car:{}},speed:0}),/Handbrake <kbd>Num 6/)
  assert.match(helpKeys({passenger:true}),/Pause <kbd>Num 9/)
  assert.match(settingsContent({}),/Aim with Num 7/)
  assert.match(settingsContent({}),/Num 1 toggles first person/)
  assert.match(controlGuide({}),/data-action="reload".*?Num 3/)
  const hud=aircraftHud({type:'lark',v:0,climb:0,throttle:0},0)
  assert.match(hud.hint,/W \+ L/)
  assert.match(hud.hints,/L \/ C/)
  assert.match(mapControls(),/Num 4 to pin/)
  assert.equal(ariaKeys(['north','west']),'W ArrowLeft')
  assert.match(mapControls(),/aria-keyshortcuts="W ArrowLeft/)
})

test('non-US punctuation stays legible and escaped in small captions, labels and shortcuts',t=>{
  t.after(()=>bindings.load())
  bindings.layout='fr'
  assert(bindings.assign('pin',0,'IntlBackslash').ok)
  assert(bindings.assign('slot12',0,'Shift+Numpad5').ok)
  assert.equal(keyText('pin'),'&lt;')
  assert.equal(ariaKeys(['pin']),'&lt; Enter')
  assert.equal(compactKey('slot12'),'⇧N5')
  assert.match(mapControls(),/&lt; to pin/)
  assert(!mapControls().includes('< to pin'))
})

test('movement and all-controls jumps reveal their targets after a filtered search',()=>{
  let focus,scroll
  const target=()=>({focus(){focus=this},scrollIntoView(){scroll=this}})
  const summary={...target(),textContent:'Movement and view'},input=target(),forward={textContent:'Move forward W'}
  const group={querySelector:()=>summary,querySelectorAll:()=>[forward],open:false}
  const move={},all={},nodes={'#movementJump':move,'#controlsJump':all,'#controlSearch':input,'#controlCount':{},
    '[data-action="forward"]':{closest:()=>group}}
  bindControlSearch({querySelector:s=>nodes[s],querySelectorAll:()=>[group]})
  input.value='map'
  input.oninput()
  assert(group.hidden)
  move.onclick()
  assert(group.open&&!group.hidden&&!forward.hidden)
  assert.equal(input.value,'')
  assert.equal(focus,summary)
  assert.equal(scroll,summary)
  all.onclick()
  assert.equal(focus,input)
})
