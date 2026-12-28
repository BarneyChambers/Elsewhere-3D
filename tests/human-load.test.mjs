import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import {Texture} from 'three'
import {createLibrary} from '../src/human/avatar.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {loadAssets} from '../tools/human/load.mjs'
import {counts,phaseAt,plan} from '../tools/human/load/plan.js'
import {makeWorkload} from '../tools/human/load/scene.js'
import {describe,gpuTimer,visibleStorage} from '../tools/human/load/measure.js'

test('all seven schedules fill a camera-facing grid with independent phases',()=>{
  assert.deepEqual(counts,[1,10,50,100,250,500,1000])
  for(const n of counts){
    const {actors,infected,width,height,bands}=plan(n)
    assert.equal(Object.values(bands).reduce((a,b)=>a+b,0),n)
    assert.equal(new Set(actors.map(a=>a.x+','+a.y)).size,n)
    for(const a of actors){
      assert.ok(a.x-.5>-width/2&&a.x+.5<width/2)
      assert.ok(a.y> -height/2&&a.y+2.06<height/2)
      assert.notEqual(phaseAt(a,0,infected),phaseAt(a,.2,infected))
    }
  }
  assert.deepEqual(plan(1000).bands,{'Horde 2':1000})
  assert.throws(()=>plan(1001))
})

test('real offline crowd and town meshes accept all submissions without lifting the simulation limit',async()=>{
  const previous=globalThis.GAME_FILES
  const {files,bank}=await loadAssets()
  assert.deepEqual(Object.keys(bank).sort(),['core','outfit','rig'])
  const lib=await createLibrary(id=>gunzipSync(Buffer.from(bank[id],'base64')),()=>new Texture())
  let workload
  try{
    globalThis.GAME_FILES=files
    workload=await makeWorkload(lib,async name=>{
      const {scene:root,animations}=await motionReference(name)
      const meshes=[]
      root.traverse(o=>{if(o.isSkinnedMesh)meshes.push(o)})
      meshes.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
      return {root,animations,mesh:meshes[0],meshes}
    })
    for(const n of counts){
      const {individual,batches}=workload.setup(n)
      workload.animate(.375)
      const stats=visibleStorage(workload.scene)
      assert.equal(individual+batches.reduce((a,b)=>a+b,0),n)
      assert.ok(stats.triangles>0&&stats.geometryBytes>0)
      let bodies=0
      workload.scene.traverseVisible(m=>{
        if(m.name==='HM08 body')bodies++
        if(!m.isInstancedMesh)return
        const {poses}=m.material.uniforms,data=poses.value.image.data
        assert.ok(m.count<=m.instanceMatrix.count)
        for(let i=0;i<m.count;i++){
          const a=m.instanceMatrix.array,j=16*i
          assert.ok(Number.isInteger(a[j+3])&&a[j+3]>=0&&(a[j+3]+2)*24*16<=data.length)
          assert.ok(a[j+7]>=0&&a[j+7]<1)
          assert.equal(a[j+15],1)
        }
      })
      assert.equal(bodies,individual)
      if(n===1000){
        assert.deepEqual(batches,[250,250,250,250])
        assert.equal(stats.draws,4)
        assert.ok(stats.baseTextureBytes>0)
      }
    }
  }finally{
    workload?.dispose()
    if(previous===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=previous
  }
})

test('GPU measurement is optional, waits for completion, rejects disjoint results and releases every query',async()=>{
  assert.deepEqual(describe([1,10,2,3]),{n:4,median:2.5,mean:4,max:10})
  for(const mode of ['available','unsupported','disjoint','timeout','throw']){
    let released=0,ended=0,painted=0,waits=0
    const gl={getExtension:()=>mode==='unsupported'?null:{TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2},
      QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,
      getParameter:()=>mode==='disjoint',
      createQuery:()=>({}),beginQuery(){},endQuery(){ended++},deleteQuery(){released++},
      getQueryParameter(q,key){return key===3?mode!=='timeout'&&waits>=2:3250000}}
    const timer=gpuTimer(gl,async()=>{waits++})
    if(mode==='throw'){
      assert.throws(()=>timer.draw(()=>{throw Error('draw')}))
      timer.release()
      assert.equal(released,1)
      assert.equal(ended,1)
      continue
    }
    timer.draw(()=>{painted++})
    const r=await timer.results()
    assert.equal(painted,1)
    assert.equal(ended,mode==='unsupported'?0:1)
    assert.equal(released,ended)
    if(mode==='available'){
      assert.equal(r.gpuMs.median,3.25)
      assert.deepEqual(r.gpuNs,[3250000])
    }else{
      assert.equal(r.gpuMs,null)
      assert.equal(r.gpuNs,null)
    }
  }
})
