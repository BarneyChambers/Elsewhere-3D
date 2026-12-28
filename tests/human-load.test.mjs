import assert from 'node:assert/strict'
import {test} from 'node:test'
import {gunzipSync} from 'node:zlib'
import sharp from 'sharp'
import {BoxGeometry,DataTexture,DoubleSide,InstancedMesh,Mesh,MeshBasicMaterial,PerspectiveCamera,Scene,Texture} from 'three'
import {createLibrary} from '../src/human/avatar.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {crowdStats} from '../tools/human/crowd-benchmark.mjs'
import {loadAssets} from '../tools/human/load.mjs'
import {probeCells} from '../tools/human/load-review.mjs'
import {comparisons,counts,phaseAt,plan,viewport} from '../tools/human/load/plan.js'
import {makeWorkload} from '../tools/human/load/scene.js'
import {describe,drawStats,gpuTimer,visibleStorage} from '../tools/human/load/measure.js'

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

test('side-by-side layouts hold the person, pose row and physical scale across all nine tiers',()=>{
  for(const key of comparisons){
    const {actors,infected,columns,width,height}=plan(key)
    assert.equal(columns,9)
    assert.equal(actors.length,36)
    for(let i=0;i<4;i++){
      const row=actors.filter(a=>a.model===i)
      assert.equal(row.length,9)
      assert.equal(new Set(row.map(a=>phaseAt(a,.375,infected))).size,1)
      assert.equal(new Set(row.map(a=>a.id)).size,1)
      for(const a of row)assert.ok(Math.abs(a.x)+.7<width/2&&Math.abs(a.y+.96)+1.08<height/2)
    }
  }
})

test('contact probes detect a missing actor and measure occupied pixels independently of the labels',async()=>{
  const {width,height}=viewport
  const layout=plan('infected'),unit=width/layout.width
  const data=Buffer.alloc(width*height*3)
  for(const actor of layout.actors.slice(0,-1)){
    const x=Math.round(width/2+actor.x*unit),feet=Math.round(height/2-actor.y*unit)
    for(let h=0;h<157;h++)for(let u=x-18;u<x+18;u++){
      const k=((feet-h)*width+u)*3
      data[k]=h>80?128:64
      data[k+1]=80
      data[k+2]=30
    }
  }
  const png=await sharp(data,{raw:{width,height,channels:3}}).png().toBuffer()
  const {visible,contacts}=await probeCells(png,'infected')
  assert.equal(visible,35)
  assert.equal(contacts[0].silhouettePx,157)
  assert.deepEqual(contacts[0].torsoRGB,[128,80,30])
  assert.deepEqual(contacts[0].legsRGB,[64,80,30])
  assert.equal(contacts.at(-1).silhouettePx,0)
  assert.equal(contacts.at(-1).torsoRGB,null)
})

test('colour-pass estimates separate masked indices, allocated streams and shared textures',()=>{
  const scene=new Scene(),camera=new PerspectiveCamera()
  const g=new BoxGeometry(),tile=new DataTexture(new Uint8Array(16),2,2)
  const m=new MeshBasicMaterial({map:new Texture()})
  m.userData.hmGrain={value:tile}
  g.setDrawRange(6,12)
  const body=new Mesh(g,m)
  body.name='HM08 body'
  body.userData.loadTier='HM08 0'
  const proxy=new InstancedMesh(g,m,8)
  proxy.count=2
  proxy.userData.loadTier='Horde 2'
  const hidden=new Mesh(g,m)
  hidden.layers.set(1)
  scene.add(body,proxy,hidden)
  const stats=visibleStorage(scene,{camera})
  assert.equal(stats.draws,2)
  assert.equal(stats.bodySourceTriangles,12)
  assert.equal(stats.bodyTriangles,4)
  assert.equal(stats.maskedBodyTriangles,8)
  assert.equal(stats.triangles,12)
  assert.equal(stats.unmaskedTriangles,20)
  assert.equal(stats.tiers['Horde 2'].triangles,8)
  assert.equal(stats.geometryBytes,stats.tiers['HM08 0'].geometryBytes+8*16*4)
  assert.equal(stats.textures,2)
  assert.equal(stats.baseTextureBytes,16)
  assert.equal(stats.unknownTextures,1)
  const renderer={info:{render:{calls:2,triangles:12}}},workload={scene,camera,submitted:3}
  assert.deepEqual(drawStats(renderer,workload,3).storage,stats)
  assert.throws(()=>drawStats(renderer,workload,4),/Submitted 3/)
  renderer.info.render.triangles=20
  assert.throws(()=>drawStats(renderer,workload,3),/Draw accounting mismatch/)
  const two=new MeshBasicMaterial({transparent:true,side:DoubleSide})
  const off=new MeshBasicMaterial({visible:false})
  proxy.material=[two,off,two,two,two,two]
  body.visible=false
  const groups=visibleStorage(scene,{camera})
  assert.equal(groups.draws,2) // only the third group is drawn, once per side
  assert.equal(groups.triangles,8)
  two.forceSinglePass=true
  assert.equal(visibleStorage(scene,{camera}).triangles,4)
  proxy.count=0
  assert.equal(visibleStorage(scene,{camera}).draws,0)
})

test('production counters include level three and keep fitted residents inside the wardrobe budget',()=>{
  const scene=new Scene(),cam=new PerspectiveCamera()
  const proxy=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial(),4)
  proxy.bodies=proxy.count=3
  const human=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  human.name='HM08 body'
  const cut=new Mesh(new BoxGeometry(),new MeshBasicMaterial())
  scene.add(human,cut,proxy)
  const humans={limit:4,cache:new Map([[5,{mount:human,lod:3}]])}
  const fittings={humans,cache:new Map([[6,{mesh:cut,lod:1}]])}
  const stats=crowdStats({scene,cam,crowd:{fittings,bands:[proxy]},quality:2})
  assert.deepEqual(stats.bands,{'HM08 3':1,'Wardrobe 1':1,'Horde 0':3})
  assert.deepEqual([stats.near,stats.medium,stats.far],[0,0,1])
  assert.equal(stats.draws,3)
  assert.equal(stats.triangles,60)
  assert.equal(stats.humanLimit,4)
  assert.equal(stats.wardrobeLimit,40)
  assert.equal(stats.assembliesPerFrame,2)
})

test('real offline crowd and town meshes accept all submissions without lifting the simulation limit',async()=>{
  const previous=globalThis.GAME_FILES
  const {files,bank,images}=await loadAssets()
  assert.deepEqual(Object.keys(bank).sort(),['core','outfit','rig'])
  assert.deepEqual(Object.keys(images).sort(),['dermis','fabric'])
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
    let residents
    for(const key of [...counts,...comparisons]){
      if(comparisons.includes(key))await workload.prepare(images,async url=>{
        const t=new Texture()
        t.name=url===images.dermis?'dermis':'fabric'
        return t
      })
      const {individual,batches,bands,count:n,identities}=workload.setup(key)
      if(comparisons.includes(key)){
        const people=identities.map(({id,model,preset,age,hair,tone})=>({id,model,preset,age,hair,tone}))
        assert.equal(people.length,4)
        assert.ok(identities.every(p=>p.age>=18&&p.bindHeight>1.35&&p.bindHeight<2.15&&p.items.length>=3))
        if(key==='residents')residents=people
        else assert.deepEqual(people,residents)
      }else assert.equal(n,key)
      workload.animate(.375)
      const stats=visibleStorage(workload.scene,{camera:workload.camera})
      assert.equal(individual+batches.reduce((a,b)=>a+b,0),n)
      assert.ok(stats.triangles>0&&stats.geometryBytes>0)
      assert.deepEqual(Object.keys(stats.tiers).sort(),Object.keys(bands).sort())
      for(const key of ['triangles','draws','meshes','bodyTriangles','maskedBodyTriangles']){
        assert.equal(stats[key],Object.values(stats.tiers).reduce((s,t)=>s+t[key],0))
      }
      const full=lib.core.lods.reduce((s,indices,i)=>s+indices.length/3*(bands['HM08 '+i]??0),0)
      assert.equal(stats.bodySourceTriangles,full)
      assert.equal(stats.bodyTriangles+stats.maskedBodyTriangles,full)
      assert.equal(stats.unmaskedTriangles,stats.triangles+stats.maskedBodyTriangles)
      if(individual)assert.ok(stats.bodyTriangles>0&&stats.maskedBodyTriangles>0)
      let bodies=0
      workload.scene.traverseVisible(m=>{
        if(m.name==='HM08 body')bodies++
        if(!m.isInstancedMesh)return
        if(m.userData.loadTier.startsWith('Wardrobe ')){
          assert.equal(m.count,1)
          assert.equal(m.material.defines.TAILORED,1)
          assert.equal(!!m.material.defines.TAILORED_HORDE,key==='infected')
          assert.equal(m.material.uniforms.fabric.value.name,'fabric')
          assert.equal(m.material.uniforms.dermis.value.name,'dermis')
        }
        if(m.userData.loadTier==='Horde 0')assert.equal(m.material.uniforms.dermis.value.name,'dermis')
        const {poses}=m.material.uniforms,data=poses.value.image.data
        assert.ok(m.count<=m.instanceMatrix.count)
        if(m.userData.loadTier.startsWith('Street ')){
          for(let i=0;i<m.count;i++){
            assert.ok(m.instanceColor.getX(i)>2)
            for(const value of [m.instanceColor.getX(i),m.instanceColor.getY(i),m.instanceColor.getZ(i)])
              assert.ok(Number.isInteger(value)&&value>=0&&value<2**24)
          }
        }
        for(let i=0;i<m.count;i++){
          const a=m.instanceMatrix.array,j=16*i
          assert.ok(Number.isInteger(a[j+3])&&a[j+3]>=0&&(a[j+3]+2)*24*16<=data.length)
          if(identities)assert.equal(a[j+7],0)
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
