import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataTexture,FloatType,Matrix4,RGBAFormat,Vector3 as V} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {world,input,flat} from './fixture.mjs'
import {dist,add,facing,normal,centerBox,line,rect,GRID,SIZE} from '../src/geo.js'
import {infected,infectedSnapshot,infectedState,MAX_INFECTED} from '../src/horde.js'
import {hitGetaway} from '../src/getaway.js'
import {bake,library,rows,slotStart} from '../src/crowd.js'
import {RagdollAtlas} from '../src/ragdoll-pose.js'
import {VehicleHull} from '../src/vehicle-contact.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {actorOutfit} from '../src/wardrobe/population.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'

function scenario({speed=13,model=0,side=0,offset=4,yaw=0,tile=flat()}={}){
  const g=world({mode:'horde',benchmark:true},tile)
  const u=facing(yaw),v={id:'ride',type:'car',model,yaw,u,p:[0,0],y:g.space.height([0,0]),v:speed,hp:100,fuel:95}
  g.vehicles[v.id]=v;g.driving=v.id;g.camYaw=g.yaw=yaw
  g.p=v.p.slice();g.y=v.y;g.speed=Math.abs(speed);g.reindex()
  const p=add(add(g.p,u,offset*(Math.sign(speed)||1)),normal(u),side)
  const z=infected('target',p,3)
  Object.assign(z,{hp:98,scale:1,model:model+1,yaw:yaw+Math.PI,wait:1,sight:100,wander:5})
  g.enemies=[z]
  return {g,v,z}
}
const tick=(g,rate=60,buttons={w:true})=>g.update(1/rate,{...input,...buttons})

function escapeStreet(){
  const road=line('escape',[[-192,-4],[192,-4]],{highway:'primary',maxspeed:'60'})
  const patch=i=>{
    const d=flat(i)
    d.streets=streetPatch([road],centerBox(d.origin,64))
    return d
  }
  const g=world({nonce:7},patch(0))
  g.integrate(patch(-1))
  g.integrate(patch(1))
  g.readyAtSpawn()
  assert(g.traffic.requestGetaway(g,{showcase:true}))
  const v=[...g.traffic.cars.values()][0]
  assert.ok(v?.getaway&&v.v>14)
  return {g,v}
}

test('an occupied getaway sweeps a real infected once without rewarding or damaging the survivor',()=>{
  for(const rate of [30,60,120]){
    const {g,v}=escapeStreet()
    const z=infected('crossing',add(v.p,v.u,10),g.seedInt)
    z.dormant=true
    g.enemies.push(z)
    const before=[g.stats.kills,g.stats.assists,g.health,v.hp,v.driverHP]
    let sounds=0
    g.sound=id=>{if(id==='runover')sounds++}
    for(let i=0;i<rate*1.2&&!z.ragdoll;i++)tick(g,rate,{})
    assert.ok(z.ragdoll&&z.hp<=0,'impact at '+rate+' Hz')
    assert.equal(g.horde.contacts.getaway.id,v.id)
    assert.equal(g.horde.contacts.car,null)
    assert.equal(g.horde.contacts.loose,null)
    assert.equal(g.traffic.sim.travellers[0].speed,v.v)
    for(let i=0;i<rate;i++)tick(g,rate,{})
    assert.equal(sounds,1)
    assert.deepEqual([g.stats.kills,g.stats.assists,g.health,v.hp,v.driverHP],before)
    assert(Object.hasOwn(g.killed,z.id))
    assert.equal(g.traffic.cars.get(v.id),v)
    assert.equal(g.vehicles[v.id],undefined)
  }
})

test('the getaway only owns contacts on its authoritative seat and relinquishes them immediately on driver death',()=>{
  const {g,v}=escapeStreet(),contacts=g.horde.contacts
  const z=infected('balcony',add(v.p,v.u,2.28),g.seedInt)
  const hp=z.hp
  for(const flag of ['trafficReplica','serverReplica']){
    g[flag]=true
    contacts.begin(g,1/60)
    assert(!contacts.getaway)
    assert.equal(contacts.update(g.horde,z,1/60),false)
    g[flag]=false
  }
  z.floorY=4
  contacts.begin(g,1/60)
  assert.equal(contacts.getaway.id,v.id)
  assert.equal(contacts.update(g.horde,z,1/60),false)
  assert.equal(z.hp,hp)
  assert(hitGetaway(g,v,100))
  contacts.begin(g,1/60)
  assert(!contacts.getaway)
  assert.deepEqual(contacts.loose.map(c=>c.id),[v.id])
})

test('a closer stationary player car cannot mask a strike from the escaping bumper',()=>{
  const {g,v}=escapeStreet()
  const z=infected('between',add(v.p,v.u,2.35),g.seedInt)
  const p=add(z.p,normal(v.u),2.1)
  const own={id:'waiting',type:'car',model:0,u:v.u,yaw:v.yaw,p,y:v.y,v:0,hp:100,fuel:80}
  g.vehicles[own.id]=own
  g.driving=own.id
  g.p=own.p.slice()
  g.reindex(false)
  const contacts=g.horde.contacts
  contacts.begin(g,.05)
  assert(dist(z.p,own.p)<dist(z.p,v.p))
  assert(!contacts.car.sweep(z,v.y))
  assert(contacts.update(g.horde,z,.05))
  assert(z.ragdoll)
  assert.equal(g.stats.kills,0)
  assert.equal(own.hp,100)
  assert.equal(own.v,0)
  assert.equal(g.driving,own.id)
})

test('the crawling getaway moves a nearby infected clear without inflicting a second impact',()=>{
  const {g,v}=escapeStreet(),contacts=g.horde.contacts
  v.v=g.traffic.sim.travellers[0].speed=1.8
  const z=infected('shoulder',add(v.p,v.u,2.16),g.seedInt),hp=z.hp
  const start=z.p.slice()
  for(let i=0;i<5;i++){
    contacts.begin(g,.05)
    assert(!contacts.update(g.horde,z,.05))
  }
  assert(dist(z.p,start)>.12)
  assert.equal(z.hp,hp)
  assert(!z.ragdoll)
})

test('the fleeing driver still brakes for a survivor stepping directly into the lane',()=>{
  const {g,v}=escapeStreet()
  g.p=add(v.p,v.u,3)
  for(let i=0;i<30;i++){
    tick(g,60,{})
    assert(dist(g.p,v.p)>2.5)
  }
  assert.equal(v.v,0)
  assert.equal(g.health,100)
  assert(!g.dead)
})

function validJoints(body,car){
  assert.equal(body.joints.length,19)
  for(const [i,p] of body.joints.entries()){
    assert.ok(Number.isFinite(p.x+p.y+p.z))
    assert.ok(p.y>=body.ground[i]-.002,'joint below road')
    if(car)assert.ok(!car.project(p,body.radii[i]-.002,1,false),'joint inside vehicle')
  }
  for(const {a,b,min,max} of body.links)if(min===max){
    const d=body.joints[a].distanceTo(body.joints[b])
    assert.ok(Math.abs(d-min)<.079,'limb stretched '+a+' / '+b)
  }
}

test('a parked car resists repeated blows, while speed and body style affect a direct collision',()=>{
  const {g,v,z}=scenario({speed:0,offset:0,side:1.26})
  for(let i=0;i<12;i++){
    z.p=[1.26,0];z.attack=.47;z.onFriend=false;g.horde.attackWait=0
    g.horde.update(.016)
  }
  assert.ok(v.hp>96&&v.hp<99,'parked car condition '+v.hp)
  function loss(model,speed){
    const {g,v,z}=scenario({model,speed,offset:speed<0?2.86:3.12})
    for(let i=0;i<45&&!z.ragdoll;i++)tick(g,60,{})
    assert.ok(z.ragdoll)
    return 100-v.hp
  }
  const sedan=loss(0,30),pickup=loss(3,30),sports=loss(5,30)
  assert.ok(sports>sedan&&sedan>pickup&&pickup>2)
  assert.ok(loss(0,11)<sedan*.3)
  assert.ok(loss(0,-11)>0)
})

test('the oriented sweep catches either bumper between ticks, ignoring a pass, retreat and upper floor',()=>{
  for(const speed of [15,-5]){
    const {v,z}=scenario({speed,yaw:1.127,offset:3})
    const previous=new VehicleHull(v,null,1/60)
    v.p=add(v.p,v.u,Math.sign(speed)*8)
    const current=new VehicleHull(v,previous,8/Math.abs(speed))
    const hit=current.sweep(z,0)
    assert.ok(hit.front&&hit.speed>4&&hit.t>0&&hit.t<1)
    assert.equal(hit.sign,Math.sign(speed))
    assert.equal(current.sweep(z,2.99),undefined)
    assert.equal(current.sweep({p:add(z.p,normal(v.u),1.39)},0),undefined)
  }
  const {g,z}=scenario({speed:14,offset:-2.54})
  tick(g)
  assert.equal(z.hp,98)
  assert.equal(z.ragdoll,undefined)
})

test('a slow nudge displaces a standing infected without applying repeated damage',()=>{
  const {g,z}=scenario({speed:1.9,offset:2.53})
  for(let i=0;i<8;i++)tick(g,60,{})
  assert.ok(z.p[1]<-2.59)
  assert.equal(z.hp,98)
  assert.equal(z.ragdoll,undefined)
})

test('a lethal impact has one outcome and the articulated pose sleeps on sloped ground',()=>{
  for(const rate of [30,60,120]){
    const tile=flat()
    for(let i=0;i<tile.heights.length;i++){
      const x=i%(GRID+1),y=Math.floor(i/(GRID+1))
      tile.heights[i]=((x/GRID-.5)*.031+(y/GRID-.5)*.052)*SIZE
    }
    const {g,z,v}=scenario({yaw:.675,side:.29,tile})
    const start=z.p.slice()
    let angle=0,height=0,frame
    for(let i=0;i<rate*4;i++){
      tick(g,rate,i/rate<.684?{w:true}:{jump:true})
      const body=z.ragdoll
      if(!body)continue
      frame??=i
      const [hip,,head]=body.joints
      angle=Math.max(angle,head.clone().sub(hip).angleTo(new V(0,1,0)))
      height=Math.max(height,hip.y-body.origin.y)
      validJoints(body,g.horde.contacts.car)
    }
    assert.ok(frame/rate<.21&&height>1.1&&angle>1)
    assert.ok(z.ragdoll.sleeping)
    assert.ok(v.hp<100&&v.hp>97)
    assert.ok(z.hp<=0&&dist(z.p,start)>2.6)
    assert.equal(g.stats.kills,1)
    assert.equal(g.skills.fight||0,0)
    assert(g.skills.drive>0)
    assert.equal(g.drops.filter(d=>d.id==='drop/target').length,1)
    const state=JSON.parse(JSON.stringify(g.snapshot()))
    assert.equal(state.enemies[0].ragdoll,undefined)
    assert.equal(state.enemies[0].fall,1)
    assert.deepEqual(state.enemies[0].p,z.p)
  }
})

test('opposite bumper corners deflect in opposite directions and stop at a roadside barrier',()=>{
  for(const side of [-.71,.71]){
    const tile=flat(0,0,[{a:[-20,-9],b:[20,-9],r:.044,h:2.67,y:0}])
    const {g,z}=scenario({speed:15,tile,side})
    for(let i=0;i<226;i++){
      tick(g,60,i<36?{w:true}:{jump:true})
      const b=z.ragdoll
      if(!b)continue
      for(const [j,p] of b.joints.entries())assert.ok(p.z-b.radii[j]>-9.002)
    }
    assert.ok(z.ragdoll.sleeping&&z.p[0]*Math.sign(side)>1.1)
    assert.ok(z.p[1]<-5)
  }
})

test('moderate reverse contact rolls the actor back and allows recovery before pursuit',()=>{
  const {g,z}=scenario({speed:-5,offset:3.6})
  let floor=false,rising=false,done=false
  for(let i=0;i<255;i++){
    tick(g,60,i<28?{s:true}:{jump:true})
    if(!z.ragdoll){
      if(rising){done=true;break}
      continue
    }
    assert.ok(z.hp>0&&z.hp<98)
    assert.equal(z.attack,0)
    floor||=Math.min(z.ragdoll.joints[0].y,z.ragdoll.joints[1].y)<.35
    rising||=!!z.ragdoll.gettingUp
  }
  assert.ok(floor&&rising&&done)
  assert.ok(z.p[1]>4&&z.wait>0&&z.alert>0)
  assert.equal(g.stats.kills,0)
  assert.equal(g.drops.length,0)
})

test('contact with a settled body moves the existing drop without duplicating the kill',()=>{
  const {g,v,z}=scenario()
  for(let i=0;i<204;i++)tick(g,60,i<26?{w:true}:{jump:true})
  assert.ok(z.ragdoll.sleeping)
  const old=z.p.slice()
  v.p=add(z.p,v.u,-2.581);g.p=v.p.slice();v.v=11;g.reindex()
  for(let i=0;i<47;i++)tick(g)
  assert.ok(dist(old,z.p)>.146)
  assert.deepEqual(g.drops[0].p,z.p)
  assert.equal(g.drops.length,1)
  assert.equal(g.stats.kills,1)
})

test('a full horde can occupy the road without one dynamic rig per unstruck actor',()=>{
  const {g}=scenario({speed:15})
  g.enemies=Array.from({length:MAX_INFECTED},(_,j)=>{
    const z=infected('crowd/'+j,[(j%7-3)*.833,-4-Math.floor(j/7)*.944],9,true)
    z.yaw=Math.PI;z.wait=.4;z.alert=50
    return z
  })
  let peak=0
  for(let i=0;i<146;i++){
    tick(g)
    peak=Math.max(peak,g.horde.contacts.active)
    for(const z of g.enemies)if(z.ragdoll){
      assert.ok(z.ragdoll.joints.every(p=>Number.isFinite(p.x+p.y+p.z)))
    }
  }
  assert.equal(g.enemies.length,MAX_INFECTED)
  assert.ok(peak>24&&peak<MAX_INFECTED)
  assert.ok(g.horde.contacts.stride>1)
  assert.ok(g.enemies.some(z=>z.ragdoll===undefined))
})

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function liveAtlas(){
  const rigs=await Promise.all(library.map(async name=>{
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    return {root,animations,mesh:root.getObjectByProperty('isSkinnedMesh',true)}
  }))
  const joints=rigs[0].mesh.skeleton.bones.length
  const height=rows*rigs.length+MAX_INFECTED
  const data=new Float32Array(joints*16*height)
  for(const [i,rig] of rigs.entries())bake(rig,i,data)
  const texture=new DataTexture(data,joints*4,height,RGBAFormat,FloatType)
  const atlas=new RagdollAtlas(texture,rigs,rows,new WeakMap())
  texture.onUpdate()
  return {atlas,rigs}
}
test('each real rig follows its simulated joints with a single partial texture upload',async()=>{
  const {atlas}=await liveAtlas(),texture=atlas.texture
  for(const model of [0,1,2,3]){
    const {g,z}=scenario({model,speed:12,yaw:model*.92})
    g.horde.contacts.palette=atlas
    atlas.blends.set(z,{last:model*rows+3*37+12,from:model*rows,fraction:.378,blend:.18})
    let updates=0
    const saved=[]
    for(let i=0;i<226;i++){
      tick(g)
      const body=z.ragdoll
      if(!body)continue
      validJoints(body,g.horde.contacts.car)
      const row=atlas.write(z)
      atlas.flush()
      if(!saved.length&&body.age>.23||saved.length===1&&body.sleeping){
        const actor=JSON.parse(JSON.stringify(infectedSnapshot(z)))
        saved.push({actor,palette:texture.image.data.slice(row*atlas.stride,(row+1)*atlas.stride)})
      }
      assert.ok(row>=atlas.start&&row<texture.image.height)
      if(!body.sleeping){
        assert.deepEqual(texture.updateRanges,[{start:row*atlas.stride,count:atlas.stride}])
        updates++
      }
      texture.clearUpdateRanges()
      const {layout}=body.source
      for(const j of [0,1,3,4,5,7,8,9,11,12,13,15,16,17]){
        const bone=layout.lookup[j]
        const m=new Matrix4().fromArray(texture.image.data,row*atlas.stride+bone*16)
        const p=layout.joints[bone].bind.clone().applyMatrix4(m)
        p.multiplyScalar(z.scale).applyQuaternion(body.rotation).add(body.origin)
        assert.ok(p.distanceTo(body.joints[j])<.001,'detached bone '+j)
        assert.ok(Math.abs(m.determinant()-1)<.001)
      }
    }
    assert.ok(updates>60&&z.ragdoll.sleeping)
    atlas.write(z);atlas.flush()
    assert.equal(texture.updateRanges.length,0)
    // An airborne and a resting actor must retain the original subframe,
    // cross-fade and twist all the way through to the skin matrices.
    assert.equal(saved.length,2)
    for(const {actor,palette} of saved){
      const copy=infectedState(actor)
      const row=atlas.write(copy);atlas.flush()
      assert.deepEqual(texture.image.data.subarray(row*atlas.stride,(row+1)*atlas.stride),palette)
      texture.clearUpdateRanges()
    }
  }
})

function stride(g,z,atlas,model,slot){
  z.model=model+1
  g.horde.contacts.palette=atlas
  atlas.blends.set(z,{last:model*rows+slotStart(slot)+12,from:model*rows,fraction:.378,blend:slot?.18:0})
}

test('hard stops keep articulated joints out of the panel without launching a second time',async()=>{
  const {atlas}=await liveAtlas()
  // The four rigs head-on, plus a long stride at the two steeper screens.
  const cases=[[0,0,0],[1,0,0],[2,0,0],[3,0,0],[1,2,3],[0,3,3],[2,3,3]]
  for(const hz of [24,60,120])for(const speed of [16,32,46])for(const [model,car,slot] of cases){
    const wall=speed===32?{a:[-24,-5.44],b:[24,-5.44],r:.048,y:0,h:7}:null
    const {g,z}=scenario({speed,model:car,side:wall?0:.19,tile:flat(0,0,wall?[wall]:[])})
    g.time=1
    stride(g,z,atlas,model,slot)
    let previous,peak=0,late=0
    for(let i=0;i<5*hz&&!z.ragdoll?.sleeping;i++){
      tick(g,hz,i/hz<.32?{w:true}:{jump:true})
      const b=z.ragdoll
      if(!b)continue
      validJoints(b,g.horde.contacts.car)
      peak=Math.max(peak,b.joints[0].y-b.origin.y)
      // A capped stored velocity alone cannot catch abrupt constraint
      // corrections. Measure the actual displacement between poses.
      previous??=b.joints.map(p=>p.clone())
      for(const [j,p] of b.joints.entries()){
        if(wall)assert.ok(p.z-b.radii[j]>=wall.a[1]+wall.r-.0001)
        if(b.age>.7)late=Math.max(late,p.distanceTo(previous[j])*hz)
        previous[j].copy(p)
      }
    }
    assert.ok(peak>1&&peak<4.35&&late<23,'hip height '+peak+' m, late joint speed '+late+' m/s')
    assert.ok(z.ragdoll.sleeping)
    assert.equal(g.stats.kills,1)
    assert.equal(g.drops.filter(d=>d.id==='drop/target').length,1)
  }
})

test('a living armored infected pushes off the bonnet before standing after a glancing wall impact',async()=>{
  const {atlas}=await liveAtlas()
  for(const hz of [24,60,120]){
    const wall={a:[-18,-13.6],b:[18,-1.6],r:.048,y:0,h:7}
    const {g,z}=scenario({speed:32,side:.19,tile:flat(0,0,[wall])})
    g.time=1
    stride(g,z,atlas,1,1)
    z.attire=attireCode(g.seedInt,z.id,{preset:49})
    let onCar=false,braced=false
    for(let i=0;i<6*hz;i++){
      tick(g,hz,i/hz<.32?{w:true}:{jump:true})
      const b=z.ragdoll
      if(!b&&braced)break
      if(!b)continue
      const hull=g.horde.contacts.car
      validJoints(b,hull)
      const hips=b.joints[0]
      if(hull.speed<.13&&b.age>.65&&hips.y-b.origin.y>1)onCar=true
      if(b.gettingUp)braced=true
    }
    assert.ok(onCar&&braced&&z.hp>0&&!z.ragdoll)
    assert.equal(g.stats.kills,0)
    assert.equal(g.drops.length,0)
  }
})

test('a wounded actor can get up while braced against a chest-high planter',async()=>{
  const {atlas}=await liveAtlas()
  const shape=rect([0,-5.85],[1,0],4,2.2)
  for(const hz of [24,60,120])for(const [model,slot] of [[0,1],[3,3]]){
    const d=flat(0,0,shape.map((a,i)=>({a,b:shape[(i+1)%4],r:.055,y:0,h:1.14,shape})))
    const g=world({mode:'explore'},d)
    const z=Object.assign(infected('target',[.19,-4],3),{hp:45,scale:1,yaw:Math.PI})
    stride(g,z,atlas,model,slot)
    z.attire=attireCode(g.seedInt,z.id,{preset:36})
    g.horde.contacts.scatter(g,z,[0,-1],3.3,1)
    const b=z.ragdoll
    for(let i=0;i<hz*5&&!b.recovered;i++){
      b.step(g,z,null,1/hz,false)
      validJoints(b)
    }
    assert.ok(b.recovered&&!b.raised)
    assert.ok(!g.space.solid(z.p,b.origin.y,.291,1.58))
  }
})

// Apply the live atlas row, including both influences on the rigid
// mount. A ribcage touching the road can hide most of a courier case.
function minimumClearance(geo,atlas,z,clearance){
  const b=z.ragdoll,offset=atlas.write(z)*atlas.stride
  const {position,rigJoints:j}=geo.attributes
  const matrices=b.source.layout.joints.map((_,i)=>new Matrix4().fromArray(atlas.texture.image.data,offset+i*16))
  const a=new V(),d=new V()
  let lowest=Infinity
  for(let k=0;k<position.count;k++){
    const w=j.getZ(k)
    if(w<0)continue
    a.fromBufferAttribute(position,k)
    d.copy(a).applyMatrix4(matrices[j.getX(k)])
    if(w>.003)d.lerp(a.applyMatrix4(matrices[j.getY(k)]),w)
    d.multiplyScalar(b.scale).applyQuaternion(b.rotation).add(b.origin)
    lowest=Math.min(lowest,clearance(d))
  }
  atlas.flush()
  atlas.texture.clearUpdateRanges()
  return lowest
}

test('a side-loaded courier rolls off the case corner instead of lodging in the windscreen',async()=>{
  const {atlas,rigs}=await liveAtlas()
  const wall={a:[-18,-13.6],b:[18,-1.6],r:.048,y:0,h:7}
  const {g,z}=scenario({speed:32,side:.19,tile:flat(0,0,[wall])})
  g.time=1
  stride(g,z,atlas,1,0)
  z.attire=attireCode(g.seedInt,z.id,{preset:22})
  const geo=outfitMesh(rigs[1].mesh.skeleton,1,actorOutfit(g,z,true),
    {lod:0,crowd:true,blood:true,female:true})
  const probe=new V(),hz=120
  let inspected=0
  for(let i=0;i<3.2*hz;i++){
    tick(g,hz,i/hz<.32?{w:true}:{jump:true})
    const b=z.ragdoll,hull=g.horde.contacts.car
    if(!b)continue
    validJoints(b,hull)
    if(b.sleeping||b.age>1.16&&i%24===0){
      const gap=minimumClearance(geo,atlas,z,p=>hull.project(probe.copy(p),0,1)?-probe.distanceTo(p):0)
      assert.ok(gap>-.04,'fitted vertex inside vehicle by '+(-gap)+' m')
      inspected++
    }
    if(b.sleeping)break
  }
  geo.dispose()
  const b=z.ragdoll
  assert.ok(b?.sleeping&&inspected>=3)
  assert.ok(b.joints[0].y-b.origin.y>.9,'the body settled on the vehicle')
  const axis=new V().subVectors(b.joints[1],b.joints[0]).normalize()
  for(const foot of [5,9])assert.ok(probe.subVectors(b.joints[foot],b.joints[0]).dot(axis)<.1,
    'a folded shin stayed across the case')
})

test('a loaded case rests on the visible side of a bank, including after resuming mid-roll',async()=>{
  const {atlas,rigs}=await liveAtlas()
  for(const model of [0,1,2,3])for(const slope of [0,1]){
    const height=({x,z})=>slope*(.435*x+.361*z)
    const d=flat()
    for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)
      d.heights[j*(GRID+1)+i]=height({x:SIZE*(i/GRID-.5),z:SIZE*(j/GRID-.5)})
    const g=world({mode:'explore'},d)
    const z=Object.assign(infected('target',[.19,-4],3),{hp:0,scale:1,yaw:Math.PI})
    stride(g,z,atlas,model,3)
    z.attire=attireCode(g.seedInt,z.id,{preset:22})
    const geo=outfitMesh(rigs[model].mesh.skeleton,model,actorOutfit(g,z,true),
      {lod:0,crowd:true,blood:true,female:model===1||model===3})
    g.horde.contacts.scatter(g,z,[0,-1],slope?3.3:10,1)
    const b=z.ragdoll
    let restored
    for(let i=0;i<300&&!b.sleeping;i++){
      if(i===32)restored=infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))
      b.step(g,z,null,1/60,false)
      if(restored)restored.ragdoll.step(g,restored,null,1/60,false)
    }
    assert.ok(b.sleeping&&restored.ragdoll.sleeping)
    assert.deepEqual(b.joints,restored.ragdoll.joints)
    const gap=minimumClearance(geo,atlas,z,p=>p.y-height(p))
    assert.ok(gap>=-.085&&gap<.052,'lowest fitted vertex '+gap+' m above the bank')
    geo.dispose()
  }
})
