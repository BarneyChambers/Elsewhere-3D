import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {BoxGeometry,InstancedMesh,InstancedBufferAttribute,Scene,ShaderMaterial,Matrix4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {FittingRoom} from '../src/wardrobe/live.js'
import {detail} from '../src/wardrobe/catalogue.js'
import {AssemblyPool} from '../src/wardrobe/assembly.js'
import {bindPose,skeleton,encodeGeometry,decodeGeometry} from '../src/wardrobe/mesh-packet.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {attireCode} from '../src/wardrobe/encounters.js'

const io=new NodeIO()
const doc=await io.read('assets/characters/man-in-t-shirt.glb')
for(const texture of doc.getRoot().listTextures())texture.dispose()
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
const sk=mesh.skeleton
const send=geometry=>{
  const {data,transfer}=encodeGeometry(geometry)
  const result=structuredClone(data,{transfer})
  for(const buffer of transfer)assert.equal(buffer.byteLength,0)
  return result
}
test('transferring worker buffers preserves the entire fitted mesh at every distance',()=>{
  const rig=skeleton(structuredClone(bindPose(sk)))
  for(const lod of [0,1,2]){
    const state=dress(15,291,2),options={lod,female:true,build:'Chubby',crowd:true}
    const expected=outfitMesh(sk,3,state,options)
    const actual=decodeGeometry(send(outfitMesh(rig,3,state,options)))
    assert.deepEqual(actual.boundingSphere,expected.boundingSphere)
    const {rigJoints,fabricUV,position}=actual.attributes
    assert.equal(rigJoints.isFloat16BufferAttribute,true)
    assert.equal(rigJoints.array.byteLength,position.count*8)
    assert(!fabricUV.isFloat16BufferAttribute)
    for(let i=0;i<rigJoints.count;i++){
      const a=rigJoints.getX(i),b=rigJoints.getY(i),weight=rigJoints.getZ(i)
      assert(Number.isInteger(a)&&a>=0&&a<sk.bones.length)
      assert(Number.isInteger(b)&&b>=0&&b<sk.bones.length)
      assert(weight>=0&&weight<=1)
      assert([1,2,4,8,16,32].includes(rigJoints.getW(i)))
    }
    assert.deepEqual(actual.index.array,expected.index.array)
    assert.deepEqual(Object.keys(actual.attributes),Object.keys(expected.attributes))
    for(const [name,a] of Object.entries(actual.attributes)){
      const b=expected.attributes[name]
      assert.equal(a.normalized,b.normalized)
      assert.equal(a.itemSize,b.itemSize)
      assert.deepEqual(a.array,b.array)
    }
    expected.dispose()
    actual.dispose()
  }
})

function setup(infected=true){
  const view={scene:new Scene(),quality:1,settings:{blood:true},material:uniforms=>new ShaderMaterial({uniforms})}
  const band=new InstancedMesh(new BoxGeometry(),view.material({poses:{value:{}}}),2)
  for(const name of ['crossPose','facade','opening'])
    band.geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(8),4))
  const worker={
    postMessage(m){this.request=structuredClone(m)},
    terminate(){this.terminated=true},
    complete(){
      const {bind,model,look,options}=this.request
      if(bind)this.sk=skeleton(bind)
      this.onmessage({data:send(outfitMesh(this.sk,model,look,options))})
    }
  }
  const pool=new AssemblyPool(()=>worker,1)
  const room=new FittingRoom(view,[{mesh}],infected,pool)
  const game={seedInt:784,day:1}
  const actor={id:'sample',attire:attireCode(784,'sample',{preset:1}),model:1}
  const show=(lod=0,a=actor)=>room.show(game,a,0,lod,band,0,new Matrix4())
  return {view,show,worker,room,pool,actor,band,game}
}

test('a hidden threat is fitted offscreen without creating a mesh or waiting a frame on a turn',()=>{
  const {view,room,game,actor,band,show,worker,pool}=setup()
  const back=[{z:actor,d:36,slot:-1}],tracks=new WeakMap()
  try{
    room.begin()
    room.prepareTurn(game,back,tracks)
    assert.equal(worker.request.options.lod,1)
    assert.equal(worker.request.options.crowd,true)
    worker.complete()
    const prepared=room.pending.get(actor.id)
    for(let i=0;i<12;i++){
      room.begin()
      room.prepareTurn(game,back,tracks)
      assert.equal(room.pending.get(actor.id),prepared)
      assert.equal(room.promotions,0)
      assert.equal(room.cache.size,0)
      assert.equal(room.used,0)
      assert.equal(view.scene.children.length,0)
    }
    room.begin()
    assert(show(0))
    assert.equal(room.cache.get(actor.id).lod,1)
    assert.equal(room.used,1)
    assert.equal(room.promotions,0)
    assert.equal(band.instanceMatrix.array[15],3)
    room.begin()
    assert(show(0))
    assert.equal(worker.request.options.lod,0)
    worker.complete()
    room.begin()
    assert(show(0))
    assert.equal(room.cache.get(actor.id).lod,0)
    room.release(actor.id,room.cache.get(actor.id))
  }finally{pool.stop()}
})

test('preparation is bounded by spare work, sight, speed and distance and never cuts clothing synchronously',()=>{
  const {view,room,game,actor,show,worker,pool}=setup()
  const tracks=new WeakMap(),back=Array.from({length:23},(_,i)=>({z:{...actor,id:'hidden'+i,hp:30},d:49,slot:-1}))
  try{
    room.begin()
    room.prepareTurn({...game,speed:13},back,tracks)
    room.prepareTurn({...game,flight:true},back,tracks)
    tracks.set(actor,{specialist:true})
    room.prepareTurn(game,[{z:actor,d:2,slot:-1},{...back[0],d:28**2},{...back[1],slot:0},
      {...back[2],z:{...actor,id:'dead',hp:0}}],tracks)
    assert.equal(worker.request,undefined)
    assert(!show(0))
    worker.complete()
    room.prepareTurn(game,back,tracks)
    assert.equal(room.pending.size,1,'a visible request owns the tick')
    room.begin()
    assert(show(0))
    view.quality=0
    for(let i=0;i<29;i++){
      room.begin()
      room.prepareTurn(game,back,tracks)
      assert(room.promotions<=1)
      if(room.promotions)worker.complete()
      assert(room.pending.size<=10)
    }
    assert.equal(room.pending.size,10)
    assert.equal(room.cache.size,1)
    for(let i=0;i<5;i++)room.begin()
    assert.equal(room.pending.size,0,'distant or departed actors release pending arrays')
    pool.stop()
    room.begin()
    room.prepareTurn(game,back,tracks)
    assert.equal(room.promotions,0)
    assert.equal(room.pending.size,0)
    room.release(actor.id,room.cache.get(actor.id))
  }finally{pool.stop()}
})

test('prepared clothing cannot leak a retired uniform, acquired armour or stale blood setting onto a live actor',()=>{
  for(const field of ['attire','gear','blood']){
    const {view,room,game,actor,show,worker,pool}=setup()
    try{
      room.begin()
      room.prepareTurn(game,[{z:actor,d:4,slot:-1}],new WeakMap())
      worker.complete()
      if(field==='attire')actor.attire=attireCode(game.seedInt,actor.id,{preset:8})
      if(field==='gear')actor.gear='vest'
      if(field==='blood')view.settings.blood=false
      room.begin()
      assert(!show(0))
      assert.equal(room.cache.size,0)
      worker.complete()
      room.begin()
      assert(show(0))
      const result=room.cache.get(actor.id)
      assert.equal(result.code,actor.attire)
      assert.equal(result.gear,actor.gear)
      assert.equal(result.blood,view.settings.blood)
      room.release(actor.id,result)
    }finally{pool.stop()}
  }
})

test('keep the proxy while a fit is pending, discard stale preferences, then change detail in place',()=>{
  const {show,view,worker,room,pool,actor,band}=setup()
  try{
    room.begin()
    assert(!show(1))
    assert.equal(band.instanceMatrix.array[15],1)
    assert(worker.request.bind)
    assert(!show(0,{...actor,id:'another'}))
    assert.equal(room.pending.size,1)
    worker.complete()
    view.settings.blood=false
    room.begin()
    assert(!show(1))
    assert.equal(room.cache.size,0)
    assert.equal(worker.request.bind,null)
    assert.equal(worker.request.options.blood,false)
    worker.complete()
    room.begin()
    assert(show(1))
    const proxy=room.cache.get(actor.id)
    assert.equal(proxy.lod,1)
    assert.equal(band.instanceMatrix.array[15],3)
    room.begin()
    assert(show(0))
    assert.equal(room.cache.get(actor.id),proxy)
    assert(proxy.mesh.visible)
    worker.complete()
    room.begin()
    assert(show(0))
    const close=room.cache.get(actor.id)
    assert.equal(close.lod,0)
    assert.notEqual(close.mesh,proxy.mesh)
    assert.equal(proxy.mesh.parent,null)
    assert.equal(room.pending.size,0)
    room.release(actor.id,close)
  }finally{pool.stop()}
})

test('a cached outfit follows its current shadow and mirror layers during promotion',()=>{
  for(const infected of [false,true]){
    const {show,worker,room,pool,actor,band}=setup(infected)
    try{
      room.begin()
      assert(!show(1))
      worker.complete()
      room.begin()
      assert(show(1))
      const proxy=room.cache.get(actor.id)
      for(const mask of [7,1,5]){
        band.layers.mask=mask
        room.begin()
        assert(show(0))
        assert.equal(room.cache.get(actor.id),proxy)
        assert.equal(proxy.mesh.layers.mask,mask)
      }
      room.release(actor.id,proxy)
    }finally{pool.stop()}
  }
})

test('a spare worker cuts one matching shadow outfit after visible work and releases both geometries',()=>{
  const {room,worker,pool,show,actor,band,view}=setup()
  view.quality=2
  try{
    room.begin()
    assert(!show())
    worker.complete()
    room.begin()
    assert(show())
    const close=room.cache.get(actor.id)
    room.prepareCaster()
    assert(!room.cutting)
    for(let i=0;i<6;i++){room.begin();assert(show())}
    room.promotions=1
    room.prepareCaster()
    assert(!room.cutting)
    room.begin()
    assert(show())
    view.uniforms={directSun:{value:0},mirrorOn:{value:0}}
    room.prepareCaster()
    assert(!room.cutting)
    view.uniforms.mirrorOn.value=1
    room.prepareCaster()
    assert.equal(room.cutting.entry,close)
    assert.equal(worker.request.options.lod,1)
    assert.equal(worker.request.look.seed,close.state.seed)
    assert.equal(worker.request.look.stage,close.state.stage)
    assert.equal(worker.request.options.blood,close.blood)
    assert.equal(room.pending.size,0)
    assert(!pool.available)
    room.prepareCaster()
    assert(!close.caster)
    worker.complete()
    room.begin()
    for(const key of ['crossPose','facade','opening'])band.geometry.attributes[key].setXYZW(0,4,3,2,1)
    assert(show())
    room.prepareCaster()
    assert(pool.available)
    assert.equal(room.casters.size,1)
    assert.equal(close.caster.material.defines.STATIC_PORTRAIT,1)
    assert(close.caster.geometry.index.count<close.mesh.geometry.index.count)
    for(const key of ['crossPose','facade','opening']){
      const stream=close.caster.geometry.attributes[key]
      assert.equal(stream,close.mesh.geometry.attributes[key])
      assert.deepEqual([...stream.array],[4,3,2,1])
    }
    let released=0
    for(const g of [close.mesh.geometry,close.caster.geometry])g.addEventListener('dispose',()=>released++)
    view.settings.blood=false
    room.begin()
    assert(!show())
    assert.equal(released,2)
    assert(!room.casters.size)
    assert.equal(room.cache.size,0)
  }finally{pool.stop()}
})

test('a prepared outfit survives promotion and returns to the main camera without a new worker job',()=>{
  const {room,worker,pool,show,actor,view}=setup()
  view.quality=2
  try{
    room.begin()
    assert(!show(1))
    worker.complete()
    room.begin()
    assert(show(1))
    const middle=room.cache.get(actor.id).mesh.geometry
    let disposed=0
    middle.addEventListener('dispose',()=>disposed++)
    room.begin()
    assert(show(0))
    worker.complete()
    room.begin()
    assert(show(0))
    const close=room.cache.get(actor.id)
    assert.equal(close.caster.geometry,middle)
    assert.equal(middle.attributes.crossPose,close.mesh.geometry.attributes.crossPose)
    for(let i=0;i<=detail.demotion;i++){
      room.begin()
      assert(show(1))
      room.prepareCaster()
      assert(pool.available)
    }
    const distant=room.cache.get(actor.id)
    assert.equal(distant.lod,1)
    assert.equal(distant.mesh.geometry,middle)
    assert.equal(disposed,0)
    assert.equal(room.casters.size,0)
    room.release(actor.id,distant)
    assert.equal(disposed,1)
  }finally{pool.stop()}
})

test('a retired actor cannot install a late shadow fit into a new resident with the same id',()=>{
  const {room,worker,pool,show,actor,view}=setup()
  view.quality=2
  try{
    room.begin()
    assert(!show())
    worker.complete()
    for(let i=0;i<8;i++){room.begin();assert(show())}
    room.prepareCaster()
    assert(room.cutting)
    const prior=room.cache.get(actor.id)
    actor.attire=attireCode(784,actor.id,{preset:8})
    room.begin()
    assert(!show())
    assert(!room.cutting)
    worker.complete()
    room.begin()
    assert(!show())
    worker.complete()
    room.begin()
    assert(show())
    const next=room.cache.get(actor.id)
    assert.notEqual(next,prior)
    assert.equal(next.code,actor.attire)
    assert(!next.caster)
    assert(!room.casters.size)
    room.release(actor.id,next)
  }finally{pool.stop()}
})

test('an obsolete outfit never occupies a reused slot, failed workers fall back to the same generator',()=>{
  const {show,worker,room,pool,actor}=setup()
  try{
    room.begin()
    assert(!show())
    const code=actor.attire
    actor.attire=attireCode(784,'sample',{preset:8})
    assert.notEqual(code,actor.attire)
    worker.complete()
    room.begin()
    assert(!show())
    assert.equal(worker.request.look.preset,8)
    worker.onerror()
    assert(pool.failed&&worker.terminated)
    room.begin()
    assert(show())
    const entry=room.cache.get(actor.id)
    assert.equal(entry.code,actor.attire)
    assert.equal(room.pending.size,0)
    room.release(actor.id,entry)
  }finally{pool.stop()}
})
