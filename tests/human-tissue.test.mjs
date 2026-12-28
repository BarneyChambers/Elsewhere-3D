import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Texture} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {createLibrary,HumanAvatar} from '../src/human/avatar.js'
import {fitTissue} from '../src/human/tissue.js'
import {surfacePositions,surfaceNormals} from '../src/human/core-surface.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {jointRadii} from '../tools/human/tissue-audit.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const pack=await createLibrary(read,async()=>new Texture())
const {scene,skeleton,animations}=await motionReference()
after(()=>pack.dispose())

function makePerson(){
  const person=generateAppearance(3221,'Athlete')
  Object.assign(person.style,{outer:'none',top:'longshirt',bottom:'pants'})
  return person
}
function fit(avatar,person=makePerson()){
  avatar.fit(person)
  return avatar.tissue
}

test('measured joint compression falls in the flexed elbow and knee of actual animated bodies',()=>{
  const avatar=new HumanAvatar(pack,skeleton)
  const mixer=new AnimationMixer(scene)
  try{
    const tissue=fit(avatar)
    const sample=jointRadii(avatar)
    avatar.pose.follow({neutral:true})
    const rest=sample()
    for(const [name,ids] of [['Crouch_Idle_Loop',[2,3]],['Punch_Jab',[0,1]]]){
      const action=mixer.clipAction(animations.find(c=>c.name===name)).play()
      mixer.update(.08)
      scene.updateMatrixWorld(true)
      avatar.pose.follow()
      tissue.update(1,{neutral:true})
      const before=sample()
      tissue.update(1,{dead:true})
      const after=sample()
      for(const i of ids){
        assert.ok(tissue.values[i]>.6)
        assert.ok(rest[i]-before[i]>4)
        assert.ok(Math.abs(rest[i]-after[i])<.62*(rest[i]-before[i]))
      }
      action.stop()
    }
  }finally{
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    avatar.dispose()
  }
})

test('the support layers flex with the skin and upload the affected vertices and normals only',()=>{
  const avatar=new HumanAvatar(pack,skeleton)
  try{
    const tissue=fit(avatar)
    const original=avatar.morph.bake()
    avatar.pose.follow()
    const snapshot=tissue.layers.map(({mesh})=>{
      const {position,normal}=mesh.geometry.attributes
      return [position,normal].map(attribute=>{
        attribute.clearUpdateRanges()
        return {attribute,array:attribute.array.slice()}
      })
    })
    assert.equal(snapshot.length,2)
    const input={exertion:1}
    assert.ok(tissue.update(.08,input))
    assert.equal(tissue.update(.08,input),false)
    const peak=[]
    for(const [i,{vertices,drivers,mesh}] of tissue.layers.entries()){
      assert.ok(vertices.length>300)
      assert.ok(vertices.length<mesh.geometry.attributes.position.count)
      const p=mesh.geometry.attributes.position.array
      const n=mesh.geometry.attributes.normal.array
      let rib=0
      const base=snapshot[i][0].array
      for(let j=0;j<vertices.length;j++){
        const v=3*vertices[j]
        const diff=Math.hypot(p[v]-base[v],p[v+1]-base[v+1],p[v+2]-base[v+2])
        assert.ok(diff<.012)
        assert.ok(Math.abs(Math.hypot(n[v],n[v+1],n[v+2])-1)<.0001)
        if(drivers[j]===4)rib=Math.max(rib,diff)
      }
      peak.push(rib)
      for(const {attribute,array} of snapshot[i]){
        assert.notDeepEqual(attribute.array,array)
        assert.ok(attribute.updateRanges.length<=10)
        for(const {start,count} of attribute.updateRanges)
          array.set(attribute.array.subarray(start,start+count),start)
        assert.deepEqual(array,attribute.array)
      }
    }
    assert.ok(peak[0]>.002&&peak[1]>.002)
    assert.ok(Math.abs(peak[0]-peak[1])<.00035)
    assert.deepEqual(avatar.morph.positions,original)
    tissue.update(.13,{neutral:true})
    assert.deepEqual(avatar.surface.position,surfacePositions(pack.core,original))
    assert.deepEqual(avatar.surface.normal,surfaceNormals(pack.core,original))
  }finally{avatar.dispose()}
})

test('soft motion settles, survives pause, resets on seeking or death and never accumulates across a refit',()=>{
  const avatar=new HumanAvatar(pack,skeleton)
  try{
    const person=makePerson(),tissue=fit(avatar,person)
    const rest=avatar.surface.position.slice()
    avatar.pose.follow()
    tissue.update(0)
    avatar.pose.at.pelvis.point.y+=.054
    tissue.update(.016)
    assert.ok(tissue.values[5]<0)
    const last=tissue.values[5]
    assert.equal(tissue.update(.016),false)
    assert.equal(tissue.values[5],last)
    for(let i=2;i<50;i++)tissue.update(.016*i)
    assert.ok(Math.abs(tissue.values[5])<.0001)
    avatar.pose.at.pelvis.point.y+=.06
    tissue.update(.8)
    assert.ok(tissue.values[5]<0)
    tissue.update(.2)
    assert.equal(tissue.values[5],0)
    tissue.update(.24,{dead:true})
    assert.equal(tissue.values[4],0)
    assert.equal(tissue.values[5],0)
    tissue.update(.3,{exertion:1})
    assert.notDeepEqual(avatar.surface.position,rest)
    fit(avatar,person)
    assert.deepEqual(avatar.surface.position,rest)
    person.morphs.height=.96
    person.morphs.muscle=1
    person.morphs.weight=.96
    fit(avatar,person)
    assert.deepEqual(avatar.surface.position,surfacePositions(pack.core,avatar.morph.positions))
    avatar.pose.follow()
    avatar.tissue.update(2)
    for(const {mesh} of avatar.tissue.layers)for(const attr of ['position','normal'])
      assert.ok(mesh.geometry.attributes[attr].array.every(Number.isFinite))
  }finally{avatar.dispose()}
})

test('lower levels allocate no tissue fields',()=>{
  for(const lod of [1,2,3]){
    const avatar=new HumanAvatar(pack,skeleton,lod)
    try{
      avatar.fit(makePerson())
      assert.equal(avatar.tissue,null)
      assert.equal(fitTissue(avatar),null)
    }finally{avatar.dispose()}
  }
})

test('same-time face, hair and pigment edits reuse fitted fields and restore the animated clothing',()=>{
  const avatar=new HumanAvatar(pack,skeleton)
  try{
    const person=makePerson(),tissue=fit(avatar,person)
    avatar.update(.1,{mood:'Smile'})
    const [skin,shirt]=tissue.layers
    const first=shirt.mesh.geometry.attributes.position.array.slice()
    const active=avatar.tissue.values.slice()
    assert.ok(active.some(Boolean))
    person.style.hair=person.style.hair==='none'?'short02':'none'
    person.style.topColor=0x331144
    person.morphs['nose-scale-horiz-decr-incr']=.41
    const changed=fit(avatar,person)
    assert.equal(changed.layers[0],skin)
    assert.equal(changed.layers[1],shirt)
    avatar.update(.1,{mood:'Smile'})
    assert.deepEqual(avatar.tissue.values,active)
    assert.deepEqual(shirt.mesh.geometry.attributes.position.array,first)
    person.style.outer='coat'
    const coat=fit(avatar,person)
    assert.equal(coat.layers[0],skin)
    assert.notEqual(coat.layers[1],shirt)
    person.morphs.weight=.93
    const wider=fit(avatar,person)
    assert.notEqual(wider.layers[0],skin)
    assert.notEqual(wider.layers[1],coat.layers[1])
  }finally{avatar.dispose()}
})
