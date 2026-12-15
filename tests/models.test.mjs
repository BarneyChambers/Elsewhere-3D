import {furniture} from '../src/furnishings.js'
import {gardenProps} from '../src/garden-props.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {NodeIO} from '@gltf-transform/core'
import {outfits} from '../src/survivor.js'

import {detailing,vehicleFit} from '../src/coachwork.js'
import {suspension} from '../src/vehicles.js'

test('vehicle detail has four distinct rotating hubs and a bounded triangle budget',()=>{
  for(let i=0;i<vehicleFit.length;i++){
    const geo=detailing(i)
    const hubs=geo.attributes.axle
    const seen=new Set(),steering=new Set(),shifter=new Set()
    for(let j=0;j<hubs.count;j++){
      assert(Number.isFinite(hubs.getX(j)+hubs.getY(j)+hubs.getZ(j)))
      if(hubs.getZ(j)===8)shifter.add([hubs.getX(j),hubs.getY(j)].join('/'))
      else if(hubs.getZ(j)>2)steering.add(hubs.getZ(j))
      else if(hubs.getX(j))seen.add([hubs.getX(j),hubs.getZ(j)].join('/'))
    }
    assert.equal(seen.size,4)
    assert.equal(steering.size,1);assert.equal(shifter.size,1)
    const tris=(geo.index?.count||geo.attributes.position.count)/3
    assert(tris>2450&&tris<3550)
    geo.dispose()
  }
})
test('all wheelbases conform to slopes, missing sectors keep finite poses',()=>{
  for(const fit of vehicleFit){
    const v={p:[30,15],u:[0,-1],y:23}
    suspension({get:()=>true,height:([x,z])=>23+.1*(x-30)-.2*(z-15)},v,fit)
    assert(Math.abs(v.ride+.013)<1e-7)
    assert(Math.abs(Math.tan(v.pitch)-.2)<1e-7)
    assert(Math.abs(Math.tan(v.bank)/Math.cos(v.pitch)+.1)<1e-7)
    suspension({get:()=>false},v,fit)
    assert.equal(v.pitch,0)
    assert.equal(v.bank,0)
  }
})

const players=['Idle_Loop','walk','run','Sprint_Loop','Crouch_Idle_Loop','Crouch_Fwd_Loop','Jump_Loop','Jump_Land','Swim_Idle_Loop','Swim_Fwd_Loop','Interact','PickUp_Table','Punch_Cross','Punch_Jab','Hit_Chest','Consume','OverhandThrow','Pistol_Idle_Loop','Pistol_Aim_Neutral','Pistol_Shoot',
 'Running_Strafe_Left','Running_Strafe_Right','Walking_Backwards','Dodge_Left','Dodge_Right','Dodge_Forward','Dodge_Backward',
 'Farm_Harvest','Farm_Watering','Farm_PlantSeed','Fixing_Kneeling','Sitting_Enter','Sitting_Idle_Loop','Sitting_Exit','Idle_FoldArms_Loop','Chest_Open']
const crowd=['Zombie_Idle_Loop','Zombie_Walk_Fwd_Loop','Zombie_Scratch','Jog_Fwd_Loop','Sprint_Loop','Hit_Chest','Death01']
test('all animated GLBs contain matching metric skeletons, named clips and level-of-detail skins',async()=>{
  const io=new NodeIO()
  const models=readdirSync('assets/characters').filter(f=>f.endsWith('.glb'))
  assert.equal(models.length,7)
  for(const file of models){
    const player=Object.hasOwn(outfits,file.slice(0,-4))
    const root=(await io.read('assets/characters/'+file)).getRoot()
    const skin=root.listSkins()[0]
    assert(skin)
    const bones=skin.listJoints()
    assert.equal(bones.length,24)
    for(const name of ['Hips','LeftFoot','RightFoot','Spine','Head','LeftHand','RightHand'])assert(bones.some(b=>b.getName()===name))
    const height=bones.find(b=>b.getName()==='Head').getWorldTranslation()[1]
    assert(height>1.25&&height<2.06)
    const anims=root.listAnimations()
    for(const key of player?players:crowd){
      const clip=anims.find(a=>a.getName()===key)
      assert(clip,key+' missing from '+file)
      assert(clip.listChannels().length>10)
      for(const channel of clip.listChannels()){
        const sampler=channel.getSampler()
        assert(sampler.getInput().getArray().every(Number.isFinite))
        assert(sampler.getOutput().getArray().every(Number.isFinite))
      }
    }
    const meshes=root.listMeshes()[0].listPrimitives()
    assert.equal(meshes.length,player?1:3)
    for(const [i,geo] of meshes.entries()){
      const idx=geo.getIndices()
      const pos=geo.getAttribute('POSITION')
      assert(pos.getArray().every(Number.isFinite))
      assert(idx.getArray().every(x=>x<pos.getCount()))
      assert(geo.getAttribute('JOINTS_0').getArray().every(x=>x<bones.length))
      if(i>0)assert(idx.getCount()<meshes[i-1].getIndices().getCount())
    }
  }
})
test('all car types have textured geometry and distant meshes',async()=>{
  const io=new NodeIO(),models=readdirSync('assets/vehicles').filter(f=>f.endsWith('.glb'))
  assert.equal(vehicleFit.length,10)
  assert.equal(models.length,vehicleFit.length+4)
  for(const file of models){
    const root=(await io.read('assets/vehicles/'+file)).getRoot(),[a,b]=root.listMeshes()[0].listPrimitives()
    assert(root.listTextures()[0].getImage().length>1000)
    assert(a.getIndices().getCount()>b.getIndices().getCount())
    assert(b.getAttribute('COLOR_0'))
    assert(a.getAttribute('POSITION').getArray().every(Number.isFinite))
  }
})
test('room and street props share the atlas and fit their metre-sized collision shapes',async()=>{
  const root=(await new NodeIO().read('assets/scenery.glb')).getRoot()
  assert.equal(root.listMeshes().length,28+Object.keys(gardenProps).length)
  assert.equal(root.listTextures().length,1)
  const sizes={bin:[.71,1.17,.76],box:[.84,.65,.67],bench:[1.84,1.08,.653],service:[.827,1.27,.594]}
  for(const mesh of root.listMeshes()){
    const prim=mesh.listPrimitives()[0],p=prim.getAttribute('POSITION')
    assert(prim.getIndices().getCount()<(mesh.getName()==='market'?7450:5400)*3)
    const bounds=p.getMax([]),lo=p.getMin([])
    assert(Math.abs(lo[1])<.04)
    const dims=sizes[mesh.getName()]||furniture[mesh.getName()]||gardenProps[mesh.getName()]
    if(dims)assert(dims.every((size,k)=>Math.abs(bounds[k]-lo[k]-size)<.025))
    assert(prim.getAttribute('TEXCOORD_0').getArray().every(t=>t>=0&&t<=1))
  }
})


