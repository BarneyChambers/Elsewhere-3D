import test from 'node:test'
import assert from 'node:assert/strict'
import {garments} from '../src/wardrobe/catalogue.js'
import {identity,starterLook} from '../src/wardrobe/identity.js'
import {SurvivorDraft,studioIdentity} from '../src/wardrobe/studio-draft.js'
import {decodeDNA,generateDNA,fields,groups} from '../src/wardrobe/dna.js'
import {underwearField,breastField} from '../src/wardrobe/physique.js'
import {studioHTML,traitRows} from '../src/wardrobe/studio-view.js'

const rigs={hiker:'Hiker','female-mechanic':'Mechanic',fisherman:'Fisherman'}
const start={dna:generateDNA(55),outfit:'female-mechanic'}
const draft=()=>new SurvivorDraft(start,11)

test('a remembered look is limited to a valid rig and an optional survivor code',()=>{
  assert.deepEqual(starterLook({...start,seed:'Other',inventory:[1],online:true},rigs),start)
  assert.deepEqual(starterLook({outfit:'fisherman'},rigs),{outfit:'fisherman',dna:undefined})
  for(const data of [null,{},'other',{outfit:'__proto__'},{outfit:['hiker']},{outfit:'hiker',dna:'bad'},
    {outfit:'unknown',dna:start.dna}])assert.equal(starterLook(data,rigs),null)
})

test('creating a draft never edits the original rig, even after a preset and a rig change',()=>{
  const original={outfit:'hiker'}
  const d=new SurvivorDraft(original,47)
  assert.equal(d.profile.dna,generateDNA(47))
  assert(!d.edited)
  assert(!d.canUndo)
  d.choose('fisherman')
  d.physique('Stocky')
  assert(d.edited)
  assert.equal(d.profile.outfit,'fisherman')
  assert.deepEqual(original,{outfit:'hiker'})
  d.undo()
  assert.equal(d.profile.dna,generateDNA(47))
  d.undo()
  assert(!d.edited)
  assert.equal(d.profile.outfit,'hiker')
})

test('a continuous adjustment is one undo step and switching controls starts a new one',()=>{
  const d=draft()
  for(let n=10;n<=28;n++)d.trait(breastField,n)
  d.trait(28,4)
  d.end()
  d.trait(28,9)
  d.undo()
  assert.equal(d.values[28],4)
  d.undo()
  assert.equal(d.values[breastField],28)
  d.undo()
  assert.deepEqual(d.profile,start)
  d.redo()
  assert.equal(d.values[breastField],28)
  d.choose('hiker')
  assert(!d.canRedo)
  d.undo()
  assert.equal(d.profile.outfit,start.outfit)
})

test('a profile import and Undo restore both the survivor and rig, including extended codes',()=>{
  const d=draft()
  d.layer(true)
  const copy=d.profile
  assert.equal(d.values[underwearField],1)
  assert.equal(copy.dna[0],'B')
  d.trait(37,7)
  assert.equal(d.values[underwearField],0)
  d.undo()
  assert.deepEqual(d.profile,copy)
  d.layer(false)
  assert.deepEqual(d.profile,start)
  const rigs=['hiker','female-mechanic']
  assert(!d.import('bad',rigs))
  assert.deepEqual(d.profile,start)
  assert(d.import('hiker.'+copy.dna,rigs))
  assert.deepEqual(d.profile,{dna:copy.dna,outfit:'hiker'})
  d.undo()
  assert.deepEqual(d.profile,start)
  d.original()
  assert.equal(d.profile.dna,undefined)
  d.undo()
  assert.deepEqual(d.profile,start)
})

test('locks protect the same trait across sections. Section reset uses the entry profile',()=>{
  const d=draft()
  d.trait(28,9)
  d.lock(28)
  d.layer(true)
  d.physique('Heavy')
  assert.equal(d.values[28],9)
  d.random(121,'Civilian',groups.Build,1)
  assert.equal(d.values[28],9)
  d.reset(groups.Build)
  assert.equal(d.values[28],9)
  assert.equal(d.values[underwearField],1)
  d.lock(28)
  d.reset([28])
  assert.equal(d.values[28],decodeDNA(start.dna).values[28])
  d.layer(false)
  assert.deepEqual(d.profile,start)
  d.lock(1)
  d.random(78,'Punk',groups.Hair,1)
  d.random(79,'Medic',groups.Look,1)
  assert.equal(d.values[1],decodeDNA(start.dna).values[1])
})

test('studio exposes labelled navigation, accessible colour choices and matching numeric controls',()=>{
  const d=draft()
  const html=studioHTML(start,rigs)
  assert.match(html,/role="tablist"/)
  assert.match(html,/data-edit="cancel"/)
  assert.match(html,/data-edit="done"/)
  assert.match(html,/aria-label="Zoom out"/)
  assert.match(html,/aria-label="Zoom in"/)
  const rows=traitRows(d,'Build')
  for(const i of groups.Build){
    assert(rows.includes('aria-label="'+fields[i]+'"'))
    assert(rows.includes('aria-label="'+fields[i]+' value"'))
  }
  const look=traitRows(d,'Look')
  assert.match(look,/aria-label="Age"[^>]*min="18" max="81"/)
  assert.equal((look.match(/role="radiogroup"/g)||[]).length,3)
  assert.equal((look.match(/aria-checked="true"/g)||[]).length,3)
  assert(!traitRows(d,'Hair').includes('Facial hair'))
})

test('close-up inspection clears hats and glasses without changing clothing or the saved profile',()=>{
  const slots=new Set(['headwear','helmet','eyewear','faceCovering','respirator'])
  for(const seed of [19,55,103]){
    const dna=generateDNA(seed),original=identity(dna,3)
    const clear=studioIdentity(dna,3,true)
    assert.equal(clear.hasHeadgear,original.state.items.some(g=>slots.has(garments[g.id].slot)))
    if(seed===19)assert(clear.hasHeadgear)
    assert.deepEqual(clear.traits,original.traits)
    assert.deepEqual(clear.state.items,original.state.items.filter(g=>!slots.has(garments[g.id].slot)))
    assert.deepEqual(studioIdentity(dna,3,false).state,original.state)
  }
})
