import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {Matrix4,AnimationClip,VectorKeyframeTrack} from 'three'
import {NodeIO} from '@gltf-transform/core'
import {library,rows,stanceKeys} from '../src/crowd.js'
import {reachMarkers} from '../src/interaction.js'
import {contact} from '../src/infected-motion.js'
import {steps} from '../src/ground-motion.js'
import {injuredRows} from '../src/injured-motion.js'
import {readBank,unshuffle} from '../src/pose-bank.js'
import {packCharacters,stabilizePoses,shuffle,checkContacts,checkSkin,checkMotion} from '../tools/character-pack.mjs'

test('tiny platform differences in finished poses pack identically without losing signed movement',()=>{
  const a=new Float32Array([0,-0,2e-8,-2e-8,4.9e-10,-4.9e-10,.125,-1.5,1])
  const b=new Float32Array([-0,0,2.0000002e-8,-2.0000002e-8,-4.9e-10,4.9e-10,.125,-1.5,1])
  assert.notEqual(a[2],b[2])
  stabilizePoses(a)
  stabilizePoses(b)
  assert.deepEqual(a,b)
  assert.deepEqual(a,new Float32Array([0,0,2e-8,-2e-8,0,0,.125,-1.5,1]))
  for(const value of [NaN,Infinity,-Infinity])
    assert.throws(()=>stabilizePoses(new Float32Array([value])),/non-finite pose/)
})

test('reject broken contact windows, skipped feet, missing clips and unbounded loop seams',()=>{
  const markers={...reachMarkers,Interact:{...reachMarkers.Interact,release:1.2}}
  assert.throws(()=>checkContacts(markers,steps,stanceKeys,contact),/Interact/)
  assert.throws(()=>checkContacts(reachMarkers,steps,[2,2],contact),/crowd contact/)
  assert.throws(()=>checkMotion('test',[],true),/missing/)
  const names=['Zombie_Idle_Loop','Zombie_Walk_Fwd_Loop','Jog_Fwd_Loop','Sprint_Loop','Zombie_Scratch','Hit_Chest','Death01','ClimbUp_1m']
  const samples=names.map(n=>new AnimationClip(n,1,[new VectorKeyframeTrack('Hips.position',[0,1],[0,1,0,0,1,0])]))
  checkMotion('test',samples,false)
  samples[0].tracks[0].values[3]=.1
  assert.throws(()=>checkMotion('test',samples,false),/source seam/)
  samples[0].tracks[0].values[3]=NaN
  assert.throws(()=>checkMotion('test',samples,false),/invalid keys/)
})

test('the source check catches swapped bones, unbound materials, broken weights and metre scale',async()=>{
  const doc=await new NodeIO().read('assets/characters/'+library[0]+'.glb')
  const root=doc.getRoot(),verify=()=>checkSkin('fixture',root,false)
  const bone=root.listSkins()[0].listJoints()[0],name=bone.getName()
  bone.setName('Head')
  assert.throws(verify,/joint order/)
  bone.setName(name)
  const stray=doc.createMaterial()
  assert.throws(verify,/material/)
  stray.dispose()
  const p=root.listMeshes()[0].listPrimitives()[0],weights=p.getAttribute('WEIGHTS_0'),w=weights.getElement(0,[])
  weights.setElement(0,[0,0,0,0])
  assert.throws(verify,/weights/)
  weights.setElement(0,w)
  p.getAttribute('POSITION').setElement(0,[0,5,0])
  assert.throws(verify,/scale/)
})

test('the animation pack round trips every float and leaves live rows free',()=>{
  const count=329,joints=5,stride=joints*16
  const source=new Float32Array(count*stride)
  for(let i=0;i<source.length;i+=16){
    const m=new Matrix4().makeRotationY(i*.43)
    m.setPosition(Math.sin(i*.14),1.21,Math.cos(i*.22)).toArray(source,i)
  }
  const bytes=shuffle(source,joints)
  assert.equal(bytes.length,source.length*3)
  const decoded=new Float32Array(source.length+3*stride)
  unshuffle(bytes,joints,count,decoded)
  assert.deepEqual(decoded.subarray(0,source.length),source)
  assert(decoded.subarray(source.length).every(v=>v===0))
  assert.throws(()=>unshuffle(bytes.subarray(1),joints,count,decoded),/length/)
  source[15]=0
  assert.throws(()=>shuffle(source,joints),/affine/)
})

test('the web payload separates living town skins from the infected and matches every offline frame',async()=>{
  const {rigs,crowd,townspeople,report,reference}=await packCharacters({retain:true})
  const stable=reference.slice()
  stabilizePoses(stable)
  assert.deepEqual(stable,reference)
  assert.deepEqual(Object.keys(rigs).sort(),['female-mechanic','fisherman','hiker'])
  assert.equal(report.characters.length,7)
  assert.deepEqual(Object.keys(townspeople),library)
  const io=new NodeIO()
  for(const [name,rig] of Object.entries(rigs)){
    const source=(await io.readBinary(gunzipSync(Buffer.from(rig,'base64')))).getRoot()
    assert.equal(source.listTextures().length,0,name+' carries no legacy skin textures')
    assert.deepEqual(source.listSkins()[0].listJoints().map(b=>b.getName()),report.joints)
    assert(source.listAnimations().length>0)
  }
  for(const name of library){
    const skin=(await io.readBinary(gunzipSync(Buffer.from(townspeople[name],'base64')))).getRoot()
    assert.equal(skin.listAnimations().length,0,'retarget the living poses without shipping an unused animation set')
    assert.equal(skin.listMeshes()[0].listPrimitives().length,3)
    assert(skin.listTextures()[0].getImage().length)
    assert.deepEqual(skin.listSkins()[0].listJoints().map(b=>b.getName()),report.joints)
    assert(skin.listAccessors().every(a=>a.listParents().some(p=>p!==skin)))
  }
  const count=(rows+injuredRows)*library.length
  const raw=library.reduce((s,n)=>s+gzipSync(readFileSync('assets/characters/'+n+'.glb'),{level:8}).length,0)
  assert(JSON.stringify(crowd).length<raw*4/3)
  const {rigs:restored,data}=await readBank(crowd,count,252)
  assert.deepEqual(data.subarray(0,reference.length),reference)
  assert(data.length>=reference.length+252*24*16)
  assert(data.subarray(reference.length).every(v=>v===0))
  assert.deepEqual(restored.map(r=>r.mesh.skeleton.bones.map(b=>b.name)),library.map(()=>report.joints))
  for(const r of restored)for(const m of r.mesh.skeleton.boneInverses)assert(Math.abs(m.determinant()-1)<.001)
  await assert.rejects(readBank(crowd,count-1,252),/layout/)
  await assert.rejects(readBank({...crowd,bind:[]},count,252),/layout/)
})
