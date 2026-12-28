import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decodeAppearance,encodeAppearance,generateAppearance,modifiers,populationAt} from '../Elsewhere/characters/appearance.js'
import {people,parameters} from '../tools/human/population.mjs'
import {sheetPlan} from '../tools/human/inspect/catalogue.js'
import {auditShapes} from '../tools/human/core-diagnostics.mjs'

test('a streamed page of H1 codes replays the same occupants as the visual inspector',()=>{
  const plan=sheetPlan('faces',{person:generateAppearance(237),page:2})
  const page=Array.from(people(parameters(['--seed','237','--start=60','--count','30'])))
  assert.deepEqual(page.map(x=>x.code),plan.tiles.map(({person})=>encodeAppearance(person)))
  assert.deepEqual(page.map(x=>x.index),Array.from({length:30},(_,i)=>i+60))
  assert.ok(page.every(x=>!x.person&&x.seed===decodeAppearance(x.code).seed))
})

test('region overrides, final address and chunked output retain their exact decoded identity',()=>{
  const region={climate:'cold',minAge:42,maxAge:45,diversity:.67,weights:{Medic:5,Officer:2}}
  const config={region,seed:0,start:4294967290,count:6,full:true}
  const rows=Array.from(people(config))
  assert.deepEqual(rows,[...people({...config,count:3}),...people({...config,start:4294967293,count:3})])
  assert.equal(new Set(rows.map(r=>r.seed)).size,6)
  for(const {code,person,index,profile} of rows){
    assert.equal(code,encodeAppearance(populationAt(0,index,region)))
    assert.deepEqual(decodeAppearance(code),person)
    assert.equal(person.profile,profile)
    assert.ok(person.morphs.age>=42&&person.morphs.age<=45)
    assert.ok(['Officer','Medic'].includes(profile))
    assert.equal(person.style.outer,'coat')
    assert.ok(modifiers.filter(f=>f.adult).every(f=>!Object.hasOwn(person.morphs,f.id)))
  }
})

test('invalid population options fail before the first record and huge requests stay lazy',()=>{
  for(const argv of [['--count=0'],['--seed=-1'],['--start=2.5'],['--all'],['--seed=0','--seed=1'],['--count=1e6']]){
    assert.throws(()=>people(parameters(argv)).next())
  }
  for(const changes of [{count:4294967296,start:1},{region:{minAge:14}},{region:{unknown:true}},
    {region:{weights:{Medic:0}}},{region:{weights:{Fake:5}}},{region:{palette:[]}}]){
    assert.throws(()=>people({...parameters([]),...changes}).next())
  }
  assert.equal(people(parameters(['--count=4294967296'])).next().value.index,0)
})

test('optional bank geometry stress explicitly opts in and actually varies every extension parameter',()=>{
  assert.throws(()=>auditShapes({varyPrivate:true,samples:2}),/adult/i)
  const a=auditShapes({adult:true,varyPrivate:true,samples:3})
  const b=auditShapes({adult:true,samples:3})
  assert.equal(a.variedOptional,modifiers.filter(f=>f.adult).length)
  assert.equal(b.variedOptional,0)
  assert.equal(a.invalid,0)
})

test('extreme compound edits keep the fitted torso and rear folds apart',()=>{
  for(const seed of [15,70,147,509]){
    const a=auditShapes({adult:true,varyPrivate:true,seed,intersections:true})
    assert.equal(a.crossings.count,0,'seed '+seed)
  }
})
