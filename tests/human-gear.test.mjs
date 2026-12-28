import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Texture} from 'three'
import {garments} from '../src/wardrobe/catalogue.js'
import {dress,equip} from '../src/wardrobe/wardrobe.js'
import {decodeCore,createMorph} from '../src/human/core.js'
import {decodeRig} from '../src/human/rig.js'
import {AdaptiveSkeleton} from '../src/human/pose.js'
import {decodeOutfit,fitOutfit} from '../src/human/outfit.js'
import {fitGear,gearCover,gearItems} from '../src/human/gear.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {auditOutfits} from '../tools/human/outfit-audit.mjs'
import {stateDefaults,styleDefaults} from '../Elsewhere/characters/appearance.js'

const read=id=>new Uint8Array(gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url))))
const core=decodeCore(read('core')),rig=decodeRig(read('rig'))
const pack=await decodeOutfit(read('outfit'),async()=>new Texture())
const {skeleton}=await motionReference()
const blank={...dress(1,321,-1),items:[]}
const outfitFor=(positions,options={})=>fitOutfit(pack,{...rig,positions},
  {style:{...styleDefaults,beard:'full',hat:'cap'},state:stateDefaults},null,options)
const gear=(...ids)=>ids.reduce((s,id)=>equip(s,id),blank)
const poseFor=shape=>new AdaptiveSkeleton(rig,skeleton).fit(createMorph(core).set(shape))

test('every non-fabric accessory in the wearable catalogue reaches an equipment pattern',()=>{
  const separate=new Set(['undershirt','shirt','midlayer','jacket','coat','underwear','trousers',
    'shorts','skirt','dress','socks','footwear','suit','costume'])
  for(const [id,{slot}] of Object.entries(garments)){
    assert.equal(gearItems({items:[{id}]}).length,separate.has(slot)?0:1,id)
  }
})

test('all accessory patterns produce a single finite draw on the adapted skin',()=>{
  const pose=poseFor({weight:.71}),outfit=outfitFor(pose.positions)
  let layer,count=0
  try{
    for(const [id] of Object.entries(garments)){
      if(!gearItems({items:[{id}]}).length)continue
      const state=gear(id)
      layer=fitGear(pose,state,layer,{core,rig,outfit})
      assert.equal(layer.group.children.length,1,id)
      const mesh=layer.group.children[0],g=mesh.geometry,a=g.attributes
      assert.equal(mesh.skeleton,pose.skeleton)
      assert.ok(g.index.count>0&&g.index.array.every(i=>i<a.position.count),id)
      assert.ok(a.position.array.every(v=>Number.isFinite(v)&&Math.abs(v)<2.5),id)
      assert.ok(a.normal.array.every(Number.isFinite),id)
      const w=a.skinWeight.array,b=a.skinIndex.array
      for(let i=0;i<w.length;i+=4){
        assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<1e-6,id)
        for(let j=i;j<i+4;j++)assert.ok(w[j]>=0&&w[j]<=1&&(!w[j]||b[j]>0&&b[j]<rig.joints.length),id)
      }
      count++
    }
    assert.ok(count>=217)
  }finally{layer?.dispose();outfit.dispose();pose.dispose()}
})

test('the wardrobe and borrowed helmet resolve headgear without mutating a save or adding a second helmet',()=>{
  const state=gear('snapback','spectacles','surgicalMask','daypack','tee')
  const before=JSON.stringify(state)
  assert.deepEqual(gearItems(state,'open').map(g=>g.id),['spectacles','surgicalMask','daypack'])
  assert.deepEqual(gearItems(state,'closed').map(g=>g.id),['daypack'])
  assert.deepEqual(gearCover(state),{headwear:true,helmet:false,faceCover:true,fullFace:false})
  const face=gearCover(state,'closed')
  assert.ok(face.fullFace&&face.helmet)
  const pose=poseFor({gender:.1,height:.3})
  const outfit=outfitFor(pose.positions,face)
  assert.deepEqual(outfit.group.children.map(m=>m.name),['HM08 cloth'])
  assert.equal(JSON.stringify(state),before)
  assert.equal(gearItems(dress(1,321,-1)).length,0)
  outfit.dispose();pose.dispose()
})

test('right glove follows deformed fingers and the bare hand returns when it is removed',()=>{
  const pose=poseFor({gender:.1,height:.9}),outfit=outfitFor(pose.positions)
  const state=equip(blank,'medicalGloves',{side:'right'})
  const kit=fitGear(pose,state,null,{core,rig,outfit})
  const mesh=kit.group.children[0],a=mesh.geometry.attributes
  assert.ok(kit.hidden.some(i=>i))
  for(const [i,flag] of kit.hidden.entries())if(flag)assert.ok(pose.positions[3*i]<0)
  const indexFinger=pose.nodes.indexOf(pose.at.index_02_r)
  assert.ok(a.skinIndex.array.includes(indexFinger))
  const bind=pose.skeleton.boneInverses.map(m=>m.clone())
  let drops=0
  mesh.geometry.addEventListener('dispose',()=>drops++)
  fitGear(pose,blank,kit,{core,rig,outfit})
  assert.equal(drops,1);assert.ok(!kit.hidden.some(i=>i))
  assert.deepEqual(pose.skeleton.boneInverses,bind)
  assert.equal(kit.group.children.length,0)
  kit.dispose();outfit.dispose();pose.dispose()
})

test('changing skull width and chest measurements moves equipment and preserves explicit blood preferences',()=>{
  const state=equip(blank,'plateCarrier',{condition:{blood:.8}})
  const suit=equip(state,'hardHat'),morph=createMorph(core)
  const pose=poseFor({weight:0,gender:.08,height:.07}),outfit=outfitFor(pose.positions)
  const kit=fitGear(pose,suit,null,{core,rig,outfit})
  const mesh=kit.group.children[0]
  const a=mesh.geometry.attributes
  pose.fit(morph.set({gender:.96,height:.88,weight:.9,muscle:.97}))
  fitGear(pose,suit,kit,{core,rig,blood:false,outfit})
  const b=mesh.geometry.attributes
  assert.notDeepEqual(a.position.array,b.position.array)
  assert.notDeepEqual(a.color.array,b.color.array)
  kit.dispose();outfit.dispose();pose.dispose()
})

test('clothed projections cover torso and thighs through standing, running and crouching',async()=>{
  const rows=await auditOutfits({seeds:5,gear:true})
  assert.equal(rows.length,20)
  for(const {gaps,leaks,area} of rows){
    assert.ok(area>8000)
    assert.equal(leaks,0)
    // A posed heel can differ from the covered ankle inside the shoe.
    assert.ok(gaps/area<.012)
  }
})
