import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {zipSync,strToU8} from 'three/addons/libs/fflate.module.js'
import {modifiers,generateAppearance,decodeAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {createMorph,decodeCore} from '../src/human/core.js'
import {bodyShape,bodyControls,ageCharacter,rollCharacter,variation} from '../src/human/creator.js'
import {fromStarter} from '../src/human/editor-model.js'
import {bodySession,bodyFitter,builds,readBuild} from '../src/human/body-studio.js'
import {defaults} from '../src/human/humanoit/parameters.js'
import {faceControls,shapeFace,portraitControls,readFace} from '../src/human/humanoit/face.js'
import {readProject,projectSettings} from '../src/human/humanoit/project.js'
import {SurvivorDraft} from '../src/wardrobe/studio-draft.js'
import {starterDNA} from '../src/wardrobe/identity.js'
import {crowdPerson} from '../src/human/crowd.js'
import {infectedFemale} from '../src/infected-identity.js'
import {crowdControls,fitCrowdFrame} from '../src/human/humanoit/frame.js'
import {physique,crowdFrame} from '../src/wardrobe/physique.js'
import {distributionNotices} from '../tools/distribution.mjs'

const core=decodeCore(gunzipSync(readFileSync('assets/human/core.bin')))
const publicIds=new Set(modifiers.filter(m=>!m.adult).map(m=>m.id))
test('variations and relatives blend the new Humanoit donor once',()=>{
  const person=rollCharacter(349),donor=rollCharacter(1991)
  const original=encodeAppearance(person)
  for(const family of [false,true]){
    const mixed=variation(person,1991,family)
    const share=family?.35:.5
    for(const id of ['measure-waist-circ-decr-incr','l-cheek-volume-decr-incr','mouth-scale-horiz-decr-incr']){
      const expected=(person.morphs[id]??0)*(1-share)+(donor.morphs[id]??0)*share
      assert.ok(Math.abs((mixed.morphs[id]??0)-expected)<.001,id)
    }
    assert.equal(encodeAppearance(mixed),encodeAppearance(variation(person,1991,family)))
    assert.equal(encodeAppearance(person),original)
  }
})
test('distant and fitted infected share Humanoit torso controls on every pursuit rig',()=>{
  for(let model=0;model<4;model++){
    const female=infectedFemale(model),seed=5013+model
    const p=physique(seed,female)
    const recipe=crowdControls(p)
    const projected=fitCrowdFrame({...p})
    assert.deepEqual(crowdControls(projected),recipe)
    assert.notEqual(projected.waist,p.waist)
    assert.equal(crowdFrame(seed,female,1700)[1],p.waist/(female?.876:.984)-1)
    const look={seed,preset:1,stage:3,items:[]}
    const {morphs}=crowdPerson(look,model)
    const base=generateAppearance(seed).morphs
    const id='measure-waist-circ-decr-incr'
    assert.equal(morphs[id],(base[id]??0)+bodyShape(recipe,morphs.gender)[id])
  }
})
test('all Humanoit face controls move visible landmarks and preserve left-right residuals',()=>{
  assert.equal(faceControls.length,37)
  const morph=createMorph(core)
  for(const {id,target} of faceControls){
    const a=shapeFace({},{[id]:-55}),b=shapeFace({},{[id]:55})
    assert.ok(Object.keys(a).every(k=>publicIds.has(k)),id)
    assert.equal(readFace(a,{})[id],-55,id)
    if(target.mirror)assert.equal(a[target.id],a[target.mirror])
    const before=morph.set(a).slice(),after=morph.set(b)
    assert.ok(core.vertex.some(v=>[0,1,2].some(j=>Math.abs(before[v*3+j]-after[v*3+j])>.0001)),id)
  }
  const seed=812
  const shape=portraitControls(seed)
  const linked=shapeFace({'l-eye-scale-decr-incr':.08},shape)
  assert.ok(Math.abs(linked['l-eye-scale-decr-incr']-linked['r-eye-scale-decr-incr']-.08)<1e-6)
  assert.deepEqual(portraitControls(seed),shape)
  assert.notDeepEqual(portraitControls(seed+1),shape)
})
test('fitted builds round trip the controls, including coupled limb lengths',()=>{
  for(const values of [...Object.values(builds),{legLength:43,thighLength:-63,ankles:24,arch:48,footWidth:39}]){
    const settings=readBuild(bodyShape(values,.5),173)
    for(const {id} of bodyControls)assert.ok(Math.abs(settings[id]-(values[id]??defaults[id]))<=1,id)
  }
})

test('body presets and centimetre edits preserve the survivor and round trip through one gesture',()=>{
  const fitter=bodyFitter(core)
  for(const outfit of ['hiker','female-mechanic']){
    const human=encodeAppearance(fromStarter(outfit,starterDNA(outfit)))
    const start=decodeAppearance(human)
    const draft=new SurvivorDraft({human,outfit})
    const session=bodySession(start,fitter)
    const looks=new Set()
    for(const [name,recipe] of Object.entries(builds)){
      const values={...defaults,...recipe,age:session.initial.age}
      for(const height of [145,173,210]){
        const changed=session.edit({...values,height})
        assert.equal(changed.style,start.style)
        assert.equal(changed.state,start.state)
        assert.equal(changed.morphs.gender,start.morphs.gender)
        draft.sculpt(changed,'height')
        const measured=fitter.measure(decodeAppearance(draft.profile.human).morphs)
        assert.ok(Math.abs(measured-height)<.15,name+' '+height+' measured '+measured)
      }
      looks.add(draft.profile.human)
      draft.end()
      draft.undo()
      assert.equal(draft.profile.human,human)
    }
    assert.equal(looks.size,6)
    assert.equal(session.edit(session.initial),start)
    assert.equal(encodeAppearance(start),human)
  }
})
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
  assert.ok(distributionNotices('game').some(([name,text])=>name.includes('fflate')&&text.includes('Arjun Barrett')))
})

test('a local Humanoit archive and its JSON transfer only editable, public settings',async()=>{
  const doc={version:3,engine:'momentum',preset:'neutral',targets:{height:183,frame:31,legLength:-18,cupsize:1},
    head:{values:{browDepth:-20,cheekVolume:66,earAngle:31,unknown:1}},detail:{age:44},look:{top:'none'},
    attachments:{body:'ignored'},pose:'sitting'}
  const bytes=strToU8(JSON.stringify(doc))
  const archive=zipSync({'project.json':bytes,'assets/mesh':strToU8('ignored')})
  const settings=await readProject(new Blob([archive]))
  assert.deepEqual(settings,await readProject(new Blob([bytes])))
  assert.equal(settings.bodyCount,29)
  assert.equal(settings.faceCount,3)
  assert.deepEqual(settings.values,{...defaults,height:183,frame:31,legLength:-18,browDepth:-20,cheekVolume:66,earAngle:31,age:44})
  const person=rollCharacter(622)
  const session=bodySession(person,bodyFitter(core))
  const fitted=session.edit({...session.initial,...settings.values})
  assert.equal(fitted.morphs.age,44)
  assert.equal(fitted.style,person.style)
  assert.equal(fitted.state,person.state)
  assert.equal(fitted.morphs.cupsize,undefined)
  assert.notEqual(encodeAppearance(fitted),encodeAppearance(person))
})

test('MetaHuman pins fit a partial recipe while unsupported or broken projects leave the draft alone',async()=>{
  const doc={version:3,engine:'epic',targets:{0:173,1:110,4:81,28:-1.2,29:.6}}
  const {values}=projectSettings(doc)
  assert.deepEqual(values,{height:173,chest:50,waist:0,frame:60,muscle:39})
  for(const invalid of [{},null,{...doc,version:4},{...doc,engine:'unrecognised'},{...doc,targets:{}},
    {...doc,targets:{0:NaN}},{...doc,targets:{0:'174'}},{...doc,detail:{age:3}},
    {...doc,head:{values:{eyeSize:1e5}}},{...doc,engine:'momentum',targets:{waist:-101}}])
    assert.throws(()=>projectSettings(invalid))
  for(const input of [new Blob(),new Blob(['PK']),new Blob(['bad JSON']),new Blob([zipSync({'other.json':strToU8('{}')})]),
    new Blob([zipSync({'project.json':new Uint8Array(2700001)})]),{size:256000001}])
    await assert.rejects(readProject(input),/Humanoit|humanoit/)
})
