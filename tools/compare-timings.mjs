// Compare repeated trials on the same configuration. Keep the instrumented
// distribution separate even when measuring the cost of the instrument.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

const fail=message=>{throw Error(message)}
const quantile=(values,p)=>values.slice().sort((a,b)=>a-b)[Math.min(values.length-1,Math.floor(p*values.length))]
const fixed=n=>Math.round(n*100)/100
const median=values=>fixed(quantile(values,.5))

export function validateTrial(run){
  if(run?.format!=='elsewhere-timings/1'||run.status!=='Unattended'||run.flags?.length!==0)
    fail('Expected an unattended, uninterrupted benchmark')
  const {environment:env,frames}=run
  if(!env||[env.browser,env.platform,env.renderer].includes('unavailable')||!env.browser||!env.platform||!env.renderer||!env.resolution||!env.quality||
    !Number.isFinite(env.fov)||!Number.isFinite(env.pixelRatio)||env.pixelRatio<=0||
    !Array.isArray(env.viewport)||env.viewport.length!==2||!env.viewport.every(x=>Number.isInteger(x)&&x>0)||
    !['ordinary','gpu'].includes(env.profile)||!run.seed||!Number.isFinite(run.nonce)||!run.mode||
    !/^[a-f0-9]{64}$/.test(run.build)||!/^[a-f0-9]{64}$/.test(run.generator))fail('Missing benchmark provenance')
  if(!Array.isArray(frames)||frames.length<120||frames.length>12000)fail('Incomplete sample')
  let total=0
  for(const frame of frames){
    if(!Number.isFinite(frame.atMs)||!Number.isFinite(frame.frameMs)||frame.frameMs<=0||frame.frameMs>1000||
      Math.abs(frame.atMs-frames[0].atMs-total)>1+frames.length*.005)fail('Invalid frame cadence')
    if(frame.quality!==env.quality||frame.resolution!==env.resolution)fail('Render size or quality changed')
    if(!run.interior&&(frame.living!==250||frame.pursuing!==250))fail('Reduced crowd load')
    if(![frame.submitted,frame.inFrustum].every(x=>Number.isInteger(x)&&x>=0))fail('Missing actor counts')
    if(env.profile==='ordinary'&&frame.graphics)fail('Unexpected graphics instrumentation')
    total+=frame.frameMs
  }
  if(frames[0].atMs<0||frames[0].atMs>1000||total<19000||total>21000)fail('Incomplete duration')
  if(env.profile==='gpu'&&(!run.graphics||!frames.some(f=>f.graphics)))fail('Missing graphics sampling report')
  return {fps:fixed(1000*frames.length/total),p99Ms:quantile(frames.map(f=>f.frameMs),.99),
    low:fixed(1000/(frames.map(f=>f.frameMs).sort((a,b)=>b-a).slice(0,Math.ceil(frames.length*.01))
      .reduce((a,b)=>a+b,0)/Math.ceil(frames.length*.01))),frames:frames.length,
    submitted:median(frames.map(f=>f.submitted)),inFrustum:median(frames.map(f=>f.inFrustum)),
    gpuSamples:frames.filter(f=>f.graphics?.gpu==='ready').length}
}

// Use a fixed field order so JSON object ordering never changes compatibility.
export function compareTrials(runs,{instrumentCost=false}={}){
  if(runs.length<2)fail('Choose at least two trials')
  const sets={ordinary:[],gpu:[]},seen=new Set()
  let reference
  for(const run of runs){
    const summary=validateTrial(run)
    if(!run.trial||seen.has(run.trial))fail('Missing or duplicate trial identifier')
    seen.add(run.trial)
    const e=run.environment
    const key={build:run.build,generator:run.generator,seed:run.seed,nonce:run.nonce,mode:run.mode,
      interior:run.interior?.id||null,viewport:e.viewport,resolution:e.resolution,pixelRatio:e.pixelRatio,
      renderer:e.renderer,browser:e.browser,platform:e.platform,quality:e.quality,fov:e.fov,
      ...(instrumentCost?{}:{profile:e.profile})}
    if(!reference)reference=key
    else for(const field of Object.keys(key))
      if(JSON.stringify(reference[field])!==JSON.stringify(key[field]))fail('Unmatched '+field)
    sets[e.profile].push(summary)
  }
  const result={reference}
  for(const [profile,trials] of Object.entries(sets)){
    if(trials.length)result[profile]={trials,medianFps:median(trials.map(t=>t.fps)),
      medianP99Ms:median(trials.map(t=>t.p99Ms)),medianLowFps:median(trials.map(t=>t.low))}
  }
  if(instrumentCost){
    if(!result.gpu||!result.ordinary||sets.gpu.length!==sets.ordinary.length)fail('Use equal numbers of ordinary and GPU trials')
    result.fpsChangePercent=fixed(100*(result.gpu.medianFps/result.ordinary.medianFps-1))
  }
  return result
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const args=process.argv.slice(2),instrumentCost=args.includes('--cost')
  const runs=args.filter(s=>s!=='--cost').map(file=>JSON.parse(readFileSync(file,'utf8')))
  console.log(JSON.stringify(compareTrials(runs,{instrumentCost}),null,2))
}
