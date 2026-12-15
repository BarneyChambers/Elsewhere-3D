import test from 'node:test'
import assert from 'node:assert/strict'
import {GamePointer} from '../src/game-pointer.js'

// Pure state model. These tests never touch a real browser, cursor or window.
function fixture(){
  const activation={isActive:true}
  const state={focus:true,requests:0,releases:0}
  const page={
    hidden:false,hasFocus:()=>state.focus,pointerLockElement:null,
    exitPointerLock(){state.releases++;this.pointerLockElement=null},
    defaultView:{navigator:{userActivation:activation}}
  }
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
