import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {inspectAsset} from '../tools/asset-formats.mjs'

test('the release gate distinguishes rig, body and optional helper data',()=>{
  const get=name=>readFileSync(new URL('../assets/human/'+name+'.bin',import.meta.url))
  for(const name of ['core','core-adult','rig']){
    const file='assets/human/'+name+'.bin'
    assert.equal(inspectAsset(file,get(name)).format,'human/'+name)
    assert.throws(()=>inspectAsset(file,get(name==='core'?'rig':'core')))
    assert.throws(()=>inspectAsset(file,get(name).subarray(0,-3)))
  }
})
import {decodeRig} from '../src/human/rig.js'
import {AdaptiveSkeleton} from '../src/human/pose.js'
import {createMorph,decodeCore} from '../src/human/core.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {Vector3,AnimationMixer} from 'three'
import {motionClips} from '../src/stride.js'

const rigBytes=()=>gunzipSync(readFileSync(new URL('../assets/human/rig.bin',import.meta.url)))
test('HM08 joint anchors and four-way skinning cover the actual base mesh',()=>{
  const bytes=rigBytes(),rig=decodeRig(bytes)
  assert.equal(rig.joints.length,53)
  assert.equal(rig.indices.length,19158*4)
  assert.equal(rig.weights.length,rig.indices.length)
  for(const [i,joint] of rig.joints.entries()){
    assert.ok(joint.parent<i)
    assert.equal(joint.head.length,8)
    for(const vertex of joint.head)assert.ok(vertex>=13380&&vertex<19158)
  }
  for(let i=0;i<rig.indices.length;i+=4){
    let sum=0
    for(let j=i;j<i+4;j++){
      assert.ok(rig.indices[j]<rig.joints.length)
      sum+=rig.weights[j]
    }
    assert.ok(Math.abs(sum-1)<1e-6)
  }
  assert.throws(()=>decodeRig(bytes.subarray(1)))
  assert.throws(()=>decodeRig(bytes.subarray(0,-1)))
})

test('custom proportions shift the bind pose, retain segment lengths and ground the posed sole',async()=>{
  const core=decodeCore(gunzipSync(readFileSync(new URL('../assets/human/core.bin',import.meta.url))))
  const body=createMorph(core)
  const {scene,skeleton,animations}=await motionReference()
  const mixer=new AnimationMixer(scene),{clips}=motionClips(animations,skeleton,'hiker',true)
  const pose=new AdaptiveSkeleton(decodeRig(rigBytes()),skeleton)
  const heights=[]
  for(const traits of [{height:0,weight:1},{height:.5},{height:1,muscle:1}]){
    pose.fit(body.set(traits))
    const shin=pose.at.calf_l,foot=pose.at.foot_l
    heights.push(pose.height)
    const length=shin.bind.distanceTo(foot.bind)
    for(const id of ['Standing','walk','Sprint_Loop','Crouch_Idle_Loop','Idle_Talking_Loop','Death01']){
      const action=mixer.clipAction(clips[id]).play()
      for(let k=0;k<5;k++){
        mixer.setTime(clips[id].duration*k/5)
        pose.follow({ground:id!=='Death01',grip:id==='Crouch_Idle_Loop'})
        pose.root.updateMatrixWorld(true)
        pose.skeleton.update()
        assert.ok(pose.skeleton.boneMatrices.every(Number.isFinite))
        const actual=shin.bone.getWorldPosition(new Vector3()).distanceTo(foot.bone.getWorldPosition(new Vector3()))
        assert.ok(Math.abs(actual-length)<1e-5)
        if(id==='Standing')assert.ok(Math.abs(pose.floor())<.012)
      }
      action.stop()
    }
  }
  assert.ok(heights[0]+.2<heights[1]&&heights[1]+.2<heights[2])
  pose.dispose()
})
