import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,Matrix4,PerspectiveCamera,ShaderMaterial,Vector2,Vector3 as V,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {flat,input,world} from './fixture.mjs'
import {startRoadWork,clearRoadWork,workPlan,requestRoadTool,receiveRoadPose,observedRoadTool} from '../src/road-recovery.js'
import {roadAction} from '../src/road-recovery-panel.js'
import {menuAction} from '../src/server-actions.js'
import {Survivor,outfits} from '../src/survivor.js'
import {fitSurvivor} from '../src/wardrobe/live.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {MotorBand} from '../src/coach/pool.js'
import {carRotation} from '../src/driver.js'
import {suspension,vehicleFit} from '../src/vehicle-surface.js'
import {Gear} from '../src/gear.js'
import {EyeView} from '../src/eye-view.js'
import {View} from '../src/renderer.js'

const near=(a,b)=>assert.ok(a.distanceTo(b)<.0001,'gap '+a.distanceTo(b))
const unit=value=>({value})
const rigs=new Map()
async function player(name){
  if(rigs.has(name)){
    const actor=rigs.get(name)
    actor.reset()
    return actor
  }
  const files=readFileSync('assets/characters/'+name+'.glb')
  const {self,createImageBitmap}=globalThis
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  let gltf
  try{
    gltf=await new GLTFLoader().parseAsync(new Uint8Array(files).buffer,'')
  }finally{
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
    if(createImageBitmap===undefined)delete globalThis.createImageBitmap
    else globalThis.createImageBitmap=createImageBitmap
  }
  const {scene:root,animations}=gltf,mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const view=Object.assign(Object.create(View.prototype),{
    scene:new Scene(),material:uniforms=>new ShaderMaterial({uniforms}),mat:new ShaderMaterial(),
    gear:Object.assign(new Gear(),{root:new Scene(),rations:new Map()}),props:{},
    eyeView:new EyeView(),eyeBlend:0,openLeaves:[],pressure:0,camDistance:3.38,particles:{},
    settings:{fov:44,motion:true},cam:new PerspectiveCamera(44,4/3,.065,8200),
    uniforms:{lampOrigin:unit(new V()),lampAxis:unit(new V()),beams:unit(new Vector4()),
      rearLamps:unit(new Vector4()),beamDirection:unit(new V()),rain:unit(0),snow:unit(0),lightOn:unit(0)},
    screen:{focus:unit(0),portraitLens:unit(new Vector2())}
  })
  view.player=new Survivor(view,name,{root,mesh,animations})
  view.scene.add(root)
  rigs.set(name,view.player)
  return view.player
}
async function yard(name='hiker',kind='patch',range=2,gloves=false){
  const actor=await player(name),{view}=actor,d=flat(),wreck=kind==='strip'
  const car={id:'car',p:[0,0],yaw:0,u:[0,-1],y:0,model:0,hp:kind==='patch'?0:70,fuel:57,v:0}
  if(wreck){
    d.containers=[{id:'car',p:[0,2.02],y:.9,kind:'car'}]
    d.wrecks=[car]
  }
  const g=world({mode:'explore',testKit:false,outfit:name},d)
  const v=wreck?g.space.decks.get(car.id).v:g.vehicles.car=car
  const f=wreck?d.containers[0]:{id:'boot/car',vehicle:'car'}
  g.equip={};g.bag={scrap:2,wire:1};g.cache[f.id]={};g.torch=false
  g.reindex()
  g.p=wreck?[0,2.89]:[range,0]
  g.camYaw=g.yaw=wreck?0:-Math.PI/2
  g.y=g.space.ground(g.p);g.updateContext()
  if(gloves)g.wardrobe=dress(16)
  fitSurvivor(actor,g)
  view.origin=g.p.slice()
  const band=view.fleet?.bands[0]??new MotorBand(view,{},4,0)
  view.fleet={bands:[band]}
  band.begin()
  suspension(g.space,v,vehicleFit[v.model])
  const matrix=new Matrix4().makeRotationFromEuler(carRotation(v))
  matrix.setPosition(v.p[0]-g.p[0],v.y+v.ride,v.p[1]-g.p[1])
  band.add(band.key(v,wreck),v,wreck,matrix,{time:g.time});band.flush()
  function frame(dt=1/60,keys=input,eye=false){
    if(!g.serverReplica)g.update(dt,keys)
    else g.time+=dt
    actor.root.visible=true
    view.pos(g.p,g.y,actor.root.position)
    actor.pose(g,g.time,dt);actor.root.updateMatrixWorld(true)
    if(eye){
      view.camera(g,dt)
      view.eyeView.sync(view,g,dt)
    }
    view.gear.sync(view,g)
    if(eye)view.eyeView.hideBody(view)
    return actor.service
  }
  return {g,v,f,kind,actor,view,frame}
}
function held(service,view){
  const [handle,bar]=view.gear.service.last
  assert.ok(handle.visible&&bar.visible)
  for(const [i,side] of [service.left,service.right].entries()){
    const arm=service.arms[i]
    near(arm.palm.clone().applyMatrix4(arm.hand.matrixWorld),side.socket.clone().add(handle.position))
  }
  if(service.load===1&&service.mark.aim===1){
    bar.updateMatrixWorld()
    near(new V(0,0,1).applyMatrix4(bar.matrixWorld),service.tip)
  }
}
for(const [index,name] of Object.keys(outfits).entries()){
  test(name+' keeps the tools, palms and clamped panel together throughout the live transaction',async()=>{
    for(const [i,kind] of ['patch','strip','draw'].entries()){
      const {g,v,f,actor,view,frame}=await yard(name,kind,2,index===1)
      const hz=[30,60,120][(i+index)%3]
      assert.ok(startRoadWork(g,f,index===2?'quiet-'+kind:kind))
      const job=g.roadWork,n=Math.round(job.plan.seconds*hz)
      let loads=0,loaded=false,kneels=0,low=false
      for(let j=0;j<n;j++){
        const s=frame(1/hz)
        if(j<n-1)assert.ok(g.roadWork===job&&!job.finished)
        assert.equal(s.kind,kind)
        assert.ok(s.mark.local&&s.mark.clear)
        const y=actor.head.matrixWorld.elements[13]-g.y
        if(y<1.18&&!low){kneels++;low=true}
        if(y>1.34)low=false
        if(s.force>.85&&!loaded){loaded=true;loads++}
        if(s.force<.16)loaded=false
        if(s.visible)held(s,view)
        if(j<n-1)assert.deepEqual(g.bag,{scrap:2,wire:1})
      }
      assert.equal(kneels,1)
      assert.equal(loads,kind==='patch'?5:4)
      assert.ok(!g.roadWork&&!g.gesture?.road&&job.finished)
      assert.ok(actor.service.visible&&actor.service.force>.95)
      if(kind==='draw')assert.equal(g.bag.roadTin,1)
      if(kind==='patch')assert.equal(v.hp,12)
      if(kind==='strip')assert.equal(g.salvaged.car,'parts')
      for(let j=0;j<hz*.63;j++)frame(1/hz)
      assert.ok(!actor.service.active&&!actor.motion&&!view.gear.service.last)
      assert.ok(view.gear.service.cache.size<=3)
    }
  })
}
test('the Explore eye keeps the world socket and both handles inside a narrow walking lens',async()=>{
  const {g,f,view,actor,frame}=await yard('female-mechanic','draw',1.35)
  g.walkView=true;g.pitch=.59
  const {eyeView:e,cam}=view
  assert.ok(startRoadWork(g,f,'draw'))
  for(let j=0;j<137;j++){
    const s=frame(1/60,input,true)
    assert.ok(e.active&&!e.prop.visible&&!actor.root.visible)
    assert.equal(e.arms.skeleton,actor.clothes.skeleton)
    assert.deepEqual(e.cam.projectionMatrix.elements,cam.projectionMatrix.elements)
    if(s.load!==1)continue
    held(s,view)
    for(const p of [s.tip,s.left.socket.clone().add(s.position),s.right.socket.clone().add(s.position)]){
      const point=p.clone().project(cam)
      assert.ok(Math.abs(point.x)<1&&Math.abs(point.y)<1&&Math.abs(point.z)<1)
    }
  }
  assert.ok(view.serviceBack>.1&&cam.position.y<1.2)
  assert.equal(g.pitch,.59)
  assert.equal(view.settings.fov,44)
  view.settings.motion=false
  for(let i=0;i<40;i++)frame(1/60,input,true)
  assert.equal(view.serviceBack,0)
  assert.ok(cam.position.y>1.56)
  assert.equal(g.aim.p[0],g.p[0])
  assert.ok(e.active)
  clearRoadWork(g)
  frame(1/60,input,true)
  assert.ok(!e.active&&!actor.service.visible&&!view.gear.service.last)
  view.settings.motion=true
})
test('movement, losing supplies or a displaced vehicle releases without spending or retaining the tool',async()=>{
  for(const why of ['move','damage','displace','stock']){
    const {g,v,f,actor,view,frame}=await yard()
    assert.ok(startRoadWork(g,f,'patch'))
    for(let i=0;i<60;i++)frame()
    const job=g.roadWork,prop=view.gear.service.last
    if(why==='displace'){
      v.p[0]+=.12
      assert.ok(!frame().mark.clear)
      for(let j=0;j<14;j++)frame()
      assert.equal(actor.service.mark.aim,0)
      assert.ok(actor.service.visible)
      v.p[0]+=.17
    }
    if(why==='stock'){
      delete g.bag.wire
      for(let i=0;i<300&&g.roadWork;i++)frame()
    }
    if(why==='damage')g.health-=1
    frame(1/60,{...input,w:why==='move'})
    assert.ok(!g.roadWork&&!job.finished&&!actor.service.active)
    assert.ok(prop.every(m=>!m.visible))
    assert.equal(g.bag.scrap,2)
    assert.equal(v.hp,0)
    assert.ok(!g.gesture?.road&&g.handBusy<=g.time)
    if(why==='move')assert.ok(g.speed>0)
    for(let i=0;i<29;i++)frame()
    assert.equal(actor.balance.release.weight,0)
  }
})
test('the job can still be completed when the vehicle is unavailable to the renderer',async()=>{
  const {g,f,v,view,frame}=await yard()
  view.fleet={bands:[]}
  assert.ok(startRoadWork(g,f,'patch'))
  for(let i=0;i<350&&g.roadWork;i++){
    const s=frame()
    assert.equal(s.mark.aim,0)
    assert.ok(!s.mark.local)
    if(s.visible)held(s,view)
  }
  assert.equal(v.hp,12)
})
test('a blocked or over-budget solid falls back without poking through the car or a new obstruction',async()=>{
  for(const lost of ['range','screen']){
    const {g,f,view,frame}=await yard('hiker','draw',1.35)
    const mesh=view.fleet.bands[0].solid.mesh
    if(lost==='range')mesh.getGeometryRangeAt=()=>({indexStart:0,indexCount:54003})
    assert.ok(startRoadWork(g,f,'draw'))
    for(let i=0;i<52;i++)frame()
    if(lost==='range')delete mesh.getGeometryRangeAt
    if(lost==='screen'){
      assert.ok(view.gear.service.last)
      const cast=g.space.cast.bind(g.space)
      g.space.cast=(...args)=>args[4]===.036?.55:cast(...args)
      for(let i=0;i<28;i++)frame()
    }
    const pose=frame()
    assert.ok(pose.active&&!pose.visible&&!pose.mark.clear)
    assert.ok(!view.gear.service?.last)
    clearRoadWork(g)
    frame()
    assert.ok(!g.bag.roadTin&&!pose.active)
  }
})
test('a dedicated request needs live confirmation, and neither rejection nor timeout keeps a tool',async t=>{
  let now=0
  t.mock.method(performance,'now',()=>now)
  for(const answer of ['rejected','expired','lost','confirmed']){
    const {g,f,v,view,frame}=await yard('hiker','draw')
    g.roadSeat=v.roadKeeper='host'
    g.serverReplica=true
    const plan=workPlan(g,f,'draw')
    assert.ok(!plan.error,plan.error)
    if(answer==='rejected'){
      roadAction({game:g,data:f,panelId:'loot',online:{dedicated:true,command:()=>false}},'roadWork','draw',()=>{},menuAction)
    }else requestRoadTool(g,plan)
    assert.equal(observedRoadTool(g),undefined)
    if(answer==='expired')now+=1700
    receiveRoadPose(g,1.17)
    const accepted=answer==='confirmed'||answer==='lost'
    assert.equal(!!observedRoadTool(g),accepted)
    for(let i=0;i<49;i++)frame()
    assert.equal(!!view.gear.service?.last,accepted)
    assert.ok(!g.roadWork&&!g.snapshot().roadPose&&!g.bag.roadTin)
    if(answer==='lost')now+=700
    else receiveRoadPose(g,undefined)
    frame()
    assert.ok(!view.gear.service?.last&&!observedRoadTool(g))
    clearRoadWork(g)
  }
})
