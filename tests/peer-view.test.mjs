import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Euler,Group,InstancedMesh,Matrix4,Scene,ShaderMaterial,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {PeerView,peerMarker} from '../src/peer-view.js'
import {Survivor,outfits} from '../src/survivor.js'
import {View} from '../src/renderer.js'
import {Fleet} from '../src/vehicles.js'
import {world,flat} from './fixture.mjs'

const peer=()=>({name:'Robin',p:[2,0],y:0,yaw:.6,speed:3,outfit:'hiker'})
const view=()=>Object.assign(Object.create(View.prototype),{
  origin:[0,0],scene:new Scene(),quality:1,material:uniforms=>new ShaderMaterial({uniforms})
})
const dt=1/60

test('a distant peer needs only a direction marker and a late rig cannot survive disconnect',async()=>{
  const g=world(),v=view(),shadow=new Vector4()
  const pending=Promise.withResolvers()
  let loads=0,disposed=0
  const remote=new PeerView(()=>{loads++;return pending.promise})
  g.peer={...peer(),p:[2000,0],name:'A<B & C',paused:true}
  remote.sync(v,g,dt,shadow)
  assert.equal(loads,0)
  const label=peerMarker(g,{project:()=>null})
  assert.match(label,/A&lt;B &amp; C/)
  assert.match(label,/2.0 km/)
  assert.match(label,/Paused/)
  assert.match(label,/right:/)
  const near=peerMarker(g,{project:()=>({x:.38,y:.4})})
  assert.match(near,/38.00%/)
  assert.match(near,/40.00%/)
  g.peer.p=[0,-1]
  for(let i=0;i<20;i++)remote.sync(v,g,dt,shadow)
  assert.equal(loads,1)
  g.peer=null
  remote.sync(v,g,dt,shadow)
  pending.resolve({dispose(){disposed++}})
  await pending.promise
  assert.equal(disposed,1)
  assert.equal(v.scene.children.length,0)
  assert.equal(peerMarker(g,v),'')
})

test('foot placement follows every origin shift while distant animation runs less often',async()=>{
  let count=0
  const root=new Group(),g=world(),v=view(),shadow=new Vector4()
  const actor={root,mesh:new Group(),pose(){count++},dispose(){root.removeFromParent()}}
  const remote=new PeerView(async()=>actor)
  g.peer={...peer(),p:[52,0]}
  remote.sync(v,g,dt,shadow)
  await remote.pending
  for(let i=0;i<60;i++){
    g.peer.p[0]+=.02
    v.origin[0]=i>30?128:0
    remote.sync(v,g,dt,shadow)
    assert.equal(root.position.x,g.peer.p[0]-v.origin[0])
    assert.equal(shadow.x,root.position.x)
  }
  assert(count>=10&&count<=16)
  g.peer.p=[68,0]
  remote.sync(v,g,dt,shadow)
  assert.equal(root.visible,false)
  assert.equal(v.scene.children.length,0)
  remote.reset()
  assert.equal(v.scene.children.length,0)
})

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
for(const outfit of Object.keys(outfits))test('remote '+outfit+' walks, jumps, swims and drives without entering local simulation',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+outfit+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const v=view(),g=world({mode:'explore'}),shadow=new Vector4()
  const actor=new Survivor(v,outfit,{root,mesh,animations})
  const remote=new PeerView(async()=>actor)
  g.peer={...peer(),outfit}
  remote.sync(v,g,dt,shadow)
  await remote.pending
  assert.equal(mesh.layers.isEnabled(3),false)
  assert(mesh.frustumCulled)
  const car={id:'parked',model:2,variant:22,scheme:4,ride:.04,bank:.1,pitch:-.11}
  for(const state of [{},{air:true,y:.53},{crouch:true},{immersion:1,y:-.81},{car},{dead:true}]){
    g.peer={...peer(),outfit,...state}
    for(let i=0;i<30;i++){
      g.time+=dt
      const ride=remote.sync(v,g,dt,shadow)
      if(state.car){
        assert.equal(ride.model,2)
        assert.equal(ride.variant,22)
        assert.equal(ride.scheme,4)
        assert.equal(ride.ride,.04)
        assert.equal(ride.u[0],Math.sin(g.peer.yaw))
      }else assert(!ride)
      root.updateMatrixWorld(true)
      assert(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
      if(i===29){
        const bound=mesh.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)
        assert(mesh.skeleton.bones.every(b=>bound.containsPoint(b.getWorldPosition(root.position.clone()))))
      }
    }
    assert(root.visible)
    if(state.car)assert(actor.actions.Driving_Loop.getEffectiveWeight()>.99)
  }
  assert.deepEqual(Object.keys(g.vehicles),[])
  assert.equal(g.tracks.length,0)
  remote.reset()
  assert.equal(v.scene.children.length,0)
})

test('a moving peer joins the existing vehicle batch without overwriting a local car',()=>{
  const t=flat()
  t.vehicles=[{id:'same',model:0,yaw:0,p:[28,0],y:0}]
  const g=world({mode:'explore'},t),v=view()
  const batch=()=>new InstancedMesh(undefined,new ShaderMaterial(),8)
  const fleet=Object.assign(new Fleet(),{
    m:new Matrix4(),euler:new Euler(),candidates:[],bands:Array.from({length:5},()=>[batch(),batch()]),
    detail:{clear(){},flush(){},parts:[]},trim:{clear(){},flush(){}},touring:{sync(){}}
  })
  const remote=new PeerView()
  const ride=remote.vehicle({...peer(),p:[28,0],car:{id:'same',model:0}})
  fleet.sync(v,g,ride)
  assert.equal(fleet.bands[4][0].count,1)
  assert.equal(fleet.shadows.count,1)
  ride.p=[33,0]
  fleet.sync(v,g,ride)
  assert.equal(fleet.bands[4][0].count,2)
  assert.equal(fleet.shadows.count,2)
  assert.deepEqual(g.vehicles.same.p,[28,0])
  fleet.sync(v,g,null)
  assert.equal(fleet.bands[4][0].count,1)
  assert.equal(fleet.bands[4][0].instanceMatrix.array[12],28)
})
