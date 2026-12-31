import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Matrix4,NoColorSpace,Scene,ShaderMaterial,Sprite,Vector3,Vector4} from 'three'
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
import {attireCode} from '../src/wardrobe/encounters.js'
import {features} from '../src/wardrobe/portrait.js'
import {facing} from '../src/geo.js'
import {weaponMaterial} from '../src/weapon-finish.js'
import {weaponFit} from '../src/weapon-design.js'
import {library} from '../src/crowd.js'
import {world as game} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {leadSide} from '../src/driver-exit.js'
import {humansInView,raiderRay} from '../src/raider-hit.js'
import {changeCrouch,raiderHeight,raiderReloadTime,woundRaider} from '../src/raider-injury.js'
import {head as headPart,leftArm,rightArm,leftLeg,rightLeg,arms,legs,trunk} from '../src/injury.js'
import {fragmentLimit} from '../src/wound-view.js'
import {vertex,fragment,shadowFragment} from '../src/shaders.js'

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
  const e=street.actors.get(key),fit=street.fittings.cache.get(e.body.id).mesh
  const sk=street.models[e.model].rig.mesh.skeleton
  assert.equal(fit.instanceMatrix.array[3],e.slot)
  return drawnBounds(fit,local,part?sk.bones.findIndex(b=>b.name===part):-1)
}
function drawnBounds(fit,local=new Matrix4(),bone=-1){
  const {position,rigJoints:j}=fit.geometry.attributes
  const matrix=new Matrix4().fromArray(fit.instanceMatrix.array)
  const {data,width}=fit.material.uniforms.poses.value.image
  const mask=matrix.elements[11],slot=matrix.elements[3]
  matrix.elements[3]=matrix.elements[11]=0
  const bones=Array.from({length:width/4},(_,i)=>new Matrix4().fromArray(data,slot*width*4+i*16))
  const box=new Box3(),p=new Vector3(),a=new Vector3(),b=new Vector3()
  for(let i=0;i<position.count;i++){
    if(j.getW(i)&mask)continue
    if(bone>=0&&j.getX(i)!==bone)continue
    p.fromBufferAttribute(position,i)
    a.copy(p).applyMatrix4(bones[j.getX(i)])
    if(j.getZ(i)>.003)a.lerp(b.copy(p).applyMatrix4(bones[j.getY(i)]),j.getZ(i))
    box.expandByPoint(a.applyMatrix4(matrix).applyMatrix4(local))
  }
  assert.ok(!box.isEmpty())
  return box
}
const barrel=e=>new Vector3(0,0,1).applyQuaternion(e.weapon.quaternion)

function floor(g){
  g.space={cast:()=>1,water:()=>false,ground:()=>0}
}
function strike(g,a,part,remove=false,yaw=a.yaw+Math.PI){
  Object.assign(a,{hitAt:g.time,hitYaw:yaw,hitForce:1,hitPart:part})
  if(remove)a.missing|=part
}

test('town fallbacks hold the resident dyes in existing instance colours while fittings are unavailable',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  street.fittings.pool={available:false}
  const residents=[13,112,4,16].map((preset,i)=>add(i,{seed:i,role:'sentry',gun:null,
    attire:attireCode(world,'row/'+i,{preset})}))
  const leader=add(4,{seed:0,role:'leader',gun:null}),medic=add(5,{seed:1,role:'medic',gun:null})
  const actors=[...residents,leader,medic]
  const saved=structuredClone(actors)
  function matches(word,rgb){
    for(const bit of [0,4,8])assert.ok(Math.abs((word>>bit&15)*17-(rgb>>(bit*2)&255))<=8)
  }
  for(const [lod,distance] of [3,35,70].entries()){
    for(const [i,a] of actors.entries())a.p=[distance+i,0]
    sync()
    assert.equal(street.fittings.used,0)
    for(const [model,a] of residents.entries()){
      const band=street.bands[model*3+lod],{clothes,palette}=street.actors.get(a.id)
      assert.equal(band.instanceColor.itemSize,3)
      assert.deepEqual([...band.instanceColor.array.subarray(0,3)],palette)
      assert.deepEqual([...band.geometry.attributes.crossPose.array.subarray(0,2)],[0,0])
      const face=features(clothes,model%2===1)
      const item=id=>clothes.items.find(x=>x.id===id)
      matches(palette[0]>>12,face.skin)
      matches(palette[0],item('hardHat')?.color??face.hair)
      if(model===3){
        matches(palette[1]>>12,item('highVis').color)
        matches(palette[1],item('workPants').color)
        matches(palette[2]>>12,item('workBoots').color)
        assert.equal(palette[2]&9,9)
        const shirt=item('workShirt').color
        for(const [shift,bit,mask] of [[9,16,7],[6,8,7],[4,0,3]])
          assert.equal(palette[2]>>shift&mask,Math.round((shirt>>bit&255)*mask/255))
      }
      if(lod===0)assert.equal(band.material.uniforms.coat.value.colorSpace,NoColorSpace)
    }
    const tint=i=>[...street.bands[i*3+lod].instanceColor.array.slice(3,6)]
    assert.deepEqual(tint(0),[1.08,.64,.42].map(Math.fround))
    assert.deepEqual(tint(1),[.56,.86,.69].map(Math.fround))
  }
  for(const [i,a] of actors.entries())assert.equal(a.attire,saved[i].attire)
  street.reset()
})

test('all four fitted bodies lower the sights, brace on one boot and land on the hands at real target heights',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  for(let k=0;k<4;k++){
    const a=add(k,{seed:k,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',pitch:0})
    const head=()=>bounds(street,a.id,undefined,'Head').getCenter(new Vector3())
    sync(.6)
    const e=street.actors.get(a.id)
    assert.ok(Math.abs(head().y-(k===1?1.35:1.52))<.065)
    const raised=e.weapon.position.y
    a.crouched=true
    sync(.6)
    const crouch=head()
    assert.ok(Math.abs(crouch.y-(k===1?1.06:1.14))<.065)
    assert.ok(crouch.z>.14&&crouch.z<.32)
    assert.ok(raised-e.weapon.position.y>.2)
    assert.ok(Math.abs(barrel(e).y)<.01)
    assert.ok(Math.abs(bounds(street,a.id).min.y)<.035)
    a.crouched=false
    strike(g,a,leftLeg,true)
    sync(.71)
    assert.ok(Math.abs(head().y-(k===1?1.22:1.38))<.066)
    assert.ok(Math.abs(bounds(street,a.id).min.y)<.035)
    strike(g,a,rightLeg,true)
    sync(.19)
    const halfway=head().y
    sync(.58)
    assert.ok(halfway>head().y+.08)
    assert.ok(Math.abs(head().y-(k===1?.70:.8))<.096)
    assert.ok(Math.abs(bounds(street,a.id).min.y)<.05)
    assert.ok(e.weapon.position.y<.04&&!e.flash?.visible)
    for(const name of ['LeftHand','RightHand']){
      const hand=bounds(street,a.id,undefined,name)
      assert.ok(hand.min.y<.12&&hand.min.y>-.055)
    }
    a.state='dead';a.deathAt=g.time
    for(let i=0;i<7;i++){
      sync(.104)
      assert.ok(head().y<.94)
    }
    assert.ok(head().y<.48)
    g.raids.actors.clear()
  }
})

test('a second leg loss lowers the visible head and shot target together, even through a follow-up hit',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  for(let k=0;k<4;k++){
    const a=add(k,{seed:k,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',pitch:0,missing:leftLeg})
    sync(.6)
    const top=()=>bounds(street,a.id,undefined,'Head').getCenter(new Vector3()).y
    const standing=top(),at=g.time
    woundRaider(g,a,64,{part:rightLeg,weapon:'warden',distance:.4,from:[0,3]})
    a.hitAt=g.time
    assert.equal(a.missing,legs)
    for(const age of [0,.046,.095,.13,.18,.22,.27,.31,.37,.42,.53]){
      sync(at+age-g.time)
      const rendered=top(),target=raiderHeight(a,g.time)
      assert.ok(Math.abs(rendered-target)<.128,JSON.stringify({k,age,rendered,target}))
      assert.ok(rendered<=standing+.055)
      const ray={p:[0,3],y:rendered,axis:[0,0,-1]}
      assert.equal(raiderRay(g,a,ray)?.part,headPart)
      if(age===.22){
        woundRaider(g,a,12,{part:trunk,from:[3,0]})
        a.hitAt=g.time
      }
      assert.equal(a.groundedAt,at)
    }
    const before={p:[0,3],y:standing,axis:[0,0,-1]}
    assert.equal(raiderRay(g,a,before),undefined)
    assert.equal(raiderRay(g,{...a,poseTime:at+.01},before)?.part,headPart)
    g.raids.actors.clear();sync()
  }
})

function aimedPart(g,a,p,y,target){
  const axis=target.clone().sub(new Vector3(p[0],y,p[1])).normalize().toArray()
  return raiderRay(g,a,{p,y,axis})?.part
}

test('the visible head remains targetable as a wounded guard takes cover then peeks again',()=>{
  const {street,view}=fixture(),g=game({},house())
  g.raids.update(0)
  const a=g.raids.groups.values().next().value.members[0]
  g.time=2;g.p=[0,-12];g.space.open.add('willow/5')
  Object.assign(a,{yaw:Math.PI,p:[0,-19],state:'aim',pitch:0})
  street.sync(view,g,0)
  assert.ok(g.raids.hurt(a,48,{part:trunk,from:g.p,weapon:'courier'}))
  const changes=[]
  for(let frame=1;frame<=77;frame++){
    const was=!!a.crouched
    g.time+=1/60
    g.raids.update(1/60)
    street.sync(view,g,0)
    if(was!==!!a.crouched)changes.push(a.crouched)
    const centre=bounds(street,a.id,undefined,'Head').getCenter(new Vector3())
    assert.equal(aimedPart(g,a,g.p,1.57,centre),headPart,JSON.stringify({frame,centre}))
  }
  assert.deepEqual(changes,[true,false])
})

test('interrupted crouches blend once, including when frames are skipped',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  for(let k=0;k<4;k++){
    const a=add(k,{seed:k,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',pitch:0})
    sync(.6)
    for(const duration of [.04,.03,.38,.48]){
      const start=g.time,was=!!a.crouched,prior=raiderHeight(a,start)
      a.crouched=!was
      changeCrouch(a,was,start)
      assert.ok(Math.abs(raiderHeight(a,start)-prior)<1e-8)
      for(const age of [0,.012,.024,duration]){
        sync(start+age-g.time)
        const p=bounds(street,a.id,undefined,'Head').getCenter(new Vector3())
        assert.ok(Math.abs(p.y-raiderHeight(a,g.time))<.065,JSON.stringify({k,age,p}))
        assert.equal(aimedPart(g,a,[0,5],1.57,p),headPart)
        assert.equal(aimedPart(g,a,[5,0],1.57,p),headPart)
      }
    }
    g.raids.actors.clear()
    sync(.1)
  }
})

test('a follow-up round reaches the fitted head throughout a sideways kick or knee buckle',()=>{
  const {g,street,view,add,sync}=fixture()
  floor(g)
  const shots=[[trunk,[4,0]],[trunk,[-4,0]],[trunk,[0,4]],[trunk,[0,-4]],
    [leftLeg,[0,4]],[rightLeg,[0,4]]]
  for(let k=0;k<4;k++)for(const [part,from] of shots){
    // Visual effect switches must not alter the body being shot.
    view.settings.blood=k%2===0
    view.settings.motion=k<2
    const a=add(k,{seed:k,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',pitch:0})
    sync(.6)
    woundRaider(g,a,77,{part,from,distance:4,weapon:'warden'})
    a.hitAt=g.time
    for(const age of [.085,.18,.26]){
      sync(a.hitAt+age-g.time)
      const box=bounds(street,a.id,undefined,'Head')
      const centre=box.getCenter(new Vector3())
      const forehead=centre.clone()
      forehead.y+=.052
      assert.ok(box.containsPoint(forehead))
      const check=(p,y,target)=>assert.equal(aimedPart(g,a,p,y,target),headPart,JSON.stringify({k,part,from,age,p,y,target}))
      check([5,0],1.57,centre)
      check([0,-5],1.57,forehead)
      // Over the raised support wrist, which can cross a lower frontal
      // shot on the shorter rig as the barrel rises.
      check([0,5],2.4,forehead)
      if(part&legs||k===0&&from[0]===4)check([0,5],1.57,centre)
    }
    g.raids.actors.clear()
    sync(.1)
  }
})

test('the support hand remains targetable when knocked away from the rifle at aim or low ready',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  for(let k=0;k<4;k++)for(const state of ['guard','aim']){
    const a=add(k,{seed:k,p:[0,0],yaw:Math.PI,gun:'warden',state,pitch:0})
    sync(.64)
    const hand=()=>bounds(street,a.id,undefined,'LeftHand').getCenter(new Vector3())
    const before=hand()
    woundRaider(g,a,77,{part:leftArm,from:[-4,0],distance:4,weapon:'courier'})
    a.hitAt=g.time
    for(const age of [.085,.18,.26]){
      sync(a.hitAt+age-g.time)
      const p=hand()
      if(age===.085)assert.ok(p.x>before.x+.3)
      assert.equal(aimedPart(g,a,[0,5],1.57,p),leftArm)
      assert.equal(aimedPart(g,a,[5,0],1.57,p),leftArm)
    }
    g.raids.actors.clear()
    sync(.13)
  }
})

test('one-handed reload holds the mechanism for the full impaired interval',()=>{
  const {g,street,add,sync}=fixture()
  const a=add(0,{seed:0,state:'reload',gun:'warden',reloadAt:g.time})
  for(const missing of [0,rightArm,leftArm]){
    a.missing=missing
    a.reloadAt=g.time
    const seconds=missing?2:1.7
    assert.equal(raiderReloadTime(a),seconds)
    sync(seconds*.8)
    assert.ok(Math.abs(street.models[0].solver.scene.reload.progress-.8)<.001)
  }
})

test('shot direction, struck arm and injured support each change the pose while aiming',()=>{
  const {g,street,add,sync}=fixture()
  const actors=[trunk,trunk,leftArm,rightArm,headPart,leftLeg].map((part,i)=>
    add(i,{seed:0,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',pitch:0,part}))
  for(let i=0;i<3;i++)sync(.25)
  const head=a=>bounds(street,a.id,undefined,'Head').getCenter(new Vector3())
  const standing=actors.map(head)
  for(const [i,a] of actors.entries())strike(g,a,a.part,false,i===0?a.yaw:a.yaw+Math.PI)
  sync(.092)
  const offsets=actors.map((a,i)=>head(a).sub(standing[i]))
  assert.ok(offsets[0].z>.08&&offsets[1].z<-.08)
  assert.ok(offsets[2].x*offsets[3].x<0)
  assert.ok(offsets[4].distanceTo(offsets[1])>.035)
  assert.ok(offsets[5].y<-.09)
  const support=a=>bounds(street,a.id,undefined,'LeftHand').getCenter(new Vector3())
  assert.ok(support(actors[2]).x-support(actors[3]).x>.16)
  sync(.8)
  assert.ok(actors.every((a,i)=>head(a).distanceTo(standing[i])<.033))
})

test('a surviving hand holds the trigger even after a switch, a disarmed runner carries no floating prop',()=>{
  const {g,street,add,sync}=fixture()
  for(const missing of [leftArm,rightArm]){
    const a=add(missing,{seed:0,p:[0,0],yaw:Math.PI,gun:'warden',state:'aim',missing})
    sync(.6)
    const e=street.actors.get(a.id),rig=street.models[0].solver
    const {hand,palm}=rig.driver.arms[missing===leftArm?1:0]
    const grip=palm.clone().applyMatrix4(hand.matrixWorld)
    assert.ok(grip.distanceTo(e.weapon.position)<.001)
    assert.ok(missing===leftArm?grip.x<-.035:grip.x>.035)
    const w=e.weapon
    a.missing=arms;a.state='flee';a.speed=3.2;a.travel=.27
    sync()
    assert.equal(w.parent,null)
    assert.equal(e.weapon,null)
    g.raids.actors.clear();sync()
  }
})

test('frozen severed sleeves keep their fitted weave, old grip, floor and shadow across rebase and promotion',()=>{
  const {g,street,view,add,sync}=fixture()
  floor(g)
  const a=add(0,{seed:0,state:'aim',gun:'warden'}),b=add(1,{seed:0})
  sync(.31);sync(.31)
  const previous=bounds(street,a.id,undefined,'RightHand')
  const live=street.actors.get(a.id),fit=street.fittings.cache.get(a.id).mesh
  const tex=fit.material.uniforms.poses.value
  const stride=tex.image.width*4,prior=tex.image.data.slice(live.slot*stride,(live.slot+1)*stride)
  tex.onUpdate?.()
  const version=tex.version
  strike(g,a,rightArm,true)
  sync(0)
  const fx=street.wounds
  assert.equal(fx.parts.length,1)
  const {mesh,frame,row}=fx.parts[0]
  const joints=mesh.geometry.attributes.rigJoints
  assert.equal(joints.isFloat16BufferAttribute,true)
  let sleeve=0
  for(let i=0;i<joints.count;i++){
    if(joints.getW(i)===rightArm)sleeve++
    assert(joints.getX(i)*16<stride&&joints.getY(i)*16<stride)
  }
  assert.ok(sleeve>0)
  assert.deepEqual(frame,prior)
  assert.ok(row>live.slot)
  assert.deepEqual(tex.image.data.slice(row*stride,(row+1)*stride),prior)
  assert.equal(tex.version,version+1,'frozen and live rows share one upload')
  assert.equal(tex.updateRanges.length,0)
  assert.equal(mesh.material,fit.material)
  assert.notEqual(mesh.geometry.attributes.dye.array.buffer,fit.geometry.attributes.dye.array.buffer)
  assert.ok(mesh.geometry.index.count<fit.geometry.index.count/2)
  assert.equal(fit.instanceMatrix.array[11],rightArm)
  assert.equal(mesh.instanceMatrix.array[11],63^rightArm)
  assert.equal(street.fittings.cache.get(b.id).mesh.instanceMatrix.array[11],0)
  assert.ok(mesh.layers.isEnabled(1))
  const wrist=street.models[0].rig.mesh.skeleton.bones.findIndex(b=>b.name==='RightHand')
  const first=drawnBounds(mesh,undefined,wrist)
  assert.ok(previous.min.distanceTo(first.min)<.001&&previous.max.distanceTo(first.max)<.001)
  assert.ok(fx.seams.mesh.visible)
  sync(.083)
  assert.ok(fx.pieces.visible)
  assert.ok(drawnBounds(mesh).min.distanceTo(first.min)>.03)
  a.p=[51,0];street.fittings.tick+=detail.demotion+1
  sync(1.52)
  assert.equal(fit.parent,null)
  assert.equal(mesh.parent,view.scene)
  const settled=drawnBounds(mesh)
  assert.ok(Math.abs(settled.min.y)<.018)
  assert.ok(fx.marks.visible&&!fx.pieces.visible)
  view.origin=[-240,71];sync(0)
  const rebased=drawnBounds(mesh,new Matrix4().makeTranslation(-240,0,71))
  assert.ok(rebased.min.distanceTo(settled.min)<.001)
  let releases=0
  for(const item of [mesh,mesh.geometry])item.addEventListener('dispose',()=>releases++)
  sync(14)
  assert.equal(releases,2)
  assert.equal(fx.parts.length,0)
  assert.equal(street.fittings.cache.get(a.id).mesh.instanceMatrix.array[11],rightArm)
  assert.match(vertex,/int\(-encoded\)&int\(rigJoints\.w\)/)
  assert.match(fragment,/CITIZEN\s+if\(cutaway>\.5\)discard/)
  assert.match(shadowFragment,/if\(cutaway>\.5\)discard/)
})

test('fallback and dressed bodies stay clipped with effects disabled, on late join, or after the fragment limit',()=>{
  const {g,street,view,add,sync}=fixture()
  floor(g)
  const base=view.scene.children.length
  street.fittings.pool={available:false}
  const actors=Array.from({length:fragmentLimit+3},(_,i)=>add(i,{seed:i*4,p:[i/3,0],gun:'warden'}))
  actors[0].missing=legs
  actors[0].hitAt=g.time-2
  sync()
  const fx=street.wounds
  assert.equal(fx.parts.length,0)
  assert.ok(street.models[0].poses.image.data.every(Number.isFinite))
  const band=street.bands[0]
  const regions=new Set()
  const j=band.geometry.attributes.rigJoints
  for(let i=0;i<j.count;i++)regions.add(j.getW(i))
  assert.deepEqual(regions,new Set([leftArm,rightArm,leftLeg,rightLeg,headPart,trunk]))
  for(const a of actors.slice(1))strike(g,a,leftArm,true)
  sync(.071)
  assert.equal(fx.parts.length,fragmentLimit)
  assert.equal(new Set(fx.parts.map(c=>c.row)).size,fragmentLimit)
  assert.equal(street.omitted,0)
  assert.equal(band.instanceMatrix.array[11],legs)
  for(let i=1;i<actors.length;i++)assert.equal(band.instanceMatrix.array[16*i+11],leftArm)
  assert.ok(fx.parts.every(c=>c.mesh.instanceColor&&c.mesh.geometry.attributes.uv))
  const first=fx.parts[0].mesh
  view.settings.blood=false;sync()
  assert.equal(first.parent,null)
  assert.equal(fx.parts.length,0)
  assert.ok(!fx.pieces.visible&&!fx.marks.visible)
  assert.equal(fx.seams.mesh.material.uniforms.bleed.value,0)
  strike(g,actors[1],rightLeg,true)
  sync()
  assert.equal(band.instanceMatrix.array[27],leftArm|rightLeg)
  view.settings.blood=true;sync()
  assert.equal(fx.parts.length,0)
  assert.equal(fx.effects.impacts.length,0)
  street.reset()
  assert.equal(view.scene.children.length,base)
})

test('grounded strides support strafe, sprint, backpedal, limp and collapsing directly from cover',()=>{
  const {g,street,add,sync}=fixture()
  floor(g)
  const a=add(0,{seed:0,yaw:Math.PI,p:[0,0],state:'aim',pitch:0,speed:1.25,travel:0})
  for(const [offset,speed,state,missing] of [[0,1.26,'patrol'],[0,3.4,'pursue'],[Math.PI/2,1.36,'aim'],
    [-Math.PI/2,2.9,'aim'],[Math.PI,1.64,'retreat'],[0,.63,'pursue',leftLeg]]){
    Object.assign(a,{state,speed,moveYaw:Math.PI+offset,missing})
    sync(.6)
    const rig=street.models[0].solver
    const feet=[],lifts=[]
    for(let n=0;n<16;n++){
      const d=rig.action.stride/16
      a.travel+=d
      sync(d/speed)
      feet.push(rig.root.getObjectByName('RightFoot').getWorldPosition(new Vector3()))
      lifts.push(bounds(street,a.id).min.y)
    }
    const range=new Box3().setFromPoints(feet).getSize(new Vector3())
    assert.ok(range.y>.079&&range.y<.21)
    assert.ok(Math.min(...lifts)>-.025&&Math.min(...lifts)<.024)
    assert.ok(Math.max(...lifts)<(missing?.132:speed>2?.09:.034))
    if(state==='aim'){
      assert.ok(range.x>.44&&range.z<.036)
      assert.ok(Math.abs(barrel(street.actors.get(a.id)).x)<.023)
    }else assert.ok(range.x<.03&&range.z>.33)
  }
  Object.assign(a,{state:'aim',speed:0,missing:0,crouched:true})
  sync(.6)
  a.deathAt=g.time;a.state='dead';a.crouched=false
  let h=1.2
  for(let n=0;n<18;n++){
    sync(.0625)
    const next=bounds(street,a.id,undefined,'Head').getCenter(new Vector3()).y
    assert.ok(next<h+.025)
    h=next
  }
  assert.ok(h<.46)
})

test('the left hand catches a falling rifle and takes the trigger once across retransmitted hit times',()=>{
  const {view,g,street,add,sync}=fixture()
  floor(g)
  const a=add(0,{p:[0,0],seed:0,gun:'warden',state:'aim',yaw:Math.PI,pitch:0})
  sync(.6)
  const e=street.actors.get(a.id)
  const rig=street.models[0].solver
  const {hand,palm}=rig.driver.arms[0],socket=weaponFit(a.gun).support
  const grip=()=>palm.clone().applyMatrix4(hand.matrixWorld)
  const support=()=>new Vector3(...socket).applyQuaternion(e.weapon.quaternion).add(e.weapon.position)
  const before=e.weapon.position.clone()
  strike(g,a,rightArm,true)
  a.remoteHit=115
  sync(.012)
  assert.ok(grip().distanceTo(support())<.004)
  assert.ok(e.weapon.position.distanceTo(before)<.1)
  const hit=e.hitAt
  for(let i=1;i<=7;i++){
    a.hitAt+=.052
    sync(.075)
    assert.equal(e.hitAt,hit)
    assert.equal(street.wounds.parts.length,1)
    assert.equal(street.wounds.effects.impacts.length,1)
  }
  assert.ok(e.weapon.position.x>.07)
  assert.ok(grip().distanceTo(e.weapon.position)<.004)
  assert.ok(!street.wounds.pieces.visible||street.wounds.pieces.count<40)
  const detached=street.wounds.parts[0].mesh
  street.reset()
  assert.equal(detached.parent,null)
  assert.ok(!view.scene.children.some(m=>m===detached))
})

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

test('driver hits dip the shoulders at the wheel once per observed HP loss, including new replica objects',()=>{
  const {street,g,sync}=fixture()
  for(const id of ['street/4','street/5']){
    let v={id,traffic:true,getaway:true,type:'car',model:4,variant:5,
      driverHP:88,p:[0,0],y:.3,u:facing(.84),yaw:.84,bank:.075,pitch:.031,ride:.03}
    const key='seated/'+driverLook(world,id).id
    const head=()=>bounds(street,key,undefined,'Head').getCenter(new Vector3())
    g.traffic.cars.clear();g.traffic.cars.set(id,v)
    // A presentation transform from an earlier packet can still be held.
    const posed=v
    g.traffic.pose=()=>posed
    sync(.65)
    const idle=head(),e=street.actors.get(key)
    assert.equal(e.shockAt,undefined)
    for(const damage of [9,64]){
      const target=getawayDriver(v)
      const at=new Vector3(target.p[0],target.y,target.p[1])
      const start=g.time
      let peak=0
      for(let i=0;i<21;i++){
        v={...v,driverHP:v.driverHP-(i?0:damage)}
        g.traffic.cars.set(id,v)
        sync(i?.032:0)
        assert.equal(e.shockAt,start)
        const p=head()
        peak=Math.max(peak,p.distanceTo(idle))
        assert.ok(p.distanceTo(at)<target.radius,JSON.stringify({id,damage,i,d:p.distanceTo(at)}))
        const solver=street.models[e.model].solver
        for(const h of solver.driver.arms)
          assert.ok(h.palm.clone().applyMatrix4(h.hand.matrixWorld).applyMatrix4(e.mount).distanceTo(h.goal)<.013)
      }
      assert.ok(peak>.033,JSON.stringify({id,damage,peak}))
      assert.ok(head().distanceTo(idle)<.043)
    }
  }
})

test('a driver killed at the wheel folds low beside the door and stays by the drop',()=>{
  const {g,street,sync}=fixture(),sim=game()
  g.seedInt=sim.seedInt
  g.space=sim.space
  g.raids=sim.raids
  g.time=sim.time
  for(const side of [-1,1]){
    const serial=Array.from({length:32},(_,i)=>'street/'+(i+1)).find(id=>leadSide(driverLook(g.seedInt,id).seed)===side)
    const v={id:serial,p:[1.05,-1.54],u:[1,0],yaw:Math.PI/2,y:0,getaway:true,
      model:4,variant:7,type:'car',traffic:true,driverHP:48}
    const driver=driverLook(g.seedInt,v.id)
    g.traffic.cars.set(v.id,v)
    sync()
    const suit=street.fittings.cache.get('seated/'+driver.id).mesh
    g.traffic.cars.clear()
    sim.raids.driverOut(v,{p:[0,0],y:0},'dead',v.driverHP)
    const a=g.raids.actors.get(driver.id)
    assert.equal(a.state,'dead')
    assert.ok(sim.cache['drop/'+a.id])
    g.time=a.deathAt
    let prior
    for(let i=0;i<=15;i++){
      sync(i?.05:0)
      const box=bounds(street,a.id)
      const head=bounds(street,a.id,undefined,'Head').getCenter(new Vector3())
      const e=street.actors.get(a.id)
      assert.ok(!e.weapon&&!e.pack)
      assert.equal(street.fittings.cache.get(e.body.id).mesh,suit)
      assert.ok(box.min.z>-.59,'clear of the sill '+JSON.stringify({i,side,z:box.min.z}))
      assert.ok(box.min.y>-.025&&box.min.y<.046,'boot contact '+JSON.stringify({i,side,y:box.min.y}))
      assert.ok(head.y<1.365)
      if(prior)assert.ok(head.distanceTo(prior)<.26)
      prior=head
    }
    assert.ok(prior.y<.36)
    assert.ok(Math.abs(prior.x)<.85)
    g.raids.actors.clear()
  }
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
      v.driverHP-=32
      sync()
      for(let t=0;t<6;t++){
        sync(.042)
        const target=getawayDriver(v)
        const at=new Vector3(target.p[0],target.y,target.p[1])
        const impact=bounds(street,key,undefined,'Head').getCenter(new Vector3())
        assert.ok(impact.distanceTo(at)<target.radius,JSON.stringify({steer,t,preset,d:impact.distanceTo(at)}))
        assert.ok(clearance+driverMount(v)[1]-bounds(street,key).max.y>.012)
      }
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

test('a full remote roster shares one bounded pose upload without unpack state reads or updates while paused',()=>{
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
  assert.ok(tex.image.data.byteLength<=256*1024)
  tex.onUpdate?.()
  const first=tex.version,a=roster[0],e=street.actors.get(a.id)
  const before=e.weapon.position.clone()
  view.origin=[82,-61];a.p=[109,0]
  sync(0)
  assert.equal(tex.version,first)
  assert.ok(e.weapon.position.distanceTo(before.add(new Vector3(-63,0,61)))<1e-6)
  check()
  a.state='aim';a.shotAt=g.time
  sync(.008)
  assert.equal(tex.version,first+1)
  assert.deepEqual(tex.updateRanges,[],'partial updates synchronously query WebGL unpack state')
  assert.ok(e.flash.visible)
  tex.dispatchEvent({type:'dispose',contextLost:true})
  assert.equal(tex.updateRanges.length,0)
  sync(.2)
  assert.equal(tex.version,first+2,'all 48 rows coalesce on the next tick')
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
