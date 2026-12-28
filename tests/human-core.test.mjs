import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {modifiers,encodeAppearance,decodeAppearance} from '../Elsewhere/characters/appearance.js'
import {generateAppearance} from '../Elsewhere/characters/population.js'
import {decodeCore,createMorph} from '../src/human/core.js'
import {sourceTable,revision} from '../tools/human/core-parameters.mjs'

const manifest=JSON.parse(readFileSync('docs/Human-core.json'))
const load=name=>readFileSync('assets/human/'+name+'.bin')
const bytes=gunzipSync(load('core')),optional=gunzipSync(load('core-adult'))
const core=decodeCore(bytes,optional)
const bodyVertices=new Set(core.vertex)
const maxDelta=(a,b)=>{
  let delta=0
  for(const i of bodyVertices)for(let j=i*3;j<i*3+3;j++)delta=Math.max(delta,Math.abs(a[j]-b[j]))
  return delta
}

test('all pinned graphical inputs carry provenance and all runtime tables agree with atlas',()=>{
  assert.equal(core.revision,revision)
  assert.equal(manifest.revision,revision)
  assert.equal(manifest.license,'CC0-1.0')
  assert.equal(sourceTable(modifiers),readFileSync('Elsewhere/characters/modifiers.js','utf8').replace(/\r\n/g,'\n'))
  assert.deepEqual(core.modifiers,modifiers)
  assert.equal(core.modifiers.length,manifest.parameters)
  assert.equal(core.base.length,manifest.vertices*3)
  assert.equal(core.vertex.length,manifest.renderVertices)
  assert.equal(core.uv.length,core.vertex.length*2)
  assert.ok(core.vertex.length>bodyVertices.size)
  for(const [name,pack] of Object.entries(manifest.packs)){
    const bytes=load(name)
    assert.equal(bytes[9],255)
    assert.equal(pack.sha256,createHash('sha256').update(bytes).digest('hex'))
    assert.equal(pack.rawBytes,gunzipSync(bytes).length)
  }
  const sources=Object.entries(manifest.sources)
  for(const [name,source] of sources){
    assert.match(name,/^src\/mpfb\/data\/(?:3dobjs\/base\.obj|targets\/.+\.(?:target\.gz|json))$/)
    assert.doesNotMatch(name,/baby|child/)
    assert.equal(source.license,manifest.license)
    assert.match(source.sha256,/^[0-9a-f]{64}$/)
    if(source.pack)assert.ok(source.slot>=0&&source.slot<manifest.packs[source.pack].uniqueTargets)
  }
  assert.equal(sources.filter(([,s])=>s.modifier).length,manifest.detailTargets)
  assert.equal(core.macro.length,manifest.macroTargets)
  assert.equal(core.expressive.length,manifest.expressionTargets)
  for(const c of modifiers)if(c.mirror){
    const other=modifiers.find(m=>m.id===c.mirror)
    assert.equal(other.mirror,c.id)
    assert.notEqual(other.side,c.side)
  }
})

test('each signed control changes visible coordinates and exact reset does not depend on edit order',()=>{
  const m=createMorph(core),neutral=m.bake()
  for(const {id,min,max,default:initial} of core.modifiers)for(const end of [min,max])if(end!==initial){
    const changed=m.set({[id]:end})
    assert.ok(maxDelta(changed,neutral)>1e-6,id+' '+end)
  }
  assert.deepEqual(m.set({}),neutral)
  const face={'l-eye-scale-decr-incr':.4,'nose-scale-horiz-decr-incr':-.3}
  const a=m.set(face).slice()
  assert.ok(m.changedCount>0&&m.changedCount<2000)
  assert.deepEqual(m.set(face),a)
  assert.equal(m.changedCount,0)
  for(let i=1;i<100;i++)m.set({'l-eye-scale-decr-incr':Math.sin(i)})
  assert.deepEqual(m.set(Object.fromEntries(Object.entries(face).reverse())),a)
})

test('adult pack can be omitted, does not change defaults and ignores non-adult input',()=>{
  const basic=decodeCore(bytes),simple=createMorph(basic),full=createMorph(core)
  assert.equal(basic.adult,false)
  assert.ok(basic.modifiers.every(m=>!m.adult))
  const values=Object.fromEntries(modifiers.filter(m=>m.adult).map(m=>[m.id,m.max]))
  const neutral=simple.bake()
  assert.deepEqual(simple.set(values),neutral)
  assert.deepEqual(full.positions,neutral)
  assert.deepEqual(full.set({...values,age:17}),simple.set({age:18}))
  assert.deepEqual(full.set({...values,age:NaN}),neutral)
  assert.ok(maxDelta(full.set({...values,age:30}),neutral)>.001)
  assert.deepEqual(full.set({height:NaN,muscle:'bad',weight:Infinity}),neutral)
})

test('all expression families compose over baked anatomy without mutating it',()=>{
  const m=createMorph(core)
  m.set(generateAppearance(811).morphs)
  const baked=m.bake()
  for(const name of core.expressions)assert.ok(maxDelta(m.pose({[name]:.85}),baked)>.00001,name)
  assert.deepEqual(m.positions,baked)
  assert.deepEqual(m.pose({}),baked)
  const newFace=m.set(generateAppearance(450).morphs).slice()
  assert.deepEqual(m.pose({}),newFace)
  assert.ok(maxDelta(m.pose({'eye-right-closure':1,'mouth-open':.68}),newFace)>.002)
  assert.deepEqual(m.bake(),newFace)
})

test('atlas appearance codes reconstruct the same mesh and profile weights remain bounded',()=>{
  const m=createMorph(core)
  for(const seed of [0,1,17,355,20261228,0xffffffff]){
    const person=generateAppearance(seed),restored=decodeAppearance(encodeAppearance(person))
    const face=m.set(person.morphs).slice()
    assert.deepEqual(m.set(restored.morphs),face)
  }
  const zero=m.set({african:0,asian:0,caucasian:0}).slice()
  assert.deepEqual(m.set({}),zero)
  m.set({'head-square':1,'head-round':1})
  assert.equal(m.value('head-square'),.5)
})

test('decoding rejects corrupted, mixed and truncated banks and never mutates input views',()=>{
  const original=bytes.slice(0,1024).toString('hex')
  assert.throws(()=>decodeCore(optional))
  assert.throws(()=>decodeCore(bytes,bytes))
  assert.throws(()=>decodeCore(bytes.subarray(0,-16)))
  assert.throws(()=>decodeCore(bytes.subarray(1)))
  assert.throws(()=>decodeCore(bytes,optional.subarray(0,-1)))
  const wrapped=new Uint8Array(bytes.length+3)
  wrapped.set(bytes,3)
  assert.deepEqual(decodeCore(wrapped.subarray(3)).base,core.base)
  assert.equal(bytes.slice(0,1024).toString('hex'),original)
})

test('the optional regional macro grid leaves head, hands and feet fixed at every corner',()=>{
  for(const {slot,parts} of core.macro){
    if(!parts.some(p=>p.endsWith('cup')))continue
    const {ids}=core.targets[slot]
    assert.ok(ids.length<4000,parts.join('-')+' displaced '+ids.length+' vertices')
    for(const i of ids)if(bodyVertices.has(i)){
      assert.ok(core.base[i*3+1]<.64&&core.base[i*3+1]>.08&&Math.abs(core.base[i*3])<.33,parts.join('-')+' moved '+i)
    }
  }
  const corrections=Object.values(manifest.sources).filter(s=>s.repair)
  assert.equal(corrections.length,1)
  assert.equal(corrections[0].repair.originalRows,19156)
  assert.ok(corrections[0].repair.inputs.every(name=>manifest.sources[name].pack==='core-adult'))
})

test('a guarded torso edit remains deterministic through unaffected edits, reload, nested fits and undo',()=>{
  const m=createMorph(core),other=createMorph(core)
  const q={gender:0,cupsize:1,firmness:0,'breast-trans-down-up':-1,'breast-dist-decr-incr':-1}
  const p=m.set(q).slice(),scale=m.torsoScale
  assert.ok(scale>0&&scale<1)
  for(const delta of [.6,0,-.5]){
    const next={...q,'nose-scale-horiz-decr-incr':delta}
    other.set(next)
    assert.deepEqual(m.set(next),other.bake())
    assert.equal(m.torsoScale,scale)
    assert.ok(m.changedCount<2000)
    assert.deepEqual(other.set({height:.94,age:65,...next}),m.set({height:.94,age:65,...next}))
    m.set(q)
    assert.deepEqual(m.positions,p)
    assert.equal(m.torsoScale,scale)
  }
  assert.deepEqual(m.set({gender:0}),createMorph(decodeCore(bytes)).set({gender:0}))
  assert.equal(m.torsoScale,1)
  assert.deepEqual(m.set(q),p)
  m.set(q)
  assert.equal(m.changedCount,0)
})

test('hashed box query agrees with a separate grid scan including adjacent, large and separated pairs',async()=>{
  const {surfaceQuery}=await import('../src/human/folds.js')
  const {crossings}=await import('../tools/human/core-diagnostics.mjs')
  const faces=Uint16Array.from([0,1,2,3,4,5,0,2,6])
  const query=surfaceQuery(faces)
  for(const size of [1,.015]){
    for(const distance of [.1,1.5,-.2,.5]){
      const p=Float32Array.from([0,0,0,1,0,0,0,1,0,distance,.15,-1,distance,.15,1,distance,.2,0,-1,0,1],v=>v*size)
      assert.equal(query(p),crossings(p,faces).count>0)
      assert.equal(query(p,new Uint8Array([1,0,1])),false)
    }
  }
})
