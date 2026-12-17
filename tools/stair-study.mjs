// Staircase study using the normal building solve. A candidate that
// cannot fit a stair must not be counted as evidence for any selector.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {stairInspection,stairPlans} from './stair-selection.js'
import {stairPlot} from './stair-samples.js'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {Batch} from '../src/mesh.js'
import {heading} from '../src/geo.js'
import {stairMesh} from '../src/stairs.js'
import {construct} from './architecture-study.mjs'
import {renderBuilding} from './architecture-render.mjs'

export const sampleCount=2048
const archive=new URL('../tests/stair-witnesses.json',import.meta.url)
export const stairExamples=()=>JSON.parse(readFileSync(archive))

const labels=new Map(Object.entries(stairCatalog).map(([k,id])=>[String(id),k]))
export function stairExample(seed){
  const parcel=studyParcel(seed,stairPlot(seed))
  const {room}=construct(parcel)
  const s=room.stairs
  if(!s)return null
  const mesh=Object.assign(new Batch(s.p),stairInspection())
  stairMesh(mesh,room)
  const needed=stairConcepts(s).map(id=>labels.get(id)).filter(k=>!stairPlans.has(k)&&!mesh.parts.has(k))
  // The landing for a continuous climb belongs to the floor above.
  // Inspect it separately so the slab cannot hide the lower flight.
  if(needed.length){
    const top=Object.assign(new Batch(s.p),stairInspection())
    stairMesh(top,{...room,level:1,y:s.y+s.rise})
    const missing=needed.filter(k=>!top.parts.has(k))
    if(missing.length)throw Error('No geometry for '+missing.join(', ')+' at stair '+seed)
  }
  return {s,batch:mesh.bake()}
}
export function stairPixels(i,size=96){
  for(let attempt=0;attempt<16;attempt++){
    const seed=50000+i+sampleCount*attempt
    const result=stairExample(seed)
    if(!result)continue
    const {s,batch}=result
    const azimuth=heading(s.u)+Math.PI+(i%2?.685:-.592)
    const pixels=renderBuilding([batch],size,azimuth,i%3?.407:.718)
    return {seed,s,batch,pixels,digest:createHash('sha256').update(pixels).digest('hex').slice(0,24)}
  }
  throw Error('No fitted stair at sample '+i)
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv[2]!=='--record')throw Error('Specify --record to replace the stair snapshots')
  const refs={},images=[],counts={},frames={}
  for(let i=0;i<sampleCount;i++){
    const {s,seed,digest}=stairPixels(i)
    images.push(digest)
    const {kind:shape,design:{frame,rail}}=s
    counts[shape]=(counts[shape]||0)+1
    frames[frame]=(frames[frame]||0)+1
    const ids=stairConcepts(s)
    for(const [key,num] of Object.entries(stairCatalog)){
      const id=String(num)
      if(ids.includes(id)&&!refs[key])refs[key]={id,seed,shape,frame,rail}
    }
  }
  const missing=Object.keys(stairCatalog).filter(k=>!refs[k])
  console.log({counts,frames,unique:new Set(images).size,missing})
  if(missing.length)throw Error('No example found for '+missing.join(', '))
  writeFileSync(archive,JSON.stringify(refs,null,2)+'\n')
  writeFileSync(new URL('../tests/stair-pixels.json',import.meta.url),JSON.stringify(images,null,2)+'\n')
}
