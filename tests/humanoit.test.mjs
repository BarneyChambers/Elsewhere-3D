import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {modifiers,generateAppearance,decodeAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {createMorph,decodeCore} from '../src/human/core.js'
import {bodyShape,bodyControls,ageCharacter,rollCharacter} from '../src/human/creator.js'
import {fromStarter} from '../src/human/editor-model.js'
import {starterDNA} from '../src/wardrobe/identity.js'
import {crowdPerson} from '../src/human/crowd.js'
import {distributionNotices} from '../tools/distribution.mjs'

const core=decodeCore(gunzipSync(readFileSync('assets/human/core.bin')))
const publicIds=new Set(modifiers.filter(m=>!m.adult).map(m=>m.id))
test('all Humanoit body controls move the actual clothed rig without a private target',()=>{
  const morph=createMorph(core)
  assert.equal(bodyControls.length,29)
  for(const {id,min,max} of bodyControls){
    const a=bodyShape({[id]:min},.5),b=bodyShape({[id]:max},.5)
    for(const key in a)assert.ok(publicIds.has(key),key)
    const before=morph.set(a).slice()
    const after=morph.set(b)
    assert.ok(after.every(Number.isFinite),id)
    assert.ok(core.vertex.some(v=>[0,1,2].some(j=>Math.abs(before[v*3+j]-after[v*3+j])>.0001)),id)
  }
})

test('starter, seeded player and infected bodies use the same native, editable controls',()=>{
  const key='measure-waist-circ-decr-incr'
  const people=['female-mechanic','fisherman','hiker'].map(outfit=>fromStarter(outfit,starterDNA(outfit)))
  for(const profile of ['Civilian','Elder','Athlete'])people.push(rollCharacter(123,profile))
  for(let rig=0;rig<4;rig++){
    const look={seed:9212,preset:1,stage:-1,items:[]}
    const person=crowdPerson(look,rig)
    const infected=crowdPerson({...look,stage:4},rig)
    assert.deepEqual(person.morphs,infected.morphs)
    assert.equal(infected.state.infection,4)
    people.push(infected)
  }
  for(const p of people){
    const code=encodeAppearance(p)
    assert.equal(encodeAppearance(decodeAppearance(code)),code)
    assert.notEqual(p.morphs[key],generateAppearance(p.seed,p.profile).morphs[key])
    assert.ok(Object.keys(p.morphs).every(id=>publicIds.has(id)))
    const original=generateAppearance(p.seed,p.profile).morphs
    const asymmetry=m=>(m['l-ear-scale-decr-incr']??0)-(m['r-ear-scale-decr-incr']??0)
    assert.ok(Math.abs(asymmetry(p.morphs)-asymmetry(original))<1e-6)
  }
})

test('relative age layers preserve authored differences and do not accumulate on reload',()=>{
  const person=rollCharacter(987)
  const initial=encodeAppearance(person)
  const old=ageCharacter(person,79)
  assert.equal(encodeAppearance(person),initial)
  assert.equal(encodeAppearance(ageCharacter(old,79)),encodeAppearance(old))
  assert.equal(encodeAppearance(ageCharacter(old,person.morphs.age)),initial)
  const cheek='l-cheek-trans-down-up',lid='r-eye-bag-decr-incr'
  const young=ageCharacter(person,20)
  assert.ok(old.morphs[cheek]<young.morphs[cheek])
  assert.ok(old.morphs[lid]>young.morphs[lid])
  assert.equal(old.style,person.style)
  assert.equal(old.state,person.state)
})

test('the standalone distribution includes the Humanoit permission notice',()=>{
  const notice=distributionNotices('game').find(([name])=>name.includes('Humanoit'))
  assert.match(notice[1],/Avetis Zakharyan and Humanoit contributors/)
  assert.match(notice[1],/Permission is hereby granted/)
})
