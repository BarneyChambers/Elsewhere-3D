import {readdirSync,statSync} from 'node:fs'
import weights from './test-weights.json' with {type:'json'}

const root=new URL('../',import.meta.url)
const production=[
  'architecture-integration','architecture-pixels','residential-views','workplace-views',
  'occupied-floors','indoor-actions','pocket-doors','highway-stops','workplaces',
  'installed-geometry','field-visits','compact-homes','shared-homes','gallery',
  'flight-rooms','fixture-lighting','floor-finishes','desk-objects','counter-space'
]

export function discover(suite){
  const files=readdirSync(new URL('tests/',root)).filter(f=>f.endsWith('.test.mjs')).map(f=>'tests/'+f)
  if(suite==='game')return files
  if(suite!=='production')throw Error('Unknown test suite')
  const aat=files.filter(f=>f.startsWith('tests/aat-'))
  if(!aat.length)throw Error('Missing production AAT tests')
  const required=['Elsewhere/tests/fabric.test.js','Elsewhere/tests/dwellings.test.js',
    ...production.map(name=>'tests/'+name+'.test.mjs'),...aat]
  for(const path of required){
    if(!statSync(new URL(path,root)).isFile())throw Error('Missing production test '+path)
  }
  return required
}

// Account for the work sharing these Linux runners. Simulate the native
// atlas sharding order for timing only. Node still discovers all atlas tests.
// All runners must agree on the plan even when one gets a cache miss.
function earlierChecks(costs){
  const queues=Array.from({length:12},()=>[0,0,0,0])
  const files=readdirSync(new URL('Elsewhere/tests/',root)).filter(f=>f.endsWith('.test.js')).sort()
  for(const [i,file] of files.entries()){
    const queue=queues[i%queues.length]
    const slot=queue.indexOf(Math.min(...queue))
    queue[slot]+=(costs['Elsewhere/tests/'+file]??1)+.4
  }
  // Five of the ten baseline PRs reused the atlas. Production always runs.
  // Estimate both paths here, never branch on a single runner's cache hit.
  const atlas=queues.map(queue=>Math.max(...queue)/2)
  return [...atlas,50,56,52,48]
}

export function allocate(files,jobs,costs=weights,initial=[]){
  if(!Number.isInteger(jobs)||jobs<1||jobs>files.length)throw Error('Invalid shard count')
  if(new Set(files).size!==files.length)throw Error('Found duplicate test path')
  const time=f=>(costs[f]??1)+1.5 // include Node startup and module loading
  const longest=(a,b)=>time(b)-time(a)||(a<b?-1:a>b?1:0)
  const workers=initial.length?4:3
  const load=Array.from({length:jobs},(_,i)=>(initial[i]??0)*workers)
  const groups=Array.from({length:jobs},()=>[])
  for(const path of [...files].sort(longest)){
    if(/[\r\n]/.test(path))throw Error('Invalid test path')
    const job=load.indexOf(Math.min(...load))
    groups[job].push(path)
    load[job]+=time(path)
  }
  // Keep every shard nonempty even if a historical time is an outlier.
  for(const group of groups)if(!group.length){
    const largest=groups.reduce((a,b)=>a.length>=b.length?a:b)
    group.push(largest.pop())
  }
  return groups
}

export function select(files,spec,costs=weights){
  const match=/^([1-9]\d*)\/([1-9]\d*)$/.exec(spec)
  if(!match||Number(match[1])>Number(match[2]))throw Error('Expected shard index/total')
  const jobs=Number(match[2])
  const initial=jobs===16?earlierChecks(costs):[]
  return allocate(files,jobs,costs,initial)[Number(match[1])-1]
}

if(import.meta.main){
  const [suite,spec]=process.argv.slice(2)
  console.log(select(discover(suite),spec).join('\n'))
}
