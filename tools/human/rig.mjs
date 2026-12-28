// The Blender rig describes head and tail positions by HM08 helper cubes.
// Keep those vertex IDs so the same fitted skeleton works after every edit.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'
import {revision} from './core-parameters.mjs'

export function buildRig(dir){
  const sources={}
  function source(path){
    const bytes=execFileSync('git',['-C',dir,'show',revision+':'+path],{maxBuffer:16*1024*1024})
    sources[path]=createHash('sha256').update(bytes).digest('hex')
    return bytes.toString()
  }
  const licence=source('LICENSE.md')
  const path='src/mpfb/data/'
  const mesh=source(path+'3dobjs/base.obj')
  const rigs=path+'rigs/standard/'
  const rig=JSON.parse(source(rigs+'rig.game_engine.json'))
  const skin=JSON.parse(source(rigs+'weights.game_engine.json'))
  if(!licence.includes('Rigs, poses and expressions')||!licence.includes('CC0 1.0 Universal')||
    !mesh.includes('CC0')||skin.license!=='CC0')throw Error('Review source rights')

  let count=0,group
  const cubes=new Map()
  for(const line of mesh.split(/\r?\n/)){
    if(line.startsWith('v '))count++
    if(line.startsWith('g ')){
      group=line.startsWith('g joint-')?new Set():null
      if(group)cubes.set(line.slice(2).trim(),group)
    }
    if(group&&line.startsWith('f '))for(const corner of line.slice(2).trim().split(/\s+/))
      group.add(parseInt(corner,10)-1)
  }
  const anchor=point=>{
    if(point.strategy==='MEAN')return point.vertex_indices
    const ids=cubes.get(point.cube_name)
    if(point.strategy!=='CUBE'||ids?.size!==8)throw Error('Missing joint '+point.cube_name)
    return [...ids].sort((a,b)=>a-b)
  }
  const joints=[]
  function visit(name,parent){
    const {head,tail}=rig[name]
    const index=joints.push({name,parent,head:anchor(head),tail:anchor(tail)})-1
    for(const child of Object.keys(rig).sort())if(rig[child].parent===name)visit(child,index)
  }
  visit('Root',-1)
  if(joints.length!==Object.keys(rig).length||joints.length>255)throw Error('Disconnected or oversized rig')
  const byVertex=Array.from({length:count},()=>[])
  for(const [id,{name}] of joints.entries())for(const [v,w] of skin.weights[name]){
    if(!(Number.isInteger(v)&&byVertex[v]&&w>0&&w<=1))throw Error('Bad weight at '+v)
    byVertex[v].push({id,w})
  }
  // Keep four influences. Normalize before quantization. Cumulative rounding
  // preserves the sum exactly even at garment seams with three equal weights.
  const bytes=Buffer.alloc(count*12)
  let maxLoss=0
  for(const [i,all] of byVertex.entries()){
    const top=all.sort((a,b)=>b.w-a.w||a.id-b.id).slice(0,4)
    const total=top.reduce((s,{w})=>s+w,0)
    maxLoss=Math.max(maxLoss,1-total)
    if(!(total>0))throw Error('Unweighted vertex '+i)
    let s=0,last=0
    for(const [slot,{id,w}] of top.entries()){
      const k=4*i+slot
      bytes[k]=id
      s+=w
      const q=Math.round(65535*s/total)
      bytes.writeUInt16LE(q-last,4*count+2*k)
      last=q
    }
  }
  const meta={format:'HM08-rig/1',count,joints,revision,sources,license:'CC0-1.0',maxLoss}
  const header=Buffer.from(JSON.stringify(meta))
  const prefix=Buffer.alloc(4)
  prefix.writeUInt32LE(header.length)
  const result=gzipSync(Buffer.concat([prefix,header,bytes]),{level:9})
  result[9]=255
  return {bytes:result,meta}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const dir=process.argv[2]
  if(!dir)throw Error('Usage: node tools/human/rig.mjs ../mpfb2 [--check]')
  const {bytes:result,meta:{count,joints,maxLoss,sources}}=buildRig(dir)
  const output=new URL('../../assets/human/rig.bin',import.meta.url)
  if(!existsSync(output)||!readFileSync(output).equals(result)){
    if(process.argv.includes('--check'))throw Error('Rebuild rig.bin')
    mkdirSync(new URL('.',output),{recursive:true})
    writeFileSync(output,result)
  }
  console.log({revision,count,joints:joints.length,maxLoss,bytes:result.length,sources})
}
