import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Texture,Vector3,AnimationMixer} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary,HumanAvatar,selectHumanLOD} from '../src/human/avatar.js'

const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const library=await createLibrary(bytes,async()=>new Texture())
test('preview refits the same mesh, updates clothing masks and disposes all owned buffers',async()=>{
  const {scene,skeleton,animations}=await motionReference()
  const avatar=new HumanAvatar(library,skeleton)
  scene.add(avatar.root)
  const person=generateAppearance(6,'Builder')
  avatar.fit(person)
  const body=avatar.body,skin=body.geometry,parts=avatar.outfit.group.children
  assert.ok(parts.length>=3)
  const count=skin.drawRange.count
  assert.ok(count>0&&count<library.core.index.length)
  const before=skin.attributes.position.array.slice()
  person.style.outer='none'
  person.style.top='none'
  person.style.bottom='none'
  person.morphs.height=1
  avatar.fit(person)
  assert.equal(avatar.body.geometry,skin)
  assert.notEqual(count,skin.drawRange.count)
  assert.notDeepEqual(before,skin.attributes.position.array)
  const mixer=new AnimationMixer(scene)
  mixer.clipAction(animations.find(a=>a.name==='walk')).play()
  mixer.update(.13)
  avatar.update(.13,{mood:'Smile'})
  scene.updateMatrixWorld(true)
  const p=new Vector3()
  for(const mesh of [body,...parts]){
    assert.equal(mesh.skeleton,avatar.pose.skeleton)
    const a=mesh.geometry.attributes.position
    for(let i=0;i<a.count;i+=113){
      mesh.getVertexPosition(i,p)
      assert.ok(p.length()<4)
    }
  }
  let released=0
  const owned=[body,...parts]
  for(const m of owned)m.geometry.addEventListener('dispose',()=>released++)
  avatar.dispose()
  assert.equal(avatar.root.parent,null)
  assert.equal(released,owned.length)
})
test('promotions respect screen size, load and hysteresis',()=>{
  assert.equal(selectHumanLOD({pixels:500,hero:true}),0)
  assert.equal(selectHumanLOD({pixels:500}),1)
  assert.equal(selectHumanLOD({pixels:15}),4)
  assert.ok(selectHumanLOD({pixels:220,count:200,frameMs:51})>selectHumanLOD({pixels:220}))
  assert.equal(selectHumanLOD({visible:false,hero:true,pixels:300}),4)
})
