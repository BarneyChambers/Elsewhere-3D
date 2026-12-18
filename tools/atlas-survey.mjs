// Follow the real region builder and two independent streams of features.
// Keep the upstream archive intact so the change of denominator is visible.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {surveyInventory} from '../Elsewhere/tools/feature-inventory.mjs'
import {geometrySurvey,tolerance} from './atlas-geometry.mjs'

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
async function run(){
  const args=process.argv.slice(2),record=args.includes('--record')
  const options=args.filter(v=>v.startsWith('--round='))
  if(options.length>1||args.some(v=>!['--refresh','--record',...options].includes(v)))throw Error('Use --refresh, --record or --round=1')
  const round=Number(options[0]?.slice(8)??1)
  const cwd=fileURLToPath(root)
  const atlas=fileURLToPath(new URL('Elsewhere/',root))
  const git=(...args)=>execFileSync('git',args,{cwd:atlas,encoding:'utf8'}).trim()
  const source=git('rev-parse','HEAD')
  if(git('status','--porcelain'))throw Error('Use a clean atlas checkout')
  const policy=read('docs/Atlas-coverage.json'),rows=read('docs/Atlas-corpus.json')
  const previous=read('docs/Atlas-sample.json'),archive=read('Elsewhere/docs/feature-inventory.json')
  const current=source===previous.source&&GENERATOR_ID===previous.generator
  const refresh=!current||args.includes('--refresh')||record
  console.log(refresh?'Resampling upstream cameras':'Reusing camera counts at identical atlas commit',source)
  // CI has a dedicated runner. Let the game geometry use the main thread
  // while the independent atlas camera workers replay the complete archive.
  const ci=process.env.GITHUB_ACTIONS==='true'
  const replay=refresh?surveyInventory(archive.round,ci?3:2):previous.review
  const survey=()=>geometrySurvey(rows,round,s=>console.log(s.name,s.counts.lines,'segments',s.refits.length,'adjustments'))
  const [review,geometry]=ci?await Promise.all([replay,Promise.resolve().then(survey)]):[await replay,survey()]
  const result=buildReport(source,review,geometry,archive,policy)
  if(git('rev-parse','HEAD')!==source||git('status','--porcelain'))throw Error('Atlas changed during survey')
  if(record&&round!==1)throw Error('Keep the fixed comparison on round 1')
  mkdirSync(new URL('dist/',root),{recursive:true})
  const json=JSON.stringify(result,null,2)+'\n'
  writeFileSync(new URL('dist/atlas-survey.json',root),json)
  verifyCoverage(policy,[review],[previous.review])
  if(round===1){
    verifyCoverage(policy,[geometry.inventory],[previous.geometry.inventory])
    for(const row of result.geometry.samples){
      const old=previous.geometry.samples.find(s=>s.name===row.name)
      if(!record&&(!old||JSON.stringify(old.refits)!==JSON.stringify(row.refits)))throw Error('Review changed road fitting at '+row.name)
    }
  }
  console.log('Camera changes since last survey',changes(previous.review,review))
  if(record)writeFileSync(new URL('docs/Atlas-sample.json',root),json)
  console.log('Coverage',result.coverage,'Report',cwd+'dist/atlas-survey.json')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run()
