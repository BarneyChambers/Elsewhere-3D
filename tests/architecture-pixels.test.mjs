import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fabricCatalog,fabricDefects} from '../Elsewhere/src/fabric.js'
import {studyParcel,readArchive} from '../Elsewhere/tools/fabric-lab.mjs'
import {stairCatalog,stairConcepts} from '../Elsewhere/src/stair-concepts.js'
import {stairExample,stairExamples} from '../tools/stair-study.mjs'
import {roomBatch} from '../src/interior.js'
import {examples,replay} from '../tools/installed-study.mjs'
import {STRIDE} from '../src/mesh.js'
import {area,dist} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {construct,pixelDigest,imageCount} from '../tools/architecture-study.mjs'
import {renderTest,combine} from './render-ranges.mjs'

const expected=JSON.parse(readFileSync(new URL('architecture-pixels.json',import.meta.url)))

renderTest(import.meta.url,fn=>test('4,096 rendered parcels match their pixel baselines and cover the full selector set',fn),
  imageCount,(start,end)=>{
  const seen=new Set(),choices=new Set(),changes=[]
  for(let i=start;i<end;i++){
    const parcel=studyParcel(i),{f,design:d,origin}=parcel
    assert.deepEqual(fabricDefects(f.tags,f.holes),[],f.id)
    const {batches,door,room,concepts}=construct(parcel)
    assert(dist(door.p,origin)<.001&&area(room.p)>8,f.id)
    const plan=roofPlan(f)
    assert.equal(plan.rise>0,d.roof!=='flat',f.id+' '+d.roof)
    assert.equal(room.fabricPlan,d.plan)
    for(const c of concepts)seen.add(c)
    for(const k in fabricCatalog)choices.add(k+'.'+d[k])
    for(const {data,indices} of batches){
      assert(data.every(Number.isFinite),f.id)
      assert.equal(indices.length%3,0)
      assert(indices.every(k=>k*STRIDE<data.length),f.id)
    }
    const digest=pixelDigest(batches)
    if(expected[i]!==digest)changes.push(i)
    if(i%257===0)assert.equal(pixelDigest(construct(studyParcel(i)).batches),digest)
  }
  return {seen,choices,changes}
},(t,parts)=>{
  const manifest=readArchive('coverage')
  const {seen,choices,changes}=combine(parts,{sets:['seen','choices'],lists:['changes']})
  assert.equal(expected.length,imageCount)
  assert.equal(changes.length,0,'changed seeds: '+changes.slice(0,20).join(', '))
  assert(new Set(expected).size>imageCount*.99)
  for(const [facet,values] of Object.entries(fabricCatalog))
    for(const key of Object.keys(values))assert(choices.has(facet+'.'+key),facet+'.'+key)
  const exterior=seen.size
  const rooms=new Map(Object.values(examples()).map(ref=>[JSON.stringify(ref),ref]))
  for(const ref of rooms.values()){
    const installed=[]
    roomBatch(replay(ref).room,false,null,0,null,{installed})
    for(const {id} of installed)seen.add(id)
  }
  const stairs=new Map()
  for(const [key,ref] of Object.entries(stairExamples())){
    if(!stairs.has(ref.seed))stairs.set(ref.seed,stairExample(ref.seed))
    const {s,batch}=stairs.get(ref.seed)
    const id=String(stairCatalog[key])
    assert.equal(ref.id,id)
    assert(batch.indices.length&&stairConcepts(s).includes(id),key)
    assert(manifest.rows[id].generators.some(g=>g.example==='tests/stair-witnesses.json#'+key),key)
    seen.add(id)
  }
  for(const [id,row] of Object.entries(manifest.rows))if(row.status==='implemented')assert(seen.has(id),id)
  t.diagnostic(seen.size+' Getty IDs including '+exterior+' on '+imageCount+' parcels plus '+rooms.size+' furnished floors and '+stairs.size+' staircase studies')
})
