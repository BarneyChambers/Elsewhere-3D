import test from 'node:test'
import assert from 'node:assert/strict'
import {controlActions,controlGroups,contextNames} from '../src/control-actions.js'
import {KeyBindings,bindings,shortcutOf,shortcutLabel} from '../src/key-bindings.js'
import {controlGuide} from '../src/control-guide.js'

const event=(code,shiftKey=false)=>({code,shiftKey})
const decode=key=>event(key.replace(/^Shift\+/,''),key.startsWith('Shift+'))
test('every listed action has a unique default in every applicable context and a guide entry',()=>{
  const k=new KeyBindings(),html=controlGuide({})
  assert(!k.recovered)
  assert.deepEqual([...controlActions.values()],controlGroups.flatMap(g=>g.actions))
  assert.deepEqual([...k.index.keys()].sort(),Object.keys(contextNames).sort())
  for(const action of controlActions.values()){
    const {id,contexts,shortcuts}=action
    assert.equal(html.split('data-action="'+id+'"').length,2,id)
    assert(k.label(id),id)
    for(const context of contexts)for(const code of shortcuts)
      assert.equal(k.resolve(context,decode(code)),action,id+' '+code+' in '+context)
  }
  assert(!/NaN|undefined/.test(html))
})

test('the same key may steer, walk or bank, with exact shifted shortcuts ahead of the base key',()=>{
  const k=new KeyBindings()
  for(const [context,id] of [['foot','left'],['car','steerLeft'],['plane','bankLeft'],['flight','flyLeft']])
    assert.equal(k.resolve(context,event('KeyA',true)).id,id)
  assert.equal(k.resolve('foot',event('KeyB',true)).id,'glasses')
  assert.equal(k.resolve('car',event('KeyF',true)).id,'beam')
  assert.equal(k.resolve('foot',event('KeyF',true)).id,'lantern')
  assert.equal(k.resolve('foot',event('KeyF')).id,'torch')
  assert.equal(k.resolve('armed',event('KeyR')).id,'reload')
  assert.equal(k.resolve('armed',event('KeyR',true)).id,'heal')
  assert.equal(k.resolve('aim',event('ShiftRight',true)).id,'steady')
  assert.equal(k.resolve('menu',event('Tab',true)).id,'previous')
  for(const prop of ['ctrlKey','metaKey','altKey','isComposing'])assert(!shortcutOf({...event('KeyX'),[prop]:true}))
})

test('a conflict has context, never displaces another action silently and can swap safely',()=>{
  const k=new KeyBindings(),first=k.assign('forward',0,'KeyA')
  assert.equal(first.conflicts[0].action.name,'Step left')
  assert.equal(first.conflicts[0].context,'foot')
  assert.equal(k.label('forward'),'W')
  assert(first.canSwap&&k.assign('forward',0,'KeyA',true).ok)
  assert.equal(k.resolve('foot',event('KeyA')).code,'KeyW')
  assert.equal(k.resolve('plane',event('KeyA')).code,'KeyA')
  assert.equal(k.label('left'),'W')
  assert(k.assign('forward',1,'Numpad8').ok)
  const copy=new KeyBindings(JSON.parse(JSON.stringify(k.save())))
  assert.equal(copy.label('forward',1),'Num 8')
  assert.equal(copy.label('left'),'W')
  assert(copy.reset('left').conflicts)
  assert(copy.assign('forward',1,'').ok)
  assert(!copy.label('forward',1))
  copy.reset()
  assert.deepEqual(copy.save(),{layout:'us',overrides:{}})
})

test('a blocked reset can reverse a reciprocal swap without losing other bindings',()=>{
  const k=new KeyBindings()
  assert(k.assign('lookUp',1,'Numpad8').ok)
  assert(k.assign('lookDown',0,'ArrowUp',true).ok)
  const before=k.save()
  const blocked=k.reset('lookDown')
  assert.equal(blocked.conflicts[0].action.id,'lookUp')
  assert(blocked.canSwap)
  assert.deepEqual(k.save(),before)
  assert(k.reset('lookDown',true).ok)
  assert.deepEqual(k.save().overrides,{lookUp:['ArrowUp','Numpad8']})

  // After another edit the pair is no longer reciprocal.
  assert(k.assign('lookDown',0,'ArrowUp',true).ok)
  assert(k.assign('lookDown',0,'Numpad2').ok)
  const custom=k.save()
  assert(!k.reset('lookDown').canSwap)
  assert(k.reset('lookDown',true).conflicts)
  assert.deepEqual(k.save(),custom)
})

test('many conflicts, reserved menu keys and overwritten recovery bindings cannot break navigation',()=>{
  const k=new KeyBindings()
  const conflict=k.assign('hud',0,'KeyW')
  assert(!conflict.canSwap)
  assert(conflict.conflicts.length>=3)
  assert(k.assign('attack',0,'Escape').error)
  assert(k.assign('next',0,'Enter').error)
  assert(k.assign('confirm',0,'Tab').error)
  assert(k.assign('pack',0,'').error)
  assert(k.assign('back',0,'F2').ok)
  assert.equal(k.resolve('car',event('Escape')).id,'back')
  assert.equal(k.resolve('menu',event('F2')).id,'back')
  for(const key of ['Bad','Shift+ShiftLeft','ControlLeft','<kbd>',null,'KeyA']){
    const from=new KeyBindings({layout:'no',overrides:{forward:[key]}})
    assert(from.recovered)
    assert.equal(from.label('forward'),'W')
  }
})

test('physical labels and escaped search entries follow US, UK, French and German layouts',t=>{
  t.after(()=>bindings.load())
  assert.equal(shortcutLabel('Backslash','uk'),'#')
  assert.equal(shortcutLabel('Shift+KeyY','de'),'Shift + Z')
  bindings.layout='fr'
  assert.equal(bindings.label('forward'),'Z')
  assert.equal(bindings.label('left'),'Q')
  assert.equal(bindings.label('slot1'),'&')
  assert.equal(bindings.label('slot2'),'é')
  assert.equal(bindings.resolve('foot',event('KeyW')).id,'forward')
  assert(bindings.assign('forward',1,'IntlBackslash').ok)
  const html=controlGuide({toggleForward:true,aimTiming:2,dodgeTiming:3})
  assert.match(html,/600 ms/)
  assert.match(html,/&amp;<\/kbd>/)
  assert.match(html,/&lt;<\/kbd>/)
  assert(!html.includes('double-tap'))
  assert.equal(new KeyBindings(bindings.save()).label('forward'),'Z')
})
