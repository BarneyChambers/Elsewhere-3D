import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import test from 'node:test'
import {allocate,discover,select} from '../tools/test-shards.mjs'

test('file costs spread long jobs and never filter new or renamed tests',()=>{
  const files=['z','a','b','c','d','e','f','new']
  const costs={z:100,a:10,b:50,c:4,d:15,e:5,f:20,removed:90}
  const plan=allocate(files,2,costs)
  assert.deepEqual(plan,allocate([...files].reverse(),2,costs))
  assert.deepEqual(plan.map(group=>group[0]),['z','b'])
  assert.deepEqual(plan.flat().sort(),files.sort())
  const uneven=allocate(files,2,costs,[1e4,1])
  assert.equal(uneven[0].length,1)
  assert.deepEqual(uneven.flat().sort(),files)
  assert.throws(()=>allocate(['a','a'],1,costs),/duplicate/)
  for(const spec of ['0/2','1/0','3/2','1/9','a/2','1/2/3']){
    assert.throws(()=>select(files,spec,costs),/shard/)
  }
})

test('the CI matrix runs every game test exactly once, including files without recorded timings',()=>{
  const files=discover('game')
  const actual=Array.from({length:16},(_,i)=>select(files,`${i+1}/16`))
  assert.ok(actual.every(group=>group.length>0))
  const expected=readdirSync(new URL('./',import.meta.url)).filter(f=>f.endsWith('.test.mjs')).map(f=>'tests/'+f)
  assert.deepEqual(actual.flat().sort(),expected.sort())
  assert.throws(()=>discover('unknown'),/suite/)
})

test('production-only installs still exercise the atlas, AAT and all original game checks',()=>{
  const files=discover('production')
  const actual=[1,2,3].flatMap(i=>select(files,`${i}/3`))
  const game='architecture-integration architecture-pixels residential-views workplace-views occupied-floors indoor-actions pocket-doors '+
    'highway-stops workplaces installed-geometry field-visits compact-homes shared-homes gallery flight-rooms '+
    'fixture-lighting floor-finishes desk-objects counter-space'
  const expected=['Elsewhere/tests/fabric.test.js','Elsewhere/tests/dwellings.test.js',
    ...game.split(' ').map(f=>'tests/'+f+'.test.mjs'),
    ...discover('game').filter(f=>f.startsWith('tests/aat-'))]
  assert.deepEqual(actual.sort(),expected.sort())
})

test('CI preserves the scheduled order in both reports and fails on a failing child',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'shard-fixture-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  mkdirSync(join(cwd,'tests'))
  const files=['zeta','alpha'].map(name=>'tests/'+name+'.test.mjs')
  for(const [i,path] of files.entries()){
    writeFileSync(join(cwd,path),`import test from 'node:test'
      test('case-${i}',()=>{${i===1?'throw Error("expected error")':''}})`)
  }
  const env={...process.env}
  delete env.NODE_TEST_CONTEXT
  const tool=fileURLToPath(new URL('../tools/ci-tests.mjs',import.meta.url))
  const child=spawnSync(process.execPath,[tool,'report.xml',...files],{cwd,env,encoding:'utf8'})
  assert.equal(child.status,1,child.stderr)
  assert.match(child.stdout,/case-0[\s\S]*case-1[\s\S]*expected error/)
  const xml=readFileSync(join(cwd,'report.xml'),'utf8')
  assert.match(xml,/name="case-0"[\s\S]*zeta\.test\.mjs[\s\S]*name="case-1"[\s\S]*alpha\.test\.mjs[\s\S]*<failure/)
  assert.match(xml,/<\/testsuites>\s*$/)
  const passing=spawnSync(process.execPath,[tool,'pass.xml',files[0]],{cwd,env,encoding:'utf8'})
  assert.equal(passing.status,0,passing.stderr)
  assert.match(readFileSync(join(cwd,'pass.xml'),'utf8'),/case-0/)
})
