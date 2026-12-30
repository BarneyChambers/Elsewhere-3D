import test from 'node:test'
import assert from 'node:assert/strict'
import {bindings} from '../src/key-bindings.js'
import {HeldKeys,playContext,quickPackTab,menuContext,menuActionFor,navigateMenu,journalClickGuard,cancelClickGuard,launchRepeat,commandEvent} from '../src/input-keys.js'
import {Effort} from '../src/effort.js'
import {MapControls} from '../src/map-controls.js'

const event=(code,shiftKey=false,target={})=>({code,shiftKey,target,preventDefault(){this.defaultPrevented=true}})
test('disjoint play and menu contexts admit the right actions',()=>{
  const foot={equip:{}},gun={equip:{gun:'pistol'}}
  const cases=[
    [foot,'foot'],[gun,'armed'],[{...gun,focus:true},'aim'],[{driving:'bike'},'car'],
    [{pilot:{}},'plane'],[{flight:{}},'flight'],[{placement:{}},'place'],
    [{glasses:2},'glass'],[{passenger:true,driving:'car'},'passenger'],[{trainTrip:{}},'train']
  ]
  for(const [state,context] of cases)assert.equal(playContext(state),context)
  for(const [panelId,group,target,want] of [
    ['new',null,{},'menu'],['garage',null,{id:'bayCar'},'garageModel'],
    ['pack',null,{id:'packActor'},'model'],['pack',null,{closest:s=>s==='.weaponRoom',tagName:'CANVAS'},'weaponModel'],
    ['pack',null,{closest:()=>true},'optics'],['journal','Cars',{id:'bayCar'},'carModel'],
    ['journal','Tapes',{},'tapes'],['journal','Diary',{},'journal'],['map',null,{id:'fieldmap'},'mapFocus']
  ])assert.equal(menuContext({panelId,group},target),want)
})

test('a fresh Tab returns to mouse look while a held Tab and keyboard navigation stay in the pack',()=>{
  let closed=0
  const app={panelId:'pack',data:{quickPack:true},close(){closed++}}
  const held={...event('Tab'),repeat:true}
  assert(quickPackTab(app,held))
  assert(held.defaultPrevented)
  assert.equal(closed,0)
  const next=event('Tab')
  assert(quickPackTab(app,next))
  assert(next.defaultPrevented)
  assert.equal(closed,1)
  for(const e of [event('Tab',true),event('Tab',false,{closest:()=>true})]){
    app.data={quickPack:true}
    assert(!quickPackTab(app,e))
    assert(!e.defaultPrevented)
    assert(!quickPackTab(app,event('Tab')))
  }
  app.data=undefined
  assert(!quickPackTab(app,event('Tab')))
  app.data={quickPack:true}
  assert(!quickPackTab(app,event('KeyI')))
  app.panelId='map'
  assert(!quickPackTab(app,event('Tab')))
  assert.equal(closed,1)
})

test('a single physical key can send a shifted command without changing the DOM event',t=>{
  t.after(()=>bindings.load())
  assert(bindings.assign('heal',0,'Numpad1').ok)
  const raw=event('Numpad1')
  const key=commandEvent(raw,bindings.resolve('foot',raw))
  assert.equal(key.code,'KeyR')
  assert.equal(key.shiftKey,true)
  assert.equal(raw.code,'Numpad1')
  assert.equal(raw.shiftKey,false)
  key.preventDefault()
  assert(raw.defaultPrevented)
  const conditional=event('KeyR',true)
  const reload=commandEvent(conditional,bindings.resolve('armed',conditional))
  assert.equal(reload.code,'KeyR')
  assert.equal(reload.shiftKey,false)
})

test('release follows the original physical key, last alias and context, including both Shift keys',()=>{
  const held=new HeldKeys()
  assert(held.press('KeyW','KeyY'))
  assert(!held.press('KeyW','KeyT'))
  assert(!held.press('Numpad2','KeyY'))
  assert(held.press('ShiftRight','ShiftLeft'))
  assert(!held.press('ShiftLeft','ShiftLeft'))
  assert.equal(held.size,2)
  assert(!held.release('ShiftRight'))
  assert(held.has('ShiftLeft'))
  assert.equal(held.release('ShiftLeft'),'ShiftLeft')
  assert(!held.release('Numpad2'))
  assert(held.has('KeyY'))
  assert.equal(held.release('KeyW'),'KeyY')
  assert.equal(held.size,0)
  held.press('KeyQ','KeyW')
  held.clear()
  assert(!held.has('KeyW'))
  assert(!held.release('KeyQ'))
})

test('typed letters and native inputs stay usable after remapping menu shortcuts',t=>{
  t.after(()=>bindings.load())
  const input={matches:()=>true}
  assert(bindings.assign('back',0,'Numpad1').ok)
  assert(bindings.assign('next',0,'KeyW').ok)
  assert(bindings.assign('confirm',0,'KeyY').ok)
  for(const code of ['Numpad1','KeyW','KeyY','KeyJ'])assert(!menuActionFor('journal',event(code,false,input)))
  assert.equal(menuActionFor('journal',event('Escape',false,input)).id,'back')
  assert.equal(menuActionFor('journal',event('Tab',false,input)).id,'next')
  assert.equal(menuActionFor('journal',event('Enter',false,input)).id,'confirm')
  assert.equal(menuActionFor('journal',event('Numpad1')).id,'back')
  assert.equal(menuActionFor('journal',event('KeyW')).id,'next')
  for(const prop of ['altKey','metaKey','ctrlKey','defaultPrevented','isComposing']){
    assert(!menuActionFor('journal',{...event('Numpad1'),[prop]:true}))
    assert(!menuActionFor('journal',{...event('Enter'),[prop]:true}))
  }
  let activated=0
  const button={matches:s=>s.startsWith('button'),click(){activated++}}
  const confirm=event('KeyY',false,button)
  assert(navigateMenu({},menuActionFor('menu',confirm),confirm))
  assert.equal(activated,1)
  assert(confirm.defaultPrevented)
  assert(!navigateMenu({},menuActionFor('menu',event('Enter')),event('Enter',false,button)))
})

test('a closed dropdown honours assigned focus keys before native type-ahead',t=>{
  t.after(()=>bindings.load())
  assert(bindings.assign('next',0,'KeyP').ok)
  assert(bindings.assign('previous',1,'Shift+KeyP').ok)
  const select={tagName:'SELECT',size:0,matches:s=>s.includes('select')}
  const action=(code,shift=false,el=select)=>menuActionFor('menu',event(code,shift,el))
  assert.equal(action('KeyP').id,'next')
  assert.equal(action('KeyP',true).id,'previous')
  for(const code of ['KeyH','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','Space'])assert(!action(code))
  for(const options of [{tagName:'INPUT'},{tagName:'TEXTAREA'},{matches:()=>true},{multiple:true},{size:3}])
    assert(!action('KeyP',false,{...select,...options}))
  assert(bindings.assign('next',0,'F7').ok)
  assert.equal(action('F7').id,'next')
  assert(!action('KeyP'))
})

test('permanent journal choices require a fresh Enter after focus moves to Confirm',()=>{
  function press(code,command,repeat){
    const e={...event(code,false,{dataset:{do:command}}),repeat}
    const handled=navigateMenu({},menuActionFor('journal',e),e)
    assert.equal(handled,!!e.defaultPrevented)
    return handled
  }
  for(const code of ['Enter','NumpadEnter']){
    for(const choice of ['trait/restless','background/courier']){
      assert(!press(code,'select:'+choice,false))
      assert(press(code,'personal:'+choice,true))
      assert(!press(code,'personal:'+choice,false))
      // Committing a background can put the next Select under the held key.
      assert(press(code,'select:'+choice,true))
    }
    assert(!press(code,'personal:exercise',true))
    assert(!press(code,'select:none',true))
  }
})

test('a double-click on Select leaves the permanent journal choice waiting for Confirm',()=>{
  for(const choice of ['background/courier','trait/studious']){
    const repeat=journalClickGuard()
    const click=(timeStamp,detail=1,clientX=45)=>({timeStamp,detail,clientX,clientY:95})
    const select='select:'+choice,confirm='personal:'+choice
    assert(!repeat(select,click(100)))
    assert(repeat(confirm,click(170,2)))
    assert(!repeat(confirm,click(800)))
    // The browser can forget the preceding click when the sheet is replaced.
    assert(!repeat(select,click(1400)))
    assert(repeat(confirm,click(1490,1,47)))
    assert(!repeat(confirm,click(1500,0))) // keyboard or assistive activation
    assert(!repeat(select,click(1510)))
    assert(!repeat(confirm,click(1560,1,65))) // deliberate reposition
    assert(!repeat('personal:exercise',click(1580,2)))
    assert(!repeat('select:none',click(1600,2)))
  }
})

test('a held confirmation cannot purchase again or activate the backpack after an offer disappears',()=>{
  const host={dataset:{panelKind:'exchange'}}
  for(const code of ['Enter','NumpadEnter']){
    for(const choice of ['buy:kit','sell:cloth','buyList:today','counterMap:west','pack']){
      const press=event(code,false,{dataset:{do:choice}})
      assert(!navigateMenu(host,{id:'confirm'},press))
      press.repeat=true
      assert(navigateMenu(host,{id:'confirm'},press),'repeated '+code+' reached '+choice)
      assert(press.defaultPrevented)
    }
  }
})

test('a rapid double tap cannot buy twice or act on a different row under the pointer',()=>{
  const repeat=journalClickGuard()
  const click=(timeStamp,detail=1,clientX=72)=>({timeStamp,detail,clientX,clientY:135})
  assert(!repeat('buy:kit',click(100)))
  assert(repeat('buy:kit',click(152,2)),'the same product was bought twice')
  assert(repeat('buy:tape',click(190)))
  assert(repeat('pack',click(223)))
  assert(!repeat('buy:tape',click(240,1,106)))
  assert(!repeat('sell:cloth',click(640)))
  assert(repeat('sell:wire',click(810)))
  assert(!repeat('sell:cloth',click(830,0)))
  assert(!repeat('buyList:one',click(1000)))
  assert(repeat('buyList:two',click(1090)))
  assert(!repeat('buyList:two',click(1375)))
})

test('a replaced transfer row waits for a fresh press, but repeated single takes stay responsive',()=>{
  const repeat=journalClickGuard()
  const click=(timeStamp,detail=1,clientY=170)=>({timeStamp,detail,clientX:72,clientY})
  assert(!repeat('take:water',click(100)))
  assert(!repeat('take:water',click(173,2)))
  assert(repeat('take:wire',click(242)))
  assert(!repeat('take:wire',click(526)),'an ignored click does not prolong the guard')
  assert(!repeat('stow:water',click(570,1,220)))
  assert(repeat('stowAmount:cloth',click(631,2,220)))
  assert(!repeat('stow:cloth',click(651,0,220)),'keyboard activation is independent')
  assert(!repeat('recipeSize:more',click(1080)))
  assert(!repeat('recipeSize:more',click(1130,2)))
  assert(repeat('recipeSize:max',click(1180)))
  for(const code of ['Enter','NumpadEnter']){
    for(const dataset of [{do:'takeAmount:water'},{do:'take:wire'},{do:'stow:cloth'},{do:'all'},{do:'recipeSize:less'},
      {inv:'take:0:water'},{inv:'deposit:1'},{inv:'use:water'},{inv:'drop:water'}]){
      const press=event(code,false,{dataset})
      assert(!navigateMenu(null,{id:'confirm'},press))
      press.repeat=true
      assert(navigateMenu(null,{id:'confirm'},press))
      assert(press.defaultPrevented)
    }
  }
})

test('a collapsing list of supplies cannot spend a second dressing on the next injury',()=>{
  const repeat=journalClickGuard()
  const click=(timeStamp,clientY=210,detail=1)=>({timeStamp,detail,clientX:72,clientY})
  assert.ok(!repeat('personal:dress/hands/kit',click(190)))
  assert.ok(repeat('personal:dress/legs',click(280)))
  assert.ok(!repeat('personal:dress/legs',click(350,350)))
  assert.ok(!repeat('personal:dress/legs',click(390,350,0)))
  assert.ok(!repeat('personal:dress/legs',click(980,350)))
  const key={code:'Enter',repeat:true,target:{dataset:{do:'personal:dress/legs'}},preventDefault(){this.blocked=true}}
  assert.ok(navigateMenu(null,{id:'confirm'},key)&&key.blocked)
})

test('custom focus movement follows visible controls and wraps both ways',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={activeElement:null}
  const items=[true,false,true].map(visible=>({
    tabIndex:0,closest:()=>null,getClientRects:()=>visible?[{}]:[],focus(){document.activeElement=this}
  }))
  const host={querySelectorAll:()=>items}
  const step=reverse=>navigateMenu(host,menuActionFor('menu',event('Tab',reverse)),event('KeyT'))
  step(false)
  assert.equal(document.activeElement,items[0])
  step(false)
  assert.equal(document.activeElement,items[2])
  step(false)
  assert.equal(document.activeElement,items[0])
  step(true)
  assert.equal(document.activeElement,items[2])
})

test('shifted movement bindings never turn a shortcut into persistent sprint',()=>{
  const effort=new Effort(),settings={toggleSprint:true}
  const g={equip:{},energy:100}
  effort.press(g,'ShiftLeft',settings)
  effort.press(g,'KeyW',settings,true)
  effort.release(g,'ShiftLeft',settings)
  assert(!effort.on.has('sprint'))
})

test('map panning uses the active shortcut, leaving native and unrelated commands alone',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    bindings.load()
    if(old)Object.defineProperty(globalThis,'document',old)
    else delete globalThis.document
  })
  globalThis.document={getElementById:()=>null}
  assert(bindings.assign('north',0,'KeyW').ok)
  const canvas={},calls=[]
  const controls=new MapControls({})
  controls.act=id=>calls.push(id)
  controls.bind(canvas,()=>{})
  for(const code of ['ArrowUp','Tab','KeyW','KeyM','Escape','NumpadAdd','Enter','Delete']){
    const e={...event(code),stopPropagation(){this.stopped=true}}
    canvas.onkeydown(e)
    assert.equal(!!e.stopped,!!e.defaultPrevented)
  }
  assert.deepEqual(calls,['north','in','pin','clear'])
  controls.dispose()
  assert.equal(controls.schedule,null)
})

test('only a fresh Enter can undo a transition through setup, loading or cancellation',()=>{
  for(const code of ['Enter','NumpadEnter']){
    for(const [panel,cmd] of [['new','close'],['','cancelLoad'],['','new'],['','continue'],['travelFailed','close']]){
      const press=event(code,false,{dataset:{do:cmd}})
      assert(!launchRepeat(press,panel))
      assert(launchRepeat({...press,repeat:true},panel))
      assert(!launchRepeat({...press,repeat:true,code:'Escape'},panel))
    }
    assert(!launchRepeat({...event(code,false,{dataset:{do:'close'}}),repeat:true},'settings'))
    assert(!launchRepeat({...event(code,false,{tagName:'INPUT'}),repeat:true},'new'))
  }
})

test('cancellation consumes a second press and click even when the browser resets its count',()=>{
  const click=(timeStamp,detail=1,clientX=136,type='click')=>({timeStamp,detail,clientX,clientY:666,type})
  for(const detail of [1,2]){
    const guard=cancelClickGuard()
    assert(!guard('cancelLoad',click(100)))
    assert(guard(null,click(118,detail,137,'mousedown')))
    assert(guard('settings',click(145,detail)))
    assert(!guard('settings',click(170)))
    assert(!guard('cancelLoad',click(210)))
    assert(!guard('settings',click(600)))
    assert(!guard('cancelLoad',click(700)))
    assert(!guard('new',click(725,0)))
    assert(!guard('cancelLoad',click(900)))
    assert(!guard('settings',click(965,1,150)))
    assert(!guard('cancelLoad',click(1010,0)))
    assert(!guard('settings',click(1100)))
  }
})
