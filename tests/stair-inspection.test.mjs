import test from 'node:test'
import assert from 'node:assert/strict'
import {stairConcepts,stairCatalog} from '../Elsewhere/src/stair-concepts.js'
import {roomBatch} from '../src/interior.js'
import {timberPost} from '../src/stair-balustrade.js'
import {stairInspection,stairOutline} from '../tools/stair-selection.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {stairExamples} from '../tools/stair-study.mjs'
import {stairStudy} from '../tools/stair-samples.js'
import {visiblePixels} from '../tools/inspection-projection.js'

test('every stair term selects its own visible geometry in the production room',t=>{
  const refs=stairExamples(),counts={},outlines=new Map()
  for(const [key,id] of Object.entries(stairCatalog)){
    const study=stairStudy(refs[key],key)
    const {selected,room,batches:[batch]}=study
    assert.equal(selected.id,String(id),key)
    assert(stairConcepts(room.stairs).includes(selected.id),key)
    const {outline}=selected,n=batch.data.length/STRIDE
    assert(outline.length>0&&outline.every(i=>Number.isInteger(i)&&i>=0&&i<n),key)
    if(!selected.fullRoom)assert(outline.length<study.trace.stairOutline.length,key+' selects the entire staircase')
    outlines.set(key,outline)
    counts[key]=Math.min(visiblePixels(study,200,120),visiblePixels(study,120,156))
    if(counts[key]<26)t.diagnostic(key+' has only '+counts[key]+' pixels')
    const ordinary=roomBatch(room)
    assert.deepEqual(batch.indices,ordinary.indices,key)
    assert.deepEqual(batch.data,ordinary.data,key)
  }
  for(const [a,b] of [['wallLamp','landing'],['tread','riser'],['handrail','baluster'],['rods','runner'],
    ['newel','newelBolt'],['cap','collar'],['wreath','solidNewel'],['voussoir','impost']]){
    assert.notDeepEqual(outlines.get(a),outlines.get(b),a+' uses '+b)
  }
  assert.ok(counts.apron>570,'show the timber under the slab instead of a strip at the ceiling')
  t.diagnostic(JSON.stringify(Object.entries(counts).sort((a,b)=>a[1]-b[1]).slice(0,8)))
  assert.deepEqual(Object.entries(counts).filter(([,n])=>n<26),[])
})
test('the turned collar fits between both shoulders without breaking through the painted blocks',()=>{
  for(const post of [.088,.106])for(const lightDetail of [true,false]){
    const m=Object.assign(new Batch(),stairInspection(),{lightDetail})
    const s={design:{section:{post,paint:true}},railing:'turned'}
    timberPost(m,s,{joinery:0xeeddbc,handle:0x873413,oak:0xb04715},[0,0],[.6,.8],0)
    const {data}=m.bake(),v=stairOutline(m,'collar').map(i=>data.slice(i*STRIDE,i*STRIDE+3))
    const lo=Math.min(...v.map(p=>p[1])),hi=Math.max(...v.map(p=>p[1]))
    assert.ok(lo>=.1989&&lo<=.2011&&hi>=.2719&&hi<=.2741,'seated in the shoulders')
    for(const [x,y,z] of v){
      const width=post+(y<.21?.03:.012)
      assert.ok(Math.hypot(x,z)<=width*.5+.0001,'bead protrudes through a square shoulder')
    }
  }
})
