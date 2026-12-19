import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Matrix4,Scene,ShaderMaterial,Sprite,Vector3,Vector4} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {StreetActors} from '../src/street-actors.js'
import {Fleet} from '../src/vehicles.js'
import {raiderLook,driverLook} from '../src/raider-kit.js'
import {getawayDriver} from '../src/getaway.js'
import {coachPlan,driverMount} from '../src/coach/plan.js'
import {dropAt} from '../src/coach/passenger.js'
import {carRotation} from '../src/driver.js'
import {detail} from '../src/wardrobe/catalogue.js'
import {facing} from '../src/geo.js'
import {weaponMaterial} from '../src/weapon-finish.js'
import {weaponFit} from '../src/weapon-design.js'
import {library} from '../src/crowd.js'
import {world as game} from './fixture.mjs'
import {leadSide} from '../src/driver-exit.js'
import {humansInView} from '../src/raider-hit.js'
import {head as headPart} from '../src/injury.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const load=id=>new GLTFLoader().parseAsync(new Uint8Array(readFileSync('assets/characters/'+id+'.glb')).buffer,'')
const [{animations},...sources]=await Promise.all(['hiker',...library].map(load))
const world=93141
function fixture(){
  const clips=Object.fromEntries(animations.map(c=>[c.name,c]))
  const rigs=sources.map(source=>{
    const root=clone(source.scene),meshes=[]
    root.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m)})
    meshes.sort((a,b)=>b.geometry.index.count-a.geometry.index.count)
    return {root,mesh:meshes[0],meshes}
  })
  const view={quality:2,settings:{},scene:new Scene(),origin:[0,0],player:{clips},
    material:uniforms=>new ShaderMaterial({uniforms}),uniforms:{soles:{value:Array.from({length:10},()=>new Vector4())}},
    props:{material:weaponMaterial({}),flash:new Sprite(),smoke:new Sprite()}}
  const g={time:6,p:[0,0],seedInt:world,cache:{},raids:{actors:new Map()},traffic:{cars:new Map(),pose:v=>v}}
  const street=new StreetActors(view,rigs)
  const add=(i,extra={})=>{
    const a={...raiderLook(world,'raid/'+Math.floor(i/4),i%4),p:[i+2,-1],y:0,
      yaw:.34,pitch:-.087,state:'guard',hp:100,...extra}
    g.raids.actors.set(a.id,a)
    return a
  }
  const sync=(dt=1/60)=>{
    g.time+=dt
    return street.sync(view,g,0)
  }
  return {view,g,street,sync,add}
}

// Replay the two-joint batches on the CPU. This checks the actual fitted
// vertices, including across rebase, instead of a nominal height on a rig.
function bounds(street,key,local=new Matrix4(),part){
  const e=street.actors.get(key),fit=street.fittings.cache.get(key).mesh
  const {position,rigJoints:j}=fit.geometry.attributes
  const matrix=new Matrix4().fromArray(fit.instanceMatrix.array)
  const {data,width}=fit.material.uniforms.poses.value.image
  assert.equal(matrix.elements[3],e.slot)
  matrix.elements[3]=0
  const sk=street.models[e.model].rig.mesh.skeleton
  const bones=sk.bones.map((_,i)=>new Matrix4().fromArray(data,e.slot*width*4+i*16))
  const box=new Box3(),p=new Vector3(),a=new Vector3(),b=new Vector3()
  for(let i=0;i<position.count;i++){
    if(part&&sk.bones[j.getX(i)].name!==part)continue
    p.fromBufferAttribute(position,i)
    a.copy(p).applyMatrix4(bones[j.getX(i)])
    if(j.getZ(i)>.003)a.lerp(b.copy(p).applyMatrix4(bones[j.getY(i)]),j.getZ(i))
    box.expandByPoint(a.applyMatrix4(matrix).applyMatrix4(local))
  }
  assert.ok(!box.isEmpty())
  return box
}
const barrel=e=>new Vector3(0,0,1).applyQuaternion(e.weapon.quaternion)

test('real town rigs shoulder the selected weapon, cycle the action and release it on death',()=>{
  const {street,view,g,add,sync}=fixture()
  const a=add(0,{seed:0,gun:'falcon'})
  assert.equal(sync(),1)
  const e=street.actors.get(a.id),slot=e.slot
  const lower=barrel(e).y
  a.state='warn';sync(.38)
  const warning=barrel(e).y
  a.state='aim';sync(.38)
  assert.ok(lower<warning&&warning<barrel(e).y-.1)
  const [x,z]=facing(a.yaw)
  const target=new Vector3(x*Math.cos(a.pitch),-Math.sin(a.pitch),z*Math.cos(a.pitch))
  assert.ok(barrel(e).distanceTo(target)<.012)
  assert.equal(e.slot,slot)
  const gun=e.weapon,at=gun.position.clone()
  a.shotAt=g.time;sync(.023)
  assert.ok(e.flash.visible&&e.smoke.visible)
  assert.ok(gun.position.distanceTo(at)>.003)
  assert.ok(gun.material.uniforms.movement.value.w>0)
  assert.equal(view.props.material.uniforms.movement.value.w,0)
  const muzzle=new Vector3(...weaponFit(a.gun).muzzle).applyQuaternion(gun.quaternion).add(gun.position)
  assert.ok(e.flash.position.distanceTo(muzzle)<1e-6)
  view.settings.motion=false;view.settings.flashMode=1
  sync(.007)
  assert.ok(!e.flash.visible&&!e.smoke.visible)
  assert.equal(gun.material.uniforms.movement.value.w,0)
  a.state='reload';a.reloadAt=g.time;sync(.62)
  assert.ok(gun.material.uniforms.travel.value.length()>.08)
  a.state='aim';sync(.4)
  const stable=barrel(e)
  a.hitAt=g.time;sync(.107)
  assert.ok(barrel(e).distanceTo(stable)>.08)
  a.hp=0;a.state='dead';a.deathAt=g.time
  g.cache['drop/'+a.id]={[a.gun]:1}
  sync(.3)
  assert.ok(gun.position.y>.25)
  sync(1.6)
  const fallen=bounds(street,a.id)
  assert.ok(fallen.max.y<.79)
  assert.ok(gun.position.y>0&&gun.position.y<.06)
  let disposed=0
  for(const resource of [gun.geometry,gun.material])resource.addEventListener('dispose',()=>disposed++)
  delete g.cache['drop/'+a.id][a.gun];sync()
  assert.equal(disposed,2)
  assert.equal(gun.parent,null)
  assert.equal(e.flash,null)
  assert.equal(e.smoke,null)
  assert.equal(street.fittings.cache.get(a.id).mesh.visible,true)
  g.raids.actors.clear();sync()
  assert.equal(street.fittings.cache.get(a.id).mesh.visible,false)
})

test('getaway head follows the pitched moving car and the driver keeps their clothes on exit',()=>{
  const {street,view,g,sync}=fixture()
  view.origin=[350000,-40704];g.p=[350002,-40702]
  const car={id:'street/3',traffic:true,getaway:true,type:'car',model:0,variant:4,
    driverHP:100,p:g.p,y:4,u:facing(.4),yaw:.4,steer:.4,bank:.077,pitch:.04,ride:.054}
  g.traffic.cars.set(car.id,car)
  const posed={...car,p:[350004.2,-40705.28],yaw:.71,u:facing(.71)}
  g.traffic.pose=()=>posed
  const driver=driverLook(world,car.id),key='seated/'+driver.id
  for(let model=0;model<10;model++){
    posed.model=model;posed.variant=40+model
    assert.equal(sync(),0)
    const e=street.actors.get(key)
    assert.equal(e.weapon,undefined)
    assert.ok(!e.clothes.items.some(i=>['expeditionPack','scrapPack','bushHat','ropeCoil'].includes(i.id)))
    const target=getawayDriver(posed)
    const at=new Vector3(target.p[0]-view.origin[0],target.y,target.p[1]-view.origin[1])
    const head=bounds(street,key,undefined,'Head')
    const toCar=new Matrix4().makeRotationFromEuler(carRotation(posed)).setPosition(
      posed.p[0]-view.origin[0],posed.y+posed.ride,posed.p[1]-view.origin[1]).invert()
    const box=bounds(street,key,toCar),roof=coachPlan(posed).roof
    const hands=street.models[e.model].solver.driver.arms.map(h=>
      h.palm.clone().applyMatrix4(h.hand.matrixWorld).applyMatrix4(e.mount).distanceTo(h.goal))
    assert.ok(box.max.y<roof-.03)
    assert.ok(hands.every(d=>d<.009))
    assert.ok(head.getCenter(new Vector3()).distanceTo(at)<target.radius*.5)
  }
  const badge=street.actors.get(key).clothes.seed
  car.driverHP=0
  g.raids.actors.set(driver.id,{...driver,p:g.p,yaw:0,y:4,state:'flee',speed:4,travel:1.6,hp:35})
  sync()
  assert.ok(!street.actors.has(key))
  assert.equal(street.fittings.cache.get(key).mesh.visible,false)
  const fled=street.actors.get(driver.id)
  assert.equal(fled.weapon,undefined)
  assert.equal(fled.actor.gun,driver.gun)
  assert.equal(fled.clothes.seed,badge)
  assert.equal(fled.clothes.preset,driver.attire&1023)
})

for(const lead of [-1,1])test('a driver braces over the clear landing and flees empty handed · lead '+lead,()=>{
  const {street,g,sync}=fixture(),sim=game()
  sim.p=[0,1.56]
  const serial=Array.from({length:32},(_,i)=>'street/'+(i+1)).find(id=>leadSide(driverLook(sim.seedInt,id).seed)===lead)
  const v={id:serial,p:sim.p,u:[1,0]}
  sim.raids.driverOut(v,{p:[0,0],y:0},'carjack')
  const [a]=sim.raids.actors.values()
  g.raids.actors.set(a.id,a)
  g.space=sim.space
  const samples=[]
  function ray(p,y,axis){
    const hits=[]
    humansInView(g,{p,y,axis},12,12,hits)
    return hits[0]
  }
  for(let i=0;i<=60;i++){
    if(i)sim.raids.update(1/60)
    sync()
    const e=street.actors.get(a.id)
    assert(!e.weapon&&!e.gun)
    const local=new Matrix4().makeTranslation(-a.p[0],0,-a.p[1])
    const box=bounds(street,a.id,local)
    const head=bounds(street,a.id,local,'Head').getCenter(new Vector3())
    const hands=street.models[e.model].solver.driver.arms.map(h=>new Vector3().setFromMatrixPosition(h.hand.matrixWorld))
    assert(box.min.y>=-.004,'ground at '+i+' · '+box.min.y)
    assert(box.max.z+a.p[1]<.55,'clear of the car')
    assert.equal(ray([-4,a.p[1]+head.z],head.y,[1,0,0])?.part,headPart,'head at '+i)
    if(i<15){
      assert(!ray([-4,a.p[1]],1.61,[1,0,0]),'no standing hitbox above the duck')
      for(const hand of hands)assert(ray([-hand.x,-6],hand.y,[0,0,1]),'reaching hand at '+i)
    }
    if(i)assert(head.distanceTo(samples.at(-1).head)<.1,'no pop at '+i)
    samples.push({head,span:hands[0].distanceTo(hands[1])})
  }
  assert.equal(a.hp,100)
  assert(samples[10].span>.8)
  assert(samples[10].head.y<samples[0].head.y-.024)
  assert(samples[60].head.y>samples[10].head.y+.3)
})

test('all driver costumes stow bulky gear and fit the lowest street car roofs',()=>{
  const {street,g,sync}=fixture()
  const looks=new Set()
  for(let i=1;i<120&&looks.size<3;i++){
    const id='street/'+i,a=driverLook(world,id),preset=a.attire&1023
    if(looks.has(preset))continue
    looks.add(preset)
    const key='seated/'+a.id
    let variant,clearance=Infinity
    for(let j=0;j<300;j++){
      const p=coachPlan({type:'car',id,model:j%10,variant:j})
      const room=p.roof-dropAt(p,p.hip[0]+.055)-p.hip[1]
      if(!p.open&&room<clearance){clearance=room;variant=j}
    }
    const v={id,traffic:true,getaway:true,type:'car',model:variant%10,variant,
      driverHP:100,p:[0,0],y:0,u:facing(Math.PI/2),yaw:Math.PI/2}
    g.traffic.cars.clear();g.traffic.cars.set(id,v)
    for(const steer of [-1,0,1]){
      v.steer=steer
      sync(1.46)
      const head=bounds(street,key,undefined,'Head').getCenter(new Vector3())
      const offset=head.sub(new Vector3(...driverMount(v)))
      const room=clearance+driverMount(v)[1]-bounds(street,key).max.y
      assert.ok(offset.distanceTo(new Vector3(.055,.61,0))<.085,JSON.stringify({preset,steer,offset}))
      assert.ok(room>.02,JSON.stringify({preset,variant,steer,room}))
      const state=street.fittings.cache.get(key).state
      assert.ok(!state.items.some(i=>['expeditionPack','scrapPack','bushHat','ropeCoil'].includes(i.id)))
    }
  }
  assert.deepEqual(looks,new Set([65,68,69]))
})

test('fitted raid kits retain a complete, grounded silhouette at each quality and distance',()=>{
  const {g,street,add,view,sync}=fixture()
  const presets=[71,63,65,66,67,68,37,69]
  const people=presets.map((attire,i)=>{
    const a=add(i,{seed:i})
    a.attire=(a.attire&~1023)|attire
    return a
  })
  for(const quality of [0,1,2]){
    view.quality=quality
    for(const [lod,x] of [[2,[50,50,73][quality]],[1,[23,23,32][quality]],[0,3]]){
      for(const a of people)a.p=[x,1]
      street.fittings.tick+=detail.demotion+1
      for(let i=0;i<5;i++)sync()
      for(const a of people){
        const fitted=street.fittings.cache.get(a.id)
        assert.ok(fitted?.mesh.visible)
        assert.equal(fitted.state.preset,a.attire&1023)
        assert.equal(fitted.lod,lod)
        const box=bounds(street,a.id)
        assert.ok(box.max.y>1.34&&box.max.y<2.4)
        assert.ok(Math.abs(box.min.y)<.045)
      }
    }
  }
  for(const a of people){a.p=[3,1];a.state='dead';a.deathAt=g.time}
  sync(1.7)
  for(let i=0;i<5;i++)sync()
  for(const a of people){
    const box=bounds(street,a.id)
    const head=bounds(street,a.id,undefined,'Head')
    assert.ok(head.min.y>-.06&&head.max.y<.59)
    for(const hand of ['LeftHand','RightHand']){
      const touch=bounds(street,a.id,undefined,hand).min.y
      assert.ok(Math.abs(touch)<.085,JSON.stringify({hand,touch,attire:a.attire&1023}))
    }
    assert.ok(box.max.y<.68)
  }
})

test('each issued model matches the right palm and keeps a recognisable fallback at range',()=>{
  const {street,view,add,sync}=fixture()
  const arms=['courier','burst','falcon','warden','grouse','fw042','fw048','fw081',
    'fw028','fw035','fw005','fw008','fw011']
  const a=add(0,{state:'aim',yaw:0})
  for(let i=0;i<arms.length;i++){
    a.seed=i;a.gun=arms[i]
    a.p=[4,2]
    sync(.6)
    const e=street.actors.get(a.id),w=e.weapon
    const grip=bounds(street,a.id,undefined,'RightHand')
    const {position}=w.geometry.attributes
    const detailed=position.count
    assert.ok(grip.distanceToPoint(w.position)<.01)
    assert.ok(position.array.every(Number.isFinite))
    const shooter=street.models[e.model].solver
    const palm=shooter.driver.arms[1]
    assert.ok(palm.palm.clone().applyMatrix4(palm.hand.matrixWorld).distanceTo(e.position)<1e-6)
    a.p=[81,0];sync(.6)
    const far=w.geometry.attributes.position
    assert.ok(far.count<detailed*.4)
    assert.ok(far.array.every(Number.isFinite))
    assert.notEqual(w.material,view.props.material)
  }
})

test('a full remote roster retains independent rows, partial uploads and pausing through a rebase',()=>{
  const {street,view,g,add,sync}=fixture()
  view.quality=0;view.settings.quality=2
  street.fittings.pool={available:false}
  const roster=Array.from({length:48},(_,i)=>add(i,{p:[90+i*.35,0],gun:'warden',seed:4*i}))
  sync()
  const tex=street.models[0].poses
  const slots=roster.map(a=>street.actors.get(a.id).slot)
  const row=tex.image.width*4,immutable=tex.image.data.slice(0,Math.min(...slots)*row)
  const check=()=>{
    assert.equal(street.omitted,0)
    assert.equal(street.bands[2].count,48)
    assert.equal(street.props.shapes.size,1)
    assert.equal(new Set(slots).size,48)
    assert.ok(slots.every(i=>i<tex.image.height))
    assert.deepEqual(roster.map(a=>street.actors.get(a.id).slot),slots)
    assert.deepEqual(tex.image.data.slice(0,immutable.length),immutable)
  }
  check()
  assert.equal(tex.updateRanges.length,0)
  tex.onUpdate()
  const first=tex.version,a=roster[0],e=street.actors.get(a.id)
  const before=e.weapon.position.clone()
  view.origin=[82,-61];a.p=[109,0]
  sync(0)
  assert.equal(tex.version,first)
  assert.ok(e.weapon.position.distanceTo(before.add(new Vector3(-63,0,61)))<1e-6)
  check()
  a.state='aim';a.shotAt=g.time
  sync(.008)
  assert.deepEqual(tex.updateRanges,[{start:row*e.slot,count:row}])
  assert.ok(e.flash.visible)
  tex.dispatchEvent({type:'dispose',contextLost:true})
  assert.equal(tex.updateRanges.length,0)
  sync(.2)
  assert.equal(tex.updateRanges.length,0)
  check()
  view.settings.quality=0
  sync()
  assert.equal(street.actors.size,0)
  assert.equal(street.props.shapes.size,0)
  assert.ok(street.bands.every(b=>!b.visible))
  assert.ok(!view.scene.children.some(child=>child.isSprite))
})

test('return to title removes transient equipment and the next session can use the same identities',()=>{
  const {street,view,g,add,sync}=fixture()
  const base=view.scene.children.length,rows=street.slots.length
  const a=add(0,{state:'aim',shotAt:g.time})
  const car={id:'street/12',traffic:true,getaway:true,type:'car',model:1,variant:1,
    driverHP:100,p:[5,-1],y:0,u:facing(.3),yaw:.3}
  g.traffic.cars.set(car.id,car)
  sync()
  const previous=street.actors.get(a.id)
  assert.ok(previous.flash.visible)
  assert.equal(street.fittings.cache.size,2)
  street.reset()
  assert.equal(view.scene.children.length,base)
  assert.equal(street.slots.length,rows)
  assert.equal(street.fittings.cache.size,0)
  assert.equal(street.actors.size,0)
  g.time=0;a.shotAt=null
  sync()
  const fresh=street.actors.get(a.id)
  assert.notEqual(fresh,previous)
  assert.ok(fresh.weapon.visible&&!fresh.flash)
  assert.equal(street.fittings.cache.size,2)
  assert.equal(street.slots.length,rows-2)
})

test('the getaway body loads with its driver during a busy first frame',()=>{
  const fleet=new Fleet(),drawn=[]
  fleet.bands=[15,31,240].map(capacity=>({
    capacity,records:new Map(),key:v=>v.id,begin(){this.count=0},flush(){},
    add(id){this.count++;drawn.push(id)}
  }))
  fleet.touring={sync(){}}
  const car=(id,x)=>({id,p:[x,0],y:0,u:[1,0],yaw:0,ride:0,pitch:0,bank:0,model:1})
  const v={...car('street/18',48),traffic:true,getaway:true,driverHP:100}
  const vehicles=Array.from({length:36},(_,i)=>car('car'+i,11+i))
  const traffic={cars:new Map([[v.id,v]]),pose:v=>v}
  const g={time:1,p:[0,0],vehicles,traffic,space:{sectors:new Map()},wreckage:{}}
  fleet.sync({quality:0,origin:[0,0]},g)
  assert.ok(fleet.deferred>0)
  assert.equal(drawn[0],v.id)
})
