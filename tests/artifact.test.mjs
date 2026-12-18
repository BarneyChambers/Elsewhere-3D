import test from 'node:test'
import assert from 'node:assert/strict'
import {inventory,sha256} from '../Elsewhere/tools/artifact.mjs'
import {checkAssets,buildLabel,checkCompatibility} from '../tools/release.mjs'

test('a release refuses missing, changed or extra art, even if it has a plausible filename',()=>{
  const a=['assets/house.webp',Buffer.from('image')],b=['assets/jacket.webp',Buffer.from('coat')]
  const known={'assets/house.webp':sha256(a[1]),'assets/jacket.webp':sha256(b[1])}
  assert.equal(checkAssets([b,a],known),inventory([a,b]))
  assert.throws(()=>checkAssets([a],known),/missing.*jacket/i)
  assert.throws(()=>checkAssets([a,b,['assets/test.webp',a[1]]],known),/unexpected.*test.webp/i)
  assert.throws(()=>checkAssets([b,[a[0],b[1]]],known),/changed.*house/i)
})
test('support labels distinguish revisions and partial builds without local paths',()=>{
  const label=buildLabel({version:'1.2.3',channel:'offline',source:'f'.repeat(40),atlas:'0'.repeat(40),
    build:'b'.repeat(64),generator:'c'.repeat(64),format:'elsewhere3d/2'})
  for(const field of ['offline','1.2.3','ffffffffffff','000000000000','bbbbbbbbbbbb','cccccccccccc','elsewhere3d/2'])
    assert.ok(label.includes(field))
  assert.match(buildLabel({source:'archive',atlas:'archive',generator:'f',build:'a',version:'1',channel:'offline',format:'save'}),/archive/)
})

test('unreviewed worlds, codecs or migration behaviour block the build',()=>{
  const signed=checkCompatibility()
  for(const key of ['generator','format','worldFormat','previous','local','review'])
    assert.throws(()=>checkCompatibility({...signed,[key]:key==='review'?' ':'changed'}),/compatibility/)
})
