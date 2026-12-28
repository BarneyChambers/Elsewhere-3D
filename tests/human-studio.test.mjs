import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeAppearance,encodeAppearance,modifiers} from '../Elsewhere/characters/appearance.js'
import {SurvivorDraft} from '../src/wardrobe/studio-draft.js'
import {survivorCode,starterDNA} from '../src/wardrobe/identity.js'
import {gearItems} from '../src/human/gear.js'
import {humanStyle} from '../src/human/wardrobe.js'
import {fittingGear,gearChoices,turnForGear,fittingStyle,fromStarter,sculpt,visibleControls,fieldValue,restoreArea} from '../src/human/editor-model.js'

test('studio equipment uses real wardrobe pieces and stays independent of the share code',()=>{
  const source=fromStarter('female-mechanic',starterDNA('female-mechanic'))
  const saved=encodeAppearance(source)
  assert.equal(gearChoices[0],'None')
  for(const name of ['None','toString','Constructor','Unknown'])assert.equal(fittingGear(name,source.seed,-1),undefined)
  assert.equal(turnForGear('Daypack'),true)
  assert.equal(turnForGear('Heavy armour'),false)
  for(const name of gearChoices.slice(1)){
    const clean=fittingGear(name,source.seed,-1),infected=fittingGear(name,source.seed,5)
    assert.ok(clean.items.length>0,name)
    assert.deepEqual(clean,fittingGear(name,source.seed,-1))
    assert.equal(clean.stage,-1)
    assert.equal(infected.stage,5)
    assert.equal(gearItems(clean).length,clean.items.length,name)
    assert.deepEqual(infected.items.map(item=>item.id),clean.items.map(item=>item.id))
    assert.deepEqual([humanStyle(source.style,clean).top,humanStyle(source.style,clean).bottom],
      [source.style.top,source.style.bottom])
    assert.equal(encodeAppearance(source),saved)
  }
  assert.deepEqual(fittingGear('Daypack',source.seed,-1).items.map(item=>item.id),['daypack'])
  assert.ok(fittingGear('Heavy armour',source.seed,-1).items.some(item=>item.id==='heavyPlate'))
})

test('covered preview layers preserve saved clothing, colours and body settings',()=>{
  const source=Object.freeze(fromStarter('hiker',starterDNA('hiker')).style)
  assert.equal(fittingStyle(source,'Outfit'),source)
  for(const [name,top,bottom] of [['Fitted base','none','none'],['Sports set','vest','shorts'],['Full length','longshirt','pants']]){
    const preview=fittingStyle(source,name)
    assert.equal(preview.top,top)
    assert.equal(preview.bottom,bottom)
    assert.equal(preview.outer,'none')
    assert.equal(preview.hat,'none')
    assert.equal(preview.feet,'none')
    assert.equal(preview.underwearColor,source.underwearColor)
    assert.equal(preview.hair,source.hair)
    assert.equal(preview.irisLeft,source.irisLeft)
    assert.equal(source.outer,'jacket')
  }
  assert.equal(fittingStyle(source,'Unknown'),source)
})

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

test('a saved look and complete reset keep starter, classic fallback and H1 together in history',()=>{
  const outfit='hiker',rigs=[outfit,'fisherman']
  const base={outfit,human:encodeAppearance(fromStarter(outfit,starterDNA(outfit)))}
  const next={outfit:rigs[1],dna:starterDNA(rigs[1]),human:encodeAppearance(fromStarter(rigs[1],starterDNA(rigs[1])))}
  const draft=new SurvivorDraft(base)
  assert.ok(draft.import(survivorCode(next),rigs))
  assert.equal(draft.shareCode(true),survivorCode(next))
  draft.restoreDetailed(base.human)
  assert.equal(draft.edited,false)
  assert.deepEqual(draft.profile,draft.initial)
  draft.undo()
  assert.deepEqual(draft.profile,next)
  draft.redo()
  assert.equal(draft.edited,false)
  assert.ok(draft.loadFavourite(survivorCode(next),rigs))
  assert.deepEqual(draft.profile,next)
  assert.ok(draft.loadFavourite(base.human,rigs))
  assert.equal(draft.profile.dna,next.dna)
  assert.equal(draft.profile.outfit,rigs[1])
  assert.equal(draft.profile.human,base.human)
  const old=draft.profile
  for(const code of ['bad',next.dna,'unknown.'+base.human,'__proto__.'+base.human]){
    assert.equal(draft.loadFavourite(code,rigs),false)
    assert.equal(draft.profile,old)
  }
})

test('the default share code excludes local anatomy and symptoms without changing the saved profile',()=>{
  const outfit='hiker',dna=starterDNA(outfit)
  const person=fromStarter(outfit,dna)
  person.morphs.cupsize=.96
  person.morphs.firmness=.22
  person.morphs.height=.27
  person.state.blood=.5
  const human=encodeAppearance(person),draft=new SurvivorDraft({human,dna,outfit})
  const full=survivorCode({human,dna,outfit})
  assert.equal(draft.shareCode(true),full)
  const code=draft.shareCode()
  assert.notEqual(code,full)
  const clean=decodeAppearance(code.split('.').at(-1))
  assert.equal(clean.morphs.height,.27)
  assert.equal(clean.morphs.cupsize,undefined)
  assert.equal(clean.morphs.firmness,undefined)
  assert.equal(clean.state.blood,0)
  assert.equal(draft.edited,false)
  assert.equal(draft.profile.human,human)
  assert.equal(draft.shareCode(true),full)
  assert.equal(new SurvivorDraft({outfit}).shareCode(),outfit+'.'+dna)
})
