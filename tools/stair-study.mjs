// Staircase study using the normal building solve. A candidate that
// cannot fit a stair must not be counted as evidence for any selector.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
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

export function stairExample(seed){
  const use=['retail','house','apartments','house','industrial','house','house','house'][seed%8]
  const levels=seed%7===1?3:2
  const context=seed%32===3?{lang:'id',heat:.91,wet:.85,wealth:.31,rural:true}:
    seed%32===7?{lang:'en',wealth:.87,year:2003,rural:false}:undefined
  const parcel=studyParcel(seed,{use,levels,width:14+(seed%11)*.854,depth:15+(seed%13)*.83,context})
  const {room}=construct(parcel)
  const s=room.stairs
  if(!s)return null
  const mesh=new Batch(s.p)
  stairMesh(mesh,room)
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
