import {gzipSync,gunzipSync} from 'node:zlib'
import {pack} from '../tools/offline-pack.mjs'
import {readFileSync} from 'node:fs'
import {inspectAsset} from '../tools/asset-formats.mjs'
import {reviewsFor} from '../tools/asset-review.mjs'
import {distributionNotices,checkBundle,checkEntrypoints} from '../tools/distribution.mjs'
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

const bytes=path=>readFileSync(new URL('../'+path,import.meta.url))

test('the release inventory includes all recorded dialogue, offsets and credits',()=>{
  const assets=JSON.parse(bytes('tools/runtime-assets.json'))
  const calls=JSON.parse(bytes('assets/audio/calls.json'))
  const files=new Set(['calls.json','credits.txt'])
  for(const takes of Object.values(calls))for(const [bank] of takes)files.add(bank+'.mp3')
  assert.ok(files.has('calls.mp3'))
  for(const name of files){
    const path='assets/audio/'+name,data=bytes(path)
    assert.equal(sha256(data),assets[path],path)
    assert.ok(inspectAsset(path,data))
  }
})

test('the fitted character textures meet import limits and match their UV maps and art records',()=>{
  const {generatedArtwork}=JSON.parse(bytes('docs/Character-provenance.json'))
  const manifest=JSON.parse(bytes('tools/runtime-assets.json'))
  for(const [name,w,h] of [['dermis',1774,1774],['fabric',3072,2048]]){
    const path='assets/'+name+'.webp',data=bytes(path)
    const {width,height}=inspectAsset(path,data)
    assert.deepEqual([width,height],[w,h])
    const digest=sha256(data)
    assert.equal(manifest[path],digest)
    assert.equal(generatedArtwork.find(item=>item.path===path)?.sha256,digest)
  }
})

test('a missing, oversized or damaged input reports its processed path and failing contract',()=>{
  const pack='assets/gear/pack.glb',model=bytes(pack)
  assert.ok(inspectAsset(pack,model).triangles>0)
  const start=model.readUInt32LE(12)+20
  const doc=JSON.parse(model.toString('utf8',20,start))
  const a=doc.accessors[doc.meshes[0].primitives[0].attributes.POSITION]
  model.writeFloatLE(NaN,start+8+(doc.bufferViews[a.bufferView].byteOffset||0)+(a.byteOffset||0))
  assert.throws(()=>inspectAsset(pack,model),/pack.glb.*non-finite/)
  assert.throws(()=>inspectAsset('assets/wildlife/bat.bin',Buffer.alloc(16)),/bat.bin.*header/)
  assert.throws(()=>inspectAsset('assets/brick.webp',Buffer.alloc(1024**2+1)),/brick.webp.*budget/)
  assert.throws(()=>inspectAsset('assets/postcards/x.json',Buffer.from('{"mode":"broken"}')),/postcard location/)
  assert.equal(inspectAsset('assets/postcards/camp.json',bytes('assets/postcards/camp.json')).format,'json')
  assert.throws(()=>inspectAsset('assets/audio/music.mp3',Buffer.alloc(30)),/music.mp3.*ID3/)
})

test('review rejection and approval bind only to exact processed bytes',()=>{
  const row={path:'assets/brick.webp',sha256:'a'.repeat(64)}
  const entry={...row,reviewer:'test reviewer',date:'2026-01-01',evidence:'test reference',status:'approved'}
  const bad={...row,sha256:'b'.repeat(64)}
  assert.equal(reviewsFor(bad,[entry]).status,'pending')
  const history=[entry,{...entry,...bad,status:'rejected'}]
  assert.throws(()=>reviewsFor(bad,history),/Rejected asset.*brick/)
  assert.equal(reviewsFor(row,history).status,'approved')
  assert.throws(()=>reviewsFor(row,[{...entry,evidence:''}]),/Invalid review/)
})

test('offline credits cover all six game font families, libraries, recordings and the atlas',()=>{
  const entries=distributionNotices('game')
  assert.equal(entries.filter(([id])=>id.startsWith('@fontsource/')).length,6)
  for(const name of ['three','earcut','Sound and music','Characters and motion','Delaunator','OpenStreetMap Carto'])
    assert.ok(entries.some(([id,body])=>id.startsWith(name)&&body.length>100),name)
  assert.equal(entries.find(([id])=>id==='Sound and music')[1],bytes('assets/audio/credits.txt').toString())
})

test('unreviewed launch options, capture hooks, diagnostic output and executable blocks fail release',()=>{
  const source=bytes('src/main.js').toString()
  const links=bytes('src/location.js').toString()
  checkEntrypoints(source,links)
  assert.throws(()=>checkEntrypoints(source.replace('readSiege(location.search)','null'),links),/Stale launch control siege/)
  assert.throws(()=>checkEntrypoints(source,links.replace("'siege'","'other'")),/Stale launch control siege/)
  assert.throws(()=>checkEntrypoints(source+"\nparams.get('siege')",links),/Unreviewed/)
  assert.throws(()=>checkEntrypoints(source+"\nparams.get('new-debug-flag')",links),/Unreviewed/)
  assert.throws(()=>checkEntrypoints(source+'\nparams.has(dynamic)',links),/Unreviewed/)
  const names='build release art trips formations buildings districts images rigs townspeople crowd human gear animals scenery audio raster tailor worker atlas'
  const prefix=names.split(' ').map(n=>'<script type="application/json" data-payload="'+n+'">{}</script>').join('')
  const html=prefix+'<script>window.__THREE__=1</script>'
  checkBundle(html)
  for(const extra of ['<script>extra()</script>','window.__test_capture','light-report','sourceMappingURL=test.map'])
    assert.throws(()=>checkBundle(html+extra))
})

test('offline gzip is OS-neutral and retains compressed content, checksum and source bytes',()=>{
  for(const source of [Buffer.alloc(0),Buffer.from('Café • 街道'),Buffer.from(Array.from({length:4096},(_,i)=>i%256))]){
    for(const level of [6,8]){
      const native=gzipSync(source,{level}),bytes=Buffer.from(pack(source,level),'base64')
      assert.equal(bytes[9],255)
      assert.deepEqual(bytes.subarray(0,9),native.subarray(0,9))
      assert.deepEqual(bytes.subarray(10),native.subarray(10))
      assert.deepEqual(gunzipSync(bytes),source)
    }
  }
})
