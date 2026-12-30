import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID,World} from '../Elsewhere/src/index.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {showcaseSeed,seedRequest,submitSeed,compileStart} from '../src/world-depth/start.js'
import {submitWorldField,launchDraft} from '../src/load-control.js'
import {runId} from '../src/saves.js'
import {panel} from '../src/panels.js'
import {standardRules} from '../src/world-rules.js'

function setup(mode='explore',seed='Old world'){
  const link={seed,point:[14,-8]}
  return {panelId:'new',fitting:{mount(){}},outfit:'female-mechanic',rememberLook:true,
    mode,link,seed,point:link.point,testKit:false,rules:{...standardRules,learning:2},siege:mode==='horde'}
}

test('examples, typed identifiers and worker keys agree on the exact UTF-16 text',()=>{
  const keys=new Set()
  for(const text of ['0','00',showcaseSeed,'constructor','A'.repeat(80),'🚉'.repeat(40),
    'é','e\u0301','high\ud800','high\\ud800','\udfff','a\0b','a\tb']){
    const expected={seed:text,planKey:viewWorldKey(text)}
    const field={value:'Earlier'}
    const entry=submitSeed(field,x=>x,text)
    assert.equal(field.value,text)
    assert.deepEqual(entry,expected)
    assert.deepEqual(submitSeed({value:text},x=>x),entry)
    assert.deepEqual(seedRequest(text,entry.planKey),entry)
    assert.ok(Object.isFrozen(entry))
    assert.ok(!keys.has(entry.planKey))
    keys.add(entry.planKey)
  }
})

test('invalid input and a lossy field cannot start or silently reroll a world',()=>{
  const app=setup(),before=launchDraft(app,app.seed)
  for(const value of [' a','a ','\r','a\nb','X'.repeat(81),'🚉'.repeat(41),null,0,{},['0']]){
    assert.throws(()=>submitWorldField(app,{value}),{code:'invalid_seed'})
    assert.deepEqual(launchDraft(app,app.seed),before)
  }
  const field={get value(){return this.text},set value(v){this.text=v.replace(/\0/g,'')},text:'Original'}
  assert.throws(()=>submitWorldField(app,field,'a\0b'),{code:'invalid_entry'})
  assert.equal(field.value,'Original')
  assert.deepEqual(launchDraft(app,app.seed),before)
  assert.throws(()=>seedRequest('0',viewWorldKey('00')),{code:'world_mismatch'})
})

test('the ordinary blank field still rolls one seed and cancellation remembers it',()=>{
  const app=setup(),field={value:''}
  const run=submitWorldField(app,field)
  assert.ok(run.seed)
  assert.equal(field.value,run.seed)
  assert.equal(run.point,null)
  assert.deepEqual(submitWorldField(app,field),run)
  assert.equal(launchDraft(app,run.seed).seed,run.seed)
})

test('replacing an invite always removes the pin, including a link to the example itself',()=>{
  const ordinary=setup()
  assert.equal(submitWorldField(ordinary,{value:ordinary.seed}).point,ordinary.link.point)
  assert.equal(submitWorldField(ordinary,{value:'00'}).point,null)
  for(const mode of ['explore','survival','horde']){
    const app=setup(mode,showcaseSeed),typed=setup(mode)
    Object.assign(app,{unconfirmedLink:'broken',exactSeed:true})
    const field={value:'broken'}
    const run=submitWorldField(app,field,showcaseSeed)
    assert.deepEqual(run,submitWorldField(typed,{value:showcaseSeed}))
    assert.equal(field.value,showcaseSeed)
    assert.equal(app.unconfirmedLink,null)
    assert.equal(app.exactSeed,true)
    assert.equal(run.point,null)
    const draft=launchDraft(app,run.seed)
    assert.deepEqual(draft,launchDraft(typed,run.seed))
    assert.equal(draft.link,null)
    assert.equal(draft.mode,mode)
    assert.equal(draft.outfit,'female-mechanic')
    assert.equal(draft.testKit,false)
    assert.equal(draft.rules.learning,2)
    assert.equal(runId({...run,nonce:7}),runId({seed:showcaseSeed,mode,nonce:7}))
  }
})

test('only the local, unpinned new game form offers a single example button',t=>{
  const host={querySelectorAll:()=>[]}
  const prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{
    if(prior)Object.defineProperty(globalThis,'document',prior)
    else delete globalThis.document
  })
  for(const mode of ['survival','explore','horde']){
    const app=setup(mode)
    panel(app)
    assert.equal(host.innerHTML.split('data-do="showcase"').length,2)
    assert.ok(host.innerHTML.includes('Start in '+showcaseSeed))
    assert.ok(host.innerHTML.includes('data-do="begin"'))
    panel({...app,online:{}})
    assert.ok(!host.innerHTML.includes('data-do="showcase"'))
  }
})

test('no progress reads or writes before the world owner supplies actual placements',()=>{
  const seed='0',world=new World(seed,{cacheScale:.04}),request=seedRequest(seed)
  const session=new Proxy({},{get(){assert.fail('read session')},set(){assert.fail('wrote session')}})
  assert.throws(()=>compileStart(request,world,session),{code:'missing_required_role',role:'DS01'})
  for(const key of ['point','mode','manifest','gear','premium'])
    assert.throws(()=>compileStart({...request,[key]:true},world,session),{code:'invalid_entry'})
  assert.throws(()=>compileStart(seedRequest('00'),world,session),{code:'world_mismatch',field:'world.seed'})
  assert.throws(()=>compileStart({...request,planKey:'bad'},world,session),{code:'world_mismatch',field:'planKey'})
  assert.throws(()=>compileStart(request,{seed,generatorId:GENERATOR_ID+'-other'},session),{code:'world_mismatch',field:'generatorId'})
})
