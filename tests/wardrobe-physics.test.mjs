import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Matrix4,Vector3} from 'three'
import {library} from '../src/crowd.js'
import {outfits} from '../src/survivor.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {physicsFrames} from '../tools/wardrobe/physics.js'

async function rig(name){
  const io=new NodeIO()
  const doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  return scene.getObjectByProperty('isSkinnedMesh',true).skeleton
}

// Evaluate the same two-joint palette as the studio shader on actual
// garments, including the pack, helmet and soft panels of the fire kit.
function checkClothing(geo,data,stride){
  const {position,rigJoints}=geo.attributes
  const sample=new Vector3(),other=new Vector3(),matrix=new Matrix4()
  for(let j=0;j<data.length;j+=stride)for(let i=0;i<position.count;i+=29){
    sample.fromBufferAttribute(position,i)
    other.copy(sample)
    sample.applyMatrix4(matrix.fromArray(data,j+16*rigJoints.getX(i)))
    other.applyMatrix4(matrix.fromArray(data,j+16*rigJoints.getY(i)))
    sample.lerp(other,rigJoints.getZ(i))
    assert(sample.length()<3)
  }
}

for(const [model,name] of [...library,...Object.keys(outfits)].entries()){
  test('studio crawl and ragdoll fit '+name+' at both sampling rates',async()=>{
    const sk=await rig(name),stride=sk.bones.length*16
    const geo=outfitMesh(sk,model%4,dress(36,49,model<4?3:-1))
    const initial=sk.boneMatrices.slice()
    for(const action of ['crawl','ragdoll']){
      const high=new Float32Array(37*stride).fill(NaN)
      const low=new Float32Array(13*stride).fill(NaN)
      const seconds=physicsFrames(action,sk,36,high,model)
      assert(seconds>0)
      assert.equal(physicsFrames(action,sk,12,low,model),seconds)
      assert(high.every(Number.isFinite)&&low.every(Number.isFinite))
      for(let i=0;i<=12;i++){
        assert.deepEqual(low.subarray(i*stride,(i+1)*stride),high.subarray(i*3*stride,(i*3+1)*stride))
      }
      const joint=(id,f)=>{
        const i=sk.bones.findIndex(b=>b.name===id)
        return new Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert())
          .applyMatrix4(new Matrix4().fromArray(high,stride*f+16*i))
      }
      if(action==='crawl'){
        assert.deepEqual(high.subarray(0,stride),high.subarray(36*stride))
        assert(joint('Hips',0).y<.23&&joint('Head',0).y<.55)
        assert(joint('LeftHand',9).y>joint('RightHand',9).y+.07)
        assert(joint('RightHand',27).y>joint('LeftHand',27).y+.07)
      }else{
        assert(joint('Head',0).y>1.3&&joint('Head',36).y<.3)
        assert(joint('LeftFoot',9).y>joint('LeftFoot',0).y+.25)
        assert(Math.abs(joint('Hips',36).y-.19)<.02)
      }
      checkClothing(geo,high,stride)
    }
    assert.deepEqual(sk.boneMatrices,initial)
    geo.dispose()
  })
}
