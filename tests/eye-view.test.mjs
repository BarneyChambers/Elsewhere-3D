import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mesh,Object3D,PerspectiveCamera,ShaderMaterial,Vector2,Vector3 as V,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,input,flat} from './fixture.mjs'
import {View} from '../src/renderer.js'
import {Photo} from '../src/photo.js'
import {gunIds,guns,starterIds} from '../src/field-kit.js'
import {pressFocus,liftFocus,reloadField,releaseFocus,selectGun} from '../src/field-state.js'
import {weaponFit} from '../src/weapon-design.js'
import {fieldRay} from '../src/fire-control.js'
import {EyeView} from '../src/eye-view.js'
import {Cockpit} from '../src/cockpit.js'
import {outfits,Survivor} from '../src/survivor.js'
import {fitSurvivor} from '../src/wardrobe/live.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {propMesh} from '../src/field-props.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const unit=value=>({value})
const review=[...starterIds,...[2,10,21,28,30,37,48,51,72,74,77,85,91,93,94,100,176,182,185,186,188,189,190]
  .map(n=>'fw'+String(n).padStart(3,'0'))]
const propGeometry=new Map(review.map(id=>[id,new Mesh(propMesh(id))]))
function fixture(player={root:new Object3D()}){
  const view=Object.create(View.prototype)
  return Object.assign(view,{
    player,eyeBlend:0,eyeView:new EyeView(),origin:[0,0],openLeaves:[],pressure:0,camDistance:3.38,
    settings:{fov:57,motion:true},cam:new PerspectiveCamera(57,16/9,.065,8200),
    props:propGeometry,gear:{root:new Object3D()},particles:{},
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
test('interchangeable glass magnifies the central camera ray only at the eye and clears for reloads',()=>{
  const g=world({mode:'explore'}),v=fixture()
  g.use('warden')
  g.camYaw=.7;g.pitch=.3
  g.gunOptics={warden:'scope'}
  pressFocus(g,'mouse',0);cam(v,g)
  assert.equal(v.lensPower,0)
  liftFocus(g,'mouse',85);cam(v,g)
  for(const [key,power] of [['scope',4],['precision',8]]){
    g.gunOptics.warden=key;cam(v,g)
    assert.equal(v.lensPower,power)
    assert(Math.abs(Math.tan(v.settings.fov*Math.PI/360)/Math.tan(g.aim.fov*Math.PI/360)-power)<.001)
    assert(Math.abs(g.aim.axis[1]+Math.sin(g.pitch))<1e-6)
    assert(Math.abs(g.aim.axis[0]-Math.sin(g.camYaw)*Math.cos(g.pitch))<1e-6)
    g.reload={id:'warden'};cam(v,g)
    assert.equal(v.lensPower,0)
    assert(v.cam.fov>35)
    g.reload=null
  }
  g.gunOptics.warden='iron';cam(v,g)
  assert.equal(v.lensPower,0)
  assert(v.cam.fov>35)
})
test('all weapons move the camera ray with breathing and match the server, including 8× glass',()=>{
  const amplitudes=new Map()
  for(const id of gunIds){
    const g=world({mode:'explore'}),v=fixture()
    assert(selectGun(g,id))
    g.gunOptics[id]='precision'
    tap(g)
    const step=hold=>{
      g.update(1/60,{...input,run:hold})
      v.camera(g,1/60)
      const {axis}=g.aim
      g.aim=null
      const server=fieldRay(g,1.37).axis
      for(let j=0;j<3;j++)assert(Math.abs(server[j]-axis[j])<1e-6,id)
      return axis
    }
    for(let i=0;i<24;i++)step(false)
    const first=step(false)
    for(let i=0;i<24;i++)step(false)
    const point=step(false)
    const delta=Math.hypot(...first.map((n,i)=>n-point[i]))
    assert(delta>.0005&&delta<.02,id)
    amplitudes.set(id,delta)
    for(let i=0;i<10;i++)assert.deepEqual(step(true),point,id)
  }
  assert(amplitudes.get('warden')<amplitudes.get('comet'))
  assert(new Set(amplitudes.values()).size>95)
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
    assert(selectGun(g,id),id)
    if(type==='eye')tap(g)
    if(type==='shoulder')pressFocus(g,'mouse',0)
    cam(v,g)
    const y0=g.aim.axis[1],start=g.pitch
    g.horde.shoot();cam(v,g,1)
    const scale=starterIds.includes(id)?1:guns[id].kick/.056
    assert(g.aim.axis[1]>y0+.014*scale,id+' immediate '+type)
    g.time+=.048;cam(v,g,1)
    assert(g.aim.axis[1]>y0+.042*scale,id+' peak '+type)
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
test('reduced motion stabilises sprint, crowd pressure and contact without changing the photo lens',()=>{
  const g=world(),v=fixture()
  v.settings.motion=false
  g.pitch=.1;g.camYaw=.4
  cam(v,g,180)
  const axis=g.aim.axis,fov=v.cam.fov
  g.speed=6;g.horde.pressure=9;g.time=.041
  g.melee.event={at:0,kind:'guard',side:.6}
  g.effects.blasts.push({time:0,p:[1,1],size:1})
  cam(v,g,25)
  assert.deepEqual(g.aim.axis,axis)
  assert(Math.abs(fov-v.cam.fov)<1e-6)
  assert.equal(v.cam.rotation.z,0)
  g.photo={base:g.y,lift:1.34,distance:3.7,fov:39,blur:0}
  cam(v,g,1)
  assert.equal(v.cam.fov,39)
  assert.equal(v.cam.rotation.z,0)
})
async function load(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
}
// Locate each iris on the finished wardrobe mesh using the face atlas,
// independently of the camera's estimate from the head joint.
function iris(player,side){
  const mesh=player.clothes,{finish}=mesh.geometry.attributes
  const female=player.name==='female-mechanic'
  const x=female?450+180*side:1342+181*side,y=female?254:232
  let index=-1,error=Infinity
  for(let i=0;i<finish.count;i++){
    if(finish.getX(i)>-4)continue
    const d=(finish.getZ(i)*1774+x)**2+(finish.getW(i)*887-y)**2
    if(d<error){error=d;index=i}
  }
  assert(error<30**2)
  return mesh.getVertexPosition(index,new V()).applyMatrix4(mesh.matrixWorld)
}
test('My portrait frames the fitted eyes at rest, walking and sprinting after an origin shift',async()=>{
  for(const outfit of Object.keys(outfits)){
    const player=await load(outfit),view=fixture(player),floor=flat(1,-1)
    floor.heights.fill(37)
    const g=world({mode:'explore',outfit},floor),scene=Object.create(g)
    view.origin=[128,-128];g.p=view.origin.slice();g.y=37;g.camYaw=g.yaw=1.27
    const photo=scene.photo=Object.assign(Object.create(Photo.prototype),{game:g,scene,view,update(){}})
    for(const keys of [input,{...input,w:true,slow:true},{...input,w:true,run:true}]){
      for(let i=0;i<72;i++){
        g.update(1/60,keys)
        view.pos(g.p,g.y,player.root.position)
        player.pose(g,g.time,1/60)
      }
      if(keys.w)assert(keys.run?g.speed>5:g.speed>1&&g.speed<2)
      player.root.updateMatrixWorld(true)
      const eyes=iris(player,-1).lerp(iris(player,1),.5)
      const focused=()=>{
        view.camera(scene,0)
        const depth=-eyes.clone().applyMatrix4(view.cam.matrixWorldInverse).z
        assert(Math.abs(view.screen.portraitLens.value.x-depth)<.01,outfit+' focus at '+g.speed)
      }
      photo.frame('portrait');focused()
      const p=eyes.clone().project(view.cam)
      assert(Math.abs(p.x)<.01&&p.y>.28&&p.y<.43,outfit+' eye line at '+g.speed)
      // Keep focus after a manual orbit, a height change and a nearby wall.
      scene.camYaw+=1.1;scene.pitch=.53;photo.lift-=.08;photo.distance=2
      scene.space=Object.assign(Object.create(g.space),{cast:()=>.7})
      focused()
      assert.equal(view.camDistance,1.4)
      assert.equal(view.cam.rotation.y,-scene.camYaw)
      assert.equal(view.cam.rotation.x,-scene.pitch)
      delete scene.space
    }
    // Switching subjects must also release the player's focal plane.
    g.partner={p:[128,-128],y:37,yaw:.6};view.friend=player
    for(const kind of ['companion','pair']){
      photo.frame(kind);view.camera(scene,0)
      assert.equal(view.screen.portraitLens.value.x,view.camDistance-.135)
    }
  }
})
function armBounds(eyeView){
  const {arms,cam}=eyeView
  const vertices=new Set(arms.geometry.index.array)
  const drop=arms.geometry.attributes.sleeveDrop
  const p=new V()
  let count=0,left=0,right=0,top=-Infinity,clearance=Infinity
  for(const i of vertices){
    p.fromBufferAttribute(arms.geometry.attributes.position,i)
    arms.applyBoneTransform(i,p).applyMatrix4(arms.matrixWorld).applyMatrix4(cam.matrixWorldInverse)
    // Match the eye-only shoulder offset in the shared vertex program.
    const w=drop.getX(i)
    p.x-=w*.105*drop.getY(i);p.y-=w*.574;p.z+=w*.037
    p.applyMatrix4(cam.projectionMatrix)
    assert([p.x,p.y,p.z].every(Number.isFinite))
    if(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1){
      assert(w<.99,'exposed shoulder edge')
      count++
      if(p.x<0)left++
      else right++
      top=Math.max(p.y,top)
      clearance=Math.min(clearance,Math.hypot(p.x,p.y))
    }
  }
  return {count,left,right,top,clearance}
}
test('eye and cockpit sleeves follow outfit changes without replacing the animation rig',async()=>{
  const player=await load('hiker'),view=fixture(player),source=new Mesh()
  const eye=view.eyeView,cabin=new Cockpit()
  view.scene=new Object3D()
  cabin.fascia={fit(){},update(){}}
  const g={wardrobe:dress(1),equip:{},cockpit:true,driving:'demo',vehicles:{demo:{model:1}}}
  const refit=()=>{
    fitSurvivor(player,g)
    eye.attach(player,source)
    cabin.sync(view,g)
    cabin.sit(view,g)
    for(const arms of [eye.arms,cabin.arms]){
      assert.equal(arms.skeleton,player.clothes.skeleton)
      assert.equal(arms.geometry.attributes.position,player.clothes.geometry.attributes.position)
      assert.equal(arms.geometry.attributes.dye,player.clothes.geometry.attributes.dye)
      assert(arms.geometry.index.count>0)
    }
    assert.equal(cabin.arms.material,player.clothes.material)
    assert(!cabin.arms.geometry.attributes.sleeveDrop)
    assert(!player.clothes.material.defines.EYE_SLEEVE)
  }
  refit()
  const eyeArms=eye.arms,cabinArms=cabin.arms
  let released=0
  for(const arms of [eyeArms,cabinArms])arms.geometry.addEventListener('dispose',()=>released++)
  refit()
  assert.equal(eye.arms,eyeArms)
  assert.equal(cabin.arms,cabinArms)
  g.equip.hands='found_mittens'
  refit()
  assert.notEqual(eye.arms,eyeArms)
  assert.notEqual(cabin.arms,cabinArms)
  assert.equal(released,2)
  assert.equal(view.scene.children.length,1)
  assert.equal(eye.arms.material,eyeArms.material)
})
for(const outfit of Object.keys(outfits)){
  test(outfit+' projects the fitted sleeves and held prop through the eye pose, arc and origin shift',async()=>{
    const player=await load(outfit)
    const v=fixture(player),e=v.eyeView
    for(const id of review){
      const g=world({mode:'explore',outfit})
      player.reset()
      assert(selectGun(g,id),id)
      tap(g);render(v,g,45)
      assert(e.active&&!player.root.visible)
      assert.equal(e.arms.skeleton,player.mesh.skeleton)
      assert.equal(e.arms.material.defines.TAILORED,1)
      assert.equal(e.arms.material.defines.EYE_SLEEVE,1)
      assert.equal(e.arms.material.uniforms.fabric,player.clothes.material.uniforms.fabric)
      assert.equal(e.arms.geometry.attributes.position,player.clothes.geometry.attributes.position)
      assert(e.arms.geometry.attributes.sleeveDrop)
      assert.equal(e.prop.material,propGeometry.get(id).material)
      assert(e.arms.geometry.index.count<player.clothes.geometry.index.count*.5)
      const box=armBounds(e)
      assert(box.count>90&&box.top<.04,JSON.stringify({id,...box}))
      const fit=weaponFit(id)
      const tip=new V(...fit.muzzle).applyMatrix4(e.prop.matrixWorld).project(e.cam)
      // Keep bulky pieces off the centreline. In particular, the minigun's
      // rear casing used to obscure the entire target even at rest.
      assert(Math.abs(tip.x)<(fit.tube||id==='fw100'?.19:.04)&&tip.y>-.2&&tip.y<.02,JSON.stringify({id,tip}))
      if(id==='fw100'){
        const pos=e.prop.geometry.attributes.position,p=new V()
        for(let i=0;i<pos.count;i++){
          p.fromBufferAttribute(pos,i).applyMatrix4(e.prop.matrixWorld).project(e.cam)
          assert(Math.hypot(p.x,p.y)>.032,JSON.stringify({id,p}))
        }
      }
      if(fit.optic!=='iron')for(const z of [0,fit.muzzle[2]]){
        const bore=new V(0,fit.sight,z).applyMatrix4(e.prop.matrixWorld).project(e.cam)
        assert(Math.hypot(bore.x,bore.y)<.006,JSON.stringify({id,bore}))
      }
      const hand=e.prop.position.clone().project(e.cam)
      g.horde.shoot();render(v,g,4)
      const kicked=e.prop.position.clone().project(e.cam)
      assert(kicked.distanceTo(hand)>.02,id+' kick '+kicked.distanceTo(hand))
      render(v,g,8)
      assert(reloadField(g))
      render(v,g,Math.round(guns[id].reload*32))
      const clasp=e.prop.position.clone().project(e.cam)
      assert(clasp.distanceTo(hand)>.12)
      assert(armBounds(e).count>0)
      const work=Math.round(guns[id].reload*15)
      render(v,g,work)
      const working=armBounds(e)
      assert(working.clearance>.045,JSON.stringify({id,...working}))
      v.origin=[128,-128];g.pitch=.98;g.camYaw=-1.09
      render(v,g,Math.round(guns[id].reload*35)-work)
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
