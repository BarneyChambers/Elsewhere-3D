import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeAppearance,encodeAppearance,modifiers} from '../Elsewhere/characters/appearance.js'
import {SurvivorDraft} from '../src/wardrobe/studio-draft.js'
import {survivorCode,starterDNA} from '../src/wardrobe/identity.js'
import {fromStarter,sculpt,visibleControls,fieldValue,restoreArea} from '../src/human/editor-model.js'

test('one drag edits both sides, undo restores the exact code, import and classic fallback are reversible',()=>{
  const rig='hiker',person=fromStarter(rig,starterDNA(rig)),human=encodeAppearance(person)
  const draft=new SurvivorDraft({outfit:rig,human})
  const start=draft.profile,control=modifiers.find(m=>m.mirror&&m.min<0&&!m.adult)
  for(let i=1;i<=4;i++)draft.sculpt(sculpt(person,control.id,i/5,true),control.id)
  assert.equal(draft.past.length,1)
  const last=draft.profile
  const result=decodeAppearance(last.human)
  assert.equal(result.morphs[control.id],.8)
  assert.equal(result.morphs[control.mirror],.8)
  assert.equal(draft.profile.dna,undefined)
  draft.undo()
  assert.deepEqual(draft.profile,start)
  draft.redo()
  assert.deepEqual(draft.profile,last)
  draft.resetLook()
  assert.equal(draft.profile.human,undefined)
  assert.ok(draft.import(survivorCode(last),[rig]))
  assert.deepEqual(draft.profile,last)
  assert.equal(draft.import('H1bad',[rig]),false)
  assert.deepEqual(draft.profile,last)
})
test('every available modifier is reachable in expert mode, public searches never reveal optional controls',()=>{
  const all=visibleControls({mode:'Expert',adult:true,query:'',region:'All'})
  for(const {id,adult,label} of modifiers){
    assert.ok(all.some(m=>m.id===id),id)
    const results=visibleControls({mode:'Expert',query:label,region:'All'})
    assert.equal(results.some(m=>m.id===id),!adult)
  }
  assert.ok(visibleControls({mode:'Basic',region:'Body'}).some(m=>m.id==='height'))
})

test('basic tab reaches every facial region, and accepts precise signed percentages and adult years',()=>{
  const face=visibleControls({mode:'Basic',region:'Face'})
  for(const category of ['head','chin','cheek','forehead','ears'])assert.ok(face.some(m=>m.category===category))
  const eye=modifiers.find(m=>m.id==='l-eye-scale-decr-incr')
  const age=modifiers.find(m=>m.id==='age')
  assert.equal(fieldValue(eye,' -63.5% '),-.635)
  assert.equal(fieldValue(eye,'+2,5'),.025)
  assert.equal(fieldValue(age,'34'),34)
  for(const s of ['','  ','--3','1e2','Infinity','-105','102%'])assert.equal(fieldValue(eye,s),null)
  for(const s of ['18%','7','18.5','0','125'])assert.equal(fieldValue(age,s),null)
})
test('resetting a region restores both sides and hidden detail while preserving unrelated anatomy',()=>{
  const initial=fromStarter('hiker',starterDNA('hiker'))
  const [left,right]=['l-eye-bag-decr-incr','r-eye-bag-decr-incr']
  const edits={...initial,morphs:{...initial.morphs,[left]:.7,[right]:.5,height:.12}}
  const after=restoreArea(edits,initial,{mode:'Basic',region:'Eyes',adult:false,query:''})
  for(const id of [left,right])assert.equal(after.morphs[id],initial.morphs[id]??0)
  assert.equal(after.morphs.height,.12)
  assert.equal(edits.morphs[left],.7)
})
