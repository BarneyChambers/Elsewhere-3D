import {test} from 'node:test'
import assert from 'node:assert/strict'
import {dragHandle,sculptHandles} from '../src/human/direct.js'
import {decodeAppearance,encodeAppearance,generateAppearance,modifiers} from '../Elsewhere/characters/appearance.js'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decodeCore,createMorph} from '../src/human/core.js'

test('each landmark is a real skinned source vertex and a horizontal or vertical drag reshapes it',()=>{
  const core=decodeCore(gunzipSync(readFileSync(new URL('../assets/human/core.bin',import.meta.url))))
  const morph=createMorph(core)
  const person=generateAppearance(1919)
  assert.ok(sculptHandles.length>20)
  for(const handle of sculptHandles){
    assert.ok(core.vertex.includes(handle.vertex),handle.name)
    for(const key of [handle.x,handle.y]){
      assert.ok(modifiers.some(m=>m.id===key&&!m.adult),key)
    }
    const start=morph.set(person.morphs).slice()
    const after=dragHandle(person,handle,.33,.27,true)
    const restored=decodeAppearance(encodeAppearance(after))
    assert.notDeepEqual(morph.set(restored.morphs),start,handle.name)
  }
})
test('mirrored gestures share directions while independent edits and extremes respect channel limits',()=>{
  const left=sculptHandles.find(h=>h.name==='Left eye')
  const right=sculptHandles.find(h=>h.name==='Right eye')
  const person=generateAppearance(402)
  const a=dragHandle(person,left,100,100,true)
  const b=dragHandle(person,right,-100,100,true)
  assert.deepEqual(a,b)
  assert.equal(b.morphs[left.x],1)
  assert.equal(b.morphs[right.x],1)
  const split=dragHandle(person,right,100,0,false)
  assert.equal(split.morphs[left.x],person.morphs[left.x])
  assert.equal(split.morphs[right.x],-1)
  assert.doesNotThrow(()=>encodeAppearance(split))
})
