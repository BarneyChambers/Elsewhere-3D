// Render the same interleaved triangles as the game, under the ceiling.
// Every business has a stable seed column. The atlas supplies real window
// openings, structure, climate and services on each parcel.
import {createHash} from 'node:crypto'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {STRIDE} from '../src/mesh.js'
import {random,hash} from '../src/geo.js'
import {studyRoom,trades} from './occupied-study.js'
import {renderBuilding} from './architecture-render.mjs'

export const repetitions=80
export const businesses=Object.keys(trades)
export const baseline=new URL('../tests/workplace-pixels.json',import.meta.url)
const upstairs=['hospital','doctors','dentist','laboratory','hotel','library','school','townhall','office','bank']
export function sample(business,i){
  const seed=10000+i*businesses.length+businesses.indexOf(business)
  const r=random(hash('workplace section',seed)),angle=r(-Math.PI,Math.PI)
  const height=r.int(1,5)
  const options={business,use:i%3?'commercial':'retail',levels:height,width:r(9,19),depth:r(10,22),
    u:[Math.cos(angle),Math.sin(angle)],origin:[r(-2e6,2e6),r(-1.3e6,1.3e6)]}
  const level=i%2&&upstairs.includes(business)?height-1:0
  return studyRoom(seed,options,level)
}

export function sectionPixels({room,batches},size=80){
  const limit=room.y+2.184
  const cut=batches.map(({data,indices})=>{
    const kept=new Uint32Array(indices.length)
    let n=0
    for(let k=0;k<indices.length;k+=3){
      const a=indices[k],b=indices[k+1],c=indices[k+2]
      if(data[a*STRIDE+1]>limit&&data[b*STRIDE+1]>limit&&data[c*STRIDE+1]>limit)continue
      kept[n++]=a;kept[n++]=b;kept[n++]=c
    }
    return {data,indices:kept.subarray(0,n)}
  })
  return renderBuilding(cut,size,.381,1.276)
}

export function section(study){
  return createHash('sha256').update(sectionPixels(study)).digest('hex').slice(0,24)
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv[2]!=='--record')throw Error('Use --record only after inspecting the changed views.')
  const result={}
  for(const business of businesses){
    result[business]=Array.from({length:repetitions},(_,i)=>section(sample(business,i)))
  }
  writeFileSync(baseline,JSON.stringify(result,null,2)+'\n')
  console.log('Recorded',businesses.length*repetitions,'workplace sections')
}
