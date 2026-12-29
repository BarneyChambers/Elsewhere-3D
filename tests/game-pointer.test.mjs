import test from 'node:test'
import assert from 'node:assert/strict'
import {GamePointer,reconcileMouse,bindHudTaps,bindCaptureHint,pressSceneMouse} from '../src/game-pointer.js'

// Pure state model. These tests never touch a real browser, cursor or window.
function fixture(){
  const activation={isActive:true}
  const state={focus:true,requests:0,releases:0}
  const page=Object.assign(new EventTarget(),{
    hidden:false,hasFocus:()=>state.focus,pointerLockElement:null,
    exitPointerLock(){state.releases++;this.pointerLockElement=null},
    defaultView:{navigator:{userActivation:activation}}
  })
  const canvas={ownerDocument:page,requestPointerLock(){state.requests++}}
  return {state,activation,page,canvas,pointer:new GamePointer(canvas)}
}
test('no requests from a background window, hidden tab or expired gesture',()=>{
  const {state,activation,page,pointer}=fixture()
  state.focus=false;pointer.request()
  state.focus=true;page.hidden=true;pointer.request()
  page.hidden=false;activation.isActive=false;pointer.request()
  assert.equal(state.requests,0)
  activation.isActive=true;pointer.request()
  assert.equal(state.requests,1)
})
test('an automated foreground play session cannot capture the desktop pointer',()=>{
  const {page,canvas,state,pointer}=fixture()
  page.defaultView.navigator.webdriver=true
  pointer.request()
  assert.equal(state.requests,0)
  assert.equal(pointer.requested,false)
  page.pointerLockElement=canvas
  assert.equal(pointer.accept(),false)
  assert.equal(state.releases,1)
})
test('switching apps or opening a menu cancels pending capture, even after returning',()=>{
  for(const cancel of [true,false]){
    const {state,page,canvas,pointer}=fixture()
    pointer.request()
    if(cancel)pointer.release()
    else state.focus=false
    page.pointerLockElement=canvas
    assert.equal(pointer.accept(),false)
    assert.equal(page.pointerLockElement,null)
    state.focus=true
    assert.equal(state.releases,1)
    assert.equal(state.requests,1)
  }
})
test('a current foreground request works once and only releases its own canvas',()=>{
  const {state,page,canvas,pointer}=fixture()
  pointer.request()
  page.pointerLockElement=canvas
  assert.ok(pointer.accept())
  pointer.request()
  assert.equal(state.requests,1)
  pointer.release()
  assert.equal(state.releases,1)
  page.pointerLockElement={}
  pointer.release()
  assert.equal(state.releases,1)
})
test('the drag fallback remains available when the API is absent or refused',()=>{
  const {canvas,pointer}=fixture()
  delete canvas.requestPointerLock
  pointer.request()
  assert.equal(pointer.requested,false)
  canvas.requestPointerLock=()=>{throw Error('blocked')}
  pointer.request()
  assert.equal(pointer.requested,false)
})

test('a delayed rejection cannot revoke a newer foreground permission',async()=>{
  const {canvas,pointer}=fixture()
  let deny
  canvas.requestPointerLock=()=>new Promise((_,reject)=>{deny=reject})
  pointer.request()
  assert.equal(pointer.requested,true)
  deny(Error('denied'))
  await Promise.resolve()
  assert.equal(pointer.requested,false)
  pointer.request()
  const stale=deny
  pointer.release()
  pointer.request()
  stale(Error('cancelled first request'))
  await Promise.resolve()
  assert.equal(pointer.requested,true)
  pointer.cancel()
  assert.equal(pointer.requested,false)
})

test('a single denied drag reports once, stale callbacks and unattended clicks stay silent',async()=>{
  const {canvas,pointer,page,state}=fixture()
  const hints=[]
  const app={game:{message:(...row)=>hints.push(row)},pointer,playing:true,
    dragOnly:true,settings:{hints:true,captureMouse:true}}
  bindCaptureHint(app)
  pressSceneMouse(app)
  assert.ok(app.dragging)
  assert.equal(state.requests,0)
  app.dragOnly=false
  let reject
  canvas.requestPointerLock=()=>new Promise((_,deny)=>{reject=deny})
  const error=()=>page.dispatchEvent(new Event('pointerlockerror'))
  for(const first of ['event','promise']){
    pressSceneMouse(app)
    const stale=reject
    pointer.release()
    pressSceneMouse(app)
    stale(Error('previous drag'))
    await Promise.resolve()
    assert.ok(pointer.requested)
    assert.equal(hints.length,0)
    if(first==='event'){
      error()
      assert.ok(pointer.requested)
      assert.equal(hints.length,0)
    }
    reject(Error('denied'))
    await Promise.resolve()
    if(first==='promise')error()
    assert.deepEqual(hints.splice(0),[['Mouse capture unavailable. Drag on the scene to look around.',5]])
    assert.equal(pointer.requested,false)
    assert.ok(app.dragging)
  }
  app.settings.hints=false
  pressSceneMouse(app)
  reject(Error('denied'))
  await Promise.resolve()
  assert.equal(hints.length,0)
})

function gesture(){
  return {
    dragging:true,
    input:{placeTap:true,maybeTap:true,primary:true,yoke:{look:true},tap:false},
    game:{focus:true,firstPerson:true,aimPress:{source:'mouse'},holdingBreath:true}
  }
}

test('a missed window release cancels placement and shooting without triggering a tap',()=>{
  const app=gesture()
  reconcileMouse(app,0)
  assert.equal(app.dragging,false)
  const {input,game}=app
  assert.deepEqual(input,{placeTap:false,maybeTap:false,primary:false,yoke:{look:false},tap:false})
  assert.equal(game.focus,false)
  assert.equal(game.aimPress,null)
  assert.equal(game.holdingBreath,false)
  reconcileMouse(app,0)
  assert.equal(input.tap,false)
})

test('chord releases respect the physical mouse mask and keyboard aim ownership',()=>{
  const app=gesture()
  reconcileMouse(app,2)
  assert.equal(app.dragging,true)
  assert.equal(app.input.primary,false)
  assert.equal(app.input.yoke.look,true)
  assert.equal(app.game.focus,true)
  app.game.aimPress.source='keyboard'
  reconcileMouse(app,0)
  assert.equal(app.dragging,false)
  assert.equal(app.input.yoke.look,false)
  assert.equal(app.game.focus,true)
  assert.equal(app.game.aimPress.source,'keyboard')
  const other=gesture()
  other.game={focus:true,guardPress:'mouse'}
  reconcileMouse(other,1)
  assert.equal(other.game.focus,false)
  assert.equal(other.dragging,true)
  assert.equal(other.input.primary,true)
})

test('HUD touch taps swallow world input while mouse drags and scene taps pass through',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'getComputedStyle')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'getComputedStyle',old);else delete globalThis.getComputedStyle})
  globalThis.getComputedStyle=el=>el
  const el=left=>({visibility:'visible',getBoundingClientRect:()=>({left,right:left+90,top:20,bottom:110})})
  const opened=[],listeners={},targets={map:el(40),journal:el(150)}
  bindHudTaps({addEventListener:(k,fn)=>{listeners[k]=fn}},targets,id=>opened.push(id))
  const down=(x,extra={})=>{
    let prevented=false
    const e={clientX:x,clientY:80,pointerType:'touch',pointerId:1,isPrimary:true,...extra,preventDefault(){prevented=true}}
    listeners.pointerdown(e)
    return {e,prevented}
  }
  for(const x of [40,190]){
    const {e,prevented}=down(x)
    assert(prevented)
    assert.equal(opened.length,x===40?0:1)
    listeners.pointerup(e)
  }
  for(const type of ['mouse','pen'])assert(!down(90,{pointerType:type}).prevented)
  for(const x of [39,130,140,240])assert(!down(x).prevented)
  const {e}=down(180)
  listeners.pointercancel(e);listeners.pointerup(e)
  down(180);listeners.pointermove({...e,clientX:195});listeners.pointerup(e)
  down(180);targets.journal.visibility='hidden';listeners.pointerup(e)
  assert(!down(180).prevented)
  assert(down(70,{isPrimary:false}).prevented);listeners.pointerup(e)
  assert.deepEqual(opened,['map','journal'])
})

test('only a touch down and up on the same current hotbar slot uses an item',t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'getComputedStyle')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'getComputedStyle',old);else delete globalThis.getComputedStyle})
  globalThis.getComputedStyle=el=>el
  const bounds=(x,w)=>({left:x,right:x+w,top:450,bottom:490})
  const slots=[2,46,90].map(x=>({visibility:'visible',getBoundingClientRect:()=>bounds(x,40)}))
  const listeners={},used=[]
  bindHudTaps({addEventListener:(k,fn)=>{listeners[k]=fn}},
    {hotbar:{querySelectorAll:q=>q==='.slot'?slots:[]}},id=>used.push(id))
  const touch=(x,extra={})=>({clientX:x,clientY:470,pointerType:'touch',pointerId:1,isPrimary:true,
    preventDefault(){this.prevented=true},...extra})
  function tap(x,up=x,extra={}){
    const start=touch(x,extra)
    listeners.pointerdown(start);listeners.pointerup(touch(up,extra))
    return !!start.prevented
  }
  assert.equal(tap(59),true)
  assert.equal(tap(59,102),true)
  assert.equal(tap(44),false)
  assert.equal(tap(59,59,{pointerType:'mouse'}),false)
  listeners.pointerdown(touch(59))
  listeners.pointermove(touch(76));listeners.pointerup(touch(59))
  listeners.pointerdown(touch(59))
  slots[1].getBoundingClientRect=()=>bounds(0,0)
  slots[1]={visibility:'visible',getBoundingClientRect:()=>bounds(46,40)}
  listeners.pointerup(touch(59))
  assert.equal(tap(102),true)
  slots.splice(0)
  assert.equal(tap(59),false)
  assert.deepEqual(used,['slot2','slot3'])
})

function captured(){
  const f=fixture(),{canvas,page,pointer}=f
  page.activeElement=canvas
  pointer.request()
  page.pointerLockElement=canvas
  assert(pointer.accept())
  return f
}

test('after Tab and a long inventory visit, Escape restores the previous look without an attack click',()=>{
  const {state,page,activation,canvas,pointer}=captured()
  pointer.release(true)
  page.activeElement={}
  assert(!pointer.accept())
  assert.equal(state.releases,1)
  assert(!pointer.canLook(canvas))
  activation.isActive=false
  pointer.release(true) // visit Crafting and return to the backpack
  page.activeElement=canvas
  pointer.resume()
  assert.equal(state.requests,2)
  assert(pointer.canLook(canvas))
  assert(!pointer.canLook({}))
  page.pointerLockElement=canvas
  assert(pointer.accept())
  assert(pointer.canLook(canvas))
  pointer.retryLook()
  assert.equal(state.requests,2)
  page.pointerLockElement=null // a real browser unlock still stops look
  assert(!pointer.accept())
  pointer.retryLook()
  assert(!pointer.canLook(canvas))
  assert.equal(state.requests,2)
})

test('a quick close waits for the requested unlock instead of cancelling the new lock or pausing',()=>{
  const {state,activation,canvas,page,pointer}=captured()
  page.exitPointerLock=()=>{state.releases++}
  pointer.release(true)
  assert(pointer.releasing)
  activation.isActive=false
  pointer.resume()
  // A queued event can still describe the previous lock.
  assert(!pointer.accept())
  assert(pointer.canLook(canvas))
  assert.equal(state.releases,1)
  assert.equal(state.requests,1)
  page.pointerLockElement=null
  assert(!pointer.accept())
  assert.equal(state.requests,2)
  assert(!pointer.releasing)
  assert(pointer.canLook(canvas))
  page.pointerLockElement=canvas
  assert(pointer.accept())
})

test('a repeated request and a delayed rejection cannot drop an accepted look on the next pack visit',async()=>{
  const {state,page,activation,canvas,pointer}=fixture()
  let reject
  canvas.requestPointerLock=()=>new Promise((_,deny)=>{state.requests++;reject=deny})
  page.activeElement=canvas
  pointer.request()
  pointer.request()
  assert.equal(state.requests,1)
  page.pointerLockElement=canvas
  assert(pointer.accept())
  reject(Error('late callback'))
  await Promise.resolve()
  pointer.release(true)
  pointer.accept()
  activation.isActive=false
  pointer.resume()
  assert(pointer.canLook(canvas))
  assert.equal(state.requests,2)
})

test('when a browser needs a fresh key, the canvas still turns and a movement key retries only once',async()=>{
  const {state,activation,canvas,page,pointer}=captured()
  pointer.release(true)
  pointer.accept()
  activation.isActive=false
  canvas.requestPointerLock=()=>{state.requests++;return Promise.reject(new Error('fresh key required'))}
  pointer.resume()
  pointer.retryLook()
  await Promise.resolve()
  assert.equal(state.requests,2)
  assert(!pointer.requested)
  assert(pointer.canLook(canvas))
  page.activeElement={}
  assert(!pointer.canLook(canvas))
  page.activeElement=canvas
  pointer.retryLook()
  assert.equal(state.requests,2)
  activation.isActive=true
  pointer.retryLook()
  await Promise.resolve()
  pointer.retryLook()
  assert.equal(state.requests,3)
  assert(pointer.canLook(canvas))
  pointer.release()
  assert(!pointer.canLook(canvas))
})

test('no borrowed look after blur, a different run, drag mode or a menu opened without capture',()=>{
  for(const reason of ['blur','hidden','home','drag','unlocked','pending','focus']){
    const {state,activation,canvas,page,pointer}=['unlocked','pending'].includes(reason)?fixture():captured()
    if(reason==='pending')pointer.request()
    page.activeElement=canvas
    pointer.release(true)
    pointer.accept()
    activation.isActive=false
    if(reason==='blur')state.focus=false
    if(reason==='hidden')page.hidden=true
    if(['blur','hidden','home'].includes(reason))pointer.release()
    state.focus=true;page.hidden=false
    if(reason==='focus')page.activeElement={}
    const requests=state.requests
    pointer.resume(reason!=='drag')
    assert.equal(state.requests,requests,reason)
    page.activeElement=canvas
    activation.isActive=true
    pointer.retryLook()
    assert(!pointer.canLook(canvas),reason)
    assert.equal(state.requests,requests,reason)
  }
})
