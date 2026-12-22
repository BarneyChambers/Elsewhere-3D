import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Matrix4,Scene,ShaderMaterial,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {PeerView,peerMarker} from '../src/peer-view.js'
import {pose} from '../src/peer-motion.js'
import {tickBoard,tickPassengerBoard} from '../src/boarding.js'
import {passengerBoard} from '../src/passenger.js'
import {planVault,travelFrame} from '../src/traversal.js'
import {Survivor,outfits} from '../src/survivor.js'
import {generateDNA} from '../src/wardrobe/dna.js'
import {boatOrder} from '../src/boats/catalogue.js'
import {boatPoint,makeBoat} from '../src/boats/motion.js'
import {boatRider} from '../src/boats/rig.js'
import {propMesh} from '../src/field-props.js'
import {weaponMaterial} from '../src/weapon-finish.js'
import {View} from '../src/renderer.js'
import {Fleet} from '../src/vehicles.js'
import {makeCaravan} from '../src/caravan.js'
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
  const cache=new Map(),before=JSON.stringify([g.bag,g.equip,g.loaded,g.gunOptics])
  v.props={meshes:cache,material:weaponMaterial({}),get(id,optic){
    const key=optic?id+'/'+optic:id
    if(!cache.has(key))cache.set(key,{geometry:propMesh(id,optic),material:this.material})
    return cache.get(key)
  }}
  for(const [id,phase,t] of [['fw190','shot',.08],['fw190','load',.41],['fw107','rising',.41],
    ['fw144','return',.52],['fw151','toss',.34],['grouse','idle',0]]){
    g.peer.kit=[id,.1,true,phase,t]
    v.origin[0]+=100
    for(let i=0;i<12;i++){
      g.time+=dt
      remote.sync(v,g,dt,shadow)
      root.updateMatrixWorld(true)
      assert(remote.prop.visible)
      assert.equal(remote.prop.geometry,cache.get(id).geometry)
      assert(remote.prop.matrixWorld.elements.every(Number.isFinite))
      const at=remote.prop.getWorldPosition(root.position.clone())
      assert(at.distanceTo(root.position)<2.5)
      if(remote.pose.equip.gun)assert(at.distanceTo(actor.fieldPose.position)<.0001)
    }
  }
  assert.equal(cache.size,5)
  g.peer.kit=['fw190',.1,true,'idle',0,'precision']
  remote.sync(v,g,dt,shadow)
  assert.equal(remote.prop.geometry,cache.get('fw190/precision').geometry)
  assert.equal(remote.pose.gunOptics.fw190,'precision')
  g.peer.kit=['fw190',.1,true,'idle',0]
  remote.sync(v,g,dt,shadow)
  assert.equal(remote.prop.geometry,cache.get('fw190').geometry)
  assert(!remote.pose.gunOptics.fw190)
  assert.deepEqual(v.props.material.uniforms.movement.value.toArray(),[0,0,0,0])
  assert.equal(JSON.stringify([g.bag,g.equip,g.loaded,g.gunOptics]),before)
  for(const kit of [undefined,['constructor',0,false,'idle',0],['fw151',0,false,'toss',.6],
    ['fw176',0,false,'idle',0,'precision'],['fw123',0,false,'idle',0,'reflex']]){
    g.peer.kit=kit
    remote.sync(v,g,dt,shadow)
    assert(!remote.prop.visible)
  }
  v.origin[0]=0
  g.peer.p=[36,0];g.peer.kit=['fw055',0,false,'idle',0]
  remote.sync(v,g,.2,shadow)
  assert(!remote.prop.visible)
  assert.equal(cache.size,6)
  const car={id:'parked',model:2,variant:22,scheme:4,ride:.04,bank:.1,pitch:-.11}
  const moving=world({mode:'explore'},flat(0,0,[{a:[-2,-.76],b:[2,-.76],y:0,h:.94,r:.05}]))
  moving.vault=planVault(moving.space,moving.p,moving.y,[0,-1])
  moving.y=travelFrame(moving,.18).y
  g.peer={...pose(moving,false,true),outfit}
  remote.sync(v,g,dt,shadow)
  assert(actor.actions.ClimbUp_1m.getEffectiveWeight()>.8)
  assert.equal(remote.pose.vault.progress,moving.vault.progress)
  root.updateMatrixWorld(true)
  assert(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
  g.peer={...peer(),outfit,p:[0,-.82],yaw:Math.PI,speed:0,
    seat:{phase:'idle',time:.41,weight:1,seat:{y:.492,depth:.653},across:0,depth:.75}}
  for(let i=0;i<20;i++)remote.sync(v,g,dt,shadow)
  assert(!remote.pose.vault)
  assert(actor.actions.Sitting_Idle_Loop.getEffectiveWeight()>.99)
  const hip=actor.hips.getWorldPosition(root.position.clone())
  assert(hip.y>.63&&hip.y<.76)
  assert(Math.abs(hip.z+1.37)<.08)
  const tile=flat()
  tile.vehicles=[{id:'ride',p:[0,0],model:0,yaw:Math.PI/2,y:0}]
  const driver=world({mode:'explore'},tile),vehicle=driver.vehicles.ride
  driver.p=[0,1.77]
  for(const exit of [false,true]){
    driver.drive(vehicle)
    tickBoard(driver,{},exit?.72:driver.board.travel+.35)
    g.peer={...pose(driver,false,true),outfit}
    const shown=remote.sync(v,g,dt,shadow)
    assert.equal(remote.pose.board.id,'peer')
    assert.equal(remote.pose.board.exit,exit)
    assert.equal(shown.peerDoor.angle,driver.board.angle)
    assert.equal(shown.peerDoor.id,shown.id)
    assert(actor.actions[exit?'Sitting_Exit':'Sitting_Enter'].getEffectiveWeight()>0)
    root.updateMatrixWorld(true)
    assert(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
    tickBoard(driver,{},2)
  }
  const remoteDriver={...peer(),car,role:'driver',p:[1.7,.4],yaw:Math.PI/2}
  g.peer={...peer(),outfit,passenger:car.id,p:[1.2,0]}
  g.peers=[g.peer,remoteDriver]
  for(let i=0;i<20;i++)assert.equal(remote.sync(v,g,dt,shadow),null)
  assert.equal(remote.pose.passenger,true)
  assert.equal(remote.pose.driving,'peer')
  assert.deepEqual(remote.pose.p,remoteDriver.p)
  assert.equal(remote.pose.vehicles.peer.peerDoor,null)
  assert.equal(remote.pose.vehicles.peer.ride,car.ride)
  assert(actor.actions.Sitting_Idle_Loop.getEffectiveWeight()>.99)
  assert(actor.hips.getWorldPosition(root.position.clone()).z<remoteDriver.p[1])
  g.peers=[]
  assert.equal(remote.sync(v,g,dt,shadow),null)
  assert(!root.visible)
  g.driving=car.id
  g.vehicles[car.id]={...car,p:[0,0],y:0,yaw:0,u:[0,-1]}
  assert.equal(remote.sync(v,g,dt,shadow),null)
  assert(root.visible&&remote.pose.passenger)
  assert.equal(remote.pose.vehicles.peer,g.vehicles[car.id])
  delete g.vehicles[car.id]
  g.driving=null
  const rider=world({mode:'explore'},tile)
  rider.p=[0,-1.78]
  rider.rideBoard=passengerBoard(rider,rider.vehicles.ride)
  rider.passenger='ride'
  tickPassengerBoard(rider,{},rider.rideBoard.travel+.42)
  driver.p=[0,1.77]
  driver.drive(vehicle)
  g.peer={...pose(rider,false,true),passenger:rider.passenger,outfit}
  g.peers=[g.peer,{...pose(driver,false,true),role:'host'}]
  assert.equal(remote.sync(v,g,dt,shadow),null)
  assert.equal(remote.pose.board.id,'peer')
  assert.equal(remote.pose.board.side,-1)
  assert(remote.pose.board.door>.8)
  assert(remote.pose.passenger)
  root.updateMatrixWorld(true)
  assert(mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
  g.peers=[]
  const boat=makeBoat({id:'boat/crew',order:boatOrder(93,{key:'skiff'}),p:[2,0],y:.6,yaw:1.8})
  boat.pitch=.12;boat.roll=-.21
  g.boats.set(boat.id,boat)
  const dna=generateDNA(574,'Athlete')
  let clothes
  for(const seat of [1,0]){
    g.peer={...peer(),outfit,dna,helm:boat.id,helmSeat:seat}
    remote.sync(v,g,dt,shadow)
    root.updateMatrixWorld(true)
    const target=boatPoint(boat,boatRider(boat.plan,seat,boat.steer).p)
    assert.ok(actor.hips.getWorldPosition(root.position.clone()).distanceTo(root.position.clone().fromArray(target))<.001)
    assert.equal(actor.dna,dna)
    assert.ok(!mesh.visible&&actor.clothes?.visible)
    if(clothes)assert.equal(actor.clothes,clothes)
    clothes=actor.clothes
  }
  g.peer={...peer(),outfit}
  remote.sync(v,g,dt,shadow)
  assert.ok(!actor.dna&&!mesh.visible&&actor.clothes?.visible)
  assert.equal(clothes.parent,null)
  g.boats.delete(boat.id)
  for(const state of [{},{air:true,y:.53},{crouch:true},{immersion:1,y:-.81},{car},{dead:true}]){
    g.peer={...peer(),outfit,...state}
    for(let i=0;i<30;i++){
      g.time+=dt
      const ride=remote.sync(v,g,dt,shadow)
      assert(!remote.pose.seat)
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

test('a moving peer joins the existing vehicle batch without overwriting a local car',async()=>{
  const t=flat()
  t.vehicles=[{id:'same',model:0,yaw:0,p:[28,0],y:0}]
  const g=world({mode:'explore'},t),v=view()
  const fleet=new Fleet()
  await fleet.init(v)
  const remote=new PeerView()
  const ride=remote.vehicle({...peer(),p:[28,0],car:{id:'same',model:0}})
  fleet.sync(v,g,ride)
  assert.equal(fleet.bands[1].count,1)
  assert.equal(fleet.shadows.count,1)
  ride.p=[33,0]
  fleet.sync(v,g,ride)
  assert.equal(fleet.bands[1].count,2)
  assert.equal(fleet.shadows.count,2)
  assert.deepEqual(g.vehicles.same.p,[28,0])
  fleet.sync(v,g,null)
  assert.equal(fleet.bands[1].count,1)
  const band=fleet.bands[1]
  const record=band.records.get(band.key(g.vehicles.same,false))
  const matrix=band.solid.mesh.getMatrixAt(record.solid.row,new Matrix4())
  assert.equal(matrix.elements[12],28)
})

test('a car and trailer blocking a scoped shot stay visible when nearer cars switch to cheaper meshes',async()=>{
  const t=flat(),beyond=flat(0,-1),v=view()
  t.vehicles=[{id:'close',model:0,p:[28,0],y:0,yaw:0}]
  const car={id:'far',model:1,p:[0,-140],y:0,yaw:0,u:[0,-1]}
  beyond.vehicles=[car]
  beyond.caravans=[makeCaravan(car,'tour/far')]
  const g=world({mode:'explore'},t)
  g.integrate(beyond)
  const fleet=new Fleet()
  v.mat=new ShaderMaterial()
  await fleet.init(v)
  const draw=()=>{
    fleet.sync(v,g)
    assert(g.space.project(g.p,1,[0,-150],1)<1)
    return fleet.bands.map(b=>b.count)
  }
  v.settings={quality:2};v.quality=2
  assert.deepEqual(draw(),[0,1,1])
  const trailer=fleet.touring.pool[0].body
  assert(trailer.visible)
  v.quality=0
  assert.deepEqual(draw(),[0,0,2])
  assert(trailer.visible)
  v.settings.quality=0
  assert.deepEqual(draw(),[0,0,1])
  assert(!trailer.visible)
})

test('two remote passengers and drivers share one physical body per vehicle with independent doors',()=>{
  const fleet=new Fleet(),drawn=[]
  fleet.bands=[15,31,240].map(capacity=>({
    capacity,records:{has:()=>true},key:v=>v.id,begin(){this.count=0},flush(){},
    add(id,v,w,m,options){this.count++;drawn.push({id,options})}
  }))
  fleet.touring={sync(){}}
  const g=world({mode:'explore'})
  g.peers=[]
  const cars=[]
  for(const [i,id] of ['one','two'].entries()){
    const car={id,model:0,board:{side:1,door:.9,angle:1.1-i*.2}}
    cars.push(new PeerView().vehicle({...peer(),p:[i*5,0],car}))
    g.peers.push({passenger:id,rideBoard:{id,side:-1,door:.7,angle:-.85+i*.2}})
  }
  fleet.sync(view(),g,cars)
  assert.equal(drawn.length,2)
  for(const [i,{id,options}] of drawn.entries()){
    assert.equal(id,cars[i].id)
    assert.equal(options.right,1.1-i*.2)
    assert.equal(options.left,-.85+i*.2)
  }
  g.peers=[]
  drawn.length=0
  fleet.sync(view(),g,cars)
  assert(drawn.every(d=>d.options.left===undefined))
})

test('parked candidates reuse their storage but retain current order, cargo and selection',()=>{
  const fleet=new Fleet(),drawn=[]
  fleet.bands=[15,31,240].map(capacity=>({
    capacity,records:{has:()=>true},key:v=>v.id,
    begin(){this.count=0},flush(){},
    add(key,v,w,m,opts){this.count++;drawn.push([key,opts.loaded])}
  }))
  fleet.touring={sync(){}}
  const vehicles=['one','two'].map((id,i)=>({id,p:[i?20:-20,0],y:0,u:[1,0],yaw:0,ride:0,pitch:0,bank:0,model:1}))
  const g={p:[0,0],space:{sectors:new Map()},vehicles,wreckage:{},cache:{'boot/one':{tin:1}}}
  const view={quality:2,origin:[0,0]}
  fleet.sync(view,g)
  const slots=new Set(fleet.candidates)
  assert.deepEqual(drawn,[['one',true],['two',false]])
  drawn.length=0
  g.prompt={item:{id:'boot/two'}}
  delete g.cache['boot/one'].tin
  g.cache['boot/two']={torch:1}
  fleet.sync(view,g)
  assert.deepEqual(drawn,[['two',true],['one',false]])
  assert(fleet.candidates.every(slot=>slots.has(slot)))
  const first=fleet.candidates[1]
  assert.equal(first.boot,'boot/one')
  vehicles[0].id='renamed'
  g.cache['boot/renamed']={can:1}
  g.prompt={item:{id:'boot/renamed'}}
  drawn.length=0
  fleet.sync(view,g)
  assert.deepEqual(drawn,[['renamed',true],['two',true]])
  assert.equal(fleet.candidates[0],first)
  assert.equal(first.boot,'boot/renamed')
  vehicles[0].id='one'
  drawn.length=0
  g.prompt=null
  vehicles[1].p=[400,400]
  fleet.sync(view,g)
  assert.deepEqual(drawn,[['one',false]])
  assert.equal(fleet.candidates.length,1)
})

test('vehicle display limits count deferred assemblies separately and keep the chosen boot',()=>{
  const fleet=new Fleet(),drawn=[]
  let warm=true
  fleet.bands=[15,31,240].map(capacity=>({
    capacity,records:{has:()=>warm},key:v=>v.id,
    begin(){this.count=0},flush(){},
    add(key){this.count++;drawn.push(key)}
  }))
  fleet.touring={sync(){}}
  const view={quality:2,origin:[0,0]}
  const vehicles=Array.from({length:246},(_,i)=>({id:'car'+i,p:[60+i*.1,0],y:0,u:[1,0],yaw:0,
    springY:0,ride:0,pitch:0,bank:0,model:1}))
  const g={time:1,p:[0,0],vehicles,space:{sectors:new Map()},wreckage:{},prompt:{item:{id:'boot/car245'}}}
  fleet.sync(view,g)
  assert.equal(drawn.length,228)
  assert.equal(drawn[0],'car245')
  assert.equal(fleet.omitted,18)
  assert.equal(fleet.nearOmitted,0)
  assert.equal(fleet.deferred,0)
  drawn.length=0
  warm=false
  fleet.sync(view,g)
  assert.equal(drawn[0],'car245')
  assert.equal(drawn.length,11)
  assert.equal(fleet.deferred,235)
  assert.equal(fleet.omitted,0)
})

test('matching-name roles stay visible outside the marker’s truncated name',()=>{
  const g=world(),v={project:()=>null}
  g.peer={...peer(),name:'A very long shared name'}
  assert.doesNotMatch(peerMarker(g,v),/\(Host\)|\(Guest\)/)
  for(const role of ['Host','Guest']){
    g.peerRole=role
    assert.ok(peerMarker(g,v).includes('A very long shared name</b>('+role+')'))
  }
})
