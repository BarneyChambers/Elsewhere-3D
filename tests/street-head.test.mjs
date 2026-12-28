import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Scene,ShaderMaterial} from 'three'
import {StreetActors} from '../src/street-actors.js'
import {RaiderPose} from '../src/raider-pose.js'
import {CrowdPose} from '../src/human/crowd-pose.js'
import {library} from '../src/crowd.js'
import {motionClips} from '../src/stride.js'
import {motionReference} from '../tools/human/benchmark.mjs'

async function loaded(name){
  const {scene:root,mesh,animations}=await motionReference(name)
  const meshes=[]
  root.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m)})
  return {root,mesh,meshes,animations}
}

// Read the local head turn relative to its parent independently of any
// AnimationMixer. Inverse binds store the inverse world rotations.
function offset(sk,q){
  const inverse=name=>new Quaternion().setFromRotationMatrix(
    sk.boneInverses[sk.bones.findIndex(b=>b.name===name)]).normalize()
  return q.clone().multiply(inverse('Head')).multiply(inverse('neck').invert()).normalize()
}
function sampled(clip,phase){
  const track=clip.tracks.find(t=>t.name==='Head.quaternion')
  return new Quaternion().fromArray(track.createInterpolant().evaluate(clip.duration*phase)).normalize()
}

test('all town heads follow the player’s authored turn in baked, driving and live poses across different bind axes',async()=>{
  const rigs=await Promise.all(library.map(loaded))
  const hero=await loaded('hiker'),source=hero.mesh.skeleton
  const {clips}=motionClips(hero.animations,source,'hiker')
  const reference=clips.walk.tracks.find(t=>t.name==='Head.quaternion').values.slice()
  // A nearby character or player may already be looking around when a
  // palette is built. Reading live quaternions here would corrupt every row.
  for(const slot of [hero,...rigs]){
    slot.root.getObjectByName('Head').rotation.set(.83,.34,-.19)
    slot.root.getObjectByName('neck').rotation.set(.21,-.11,.27)
  }
  const view={scene:new Scene(),material:uniforms=>new ShaderMaterial({uniforms}),player:{clips,mesh:hero.mesh}}
  const street=new StreetActors(view,rigs)
  try{
    for(const [model,entry] of street.models.entries()){
      const sk=entry.rig.mesh.skeleton,pose=new CrowdPose(sk)
      const rows=entry.poses.image.data
      const live=new RaiderPose(entry.rig,entry.clips,model)
      for(const [name,row,phase] of [['walk',0,0],['walk',6,.25],['walk',18,.75],['Idle_Loop',37,.5],['Driving_Loop',50,0]]){
        const expected=offset(source,sampled(clips[name],phase))
        assert.ok(pose.sample(rows,row,0,0,0))
        const delta=offset(sk,pose.getBoneByName('Head').quaternion)
        assert.ok(expected.angleTo(delta)<.001,library[model]+' '+name+' baked head changed direction')
        live.sample(name,phase)
        const direct=offset(sk,live.head.quaternion)
        assert.ok(expected.angleTo(direct)<.001,library[model]+' '+name+' live head changed direction')
      }
    }
    assert.deepEqual(clips.walk.tracks.find(t=>t.name==='Head.quaternion').values,reference)
  }finally{
    street.reset()
    for(const m of street.bands){m.geometry.dispose();m.material.dispose();m.dispose()}
    for(const m of street.models)m.poses.dispose()
    for(const rig of [hero,...rigs])for(const m of rig.meshes){
      m.geometry.dispose();m.material.dispose();m.skeleton.dispose()
    }
  }
})
