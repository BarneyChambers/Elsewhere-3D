import test from 'node:test'
import assert from 'node:assert/strict'
import {editorContent,assignmentIssue} from '../src/key-editor.js'
import {controlActions} from '../src/control-actions.js'
import {bindings} from '../src/key-bindings.js'
import {ariaKeys,keyText,compactKey} from '../src/control-labels.js'
import {settingsContent} from '../src/panels.js'
import {controlGuide} from '../src/control-guide.js'
import {actionSlots,helpKeys} from '../src/hud.js'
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

test('conflict feedback names the action, actual context, swap and recovery options',()=>{
  const valid=bindings.assign('forward',0,'KeyA')
  assert.match(assignmentIssue(valid),/Step left \(On foot\).*Swap/)
  const many=bindings.assign('hud',0,'KeyW')
  assert.match(assignmentIssue(many),/On foot.*Driving.*Aircraft.*different key/)
  assert.match(assignmentIssue(bindings.assign('pack',0,'Escape')),/Escape/)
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

test('current action captions appear consistently on every surface, including shifted alternatives',t=>{
  t.after(()=>bindings.load())
  for(const [id,code] of [['aim','Numpad7'],['reload','Numpad3'],['climb','KeyL'],['sight','Numpad1'],
    ['north','KeyW'],['pin','Numpad4'],['hazards','Numpad0'],['handbrake','Numpad6'],['back','Numpad9']]){
    assert(bindings.assign(id,0,code).ok,id)
  }
  const avatar={equip:{gun:'courier'},loaded:{courier:0},bag:{courier:1,ammo:12},gunOptics:{}}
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
