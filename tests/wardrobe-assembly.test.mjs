import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {BoxGeometry,InstancedMesh,InstancedBufferAttribute,Scene,ShaderMaterial,Matrix4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {FittingRoom} from '../src/wardrobe/live.js'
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
    const state=dress(15,291,2),options={lod,female:true,build:'Chubby'}
    const expected=outfitMesh(sk,3,state,options)
    const actual=decodeGeometry(send(outfitMesh(rig,3,state,options)))
    assert.deepEqual(actual.boundingSphere,expected.boundingSphere)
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

function setup(){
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
  const room=new FittingRoom(view,[{mesh}],true,pool)
  const game={seedInt:784,day:1}
  const actor={id:'sample',attire:attireCode(784,'sample',{preset:1}),model:1}
  const show=(lod=0,a=actor)=>room.show(game,a,0,lod,band,0,new Matrix4())
  return {view,show,worker,room,pool,actor,band}
}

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
