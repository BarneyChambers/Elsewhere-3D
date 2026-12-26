import assert from 'node:assert/strict'
import test from 'node:test'
import {Euler,Matrix4,MeshBasicMaterial,Scene,Vector3} from 'three'
import {AircraftView} from '../src/aircraft-view.js'
import {cargoHeight} from '../src/coach/clearance.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {mountLayout} from '../src/mount-layout.js'
import {CarrierMounts} from '../src/mount-view.js'
import {carSpec} from '../src/range.js'

function view(){
  return {scene:new Scene(),mat:new MeshBasicMaterial(),settings:{motion:true},
    uniforms:{drawLimit:{value:180}},pos:(p,y,out)=>out.set(p[0],y,p[1])}
}
function aimCheck(mount,{yaw,pitch}){
  const axis=new Vector3(1,0,0).applyQuaternion(mount.barrel.quaternion).applyQuaternion(mount.parent.quaternion)
  const expected=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
  assert(axis.distanceTo(expected)<1e-8)
}

test('the issued Sentinel gains turret clearance without raising the underlying coach',()=>{
  const v=militaryVehicle({vehicles:[]},[32,2],3,[1,0],'carrier')
  const p=coachPlan(v),other=coachPlan({...v,id:'book/'+v.id})
  const layout=mountLayout(v)
  assert.equal(layout,mountLayout(v))
  assert.equal(mountLayout({military:'troop'}),undefined)
  assert.equal(mountLayout({type:'lark'}),undefined)
  assert.equal(p.roof,other.roof)
  assert(other.payload.top<layout.pivot[1])
  assert(p.payload.top>layout.pivot[1])
  assert.equal(cargoHeight(p,layout.pivot[0],0),p.payload.top)
  assert(Math.abs(carSpec(v).roof-footprint(v).h)<.01)
})

test('a recycled roof turret follows the sloped chassis and world-space aim, including a peer pose',()=>{
  const v=militaryVehicle({vehicles:[]},[32,2],3,[1,0],'carrier')
  const pool=new CarrierMounts(),draw=view()
  const m=new Matrix4().makeRotationFromEuler(new Euler(.22,.43,-.26,'YZX')).setPosition(5,4,3)
  v.mount={yaw:-1.76,pitch:.18,flash:.07}
  pool.add(draw,v,m,true)
  pool.finish()
  const [mount]=pool.slots
  assert.deepEqual(mount.parent.position.toArray(),[5,4,3])
  aimCheck(mount,v.mount)
  assert(mount.flash.visible&&mount.base.visible)
  const layout=mountLayout(v),pivot=new Vector3(...layout.pivot)
  assert(mount.barrel.position.distanceTo(pivot)>.01)
  assert(Math.abs(mount.flash.position.distanceTo(mount.barrel.position)-layout.barrel)<1e-8)
  pool.finish()
  assert(!mount.parent.visible)
  const pose={yaw:1.9,mount:{yaw:-.44,pitch:-.25,flash:.04}}
  draw.settings.motion=false
  pool.add(draw,v,m,false,pose)
  pool.finish()
  aimCheck(mount,pose.mount)
  assert.equal(pool.slots.length,1)
  assert(mount.parent.visible&&!mount.flash.visible&&!mount.base.visible)
  assert.deepEqual(mount.barrel.position.toArray(),layout.pivot)
  assert(mount.barrel.geometry.index.count<mount.model.fine.index.count)
})

test('both Kestrel liveries share an articulated chin gun and fire from the selected pod',()=>{
  const draw=view(),air=new AircraftView()
  const a={type:'kestrel',id:'olive',paint:0,p:[0,0],y:21,bank:.37,pitch:-.08,yaw:1.7,throttle:.8}
  const b={...a,id:'rescue',paint:1,p:[30,20],throttle:0,y:0}
  const g={p:a.p,planes:new Map([[a.id,a],[b.id,b]]),pilot:a,space:{sectors:new Map()}}
  a.mount={yaw:2.38,pitch:.84,flash:.06,heavy:true,side:-1}
  air.sync(draw,g,1/60)
  const gun=air.roots.get(a.id).userData.mount,other=air.roots.get(b.id).userData.mount
  assert.equal(gun.barrel.geometry,other.barrel.geometry)
  aimCheck(gun,a.mount)
  aimCheck(other,{yaw:b.yaw,pitch:0})
  const [x,y,z]=mountLayout(a).pod
  assert.deepEqual(gun.flash.position.toArray(),[x,y,-z])
  assert(gun.flash.visible&&!other.flash.visible)
  a.mount.side=1
  air.sync(draw,g,1/60)
  assert.deepEqual(gun.flash.position.toArray(),[x,y,z])
  a.mount.heavy=false
  air.sync(draw,g,1/60)
  const roll=gun.barrel.rotation.x
  assert(roll>0)
  aimCheck(gun,a.mount)
  draw.settings.motion=false
  draw.settings.flashMode=1
  air.sync(draw,g,1/60)
  assert.equal(gun.barrel.rotation.x,roll)
  assert(!gun.flash.visible)
  g.gunner={sight:true,id:a.id}
  air.sync(draw,g,1/60)
  assert(!gun.barrel.visible&&!gun.base.visible&&other.barrel.visible)
  g.gunner=null
  air.sync(draw,g,1/60)
  assert(gun.barrel.visible)
  air.clear()
  assert.equal(draw.scene.children.length,0)
})
