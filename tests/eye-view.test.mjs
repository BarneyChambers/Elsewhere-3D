import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mesh,Object3D,PerspectiveCamera,ShaderMaterial,Vector2,Vector3 as V,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,input,flat} from './fixture.mjs'
import {View} from '../src/renderer.js'
import {gunIds,guns,quickCode,switchGun} from '../src/field-kit.js'
import {pressFocus,liftFocus,reloadField,releaseFocus} from '../src/field-state.js'
import {EyeView} from '../src/eye-view.js'
import {outfits,Survivor} from '../src/survivor.js'
import {propMesh} from '../src/field-props.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const unit=value=>({value})
const propGeometry=new Map(gunIds.map(id=>[id,new Mesh(propMesh(id))]))
function fixture(player={root:new Object3D()}){
  const view=Object.create(View.prototype)
  return Object.assign(view,{
    player,eyeBlend:0,eyeView:new EyeView(),origin:[0,0],openLeaves:[],pressure:0,camDistance:3.38,
    settings:{fov:57,motion:true},cam:new PerspectiveCamera(57,16/9,.065,8200),
    props:{meshes:propGeometry},gear:{root:new Object3D()},particles:{},
    uniforms:{lampOrigin:unit(new V()),lampAxis:unit(new V()),beams:unit(new Vector4()),
      rearLamps:unit(new Vector4()),beamDirection:unit(new V()),rain:unit(0),snow:unit(0),lightOn:unit(0)},
    screen:{focus:unit(0),portraitLens:unit(new Vector2())}
  })
}
function tap(g){pressFocus(g,'mouse',10);liftFocus(g,'mouse',89)}
function cam(view,g,n=60){for(let i=0;i<n;i++)view.camera(g,1/60)}
function render(view,g,n=1){
  const {eyeView,player}=view
  for(let i=0;i<n;i++){
    g.update(1/60,input)
    view.pos(g.p,g.y,player.root.position)
    player.pose(g,g.time,1/60);player.root.updateMatrixWorld(true)
    view.camera(g,1/60)
    eyeView.sync(view,g,1/60)
    eyeView.hideBody(view)
    eyeView.scene.updateMatrixWorld(true)
  }
}
test('interaction follows the rendered shoulder and pitch even with an unchanged heading',()=>{
  const t=flat()
  for(const side of [-1,1]){
    t.containers.push({p:[side*.46,-1.86],id:'top'+side,y:1.23,name:'High shelf',kind:'food'})
    t.containers.push({p:[side*.46,-1.86],id:'low'+side,y:.22,name:'Holdall',kind:'bag'})
  }
  const g=world({mode:'explore'},t),v=fixture()
  for(const side of [1,-1]){
    g.shoulder=side
    for(const pitch of [0,.5]){
      g.pitch=pitch
      cam(v,g)
      g.updateContext()
      assert.equal(g.prompt?.item.id,(pitch?'low':'top')+side)
      assert.equal(g.prompt.tier,0)
    }
  }
  g.interact()
  assert.equal(g.interaction.obj.id,'low-1')
})
test('eye and shoulder move on distinct unobstructed camera paths without changing the player',()=>{
  const g=world({mode:'explore'}),v=fixture()
  g.use('warden')
  cam(v,g)
  const start=v.cam.position.clone()
  pressFocus(g,'key',10)
  cam(v,g)
  const over=v.cam.position.clone()
  assert(v.player.root.visible)
  assert(over.x>.51&&over.z>1.4&&over.z<start.z)
  liftFocus(g,'key',560)
  cam(v,g)
  assert(start.distanceTo(v.cam.position)<.002)
  tap(g)
  let last=v.cam.position.z
  for(let i=0;i<11;i++){
    cam(v,g,1)
    assert(v.cam.position.z<=last)
    last=v.cam.position.z
  }
  cam(v,g)
  assert(!v.player.root.visible)
  assert(v.cam.position.distanceTo(new V(0,1.569,0))<.0001)
  assert.deepEqual(g.aim.p,g.p)
  assert(v.cam.fov<39&&v.cam.fov>35)
  g.crouch=true
  cam(v,g);assert(Math.abs(v.cam.position.y-1.072)<.0001)
  assert.deepEqual(g.p,[0,0])
  g.crouch=false
  tap(g);cam(v,g)
  assert(start.distanceTo(v.cam.position)<.002)
})
test('every camera sees a prompt kick and a full recovery that preserves concurrent look input',()=>{
  for(const type of ['free','shoulder','eye'])for(const id of gunIds){
    const g=world({mode:'explore'}),v=fixture()
    switchGun(g,quickCode[id])
    if(type==='eye')tap(g)
    if(type==='shoulder')pressFocus(g,'mouse',0)
    cam(v,g)
    const y0=g.aim.axis[1],start=g.pitch
    g.horde.shoot();cam(v,g,1)
    assert(g.aim.axis[1]>y0+.014,id+' immediate '+type)
    g.time+=.048;cam(v,g,1)
    assert(g.aim.axis[1]>y0+.042,id+' peak '+type)
    assert.equal(g.pitch,start)
    g.pitch-=.13;g.camYaw+=.31
    g.time+=.67;cam(v,g,1)
    assert(Math.abs(g.aim.axis[1]+Math.sin(start-.13))<1e-6)
    assert.equal(g.camYaw,.31)
    assert.equal(g.pitch,start-.13)
  }
})
test('motion setting suppresses lens movement without removing gameplay cost',()=>{
  const v=fixture(),g=world()
  v.settings.motion=false
  g.use('courier')
  tap(g);cam(v,g)
  const before=g.aim.axis
  g.horde.shoot();g.time+=.05
  cam(v,g,1)
  assert.equal(g.loaded.courier,9)
  assert.deepEqual(g.aim.axis,before)
})
async function load(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
}
function armBounds(eyeView){
  const {arms,cam}=eyeView
  const vertices=new Set(arms.geometry.index.array)
  const p=new V()
  let count=0,left=0,right=0,top=-Infinity
  for(const i of vertices){
    p.fromBufferAttribute(arms.geometry.attributes.position,i)
    arms.applyBoneTransform(i,p).applyMatrix4(arms.matrixWorld).project(cam)
    assert([p.x,p.y,p.z].every(Number.isFinite))
    if(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1){
      count++
      if(p.x<0)left++
      else right++
      top=Math.max(p.y,top)
    }
  }
  return {count,left,right,top}
}
for(const outfit of Object.keys(outfits)){
  test(outfit+' projects the original sleeves and held prop through the eye pose, arc and origin shift',async()=>{
    const player=await load(outfit)
    const v=fixture(player),e=v.eyeView
    for(const id of gunIds){
      const g=world({mode:'explore',outfit})
      player.reset()
      switchGun(g,quickCode[id])
      tap(g);render(v,g,45)
      assert(e.active&&!player.root.visible)
      assert.equal(e.arms.skeleton,player.mesh.skeleton)
      assert.equal(e.arms.material,player.mesh.material)
      assert(e.arms.geometry.index.count<player.mesh.geometry.index.count*.5)
      const box=armBounds(e)
      assert(box.count>90&&box.top<.04,JSON.stringify({id,...box}))
      const tip=new V(0,.06,id==='courier'?.14:id==='warden'?.606:.5).applyMatrix4(e.prop.matrixWorld).project(e.cam)
      // The larger Comet sits off the shoulder to leave the target visible.
      assert(Math.abs(tip.x)<(id==='comet'?.19:.04)&&tip.y>-.2&&tip.y<.02,JSON.stringify({id,tip}))
      const hand=e.prop.position.clone().project(e.cam)
      g.horde.shoot();render(v,g,4)
      const kicked=e.prop.position.clone().project(e.cam)
      assert(kicked.distanceTo(hand)>.02)
      render(v,g,8)
      assert(reloadField(g))
      render(v,g,Math.round(guns[id].reload*32))
      const clasp=e.prop.position.clone().project(e.cam)
      assert(clasp.distanceTo(hand)>.12)
      v.origin=[128,-128];g.pitch=.98;g.camYaw=-1.09
      render(v,g,Math.round(guns[id].reload*35))
      assert(!g.reload&&g.loaded[id]===guns[id].size)
      assert(e.prop.position.clone().project(e.cam).distanceTo(hand)<.05)
      const box2=armBounds(e)
      assert(box2.count>90&&box2.top<.04,JSON.stringify({id,...box2}))
      releaseFocus(g);render(v,g,25)
      assert(!e.active&&player.root.visible)
    }
  })
}

test('leaving the vehicle switches off both directions of dynamic light on the next frame',()=>{
  const g=world({mode:'explore'}),view=fixture()
  g.vehicles.demo={id:'demo',p:g.p.slice(),y:0,model:1,u:[0,-1],pitch:.092,yaw:0,gear:-1,headlights:true,highBeam:true}
  g.driving='demo';g.cockpit=true
  cam(view,g,1)
  const {beams,rearLamps,beamDirection}=view.uniforms
  assert.equal(beams.value.w,2);assert.equal(rearLamps.value.w,1)
  assert.ok(beamDirection.value.y>0)
  g.driving=null
  cam(view,g,1)
  assert.equal(beams.value.w,0);assert.equal(rearLamps.value.length(),0)
})
