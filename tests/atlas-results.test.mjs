import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {atlasKey,decide} from '../tools/atlas-results.mjs'

const env={GITHUB_EVENT_NAME:'pull_request',GITHUB_REF:'refs/pull/4/merge',GITHUB_RUN_ATTEMPT:'1',
  GITHUB_REPOSITORY:'example/game',GITHUB_REPOSITORY_ID:'42',GH_TOKEN:'test',ATLAS_PARTS:'4',
  RUNNER_OS:'Linux',RUNNER_ARCH:'X64',ImageOS:'ubuntu24',ImageVersion:'20261117.1.0'}
const main={...env,GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main'}
const inputs={env,pin:'a'.repeat(40),workflowText:'node --test',helper:'lookup',
  node:'v24.22.3',binary:'b'.repeat(64),git:'git version 2.51.0',platform:'linux',arch:'x64'}
const key=atlasKey(inputs)
const normal={reused:false,suffix:''}
const lookup=()=>key
const hit={reused:true,suffix:'',id:74}

function fixture(){
  const run={id:74,path:'.github/workflows/atlas-parity.yml',event:'push',head_branch:'main',
    status:'completed',conclusion:'success',run_attempt:1,head_sha:'c'.repeat(40),
    repository:{id:42},head_repository:{id:42}}
  const items=[1,2,3,4].map(n=>({name:`atlas-test-reports-${n}-${key}`,size_in_bytes:20,expired:false,
    expires_at:'2099-01-01T00:00:00Z',workflow_run:{id:74,head_branch:'main',
      head_sha:run.head_sha,repository_id:42,head_repository_id:42}}))
  const calls=[]
  const request=async(url,opts)=>{
    const base='https://api.github.com/repos/example/game/actions/'
    assert.equal(opts.headers.Authorization,'Bearer test')
    assert.equal(opts.redirect,'error')
    calls.push(url)
    const page={'runs/74':run,'runs/74/artifacts?per_page=100':{total_count:4,artifacts:items},
      [`artifacts?name=atlas-test-reports-1-${key}&per_page=20`]:{artifacts:[items[0]]}}[url.slice(base.length)]
    assert.ok(url.startsWith(base)&&page)
    return {ok:true,json:async()=>page}
  }
  return {run,items,request,calls}
}

test('the pin, entire workflow, lookup helper, shard count and actual runner identify a result',()=>{
  assert.match(key,/^[0-9a-f]{64}$/)
  assert.equal(atlasKey({...inputs,env:{...main,GITHUB_SHA:'unrelated'}}),key)
  for(const field of Object.keys(inputs).filter(k=>k!=='env')){
    const v=field==='pin'?'d'.repeat(40):inputs[field]+' changed'
    assert.notEqual(atlasKey({...inputs,[field]:v}),key,field)
    assert.equal(atlasKey({...inputs,[field]:''}),null,field)
  }
  for(const field of ['RUNNER_OS','RUNNER_ARCH','ImageOS','ImageVersion','ATLAS_PARTS','NODE_OPTIONS','NODE_PATH','LANG','LC_ALL','TZ']){
    assert.notEqual(atlasKey({...inputs,env:{...env,[field]:'8'}}),key,field)
  }
  for(const field of ['RUNNER_OS','RUNNER_ARCH','ImageOS','ImageVersion','ATLAS_PARTS']){
    assert.equal(atlasKey({...inputs,env:{...env,[field]:undefined}}),null,field)
  }
})

test('PRs and subsequent main pushes can cite an identical, complete first-attempt main run',async()=>{
  for(const context of [env,main,{...main,GITHUB_EVENT_NAME:'workflow_dispatch',FRESH_ATLAS:'false'}]){
    const {request,calls}=fixture()
    assert.deepEqual(await decide(context,lookup,request),hit)
    assert.equal(calls.length,3)
  }
})

test('a newer unfinished push cannot mask a prior complete set',async()=>{
  const {request,items}=fixture()
  const recent={...items[0],workflow_run:{...items[0].workflow_run,id:75}}
  const check=async(url,opts)=>{
    if(url.includes('/artifacts?name='))return {ok:true,json:async()=>({artifacts:[recent,items[0]]})}
    if(url.endsWith('runs/75'))return {ok:true,json:async()=>({id:75,status:'in_progress'})}
    return request(url,opts)
  }
  assert.deepEqual(await decide(env,lookup,check),hit)
})

test('a PR, fork, other workflow, rerun, changed head or cancelled job cannot establish a pass',async()=>{
  for(const change of [{event:'pull_request'},{event:'workflow_dispatch'},{head_branch:'elsewhere'},
    {path:'other.yml'},{id:43},{head_sha:'d'.repeat(40)},{head_repository:{id:7}},{repository:{id:3}},
    {run_attempt:2},{conclusion:'failure'},{conclusion:'cancelled'},{status:'in_progress'}]){
    const {request,run}=fixture()
    Object.assign(run,change)
    assert.deepEqual(await decide(env,lookup,request),normal,JSON.stringify(change))
  }
})

test('require one live nonempty report for every shard in the same run and repository',async()=>{
  for(const change of [{name:'other'},{expired:true},{expires_at:'2025-01-01T00:00:00Z'},{size_in_bytes:0},
    {id:21},{head_sha:'e'.repeat(40)},{head_branch:'topic'},{head_repository_id:43},{repository_id:8}]){
    const {request,items}=fixture()
    const field=Object.keys(change)[0]
    Object.assign(field in items[3]?items[3]:items[3].workflow_run,change)
    assert.deepEqual(await decide(env,lookup,request),normal,field)
  }
  for(const alter of [rows=>rows.pop(),rows=>rows[3]=rows[2],rows=>rows.push(rows[2])]){
    const {request,items}=fixture()
    alter(items)
    assert.deepEqual(await decide(env,lookup,request),normal)
  }
})

test('only a fresh main push labels its reports for future use',async()=>{
  const miss=async()=>({ok:true,json:async()=>({artifacts:[]})})
  assert.deepEqual(await decide(env,lookup,miss),normal)
  assert.deepEqual(await decide(main,lookup,miss),{reused:false,suffix:'-'+key})
  assert.deepEqual(await decide({...main,GITHUB_REF:'refs/heads/dev'},lookup,miss),normal)
  assert.deepEqual(await decide({...env,GITHUB_REF:main.GITHUB_REF},lookup,miss),normal)
})

test('missing inputs, forced checks, empty metadata, timeouts and GitHub errors all run the tests',async()=>{
  const {request,calls}=fixture()
  for(const change of [{GITHUB_RUN_ATTEMPT:'2'},{GH_TOKEN:''},{GITHUB_REPOSITORY_ID:''},{ATLAS_PARTS:'0'},
    {GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_EVENT_NAME:'workflow_dispatch',FRESH_ATLAS:'true'}]){
    assert.deepEqual(await decide({...main,...change},lookup,request),normal)
  }
  assert.deepEqual(await decide(main,()=>null,request),normal)
  assert.equal(calls.length,0)
  for(const bad of [()=>{throw Error('timeout')},()=>({ok:false}),()=>({ok:true,json:async()=>({})})]){
    assert.deepEqual(await decide(env,lookup,bad),{...normal,unavailable:true})
  }
})

test('reuse only gates the separate build, Node suite and upload, keeping parity and the final gate live',()=>{
  const yml=readFileSync(new URL('../.github/workflows/atlas-parity.yml',import.meta.url),'utf8')
  const [,job,rest]=yml.split(/\n {2}(?:atlas-tests|survey):\n/)
  assert.match(job,/node tools\/check-atlas\.mjs[\s\S]*node tools\/atlas-results\.mjs/)
  assert.match(job,/name: atlas-test-reports-\$\{\{ matrix.shard \}\}\$\{\{ steps.atlas.outputs.suffix \}\}/)
  assert.match(job,/node --test --test-shard=.*\n {6}- run: test -z/)
  assert.doesNotMatch(rest,/steps.atlas.outputs.reused/)
  // The twelve atlas runners and four production runners share the game jobs.
  const [before,atlas]=yml.split('\n  atlas-tests:\n')
  assert.match(before,/part: \[0, 1, 2, 3\]/)
  assert.match(before,/uses: \.\/\.github\/actions\/game-tests\n +if: github.event_name != 'schedule'\n +with:\n +shard: \$\{\{ matrix.part \}\}\n +offset: 13/)
  assert.match(atlas,/shard: \[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12\]/)
  assert.match(job,/uses: \.\/\.github\/actions\/game-tests\n +with:\n +shard: \$\{\{ matrix.shard \}\}/)
  assert.match(rest,/needs: \[verify, atlas-tests, survey, compare\]/)
  assert.match(rest,/test -s "test-reports-\$shard\/game-tests.xml"/)
})
