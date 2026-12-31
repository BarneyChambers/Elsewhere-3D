import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BatchedMesh,BoxGeometry,DepthTexture,InstancedMesh,Mesh,Scene,ShaderMaterial,Texture,WebGLRenderTarget} from 'three'
import {GraphicsRecovery,linkedPrograms} from '../src/graphics-recovery.js'

test('a lost context releases hidden motor batches, uniforms and off-scene buffers without discarding the models',()=>{
  const state=new GraphicsRecovery()
  const scene=new Scene(),shader=new ShaderMaterial(),chart=new Texture()
  shader.uniforms.chart={value:chart}
  const group=new BatchedMesh(8,96,240,shader),box=new BoxGeometry(),effect=new Scene()
  group.addInstance(group.addGeometry(box))
  group.visible=false
  const crowd=new InstancedMesh(box,shader,2)
  scene.add(group,crowd)
  effect.add(new Mesh(box,shader))
  const guest=new Mesh(new BoxGeometry(),shader)
  const actor=new Mesh(new BoxGeometry(),shader)
  const yard=new Scene(),boat=new Mesh(new BoxGeometry(),shader)
  yard.add(boat)
  const target=new WebGLRenderTarget(5,5),other=new WebGLRenderTarget(8,8)
  target.depthTexture=new DepthTexture(5,5)
  const view={scene,effect,frame:target,programsReady:true,peerView:{entries:new Map([[2,{actor:{root:guest}}]])}}
  const stages={packStage:{actor:{root:actor}},yardPreview:{scene:yard,target:other}}
  const before=group.geometry,matrices=group._matricesTexture
  const resources=[box,crowd,before,matrices,group._indirectTexture,chart,target,other,actor.geometry,guest.geometry,boat.geometry]
  const events=new Map()
  for(const r of resources)r.addEventListener('dispose',()=>events.set(r,1+(events.get(r)||0)))
  state.suspend(view,stages)
  for(const r of resources)assert.equal(events.get(r),1,r.type)
  assert.equal(group.geometry,before)
  assert.equal(group._matricesTexture,matrices)
  assert.equal(group.instanceCount,1)
  assert.equal(crowd.count,2)
  assert.equal(shader.uniforms.chart.value,chart)
  // Adding another type of car can replace the batch's original buffers.
  group.setGeometrySize(192,480)
  assert.notEqual(group.geometry,before)
  assert.equal(group.instanceCount,1)
  group.dispose()
  crowd.dispose()
})

test('losing the context before the first outfit or dashboard is attached retires each warmed atlas once',()=>{
  const state=new GraphicsRecovery()
  const dermis=new Texture(),fabric=new Texture(),poses=new Texture(),dials=new Texture()
  const outfitMaterial=new ShaderMaterial({uniforms:{dermis:{value:dermis},fabric:{value:fabric}}})
  const fitted=new ShaderMaterial({uniforms:{fabric:{value:fabric},poses:{value:poses}}})
  const dashboard=new ShaderMaterial({uniforms:{dials:{value:dials}}})
  const scene=new Scene()
  const view={scene,player:{outfitMaterial},cockpit:{fascia:{material:dashboard}},
    crowd:{fittings:{materials:[fitted]}},citizens:{fittings:{materials:[null,fitted]}}}
  const releases=[]
  for(const texture of [dermis,fabric,poses,dials]){
    texture.addEventListener('dispose',event=>{if(event.contextLost)releases.push(texture)})
  }
  state.suspend(view)
  assert.equal(releases.length,4)
  // The second loss now also finds those textures on live meshes.
  scene.add(new Mesh(new BoxGeometry(),[outfitMaterial,fitted,dashboard]))
  state.suspend(view)
  for(const texture of [dermis,fabric,poses,dials])assert.equal(releases.filter(t=>t===texture).length,2)
  assert.equal(outfitMaterial.uniforms.fabric.value,fabric)
})

const frame=()=>Promise.resolve()
test('a lost context cannot publish a new checkpoint until a replacement frame survives presentation',async()=>{
  const state=new GraphicsRecovery(frame),order=[]
  await state.present(()=>order.push('first'))
  state.suspend()
  const arriving=state.present(()=>order.push('destination')).then(()=>order.push('checkpoint'))
  await frame()
  assert.deepEqual(order,['first'])
  const first=state.restore(()=>order.push('stale'))
  state.suspend()
  assert.equal(await first,false)
  assert.equal(await state.restore(()=>order.push('linked')),true)
  await arriving
  assert.deepEqual(order,['first','linked','destination','checkpoint'])
  assert.equal(state.waiters.size,0)
  assert.equal(await state.restore(()=>assert.fail()),false)
})

test('a second loss between draw and display discards the frame and replays once',async()=>{
  const state=new GraphicsRecovery(frame)
  let n=0
  await state.present(()=>{
    if(++n===1){
      state.suspend()
      void state.restore(()=>{})
    }
  })
  assert.equal(n,2)
  assert.equal(state.lost,false)
})

test('a timeout keeps the old checkpoint available and a late restore releases no stale waiters',async()=>{
  const state=new GraphicsRecovery(frame)
  state.suspend()
  await assert.rejects(state.wait(1),/last saved game/)
  assert.equal(state.waiters.size,0)
  const err=Error('compile failed')
  await Promise.all([
    assert.rejects(state.present(()=>assert.fail()),err),
    assert.rejects(state.restore(()=>{throw err}),err)
  ])
  assert.equal(state.waiters.size,0)
})

test('cancelling an arrival during restoration removes only its waiter and cannot replace a checkpoint',async()=>{
  const state=new GraphicsRecovery(frame),abort=new AbortController(),draws=[]
  state.suspend()
  const cancelled=state.present(()=>draws.push('cancelled'),abort.signal)
  const current=state.present(()=>draws.push('current'))
  assert.equal(state.waiters.size,2)
  abort.abort()
  await assert.rejects(cancelled,{name:'AbortError'})
  assert.equal(state.waiters.size,1)
  await state.restore(()=>{})
  await current
  assert.deepEqual(draws,['current'])
  assert.equal(state.waiters.size,0)
  await assert.rejects(state.present(assert.fail,abort.signal),{name:'AbortError'})
})

test('cancelling after draw and before presentation still suppresses the checkpoint',async()=>{
  const abort=new AbortController(),state=new GraphicsRecovery(async()=>abort.abort())
  let draws=0
  await assert.rejects(state.present(()=>draws++,abort.signal),{name:'AbortError'})
  assert.equal(draws,1)
  assert.equal(state.waiters.size,0)
})

test('shader progress counts finished jobs even if the first one is still compiling',async()=>{
  let pending=true
  const gl={info:{programs:[{isReady:()=>!pending},{isReady:()=>true},{isReady:()=>true}]}}
  const progress=[]
  await linkedPrograms(gl,()=>true,()=>{pending=false},(done,total)=>progress.push([done,total]))
  assert.deepEqual(progress,[[2,3],[3,3]])
  await linkedPrograms(gl,()=>false,assert.fail,assert.fail)
})

test('a superseded graphics program is never polled against a replacement context',async()=>{
  let ready=false,reads=0,paints=0
  const gl={info:{programs:[{isReady(){reads++;return ready}}]}}
  const state=new GraphicsRecovery(frame)
  state.suspend()
  assert.equal(await state.restore(current=>linkedPrograms(gl,current,()=>{
    paints++
    state.suspend()
  })),false)
  assert.equal(reads,1)
  assert.equal(state.lost,true)
  assert.equal(await state.restore(current=>linkedPrograms(gl,current,()=>{paints++;ready=true})),true)
  assert.equal(reads,3)
  assert.equal(paints,2)
  assert.equal(state.lost,false)
})
