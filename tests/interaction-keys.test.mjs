import test from 'node:test'
import assert from 'node:assert/strict'
import {input} from '../src/play-clock.js'
import {HeldKeys,commandEvent} from '../src/input-keys.js'
import {cancelUse,releaseGameKey,sampleGameKeys,useGameKey} from '../src/interaction-keys.js'

function player(){
  return {input:input(),playing:true,game:{equip:{}},keys:new HeldKeys(),settings:{},lookAt:50}
}

test('using a remapped action keeps the selected offer and releases the brake on exit',()=>{
  const app=player(),g=app.game
  const raw={code:'F9',shiftKey:true},action={id:'use',code:'KeyE',shifted:false}
  const offer='pick/parked/left',command=commandEvent(raw,action),calls=[]
  g.driving='car'
  g.interact=(shift,selected)=>{calls.push([shift,selected]);g.driving=null}
  app.input.jump=true
  useGameKey(app,{command,offer,action,raw})
  assert.deepEqual(calls,[[false,offer]])
  assert.equal(app.input.jump,false)
  assert.equal(app.lookAt,50)
  let refresh=0
  g.pinnedChoice=offer
  g.updateContext=()=>{refresh++}
  assert.ok(cancelUse(g))
  assert.equal(cancelUse(g),false)
  assert.equal(refresh,1)
})

test('a selected courtyard offer works with the original command and no raw key',()=>{
  const app=player(),calls=[]
  app.game.interact=(shift,offer)=>calls.push({shift,offer})
  useGameKey(app,{command:{code:'KeyE',shiftKey:false},offer:'court/bench/1'})
  assert.deepEqual(calls,[{shift:false,offer:'court/bench/1'}])
})

test('taking a helm or cockpit resets held movement before the next frame',()=>{
  for(const seat of ['pilot','helm']){
    const app=player(),old=app.input
    old.w=old.jump=true
    app.game.interact=()=>{app.game[seat]='one'}
    useGameKey(app,{command:{shiftKey:false},offer:'',action:{id:'use'},raw:{code:'KeyE'}})
    assert.notEqual(app.input,old)
    assert.equal(app.input.w,false)
    assert.equal(app.input.jump,false)
    assert.equal(app.lookAt,-Infinity)
  }
})

test('secondary keys maintain guard until final release, menus only release the physical key',()=>{
  const app=player(),g=app.game
  g.guardPress='key';g.focus=true
  app.keys.press('KeyY','KeyY');app.keys.press('F9','KeyY')
  releaseGameKey(app,{code:'F9',timeStamp:10})
  assert.equal(g.focus,true)
  releaseGameKey(app,{code:'KeyY',timeStamp:20})
  assert.equal(g.focus,false)
  g.guardPress='key';g.focus=true;app.playing=false
  app.keys.press('F9','KeyY')
  releaseGameKey(app,{code:'F9',timeStamp:30})
  assert.equal(app.keys.size,0)
  assert.equal(g.focus,true)
})

test('held use and lean keys supply vertical movement only outside a cockpit',()=>{
  const app=player(),down=k=>app.keys.has(k)
  for(const k of ['KeyW','KeyQ','KeyE','ShiftRight'])app.keys.press(k,k)
  const first=sampleGameKeys(app,{down})
  assert.equal(first,app.input)
  assert.deepEqual([first.rise,first.sink,first.w,first.run],[true,true,true,true])
  app.game.pilot='one'
  app.keys.release('KeyW')
  const next=sampleGameKeys(app,{down})
  assert.deepEqual([next.rise,next.sink,next.w,next.run],[false,false,false,true])
  app.keys.press('Space','Space');app.keys.press('KeyC','KeyC')
  sampleGameKeys(app,{down})
  assert.ok(next.rise&&next.sink)
})
