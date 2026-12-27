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

// Model three concurrent Node processes per runner. Assign long files first,
// spreading the first wave across runners before filling their remaining slots.
export function allocate(files,jobs,costs=weights){
  if(!Number.isInteger(jobs)||jobs<1||jobs>files.length)throw Error('Invalid shard count')
  if(new Set(files).size!==files.length)throw Error('Found duplicate test path')
  const time=f=>(costs[f]??1)+1.5 // include Node startup and module loading
  const longest=(a,b)=>time(b)-time(a)||(a<b?-1:a>b?1:0)
  const lanes=Array.from({length:jobs*3},(_,i)=>({job:i%jobs,time:0}))
  const groups=Array.from({length:jobs},()=>[])
  for(const path of [...files].sort(longest)){
    if(/[\r\n]/.test(path))throw Error('Invalid test path')
    const lane=lanes.reduce((a,b)=>a.time<=b.time?a:b)
    groups[lane.job].push(path)
    lane.time+=time(path)
  }
  return groups
}

export function select(files,spec,costs){
  const match=/^([1-9]\d*)\/([1-9]\d*)$/.exec(spec)
  if(!match||Number(match[1])>Number(match[2]))throw Error('Expected shard index/total')
  return allocate(files,Number(match[2]),costs)[Number(match[1])-1]
}

if(import.meta.main){
  const [suite,spec]=process.argv.slice(2)
  console.log(select(discover(suite),spec).join('\n'))
}
