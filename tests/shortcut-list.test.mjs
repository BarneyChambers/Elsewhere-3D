import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {controlActions} from '../src/control-actions.js'
import {commandEvent,HeldKeys,menuActionFor,playContext} from '../src/input-keys.js'
import {requestDodge} from '../src/effort.js'
import {KeyBindings,bindings} from '../src/key-bindings.js'
import {editKeys} from '../src/key-editor.js'
import {discardControls,input} from '../src/play-clock.js'
import {dodgeRows,shortcutRows,shortcutMarkup,ShortcutList} from '../src/shortcut-list.js'
import {bindShortcutPractice,practiceMarkup,rememberPractice} from '../src/shortcut-practice.js'
import {action,keyAction,packAction} from '../src/server-actions.js'
import {actionKeys} from '../src/action-bar.js'
import {togglePace,paceState} from '../src/road-pace.js'
import {PackStage,turnPackModel} from '../src/pack-stage.js'

// Exercise the real menu state machine with the same focus and key edges
// used by the game. There is no browser, cursor capture or audio device.
function panel(){
  const page={}
  const node=(id,tag='BUTTON')=>({
    id,tagName:tag,isConnected:true,hidden:false,dataset:{},value:'',
    matches(selector){return tag==='INPUT'&&selector.includes('input')},
    closest(selector){return selector==='button'&&tag==='BUTTON'?this:null},
    focus(){page.activeElement=this;this.onfocus?.()},
    scrollIntoView(options){assert.equal(options.behavior,'instant')}
  })
  page.activeElement=node('game','CANVAS')
  const host={
    ownerDocument:page,hidden:true,
    set innerHTML(html){
      this.html=html
      this.controls={}
      for(const id of ['shortcutClose','shortcutQuery','shortcutStatus'])if(html.includes('id="'+id+'"'))
        this.controls['#'+id]=node(id,id==='shortcutQuery'?'INPUT':'BUTTON')
      this.buttons=Array.from(html.matchAll(/data-shortcut="([^"]+)"/g),([,id])=>{
        const el=node('')
        el.dataset.shortcut=id
        return el
      })
    },
    querySelectorAll(){return this.buttons},
    querySelector(s){return this.controls[s]},
    replaceChildren(){for(const el of [...this.buttons,...Object.values(this.controls)])el.isConnected=false}
  }
  return {node,host,page}
}

function seat(g,key){
  const order=key?orderVehicle(buildOrder('Shift',key),'qa'):{id:'car',model:0}
  const v={...order,p:[0,0],type:'car',yaw:0,v:0,u:[0,-1],y:0,hp:100,fuel:60,modified:true}
  g.vehicles[v.id]=v;g.driving=v.id
  g.cache['boot/'+v.id]={}
  g.reindex()
  return v
}

function fixture(t,options={}){
  t.after(()=>bindings.load())
  const g=world({mode:'explore',testKit:false,...options})
  g.ready=true
  const {page,host,node}=panel(),origin=page.activeElement
  const app={game:g,panelId:'',playing:true,settings:{shortcutMode:0},input:input(),keys:new HeldKeys(),
    wheel:{reset(){}},clearControls(){this.shortcuts.close(false);discardControls(this)}}
  const calls=[],press=(raw,a)=>{
    const e=commandEvent(raw,a)
    if(app.playing&&!app.keys.press(raw.code,e.code))return
    calls.push({id:a.id,key:e.code,shift:e.shiftKey,physical:raw.code,target:raw.target})
    if(a.id==='dodge')requestDodge(app,raw)
  }
  const release=e=>app.keys.release(e.code)
  const list=app.shortcuts=new ShortcutList(app,host,press,release)
  const down=(code,extra={})=>{
    const e={code,shiftKey:code.startsWith('Shift'),target:page.activeElement,preventDefault(){this.defaultPrevented=true},...extra}
    e.handled=list.down(e)
    return e
  }
  const up=code=>{list.up({code});release({code})}
  const tap=(code,extra)=>{const e=down(code,extra);up(code);return e}
  const click=id=>host.onclick({target:host.buttons.find(b=>b.dataset.shortcut===id),preventDefault(){}})
  return {app,g,host,page,node,list,calls,origin,down,up,tap,click}
}

test('single-key access survives old layouts without replacing an existing assignment',()=>{
  const keys=new KeyBindings({layout:'de',overrides:{forward:['Insert'],gas:['Delete'],aim:['F9']}})
  assert.ok(!keys.recovered)
  assert.equal(keys.resolve('foot',{code:'Insert'}).id,'forward')
  assert.equal(keys.resolve('car',{code:'Delete'}).id,'gas')
  assert.equal(keys.resolve('armed',{code:'F9'}).id,'aim')
  const opener=keys.map.get('shiftList')[0]
  for(const context of controlActions.get('shiftList').contexts)
    assert.equal(keys.resolve(context,{code:opener}).id,'shiftList')
  assert.deepEqual(new KeyBindings(keys.save()).save(),keys.save())
  assert.match(keys.assign('shiftList',0,'Shift+KeyM').error,/single key/)
  assert.ok(keys.assign('shiftList',0,'KeyW').conflicts)
  assert.ok(keys.assign('shiftList',0,'Numpad8').ok)
  assert.ok(keys.assign('shiftList',1,'Numpad9').ok)
  assert.equal(keys.resolve('car',{code:'Numpad9'}).id,'shiftList')
  assert.equal(keys.resolve('mapFocus',{code:'Delete'}).id,'unpin')
})

test('even a fully occupied previous keyboard keeps all its second keys',()=>{
  const actions=['back','forward','backward','left','right','sprint','walk','crouch','jump','shoulder','eye',
    'lookLeft','lookRight','lookUp','lookDown','use','before','after','torch','lantern','call','boot','glasses']
  const extra=['Insert','Delete','F9','F2','F4','F6','F7','F10','IntlBackslash','NumpadDivide','NumpadMultiply',
    'NumpadDecimal','Numpad0','Numpad1','Numpad2','NumpadEnter','Numpad3','Numpad4','Numpad5','Numpad6','Numpad7','Numpad8','Numpad9']
  const overrides=Object.fromEntries(actions.map((id,i)=>[id,[controlActions.get(id).shortcuts[0],extra[i]]]))
  const keys=new KeyBindings({layout:'uk',overrides})
  assert.ok(!keys.recovered)
  assert.equal(keys.label('shiftList'),'Pause')
  for(const key of [keys,new KeyBindings(keys.save())])
    for(const [id,assigned] of Object.entries(overrides))assert.deepEqual(key.map.get(id),assigned)
})

test('the list uses actual shifted bindings, alternate labels and safe text in each activity',t=>{
  const {g,app}=fixture(t),keys=new KeyBindings()
  keys.layout='fr'
  assert.ok(keys.assign('heal',0,'Shift+IntlBackslash').ok)
  assert.ok(keys.assign('heal',1,'Shift+Digit1').ok)
  assert.ok(keys.assign('lure',0,'Numpad1').ok)
  assert.ok(keys.assign('forward',1,'Shift+ArrowUp').ok)
  const rows=shortcutRows(app,'foot',keys)
  assert.deepEqual(rows.find(r=>r.action.id==='heal').keys.map(k=>k.label),['<','&'])
  assert.equal(rows.filter(r=>r.action.id==='heal').length,1)
  assert.equal(rows.find(r=>r.action.id==='forward').keys.length,0)
  assert.ok(!rows.some(r=>r.action.id==='lure'))
  assert.match(shortcutMarkup(rows,'foot',false),/<kbd>&lt;<\/kbd> <kbd>&amp;<\/kbd>/)
  assert.ok(rows.some(r=>r.action.id==='eye'))
  g.mode='horde'
  assert.ok(!shortcutRows(app,'foot',keys).some(r=>r.action.id==='eye'))
  assert.deepEqual(shortcutRows(app,'place').map(r=>r.action.id),['turnBack'])
  g.helm={id:'skiff'}
  assert.deepEqual(shortcutRows(app,'boat').map(r=>r.name),['Boat Yard','Repair boat'])
  g.helmSeat=1
  assert.deepEqual(shortcutRows(app,'boat').map(r=>r.name),['Boat Yard'])
})

test('a chosen key routes the original command, consumes its repeats and returns focus',t=>{
  const {app,list,down,up,tap,origin,page,calls,host}=fixture(t)
  app.input.effort.on.add('forward')
  app.input.primary=true
  app.keys.press('KeyW','KeyW')
  assert.ok(tap('Insert').defaultPrevented)
  assert.ok(list.active&&!host.hidden)
  assert.equal(app.input.effort.on.size,0)
  assert.equal(app.keys.size,0)
  assert.ok(!app.input.primary)
  assert.equal(page.activeElement.id,'shortcutClose')
  assert.ok(down('KeyB').defaultPrevented)
  assert.equal(page.activeElement,origin)
  assert.equal(list.active,false)
  assert.equal(host.hidden,true)
  assert.ok(app.keys.has('KeyB'))
  assert.deepEqual(calls,[{id:'glasses',key:'KeyB',shift:true,physical:'KeyB',target:origin}])
  assert.ok(down('KeyB',{repeat:true}).defaultPrevented)
  assert.equal(calls.length,1)
  up('KeyB')
  assert.equal(app.keys.size,0)
  assert.ok(!down('KeyB').handled)
  assert.ok(!down('KeyB',{shiftKey:true}).handled)
})

test('one dedicated Shift works without timing and leaves chords, text, Shift+Tab and the other Shift alone',t=>{
  const {app,list,tap,down,up,node,calls}=fixture(t)
  app.settings.shortcutMode=1
  assert.ok(!tap('ShiftLeft').handled)
  assert.ok(down('ShiftRight',{timeStamp:0}).handled)
  assert.ok(down('ShiftRight',{repeat:true,timeStamp:20000}).handled)
  assert.ok(!list.active)
  up('ShiftRight')
  assert.ok(list.active)
  tap('KeyV',{timeStamp:300000})
  assert.equal(calls[0].id,'motors')
  down('ShiftRight')
  assert.ok(!tap('KeyG',{shiftKey:true}).handled)
  up('ShiftRight')
  assert.ok(!list.active)
  app.playing=false;app.panelId='pack'
  down('ShiftRight')
  const tab=tap('Tab',{shiftKey:true})
  assert.ok(!tab.handled)
  assert.equal(menuActionFor('pack',tab).id,'previous')
  up('ShiftRight')
  assert.ok(!list.active)
  for(const code of ['ShiftRight','Insert'])assert.ok(!tap(code,{target:node('memo','INPUT')}).handled)
  for(const key of ['isComposing','defaultPrevented','metaKey','ctrlKey','altKey'])
    assert.ok(!tap('Insert',{[key]:true}).handled)
  app.settings.shortcutMode=2
  tap('ShiftLeft')
  assert.ok(list.active)
  tap('ShiftLeft')
  assert.ok(!list.active)
  app.settings.shortcutMode=3
  for(const code of ['ShiftLeft','ShiftRight','Insert'])assert.ok(!tap(code).handled)
})

test('search, keyboard traversal and cancel cannot feed the pack or fire a lower-layer button',t=>{
  const {app,g,page,origin,list,down,tap,up,calls}=fixture(t,{testKit:true})
  app.playing=false;app.panelId='pack';app.data={quickPack:true}
  tap('Insert')
  assert.equal(app.data.quickPack,false)
  const {search,cancel}=list
  assert.ok(search)
  tap('Tab')
  assert.equal(page.activeElement,search)
  assert.ok(!down('KeyF').defaultPrevented)
  search.value='xyz';search.oninput()
  assert.match(list.status.textContent,/No matching/)
  tap('Enter')
  assert.equal(calls.length,0)
  tap('Escape')
  assert.equal(search.value,'')
  assert.ok(list.active)
  tap('Tab',{shiftKey:true})
  assert.equal(page.activeElement,cancel)
  tap('ArrowUp')
  assert.equal(page.activeElement,list.rows.at(-1).button)
  tap('ArrowDown')
  assert.equal(page.activeElement,list.rows[0].button)
  tap('Escape')
  assert.equal(page.activeElement,origin)
  assert.equal(calls.length,0)
  tap('Insert')
  tap('Tab')
  list.search.value='torch'
  list.search.oninput()
  down('Enter')
  assert.equal(calls.length,1)
  const command=calls[0],index=actionKeys.indexOf(command.key)
  assert.equal(command.id,'clear'+(index+1))
  assert.equal(g.actionBar[index],'torch')
  assert.ok(command.shift)
  assert.ok(down('Enter',{repeat:true}).defaultPrevented)
  up('Enter')
  assert.ok(action(g,packAction('bind',null,undefined,false,undefined,index)))
  assert.equal(g.actionBar[index],null)
  tap('Insert')
  assert.ok(!list.rows.some(r=>r.action.id===command.id))
})

test('a live pack refresh restores the same logical control and scroll after cancellation',t=>{
  const {app,page,node,list,host,tap}=fixture(t)
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document=page
  app.playing=false;app.panelId='pack'
  const pane={scrollLeft:0,scrollTop:62}
  const panel={inert:false,items:[],contains:el=>panel.items.includes(el),
    querySelectorAll:q=>q.includes('button')?panel.items:[pane]}
  page.getElementById=id=>id==='panel'?panel:null
  const control=id=>Object.assign(node(id),{tabIndex:0,getClientRects:()=>[1],getBoundingClientRect:()=>({})})
  const first=control('take-water')
  panel.items=[first]
  first.focus()
  tap('Insert')
  assert.ok(list.active&&panel.inert)
  assert.match(host.html,/id="shortcutContext"/)
  first.isConnected=false
  panel.items=[control('close'),control('take-water')]
  pane.scrollTop=0
  tap('Escape')
  assert.ok(!panel.inert&&!list.active)
  assert.equal(page.activeElement,panel.items[1])
  assert.equal(pane.scrollTop,62)
  tap('Insert')
  assert.ok(panel.inert)
  app.clearControls()
  assert.ok(!panel.inert&&!list.active)
})

test('a remapped plain command with a shifted alternate keeps its semantic modifier and physical release',t=>{
  const {app,g,down,up,tap,calls}=fixture(t)
  assert.ok(bindings.assign('forward',1,'Shift+KeyN').ok)
  assert.ok(bindings.assign('shiftList',0,'Numpad7').ok)
  assert.ok(!tap('Insert').handled)
  tap('Numpad7')
  const raw=down('KeyN')
  assert.equal(calls[0].id,'forward')
  assert.equal(calls[0].shift,false)
  assert.ok(app.keys.has('KeyW')&&!app.keys.has('KeyN'))
  assert.equal(raw.shiftKey,false)
  seat(g)
  assert.equal(playContext(g),'car')
  up('KeyN')
  assert.equal(app.keys.size,0)
})

test('a remapped model turn uses the same pack repaint, with no late turn after a replacement',async t=>{
  const {app,node,list,tap,calls}=fixture(t)
  app.playing=false;app.panelId='pack'
  const canvas=node('packActor','CANVAS')
  canvas.clientWidth=120
  canvas.focus()
  const actor={root:{position:{set(){}},updateMatrixWorld(){}},pose(){},reset(){}}
  app.view={player:{name:'sample'}}
  const stage=Object.assign(new PackStage(),{name:'sample',pending:Promise.resolve(actor),paint(){},task:1})
  await stage.draw(app,canvas)
  const angle=stage.angle
  assert.ok(bindings.assign('modelLeft',0,'Shift+Numpad4').ok)
  tap('Insert')
  assert.equal(list.current.context,'model')
  tap('Numpad4')
  assert.ok(turnPackModel(calls[0].target,calls[0].key))
  const turned=stage.angle
  assert.ok(turned>angle)
  canvas.onkeydown({code:'ArrowRight',preventDefault(){this.defaultPrevented=true}})
  assert.equal(stage.angle,angle)
  canvas.onkeydown({code:'Numpad4',shiftKey:true,preventDefault(){this.defaultPrevented=true}})
  assert.equal(stage.angle,turned)
  tap('Insert')
  canvas.isConnected=false
  tap('Numpad4')
  assert.equal(calls.length,1)
  assert.ok(!turnPackModel(canvas,'ArrowRight'))
  assert.equal(stage.angle,turned)
})

test('a driver can use high beams and road pace. A parked bike has its own choices',t=>{
  const {app,g,tap,click,host,calls}=fixture(t)
  const v=seat(g)
  tap('Insert')
  assert.match(host.html,/Driving · Paused/)
  assert.match(host.html,/Wheel loads/)
  assert.doesNotMatch(host.html,/lantern/)
  click('beam')
  assert.equal(app.keys.size,0)
  assert.equal(calls.length,1)
  const cmd=keyAction(calls[0].key,calls[0].shift)
  assert.deepEqual(cmd,{cmd:'key',k:'KeyF',shift:true})
  assert.ok(action(g,cmd))
  assert.ok(v.headlights&&v.highBeam)
  tap('Insert');tap('KeyX')
  assert.equal(calls[1].id,'pace')
  assert.ok(togglePace(g,app.settings))
  assert.ok(paceState(g))
  for(const model of ['citybike','superbike','sidecar']){
    seat(g,model)
    const rows=shortcutRows(app,'car')
    assert.ok(rows.some(r=>r.name==='Ride computer'))
    assert.equal(rows.some(r=>r.action.id==='pace'),model!=='citybike')
    assert.equal(rows.some(r=>r.name==='Park bike upright'),model!=='sidecar')
    assert.ok(!rows.some(r=>r.action.id==='sleep'||r.action.id==='hitch'))
  }
})

test('a changed seat, replaced slot, lost focus, new keymap or death invalidates an unfinished choice',t=>{
  const {app,g,tap,down,up,host,calls,list}=fixture(t)
  app.online={dedicated:true}
  app.settings.shortcutMode=1
  down('ShiftRight')
  list.close(false)
  up('ShiftRight')
  assert.ok(!list.active)
  tap('Insert')
  assert.match(host.html,/Online · World stays live/)
  seat(g)
  tap('KeyF')
  assert.ok(!list.active)
  tap('Insert')
  g.driving=null
  list.check()
  assert.ok(!list.active)
  tap('Insert')
  assert.ok(bindings.assign('heal',0,'Numpad3').ok)
  tap('KeyR')
  assert.ok(!list.active)
  app.playing=false;app.panelId='pack'
  tap('Insert')
  const index=g.actionBar.indexOf('torch')
  g.actionBar[index]='water'
  tap(actionKeys[index])
  assert.ok(!list.active)
  tap('Insert')
  g.dead=true
  list.check()
  assert.ok(!list.active)
  assert.equal(calls.length,0)
})

test('a movement key chosen later dodges once with normal stamina, collision and host direction',t=>{
  const {app,g,list,tap,down,up,origin,host}=fixture(t,{mode:'horde'})
  const remote=world({mode:'horde',testKit:false}),sent=[]
  remote.ready=true
  app.online={dedicated:true,command(cmd){sent.push(cmd);assert.ok(action(remote,cmd))}}
  app.settings={shortcutMode:3,dodgeMode:2}
  bindings.layout='fr'
  assert.ok(bindings.assign('left',0,'Numpad4').ok)
  const before=g.stamina
  requestDodge(app,{target:origin})
  assert.equal(list.active,true)
  assert.match(host.html,/Dodge direction/)
  assert.match(host.html,/data-shortcut="forward".*<kbd>Z<\/kbd>/)
  assert.match(host.html,/data-shortcut="left".*<kbd>Num 4<\/kbd>/)
  assert.equal(sent.length,0)
  assert.equal(g.stamina,before)
  assert.ok(!g.evading)
  down('Numpad4',{timeStamp:800000})
  assert.ok(!list.active)
  assert.equal(g.evading.clip,'Dodge_Left')
  assert.deepEqual(remote.evading,g.evading)
  assert.equal(g.stamina,before-18)
  assert.equal(app.keys.has('KeyA'),false)
  assert.equal(app.keys.has('Backquote'),true)
  assert.ok(down('Numpad4',{repeat:true}).defaultPrevented)
  up('Numpad4')
  assert.equal(app.keys.size,0)
  assert.deepEqual(sent,[{cmd:'evade',k:'KeyA'}])
  for(let i=0;i<30;i++){
    if(g.evading)g.dodge(1/60)
    if(remote.evading)remote.dodge(1/60)
  }
  assert.ok(g.p[0]<-2)
  assert.deepEqual(g.p,remote.p)
  requestDodge(app,{target:origin})
  tap('KeyD')
  assert.equal(g.stamina,before-18)
  assert.ok(!g.evading)
  assert.match(g.messages.at(-1).text,/Cannot dodge now/)
})

test('a direction can be selected with arrows or touch. A held movement key stays immediate',t=>{
  const {app,g,page,tap,click,origin,list}=fixture(t)
  app.settings.dodgeMode=2
  app.keys.press('KeyA','KeyA')
  requestDodge(app,{target:origin})
  assert.ok(!list.active)
  assert.equal(g.evading.clip,'Dodge_Left')
  app.keys.clear()
  g.evading=null;g.time+=1
  requestDodge(app,{target:origin})
  tap('ArrowRight')
  assert.equal(page.activeElement.dataset.shortcut,'right')
  assert.ok(!g.evading)
  tap('Enter')
  assert.equal(g.evading.clip,'Dodge_Right')
  assert.equal(page.activeElement,origin)
  g.evading=null;g.time+=1
  requestDodge(app,{target:origin})
  click('forward')
  assert.equal(g.evading.clip,'Dodge_Forward')
  assert.equal(app.keys.size,0)
  g.evading=null;g.time+=1;g.stamina=8
  requestDodge(app,{target:origin})
  tap('KeyS')
  assert.ok(!g.evading)
  assert.equal(g.stamina,8)
  assert.match(g.messages.at(-1).text,/Recover stamina/)
})

test('escape, a new interaction or menu command and transport transitions cannot leave a dodge armed',t=>{
  const {app,g,origin,tap,down,list,calls}=fixture(t)
  app.settings.dodgeMode=2
  const start=()=>{
    requestDodge(app,{target:origin})
    assert.ok(list.active)
  }
  for(const code of ['Escape','Backquote']){
    start()
    tap('ArrowDown')
    assert.ok(tap(code).defaultPrevented)
    assert.ok(!list.active)
  }
  for(const code of ['KeyE','KeyI','KeyM','KeyJ','KeyT']){
    start()
    const press=down(code)
    assert.ok(!press.handled&&!press.defaultPrevented)
    assert.ok(!list.active)
  }
  for(const key of ['board','placement','trainTrip','passenger','dead','driving']){
    start()
    g[key]=key==='driving'?'car':true
    list.check()
    assert.ok(!list.active)
    g[key]=null
    assert.ok(!tap('KeyW').handled)
  }
  start()
  app.clearControls()
  assert.ok(!list.active)
  assert.ok(!tap('KeyA').handled)
  assert.equal(calls.length,0)
  assert.ok(!g.evading)
})

test('ambiguous remaps remain available by selection without borrowing a different direction’s key',()=>{
  const keys=new KeyBindings()
  assert.ok(keys.assign('left',0,'Shift+KeyD').ok)
  assert.ok(keys.assign('forward',0,'Shift+ArrowUp').ok)
  const rows=dodgeRows(keys)
  assert.deepEqual(rows.find(r=>r.id==='left').keys,[])
  assert.deepEqual(rows.find(r=>r.id==='forward').keys,[])
  assert.equal(rows.find(r=>r.id==='right').keys[0].code,'KeyD')
  assert.equal(new Set(rows.map(r=>r.direction)).size,4)
})

test('using Shift with a shared key dodges in the explicitly remapped direction',t=>{
  const {app,g,origin,list,down,up,tap}=fixture(t)
  assert.ok(bindings.assign('left',0,'Shift+KeyD').ok)
  app.settings.dodgeMode=2
  requestDodge(app,{target:origin})
  down('ShiftLeft')
  assert.ok(list.active)
  tap('KeyD',{shiftKey:true})
  up('ShiftLeft')
  assert.equal(g.evading.clip,'Dodge_Left')
  assert.ok(!list.active)
  g.evading=null;g.time+=1
  requestDodge(app,{target:origin})
  tap('KeyD')
  assert.equal(g.evading.clip,'Dodge_Right')
})

test('a replacement vehicle, promoted boat passenger or new hull invalidates the old list',t=>{
  const {g,list,tap,calls}=fixture(t)
  const car=seat(g)
  tap('Insert')
  g.vehicles[car.id]={...car}
  tap('KeyF')
  assert.ok(!list.active)
  g.driving=null;g.helm={id:'boat/1'};g.helmSeat=1
  tap('Insert')
  g.helmSeat=0
  tap('KeyV')
  assert.ok(!list.active)
  tap('Insert')
  g.helm={id:'boat/1'}
  tap('KeyR')
  assert.ok(!list.active)
  assert.equal(calls.length,0)
})

function practice(t,settings={}){
  const f=fixture(t)
  const {app,node,page}=f
  app.playing=false;app.panelId='settings'
  Object.assign(app.settings,settings)
  Object.defineProperty(app,'game',{get(){throw new Error('The trial read the survivor')}})
  app.clearControls=()=>assert.fail('The trial affected live inputs')
  app.online={command:()=>assert.fail('The trial sent a room command')}
  const select=node('practiceContext','SELECT'),launch=node('practiceLaunch')
  const help=node('practiceHelp','P'),result=node('practiceResult','P')
  const controls={'#practiceLaunch':launch,'#practiceContext':select,'#practiceHelp':help,'#practiceResult':result}
  const edit=controls['#practiceKeys']=node('practiceKeys')
  const group=controls['#shortcutPractice']={open:true}
  const helm=controls['#practiceHelm']=node('practiceHelm','DIV')
  const buttons=Array.from(practiceMarkup().matchAll(/data-helm="([^"]+)"/g),([,id])=>{
    const button=node('')
    button.dataset.helm=id
    button.querySelector=()=>button.state??={}
    button.setAttribute=(name,value)=>{button[name]=value}
    button.removeAttribute=name=>{delete button[name]}
    return button
  })
  const helmButton=id=>buttons.find(button=>button.dataset.helm===id)
  helm.querySelectorAll=()=>buttons
  helm.contains=el=>el===helm||buttons.includes(el)
  const revealed=[]
  controls['#practiceFeedback']={scrollIntoView(options){
    assert.deepEqual(options,{block:'nearest',inline:'nearest',behavior:'instant'})
    revealed.push(result.textContent)
  }}
  for(const id of ['shortcutMode','dodgeMode','helmMode','toggleForward','toggleWalk','toggleBrake','toggleRear'])
    controls['[data-option="'+id+'"]']=node(id,'SELECT')
  select.value='foot'
  const sheet={querySelector:s=>controls[s]}
  bindShortcutPractice(app,sheet)
  const choose=context=>{select.value=context;select.onchange();(launch.hidden?helm:launch).focus()}
  const change=(id,value)=>{app.settings[id]=value;controls['[data-option="'+id+'"]'].onchange()}
  const press=(code,rest={})=>{
    assert.equal(page.activeElement,launch)
    const e={code,shiftKey:code.startsWith('Shift'),preventDefault(){this.defaultPrevented=true},...rest}
    launch.onkeydown(e)
    return !!e.defaultPrevented
  }
  const release=code=>launch.onkeyup({code})
  const tryKey=(code,rest)=>{const handled=press(code,rest);release(code);return handled}
  launch.focus()
  return {...f,choose,change,launch,result,help,press,release,tryKey,revealed,helm,helmButton,sheet,edit,group,select}
}

test('practice uses real choices and focus but never reads a survivor or dispatches to the world',t=>{
  const html=practiceMarkup()
  assert.match(html,/aria-describedby="practiceHelp"/)
  assert.match(html,/id="practiceResult" role="status"/)
  assert.doesNotMatch(html,/data-option=|class="setting"/)
  assert.deepEqual([...html.matchAll(/data-do="(.*?)"/g)].map(match=>match[1]),['practiceKeys'])
  const {app,page,host,launch,result,choose,change,help,tryKey,tap,click,list,calls,revealed}=practice(t)
  assert.match(help.textContent,/Insert/)
  assert.ok(tryKey('Insert'))
  assert.match(host.html,/On foot · Practice only/)
  assert.match(host.html,/World stays live/)
  assert.match(host.html,/aria-controls="shortcutChoices"/)
  assert.doesNotMatch(host.html,/Paused|Online/)
  tap('KeyV')
  assert.equal(page.activeElement,launch)
  assert.match(result.textContent,/Motor book/)
  choose('car')
  change('shortcutMode',1)
  assert.match(help.textContent,/right Shift/)
  assert.ok(tryKey('ShiftRight'))
  assert.match(host.html,/Driving · Practice only/)
  tap('KeyF')
  assert.match(result.textContent,/beam/i)
  assert.equal(revealed.at(-1),result.textContent)
  choose('boat')
  launch.onclick()
  click('marineRepair')
  assert.match(result.textContent,/Repair boat/)
  choose('pack')
  launch.onclick()
  click('clear1')
  assert.match(result.textContent,/water/i)
  launch.onclick()
  assert.ok(list.rows.some(r=>r.action.id==='clear1'))
  tap('Tab')
  list.search.value='water'
  list.search.oninput()
  revealed.length=0
  tap('Escape')
  assert.ok(!list.active)
  assert.equal(page.activeElement,launch)
  assert.deepEqual(revealed,[''])
  change('shortcutMode',3)
  assert.match(help.textContent,/off in play/)
  assert.ok(!tryKey('Insert')&&!tryKey('ShiftRight'))
  launch.onclick()
  tap('Escape')
  assert.equal(page.activeElement,launch)
  assert.equal(calls.length,0)
  assert.equal(app.keys.size,0)
})

test('a private movement rehearsal follows each dodge mode, key swaps and hold precedence',t=>{
  bindings.layout='fr'
  assert.ok(bindings.assign('left',0,'Numpad4').ok)
  assert.ok(bindings.assign('dodge',0,'Numpad7').ok)
  const {choose,change,launch,press,release,tryKey,list,tap,result,help,page,calls}=practice(t)
  choose('dodge')
  assert.match(help.textContent,/Num 7/)
  assert.match(help.textContent,/Z · Num 4/)
  tryKey('Numpad7')
  assert.match(result.textContent,/Back/)
  press('KeyW')
  assert.match(result.textContent,/Holding · Forward/)
  tryKey('Numpad7')
  release('KeyW')
  assert.match(result.textContent,/Practice dodge · Forward/)
  change('dodgeMode',1)
  tryKey('Numpad4')
  assert.match(result.textContent,/Last movement · Left/)
  tryKey('Numpad7')
  assert.match(result.textContent,/Practice dodge · Left/)
  launch.onblur()
  launch.onclick()
  assert.match(result.textContent,/Practice dodge · Back/)
  change('dodgeMode',2)
  tryKey('Numpad7')
  assert.ok(list.active)
  tap('KeyE')
  assert.ok(list.active)
  tap('Numpad4')
  assert.equal(page.activeElement,launch)
  assert.match(result.textContent,/Practice dodge · Left/)
  press('KeyS')
  tryKey('Numpad7')
  release('KeyS')
  assert.ok(!list.active)
  assert.match(result.textContent,/Practice dodge · Back/)
  for(const code of ['Escape','Tab'])assert.ok(!tryKey(code))
  for(const key of ['ctrlKey','metaKey','altKey','isComposing','defaultPrevented'])assert.ok(!tryKey('Numpad7',{[key]:true})||key==='defaultPrevented')
  assert.equal(calls.length,0)
  assert.ok(!list.active)
})

test('an explicit trip to the keyboard editor restores the same exercise with fresh labels and no pending input',t=>{
  const {sheet,group,select,choose,edit,help,tryKey,tap,result,launch,list,calls}=practice(t)
  for(const context of ['foot','boat','pack','car','dodge','helm']){
    choose(context)
    const saved=rememberPractice(sheet)
    assert.equal(saved.action,context==='dodge'?'dodge':context==='helm'?'ahead':'shiftList')
    assert.equal(edit.textContent,context==='helm'?'Edit boat keys':context==='dodge'?'Edit dodge key':'Edit list key')
    group.open=false
    choose('foot')
    saved.restore()
    assert.equal(select.value,context)
    assert.ok(group.open)
  }
  choose('car')
  tryKey('Insert');tap('KeyF')
  assert.match(result.textContent,/beam/i)
  const saved=rememberPractice(sheet)
  assert.ok(bindings.assign('shiftList',0,'Numpad5').ok)
  saved.restore()
  assert.equal(result.textContent,'')
  assert.match(help.textContent,/Num 5/)
  launch.focus()
  assert.ok(!tryKey('Insert'))
  assert.ok(tryKey('Numpad5'))
  assert.ok(list.active)
  tap('KeyF')
  assert.match(result.textContent,/beam/i)
  assert.equal(calls.length,0)
})

test('the practice editor focuses and reveals the matching key without entering capture or writing preferences',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'document',previous);else delete globalThis.document})
  for(const action of ['dodge','shiftList','ahead']){
    const group={open:false},seen=[]
    const key={focus(){seen.push('focus')},scrollIntoView(options){seen.push('key '+options.block)}}
    const row={closest:s=>s==='details'?group:null,querySelector:s=>s==='[data-key-slot="0"]'?key:null,
      scrollIntoView(options){seen.push('row '+options.block)}}
    const fields={'#controlSearch':{addEventListener(){}},'#keyNotice':{},'#keyLayout':{},['[data-action="'+action+'"]']:row}
    const dialog={
      setAttribute(){},querySelector:s=>fields[s],querySelectorAll:()=>[],
      showModal(){seen.push('show')},close(){seen.push('close')},remove(){}
    }
    globalThis.document={createElement:tag=>tag==='dialog'?dialog:{}}
    editKeys({querySelector:()=>null,append(){}},{},()=>assert.fail('unexpected write'),()=>seen.push('finish'),action)
    assert.ok(group.open)
    assert.deepEqual(seen,['show','focus','row center','key nearest'])
    const event=code=>({code,target:key,stopPropagation(){},preventDefault(){this.defaultPrevented=true}})
    const held={...event('Enter'),repeat:true}
    dialog.onkeydown(held)
    assert.ok(held.defaultPrevented)
    dialog.onkeydown(event('Escape'))
    assert.deepEqual(seen.slice(-2),['close','finish'])
  }
})

test('practice respects native chords, navigation and a replaced settings sheet',t=>{
  const {press,release,launch,list,tryKey,result,tap,calls}=practice(t,{shortcutMode:2})
  assert.ok(press('ShiftLeft'))
  assert.ok(!tryKey('Tab',{shiftKey:true}))
  release('ShiftLeft')
  assert.ok(!list.active)
  press('ShiftLeft')
  launch.onblur()
  release('ShiftLeft')
  assert.ok(!list.active)
  press('ShiftLeft')
  tryKey('KeyV',{shiftKey:true})
  release('ShiftLeft')
  assert.match(result.textContent,/Motor book/)
  assert.ok(!list.active)
  tryKey('ShiftLeft')
  assert.ok(list.active)
  launch.isConnected=false
  tap('KeyV')
  assert.ok(!list.active)
  assert.equal(result.textContent,'')
  assert.equal(calls.length,0)
})

test('boat movement rehearses a remapped helm without a run, including touch and release on focus loss',t=>{
  assert.ok(bindings.assign('ahead',0,'Numpad7').ok)
  const {choose,change,helm,helmButton,launch,list,result,page,calls,revealed}=practice(t)
  assert.match(practiceMarkup(),/data-helm="ahead".*Num 7/)
  const press=(code,extra={})=>{
    const e={target:helm,code,preventDefault(){this.defaultPrevented=true},...extra}
    helm.onkeydown(e)
    return !!e.defaultPrevented
  }
  const release=code=>helm.onkeyup({code})
  const tapButton=id=>helm.onclick({target:helmButton(id)})
  choose('helm')
  assert.ok(!helm.hidden&&launch.hidden)
  assert.equal(page.activeElement,helm)
  assert.match(result.textContent,/released/)
  assert.ok(!press('KeyW'))
  press('Numpad7')
  assert.match(result.textContent,/Ahead/)
  assert.equal(helmButton('ahead').state.textContent,'Held')
  release('Numpad7')
  assert.equal(helmButton('ahead').state.textContent,'Hold')
  assert.match(result.textContent,/released/)
  change('helmMode',2)
  tapButton('harbour')
  press('Numpad7')
  press('Numpad7',{repeat:true})
  release('Numpad7')
  assert.match(result.textContent,/Ahead · Harbour speed/)
  assert.equal(helmButton('ahead')['aria-pressed'],'true')
  assert.equal(helmButton('port')['aria-pressed'],undefined)
  press('KeyD')
  assert.match(result.textContent,/Starboard/)
  release('KeyD')
  assert.doesNotMatch(result.textContent,/Starboard/)
  assert.ok(!press('Space',{target:helmButton('ahead')}))
  assert.ok(press('Space'))
  release('Space')
  assert.equal(helmButton('ahead')['aria-pressed'],'false')
  assert.equal(helmButton('boatBrake')['aria-pressed'],'true')
  tapButton('boatRear')
  helm.onfocusout({relatedTarget:helmButton('boatRear')})
  assert.match(result.textContent,/Brake · Rear view/)
  assert.equal(revealed.at(-1),result.textContent)
  helm.onfocusout({relatedTarget:null})
  assert.match(result.textContent,/released/)
  tapButton('ahead');tapButton('astern')
  assert.match(result.textContent,/Hold for Astern.*released/)
  tapButton('ahead');tapButton('reset')
  assert.match(result.textContent,/released/)
  for(const code of ['Tab','Enter'])assert.ok(!press(code))
  tapButton('ahead')
  assert.ok(press('Escape'))
  assert.equal(page.activeElement.id,'practiceContext')
  assert.match(result.textContent,/released/)
  change('helmMode',1)
  change('toggleForward',true)
  assert.equal(helmButton('ahead').state.textContent,'Toggle')
  assert.equal(helmButton('boatBrake').state.textContent,'Hold')
  choose('car')
  assert.ok(helm.hidden&&!launch.hidden)
  assert.equal(result.textContent,'')
  assert.equal(calls.length,0)
  assert.ok(!list.active)
})

test('assigned focus, activate and back keys also navigate the list without breaking direct shortcuts',t=>{
  const {tap,down,up,list,page,origin,calls}=fixture(t)
  assert.ok(bindings.assign('next',1,'Numpad6').ok)
  assert.ok(bindings.assign('previous',1,'Numpad4').ok)
  assert.ok(bindings.assign('confirm',1,'Numpad5').ok)
  assert.ok(bindings.assign('back',1,'Numpad0').ok)
  tap('Insert')
  tap('Numpad4')
  assert.equal(page.activeElement,list.rows.at(-1).button)
  tap('Numpad6')
  assert.equal(page.activeElement,list.cancel)
  tap('Numpad0')
  assert.ok(!list.active)
  assert.equal(page.activeElement,origin)
  tap('Insert')
  tap('Numpad4')
  const id=page.activeElement.dataset.shortcut
  down('Numpad5')
  assert.equal(calls[0].id,id)
  assert.equal(calls[0].physical,'Numpad5')
  assert.ok(down('Numpad5',{repeat:true}).defaultPrevented)
  up('Numpad5')
  assert.equal(calls.length,1)
})

test('a navigation key rebound to open the list keeps its navigation role inside it',t=>{
  const {tap,page,list,calls}=fixture(t)
  assert.ok(bindings.assign('lookDown',0,'Numpad5').ok)
  assert.ok(bindings.assign('shiftList',0,'ArrowDown').ok)
  tap('ArrowDown')
  assert.equal(page.activeElement,list.cancel)
  tap('ArrowDown')
  assert.equal(page.activeElement,list.rows[0].button)
  bindings.layout='uk'
  tap('Enter')
  assert.ok(!list.active)
  assert.equal(calls.length,0)
})
