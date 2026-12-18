import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {PerspectiveCamera,Scene,Vector2,Vector3,ShaderMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {outfits,Survivor} from '../src/survivor.js'
import {boatTypes,boatOrder} from '../src/boats/catalogue.js'
import {makeBoat,boatPoint} from '../src/boats/motion.js'
import {BoatView,helmCamera} from '../src/boats/view.js'
import {boatRider} from '../src/boats/rig.js'
import {position,rotation} from '../src/cycles/limbs.js'
import {world} from './fixture.mjs'

const anchor=[9625240.7,-1440609.4]
function boat(key,stamp=93){
  const b=makeBoat({id:'boat/'+key,p:anchor,y:0,yaw:.513,site:'launch',water:'sea',order:boatOrder(stamp,{key})})
  b.y=.857;b.pitch=.14;b.roll=-.192
  return b
}
function surface(){
  const value=value=>({value})
  return {scene:new Scene(),cam:new PerspectiveCamera(68,1.7,.043,2000),
    mat:new ShaderMaterial(),stairMat:new ShaderMaterial(),settings:{motion:true,fov:68},quality:2,
    uniforms:{drawLimit:value(200),lightOn:value(1),lampOrigin:value(new Vector3()),lampAxis:value(new Vector3()),
      rain:value(0),snow:value(0)},particles:{},screen:{focus:value(1),portraitLens:value(new Vector2())},
    pos(p,y,out){return out.set(p[0]-anchor[0],y,p[1]-anchor[1])}}
}
function at(b,point){
  const [x,y,z]=boatPoint(b,point)
  return new Vector3(x-anchor[0],y,z-anchor[1])
}

test('the hull, helm camera and crew use the same local frame far from world zero',()=>{
  const v=surface(),fleet=new BoatView(),b=boat('skiff')
  const g={p:anchor,boats:new Map([[b.id,b]]),helm:b,camYaw:b.yaw,pitch:.032,
    space:{get(){return true},cast(){return 1},height(){return 0}}}
  fleet.sync(v,g)
  const root=v.scene.children[0]
  assert.ok(root)
  for(const i of [0,1]){
    g.helmSeat=i;g.helmView=true
    const eye=b.plan.seats[i].eye
    helmCamera(v,g)
    const p=at(b,eye)
    assert.ok(v.cam.position.distanceTo(p)<.001)
    assert.ok(root.localToWorld(new Vector3(...eye)).distanceTo(p)<.001)
    assert.ok(Math.abs(g.aim.axis.reduce((r,k)=>r+k*k,0)-1)<1e-6)
  }
  g.helmSeat=0;g.helmView=false;g.pitch=.21
  helmCamera(v,g)
  assert.ok(v.cam.position.distanceTo(root.position)>b.plan.length)
  g.space.cast=()=>.04
  helmCamera(v,g)
  assert.ok(v.cam.position.distanceTo(at(b,b.plan.helm.eye))<.001,'blocked chase returns to the helm')
  let freed=0
  root.traverse(o=>o.geometry?.addEventListener('dispose',()=>freed++))
  g.helm=null;g.p=[anchor[0]+102,anchor[1]]
  fleet.sync(v,g)
  assert.ok(freed>0)
  assert.equal(root.parent,null)
  const old=freed
  fleet.sync(v,g)
  assert.equal(freed,old)
  fleet.clear()
  assert.equal(v.scene.children.length,0)
})

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
globalThis.ImageData=class {}

for(const name of Object.keys(outfits))test(name+' holds the wheel or tiller with feet inside all 53 hulls',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
  const g=world({mode:'explore',outfit:name}),v=surface()
  const misses=[]
  for(const {key} of boatTypes){
    const b=g.helm=boat(key)
    g.p=b.p;g.y=b.waterY;g.camYaw=g.yaw=b.yaw
    for(const seat of [0,b.plan.seats.length-1])for(const steer of [-1,0,1]){
      b.steer=steer;g.helmSeat=seat
      v.pos(g.p,g.y,root.position)
      actor.pose(g,5,.016)
      root.updateMatrixWorld(true)
      const rig=boatRider(b.plan,seat,steer)
      const gap=position(actor.hips).distanceTo(at(b,rig.p))
      assert.ok(gap<.001,key+' seat '+seat+' hips '+gap)
      for(const [i,side] of ['left','right'].entries()){
        const {hand,palm}=actor.driver.arms[i]
        const grip=palm.clone().applyQuaternion(rotation(hand)).add(position(hand))
        const reach=grip.distanceTo(at(b,rig[side+'Hand']))
        const foot=position(actor.feet.legs[i].boot).distanceTo(at(b,rig[side+'Foot']))
        if(!(reach<.012&&foot<.214))misses.push([key,seat,steer,side,reach.toFixed(3),foot.toFixed(3)])
      }
    }
  }
  actor.dispose()
  assert.equal(misses.length,0,JSON.stringify(misses.slice(0,5)))
})
