// Follow the real region builder and two independent streams of features.
// Keep the upstream archive intact so the change of denominator is visible.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync,spawnSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {createHash} from 'node:crypto'
import {Worker,parentPort,workerData} from 'node:worker_threads'
import {reserve} from '../Elsewhere/tools/check.cjs'
import {cameraInventory,cameraRuns,mergeInventories,surveySites} from '../Elsewhere/tools/feature-inventory.mjs'
import {rotating,surveyRows,tolerance} from './atlas-geometry.mjs'

const root=new URL('../',import.meta.url)
const read=file=>JSON.parse(readFileSync(new URL(file,root),'utf8'))
const types=['keys','values']
export function changes(before,after){
  const delta={}
  for(const field of types){
    const a=before[field],b=after[field]
    const added=Object.keys(b).filter(k=>!Object.hasOwn(a,k))
    const lost=Object.keys(a).filter(k=>!Object.hasOwn(b,k))
    const changed=Object.keys(b).filter(k=>Object.hasOwn(a,k)&&a[k]!==b[k]).length
    delta[field]={added,lost,changed}
  }
  return delta
}
export function verifyCoverage(policy,samples,previous=[]){
  if(policy.version!==1)throw Error('Unexpected coverage version')
  const categories=new Map()
  for(const g of policy.groups){
    if(!['inspection','visual','physical','unsupported'].includes(g.mode)||!g.source||!g.scope)throw Error('Incomplete coverage decision')
    for(const field of types)for(const k of g[field]||[]){
      if(categories.has(k))throw Error('Two coverage decisions for '+k)
      categories.set(k,g.mode)
    }
  }
  const missing=[],unknown=new Set()
  for(const field of types){
    const seen=new Set(samples.flatMap(s=>Object.keys(s[field])))
    for(const k of seen)if(!categories.has(k))unknown.add(k)
    for(const k of new Set(previous.flatMap(s=>Object.keys(s[field]))))
      if(!seen.has(k)&&categories.get(k)==='physical')missing.push(k)
  }
  if(unknown.size)throw Error('Unclassified atlas tags: '+[...unknown].sort().join(', '))
  if(missing.length)throw Error('Lost physical class: '+missing.join(', '))
  return Object.fromEntries(['physical','visual','inspection','unsupported'].map(mode=>
    [mode,[...categories.values()].filter(x=>x===mode).length]))
}

export function buildReport(source,review,geometry,archive,policy){
  const {samples,inventory}=geometry
  if(review.windows!==archive.windows||review.seeds!==archive.seeds||review.round!==archive.round)
    throw Error('Archive and replay cameras differ')
  const coverage=verifyCoverage(policy,[review,inventory],[archive])
  return {format:'atlas-survey/1',source,generator:GENERATOR_ID,tolerance,coverage,
    archive:archive.source,delta:changes(archive,review),review,geometry:{...geometry,samples}}
}
// Approximate seconds per five-sector cross in both orders. A site without a
// recorded time still gets both traversals. Timings only choose a worker.
const siteSeconds=new Map(Object.entries({
  city:3.5,suburb:4,village:1,port:1,ferry:1.5,rail:1.5,tower:2.5,palace:2,'far-city':2,dairy:3.5,
  flats:.5,slipface:.5,quad:4,airlink:.5,portico:.5,wind:.5,waterbus:1,viaduct:1.5,solar:1,tundra:.5,
  stairs:3,coast:1.5,snow:1,metro:2,ocean:.5,airport:1,sunset:1.5,forest:2,cirque:.5,creeks:1,
  gorge:.5,skybridge:.5,orchard:.5,transfer:.5,switchback:.5,arcades:2.5,gatehouse:.5,desert:.5,
  'rotating-0':2,'rotating-1':4,'rotating-2':2.5,'rotating-3':3.5
}))
// Seed and consecutive window count distinguish expensive runs in round 7.
// Short runs in dense places can take much longer than five rural windows.
const cameraSeconds=new Map(Object.entries({
  'Survey-7db42ee9/1':27,'Survey-37c131d3/2':22,'Survey-d0d10597/2':11,'Survey-d8bd7b82/1':9,
  'Survey-f327cf18/1':7.5,'Survey-b44b0f74/1':6.5,'Audit-b746f504/5':7.5,'Audit-088944ab/5':7.5,
  'Audit-16c1f4e7/5':7,'Audit-e0328f93/5':6.5
}))

// Each part owns whole camera runs and whole five-sector crosses. No World
// state crosses a boundary, including between the two orders for a site.
export function planSurvey(input,total){
  const {sites,cameras,round,archiveRound}=input
  if(!Number.isSafeInteger(total)||total<1||total>sites.length)throw Error('Invalid survey part count')
  const signature=createHash('sha256').update(JSON.stringify({input,total})).digest('hex')
  const plan=Array.from({length:total},(_,i)=>({
    id:i+1,signature,round,archiveRound,rows:[],indices:[],runs:[]
  }))
  const loads=plan.map(()=>0)
  const tasks=sites.map((row,index)=>({row,index,seconds:siteSeconds.get(row.name)??2}))
  for(const {row,index,seconds} of tasks.sort((a,b)=>b.seconds-a.seconds)){
    const i=loads.indexOf(Math.min(...loads))
    plan[i].rows.push(row)
    plan[i].indices.push(index)
    loads[i]+=seconds
  }
  const secondsFor=run=>cameraSeconds.get(run[0].seed+'/'+run.length)??1+run.length/4
  for(const run of cameraRuns(cameras).sort((a,b)=>secondsFor(b)-secondsFor(a))){
    const i=loads.indexOf(Math.min(...loads))
    plan[i].runs.push(run)
    loads[i]+=secondsFor(run)
  }
  return plan
}

async function measure({id,signature,round,rows,runs}){
  const geometry=surveyRows(rows,round)
  const counts=[]
  for(const run of runs)counts.push(await cameraInventory(run))
  const cameras=runs.flat()
  const review=mergeInventories(counts,cameras.length,cameras.map(c=>c.seed))
  console.log('Part',id,rows.length,'crosses in both orders and',review.windows,'camera windows')
  return {id,signature,geometry,review}
}

export function combineSurvey(plan,parts){
  if(parts.length!==plan.length)throw Error('Incomplete survey')
  const byId=new Map(parts.map(p=>[p.id,p]))
  const samples=[],sites=plan.flatMap(p=>p.rows),cameras=plan.flatMap(p=>p.runs.flat())
  for(const {id,signature,rows,indices,runs} of plan){
    const part=byId.get(id)
    if(!part||part.signature!==signature||part.review.windows!==runs.flat().length||
      part.geometry.inventory.windows!==5*rows.length||part.geometry.samples.length!==rows.length)
      throw Error('Survey part mismatch at '+id)
    for(const [j,row] of rows.entries()){
      const sample=part.geometry.samples[j]
      if(sample.name!==row.name)throw Error('Survey site mismatch at '+row.name)
      samples[indices[j]]=sample
    }
  }
  const {round,archiveRound}=plan[0]
  const inventory=mergeInventories(parts.map(p=>p.geometry.inventory),5*sites.length,sites.map(r=>r.seed))
  const review=mergeInventories(parts.map(p=>p.review),cameras.length,cameras.map(c=>c.seed))
  return {review:{round:archiveRound,...review},geometry:{round,samples,inventory}}
}

async function localSurvey(plan){
  const lease=await reserve(43895,'atlas survey'),pool=[]
  try{
    return await Promise.all(plan.map(part=>new Promise((resolve,reject)=>{
      const worker=new Worker(new URL(import.meta.url),{workerData:{atlasPart:part}})
      pool.push(worker)
      worker.once('message',resolve)
      worker.once('error',reject)
      worker.once('exit',code=>reject(Error('Survey worker exited before reporting: '+code)))
    })))
  }finally{
    await Promise.all(pool.map(worker=>worker.terminate()))
    lease.close()
  }
}

async function run(){
  const args=process.argv.slice(2),record=args.includes('--record')
  const shard=args[0]?.match(/^--part=(\d+)\/(\d+)$/),merge=args[0]?.match(/^--merge=(\d+)$/)
  const options=args.filter(v=>v.startsWith('--round='))
  if(shard||merge){
    if(args.length!==1)throw Error('CI parts require the default survey')
  }else if(options.length>1||args.some(v=>!['--refresh','--record',...options].includes(v))){
    throw Error('Use --refresh, --record or --round=1')
  }
  const round=Number(options[0]?.slice(8)??1)
  if(record&&round!==1)throw Error('Keep the fixed comparison on round 1')
  const cwd=fileURLToPath(root)
  const atlas=fileURLToPath(new URL('Elsewhere/',root))
  const git=(...args)=>execFileSync('git',args,{cwd:atlas,encoding:'utf8'}).trim()
  const source=git('rev-parse','HEAD')
  const clean=()=>{
    if(git('rev-parse','HEAD')!==source||git('status','--porcelain'))throw Error('Atlas changed during survey')
  }
  clean()
  const policy=read('docs/Atlas-coverage.json'),rows=read('docs/Atlas-corpus.json')
  const previous=read('docs/Atlas-sample.json'),archive=read('Elsewhere/docs/feature-inventory.json')
  const current=source===previous.source&&GENERATOR_ID===previous.generator
  // A newly recorded archive can match the pin in the same commit. Verify it
  // independently on a pin change. Missing history also requires fresh data.
  const pinChanged=(shard||merge)&&spawnSync('git',['diff','--quiet','HEAD^','HEAD','--','Elsewhere'],{cwd}).status!==0
  const refresh=!current||pinChanged||args.includes('--refresh')||record
  const game=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim()
  const total=Number(shard?.[2]??merge?.[1]??2)
  const plan=planSurvey({sites:rows.concat(rotating(round)),cameras:refresh?surveySites(archive.round):[],
    source,game,round,archiveRound:archive.round},total)
  mkdirSync(new URL('dist/',root),{recursive:true})
  const path=id=>'dist/survey-part-'+id+'.json'
  if(shard){
    const part=plan[Number(shard[1])-1]
    if(!part)throw Error('Invalid survey part')
    const result=await measure(part)
    clean()
    writeFileSync(new URL(path(part.id),root),JSON.stringify(result))
    return
  }
  const parts=merge?plan.map(p=>read(path(p.id))):await localSurvey(plan)
  const combined=combineSurvey(plan,parts)
  const review=refresh?combined.review:previous.review,geometry=combined.geometry
  console.log(refresh?'Replayed upstream cameras':'Reusing camera counts at identical atlas commit',source)
  const result=buildReport(source,review,geometry,archive,policy)
  clean()
  const json=JSON.stringify(result,null,2)+'\n'

  verifyCoverage(policy,[review],[previous.review])
  if(round===1){
    verifyCoverage(policy,[geometry.inventory],[previous.geometry.inventory])
    for(const row of result.geometry.samples){
      const old=previous.geometry.samples.find(s=>s.name===row.name)
      if(!record&&(!old||JSON.stringify(old.refits)!==JSON.stringify(row.refits)))throw Error('Review changed road fitting at '+row.name)
    }
  }
  writeFileSync(new URL('dist/atlas-survey.json',root),json)
  console.log('Camera changes since last survey',changes(previous.review,review))
  if(record)writeFileSync(new URL('docs/Atlas-sample.json',root),json)
  console.log('Coverage',result.coverage,'Report',cwd+'dist/atlas-survey.json')
}
if(parentPort&&workerData?.atlasPart)parentPort.postMessage(await measure(workerData.atlasPart))
else if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run()
