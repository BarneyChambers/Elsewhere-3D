import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {stairPixels,sampleCount} from '../tools/stair-study.mjs'
import {renderTest,combine} from './render-ranges.mjs'

const gold=JSON.parse(readFileSync(new URL('./stair-pixels.json',import.meta.url)))

renderTest(import.meta.url,fn=>test('2,048 staircase renders match their pixel baselines across all six routes',fn),
  sampleCount,(start,end)=>{
  const counts={},changes=[],images=new Set(),frames=new Set()
  let max=0
  for(let i=start;i<end;i++){
    const {s,batch,digest}=stairPixels(i)
    frames.add(s.design.frame)
    counts[s.kind]=(counts[s.kind]||0)+1
    images.add(digest)
    if(i%113===0)assert.equal(stairPixels(i).digest,digest)
    if(gold[i]!==digest)changes.push(i)
    max=Math.max(max,batch.indices.length/3)
  }
  return {counts,changes,images,frames,max}
},(t,parts)=>{
  const {changes,images,frames,max}=combine(parts,{sets:['images','frames'],lists:['changes'],maxima:['max']})
  const counts={}
  for(const part of parts)for(const [key,n] of Object.entries(part.counts))counts[key]=(counts[key]||0)+n
  assert.equal(gold.length,sampleCount)
  assert.equal(changes.length,0,'changed stairs '+changes.slice(0,20).join(', '))
  assert.deepEqual(Object.keys(counts).sort(),['dogleg','elbow','fork','straight','well','wind'])
  assert.deepEqual([...frames].sort(),['cane','folded','masonry','precast','steel','stone','timber'])
  assert(images.size>sampleCount*.99)
  t.diagnostic(JSON.stringify({counts,max,unique:images.size}))
})
