import {test} from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,symlinkSync,writeFileSync}
  from 'node:fs'
import {basename,dirname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {recipe,runJobs} from '../tools/human/compile-cache.mjs'
import {digest,localPath,lockSystem,prepareSystem,verifySystem} from '../tools/human/compile-inputs.mjs'

function scratch(t){
  const parent=resolve(tmpdir()),dir=mkdtempSync(join(parent,'hm08-compiler-'))
  t.after(()=>{
    if(dirname(dir)===parent&&basename(dir).startsWith('hm08-compiler-'))rmSync(dir,{recursive:true})
  })
  return dir
}
const step=(id,source='original')=>({
  id,inputs:{source},files:[id+'.bin'],
  build:()=>({[id+'.bin']:Buffer.from(source)})
})
const states=rows=>rows.map(row=>row.status)

test('unchanged jobs reuse matching bytes and invalidation is local to a recipe or damaged output',async t=>{
  const root=scratch(t),steps=[step('core'),step('rig'),step('outfit')]
  assert.deepEqual(states(await runJobs(root,steps)),['updated','updated','updated'])
  const path=join(root,'rig.bin'),start=statSync(path).mtimeMs
  assert.deepEqual(states(await runJobs(root,steps)),['reused','reused','reused'])
  steps[0]=step('core','new')
  assert.deepEqual(states(await runJobs(root,steps)),['updated','reused','reused'])
  assert.equal(readFileSync(join(root,'core.bin'),'utf8'),'new')
  writeFileSync(join(root,'outfit.bin'),'edited')
  assert.deepEqual(states(await runJobs(root,steps)),['reused','reused','updated'])
  assert.deepEqual(states(await runJobs(root,steps,{force:true})),['unchanged','unchanged','unchanged'])
  assert.equal(statSync(path).mtimeMs,start)
})

test('strict checks always rebuild and never write, even with a forged local cache',async t=>{
  const root=scratch(t),jobs=[step('rig')],file=join(root,'rig.bin'),cache=join(root,'.cache/human-compiler.json')
  await assert.rejects(runJobs(root,jobs,{check:true}),/Stale human outputs/)
  assert.deepEqual(readdirSync(root),[])
  await runJobs(root,jobs)
  assert.deepEqual(states(await runJobs(root,jobs,{check:true})),['verified'])
  const data=JSON.parse(readFileSync(cache))
  writeFileSync(file,'wrong')
  data.jobs.rig.outputs['rig.bin']=digest('wrong')
  writeFileSync(cache,JSON.stringify(data))
  await assert.rejects(runJobs(root,jobs,{check:true}),/rig.bin/)
  assert.equal(readFileSync(file,'utf8'),'wrong')
  assert.equal(readFileSync(cache,'utf8'),JSON.stringify(data))
  writeFileSync(cache,'incomplete')
  assert.deepEqual(states(await runJobs(root,jobs)),['updated'])
})

test('a failed compiler or concurrent edit leaves previous packs and incoming user changes intact',async t=>{
  const root=scratch(t)
  await runJobs(root,[step('core'),step('rig')])
  const cache=readFileSync(join(root,'.cache/human-compiler.json'))
  const jobs=[step('core','v2'),step('rig','v2')]
  jobs[1].build=()=>{throw Error('asset rejected')}
  await assert.rejects(runJobs(root,jobs),/asset rejected/)
  assert.equal(readFileSync(join(root,'core.bin'),'utf8'),'original')
  jobs[1].build=()=>{
    writeFileSync(join(root,'rig.bin'),'outside edit')
    return {'rig.bin':Buffer.from('v2')}
  }
  await assert.rejects(runJobs(root,jobs),/changed while compiling/)
  assert.equal(readFileSync(join(root,'core.bin'),'utf8'),'original')
  assert.equal(readFileSync(join(root,'rig.bin'),'utf8'),'outside edit')
  assert.deepEqual(readFileSync(join(root,'.cache/human-compiler.json')),cache)
  assert.ok(!readdirSync(root,{recursive:true}).some(name=>name.endsWith('.tmp')))
  await assert.rejects(runJobs(root,[step('a'),step('a')]),/Duplicate output/)
})

test('a transitive local compiler import invalidates its own recipe and import cycles terminate',t=>{
  const root=scratch(t)
  const write=(name,source)=>writeFileSync(join(root,name),source)
  write('source.js',"import './helper.js'\nexport const value=1")
  write('helper.js',"export * from './nested.js'")
  write('nested.js',"import './source.js'\nexport const x=0")
  write('other.js','export const value=1')
  const key=recipe(root,'source.js'),other=recipe(root,'other.js')
  write('nested.js',"import './source.js'\r\nexport const x=0")
  assert.equal(recipe(root,'source.js'),key)
  write('nested.js',"import './source.js'\nexport const x=1")
  assert.notEqual(recipe(root,'source.js'),key)
  assert.equal(recipe(root,'other.js'),other)
  write('nested.js',"import '../outside.js'")
  assert.throws(()=>recipe(root,'source.js'),/Unsafe asset path/)
})

test('archive and extracted source verification rejects unreviewed bytes, licences and redirected paths',async t=>{
  const root=scratch(t)
  const report=JSON.parse(readFileSync('tools/human/outfit-sources.json'))
  const trusted=lockSystem(report)
  assert.equal(Object.keys(trusted.files).length,165)
  assert.throws(()=>lockSystem({...report,license:'unknown'}),/CC0/)
  assert.throws(()=>lockSystem({...report,files:{'outside.png':digest('test')}}),/CC0/)
  const badZip=join(root,'bad.zip'),system=join(root,'system')
  writeFileSync(badZip,'unverified archive')
  await assert.rejects(prepareSystem(badZip,system,trusted),/SHA-256/)
  assert.equal(existsSync(system),false)
  const obj=join(root,'body.obj'),bytes=Buffer.from('# explicitly released as CC0\n')
  writeFileSync(obj,bytes)
  const reader=verifySystem(root,{files:{'body.obj':digest(bytes)}})
  assert.deepEqual(reader('body.obj'),bytes)
  assert.throws(()=>reader('another.obj'),/Unreviewed/)
  writeFileSync(obj,'changed')
  assert.throws(()=>reader('body.obj'),/reviewed archive/)
  assert.throws(()=>verifySystem(root,{files:{'body.obj':digest('changed')}}),/Missing CC0/)
  for(const name of ['../outside','a/../foreign','/absolute','a\\b','C:/root','a//b','.',''])
    assert.throws(()=>localPath(root,name),/Unsafe asset path/)
  mkdirSync(system)
  symlinkSync(root,join(system,'redirect'),'junction')
  assert.throws(()=>verifySystem(system,{files:{'redirect/body.obj':digest('changed')}}),/Redirected/)
  const job=step('redirect/data')
  await assert.rejects(runJobs(system,[job]),/symbolic link/)
  assert.equal(existsSync(join(root,'data.bin')),false)
})
