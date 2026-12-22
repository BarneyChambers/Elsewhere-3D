// Only the dependency-free build and Node suite inside Elsewhere can be reused.
// The game pin, generator identity and compatibility checks run on every checkout.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {appendFileSync,readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const workflow='.github/workflows/atlas-parity.yml'
const sha=data=>createHash('sha256').update(data).digest('hex')
const report=(key,n)=>`atlas-test-reports-${n}-${key}`

export function atlasKey({pin,workflowText,helper,node,binary,git,platform,arch,env}){
  const {RUNNER_OS,RUNNER_ARCH,ImageOS,ImageVersion,ATLAS_PARTS}=env
  const runtime=[RUNNER_OS,RUNNER_ARCH,ImageOS,ImageVersion,platform,arch,node,binary,git]
  if(!/^[a-f0-9]{40}$/.test(pin)||!workflowText||!helper||!runtime.every(v=>v?.trim())||
    !/^[1-9]\d?$/.test(ATLAS_PARTS))return null
  const options=['NODE_OPTIONS','NODE_PATH','LANG','LC_ALL','TZ'].map(k=>env[k]??null)
  // All shards share a fingerprint. A hit requires reports 1..N from the SAME run.
  return sha(JSON.stringify([pin,sha(workflowText),sha(helper),ATLAS_PARTS,runtime,options]))
}

function checkoutKey(env){
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim()
  const key=atlasKey({pin:git('rev-parse','HEAD:Elsewhere'),workflowText:readFileSync(workflow,'utf8'),
    helper:readFileSync(new URL(import.meta.url),'utf8'),node:process.version,
    binary:sha(readFileSync(process.execPath)),git:git('--version'),platform:process.platform,arch:process.arch,env})
  console.log(key?'Atlas inputs '+key.slice(0,16):'Incomplete atlas or runner identity. Fresh tests required.')
  return key
}

function fresh(a,repo,now){
  const r=a?.workflow_run
  return a?.expired===false&&Date.parse(a.expires_at)>now&&a.size_in_bytes>0&&
    r?.repository_id===repo&&r.head_repository_id===repo&&r.head_branch==='main'&&
    Number.isSafeInteger(r.id)&&/^[a-f0-9]{40}$/.test(r.head_sha)
}

// Query metadata only. Never download or execute a previous run's files.
export async function matchingRun(key,parts,repo,get,now=Date.now()){
  const first=report(key,1)
  const {artifacts}=await get(`artifacts?name=${first}&per_page=20`)
  // A newer main push may still be in progress. Limit both calls and total wait.
  const sources=new Map(artifacts.filter(a=>a.name===first&&fresh(a,repo,now))
    .map(a=>[a.workflow_run.id,a.workflow_run]))
  for(const source of [...sources.values()].slice(0,3)){
    const id=await completeSet(source,key,parts,repo,get,now)
    if(id)return id
  }
  return null
}

async function completeSet(source,key,parts,repo,get,now){
  const path=`runs/${source.id}`
  const run=await get(path)
  if(run.id!==source.id||run.path!==workflow||run.event!=='push'||run.head_branch!=='main'||
    run.repository?.id!==repo||run.head_repository?.id!==repo||run.head_sha!==source.head_sha||
    run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='success')return null
  const page=await get(path+'/artifacts?per_page=100')
  if(page.total_count!==page.artifacts.length)return null
  for(let n=1;n<=parts;n++){
    const rows=page.artifacts.filter(a=>a.name===report(key,n))
    if(rows.length!==1||!fresh(rows[0],repo,now)||rows[0].workflow_run.id!==run.id||
       rows[0].workflow_run.head_sha!==run.head_sha)return null
  }
  return run.id
}

export async function decide(env,compute=checkoutKey,request=fetch){
  const fresh={reused:false,suffix:''}
  if(env.GITHUB_RUN_ATTEMPT!=='1'||!['pull_request','push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME)||
    (env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.FRESH_ATLAS!=='false'))return fresh
  try{
    const key=compute(env),repo=Number(env.GITHUB_REPOSITORY_ID),parts=Number(env.ATLAS_PARTS)
    if(!key||!Number.isSafeInteger(repo)||repo<=0||!env.GITHUB_REPOSITORY||!env.GH_TOKEN||
      !Number.isInteger(parts)||parts<1||parts>99)return fresh
    // Only a real main push can produce a reusable set of reports. Reuse never extends its lifetime.
    if(env.GITHUB_EVENT_NAME==='push'&&env.GITHUB_REF==='refs/heads/main')fresh.suffix='-'+key
    const signal=AbortSignal.timeout(10000)
    const get=async path=>{
      const url=`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/actions/${path}`
      const response=await request(url,{signal,redirect:'error',headers:{Authorization:`Bearer ${env.GH_TOKEN}`}})
      if(!response.ok)throw Error('Unavailable Actions metadata')
      return response.json()
    }
    const id=await matchingRun(key,parts,repo,get)
    if(id)return {reused:true,suffix:'',id}
  }catch{
    // Timeouts, permissions, and incomplete metadata must all result in real tests.
    return {...fresh,unavailable:true}
  }
  return fresh
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const env=process.env
  const {reused,suffix,id,unavailable}=await decide(env)
  const text=reused
    ?`Reused all ${env.ATLAS_PARTS} matching atlas reports from [main run ${id}](https://github.com/${env.GITHUB_REPOSITORY}/actions/runs/${id}).`
    :`${unavailable?'Actions metadata unavailable. ':'No reusable result. '}Running atlas tests on the checked pin.`
  console.log(text)
  appendFileSync(env.GITHUB_STEP_SUMMARY,text+'\n')
  appendFileSync(env.GITHUB_OUTPUT,`reused=${reused}\nsuffix=${suffix}\n`)
}
