import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,BoxGeometry,InstancedBufferAttribute,InstancedMesh,Matrix4,PerspectiveCamera,
  Quaternion,Scene,ShaderMaterial,Texture,Vector3} from 'three'
import {motionReference} from '../tools/human/benchmark.mjs'
import {crowdScene} from '../tools/human/crowd-benchmark.mjs'
import {Ragdoll,attachRagdoll} from '../src/ragdoll.js'
import {bakedMorph,createMorph} from '../src/human/core.js'
import {createLibrary,shapeFor} from '../src/human/avatar.js'
import {CrowdHumans,crowdPerson} from '../src/human/crowd.js'
import {CrowdPose,crowdTransform} from '../src/human/crowd-pose.js'
import {FittingRoom} from '../src/wardrobe/live.js'
import {AssemblyPool} from '../src/wardrobe/assembly.js'
import {actorOutfit} from '../src/wardrobe/population.js'
import {features} from '../src/wardrobe/portrait.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {dress,infect} from '../src/wardrobe/wardrobe.js'
import {infectedSnapshot} from '../src/infected-save.js'
import {infectedRig} from '../src/infected-identity.js'
import {SIZE} from '../src/geo.js'
import {encodeHorde,decodeHorde} from '../src/horde-wire.js'
import {observeCondition} from '../src/population.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat,world} from './fixture.mjs'

const bytes=id=>readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url))
const library=await createLibrary(id=>gunzipSync(bytes(id)),async()=>new Texture())
const reference=await motionReference('man-in-t-shirt')
const {mesh,skeleton:sk}=reference
after(()=>library.dispose())

test('the packed crowd atlas recovers the animated joint rotations, translations and bind poses',async()=>{
  const clip=(await motionReference()).animations.find(c=>c.name==='walk').clone()
  clip.tracks=clip.tracks.filter(t=>t.name.endsWith('.quaternion')||t.name==='Hips.position')
  for(const name of ['man-in-t-shirt','woman-in-sweater','construction-worker','mechanic']){
    const {scene,skeleton}=await motionReference(name)
    const mixer=new AnimationMixer(scene)
    mixer.clipAction(clip).play()
    mixer.update(.32)
    scene.updateMatrixWorld(true)
    skeleton.update()
    const packed={bones:skeleton.bones.map(({name})=>({name})),boneInverses:skeleton.boneInverses}
    const pose=new CrowdPose(packed),v=new Vector3(),q=new Quaternion()
    assert.equal(pose.sample(skeleton.boneMatrices,0,0,0,0),true)
    for(const b of skeleton.bones){
      const p=pose.getBoneByName(b.name)
      assert.ok(b.getWorldPosition(v).distanceTo(p.world)<.00001,b.name)
      assert.ok(b.getWorldQuaternion(q).normalize().angleTo(p.turn)<.00001,b.name)
      if(b.name==='Hips')continue // the imported root may carry an armature offset
      assert.ok(b.position.distanceTo(p.position)<.00001,b.name)
      assert.ok(b.quaternion.clone().normalize().angleTo(p.quaternion)<.00001,b.name)
    }
    mixer.stopAllAction()
    mixer.uncacheRoot(scene)
    skeleton.dispose()
  }
})

test('the same current-key interpolation and prior-key crossfade apply to live poses',()=>{
  const pose=new CrowdPose(sk)
  const data=new Float32Array(4*pose.stride)
  for(let row=0;row<4;row++)for(let i=0;i<sk.bones.length;i++)
    new Matrix4().makeTranslation(row,0,0).toArray(data,row*pose.stride+i*16)
  assert.ok(pose.sample(data,0,.5,2.25,.4))
  const hip=pose.getBoneByName('Hips')
  assert.ok(Math.abs(hip.world.x-hip.bind.elements[12]-1.2)<1e-6)
  assert.equal(pose.sample(data,-1,0,0,0),false)
  assert.equal(pose.sample(data,3,.5,0,0),false)
  assert.equal(pose.sample(data,1,0,4,1),false)
  assert.equal(pose.sample(data,3,0,4,0),true)
  const m=new Matrix4().makeRotationY(.5).setPosition(10,3,-17)
  const original=m.clone()
  m.elements[3]=81
  m.elements[7]=.23
  m.elements[11]=-1.77
  m.elements[15]=.99
  assert.deepEqual(crowdTransform(new Matrix4(),m),original)
  assert.equal(m.elements[3],81)
})

test('every live pursuit rig stays inside the head capsule through a real fall and retires on loss of a limb',async()=>{
  const scene=await crowdScene(library)
  const {g,crowd,humans,frame}=scene
  try{
    await scene.settle(4)
    const identities=g.enemies.map(z=>humans.cache.get(z.id).avatar.person)
    for(let k=0;k<55;k++){
      if(k===21)for(const z of g.enemies){
        z.hp=0
        attachRagdoll(z,new Ragdoll(z,0,crowd.live.capture(z),null,{speed:3,side:1,wave:[0,1]}))
      }
      for(const z of g.enemies)z.ragdoll?.step(g,z,null,1/60,false)
      frame()
      assert.equal(crowd.submitted,4)
      assert.equal(humans.used,4)
      assert.equal(crowd.bands.reduce((n,b)=>n+b.count,0),0)
      for(const [i,z] of g.enemies.entries()){
        const {pose,avatar}=humans.cache.get(z.id)
        assert.equal(avatar.person,identities[i])
        const point=avatar.pose.at.head.point.clone().add(avatar.root.position)
        assert.ok(point.distanceTo(pose.headTarget)<.12)
        if(z.hp>0)assert.ok(point.distanceTo(crowd.live.capture(z).points[2])<.15)
        else assert.equal(avatar.face.blink,1)
      }
    }
    const injured=g.enemies[0]
    injured.missing=2
    frame()
    assert.equal(humans.used,3)
    assert.equal(humans.cache.get(injured.id).mount.visible,false)
    assert.equal(crowd.submitted,4)
  }finally{scene.dispose()}
})

test('infection modifies a stable, adult, public recipe shared with the distant portrait',()=>{
  const key=23471,look=dress(1,key)
  for(let model=0;model<4;model++){
    const female=model%2===1
    const face=features(look,female)
    const healthy=crowdPerson(look,model)
    assert.equal(healthy.style.hairColor,face.hair)
    assert.equal(healthy.style.irisLeft,face.eyes)
    assert.equal(healthy.morphs.gender<.5,female)
    assert.ok(healthy.morphs.age>=18&&healthy.morphs.age<=90)
    for(let stage=0;stage<=5;stage++){
      const zombie=crowdPerson(infect(look,stage),model)
      assert.equal(zombie.state.infection,stage)
      assert.deepEqual(zombie.morphs,healthy.morphs)
      assert.deepEqual(zombie.style,healthy.style)
      assert.ok(shapeFor(zombie,zombie.state).weight<healthy.morphs.weight)
    }
    assert.deepEqual(crowdPerson(infect(look,-1),model),healthy)
  }
})

test('an intact street identity survives an infected snapshot and keeps the same garment dyes as days advance',()=>{
  const game={seedInt:3401,day:1}
  const stages=new Set()
  for(const preset of [1,2,4,6,7,13,37,64,65,66,67,68,69])for(let rig=0;rig<4;rig++){
    const id='resident/'+preset+'/'+rig
    const resident={id,attire:attireCode(game.seedInt,id,{preset}),p:[1,0],home:[1,0],model:rig+1}
    const clothes=actorOutfit(game,resident)
    const original=crowdPerson(clothes,rig)
    for(const day of [1,2,4,9,16,99]){
      game.day=day
      const restored=infectedSnapshot({...resident,p:[312,-55],hp:day===99?0:20})
      const outfit=actorOutfit(game,restored,true)
      const infected=crowdPerson(outfit,infectedRig(restored.model))
      stages.add(outfit.stage)
      assert.deepEqual(infected.morphs,original.morphs)
      assert.deepEqual(infected.style,original.style)
      assert.equal(infected.state.infection,day===99?5:outfit.stage)
      if(outfit.stage<3)assert.equal(outfit.items.length,clothes.items.length)
      for(const item of outfit.items){
        const base=clothes.items.find(i=>i.id===item.id)
        assert.ok(base,item.id+' changed for '+id)
        assert.equal(item.color,base.color)
        assert.equal(item.pattern,base.pattern)
      }
    }
  }
  assert.deepEqual([...stages].sort(),[0,1,2,3,4,5])
})

test('a wounded resident returns across chunks and keeps the same identity in a saved or rejoined corpse',()=>{
  const street=()=>{
    const tile=flat()
    tile.spawns.push({id:'test/1/2',p:[32,20]})
    return tile
  }
  const g=world({testKit:false},street())
  g.readyAtSpawn()
  function travel(i){
    const p=[i*SIZE,0]
    g.relocate({town:'Across',centre:p.slice(),p,yaw:0})
    g.integrate(i?flat(i,0):street())
    g.readyAtSpawn(false,true)
  }
  function resident(game){
    const [z]=game.enemies,{id,model,gear,attire}=z
    const {style,morphs}=crowdPerson(actorOutfit(game,z,true),infectedRig(model))
    return {id,model,gear,attire,style,morphs}
  }
  const first=g.enemies[0],look=resident(g)
  assert.equal(look.gear,'pack')
  observeCondition(g,first,19,0)
  travel(3)
  assert.equal(g.enemies.length,0)
  g.clock+=1440
  travel(0)
  const [z]=g.enemies
  assert.notEqual(z,first)
  assert.equal(z.hp,19)
  assert.deepEqual(resident(g),look)
  observeCondition(g,z,0,0)
  z.deadTime=g.time;z.fall=1
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),g.seed)
  const restored=world({saved},street()),client=world({testKit:false})
  restored.readyAtSpawn(true)
  const frame={seq:1,p:g.p.slice(),y:g.y,time:g.time}
  encodeHorde(g,frame,{})
  client.clock=g.clock
  decodeHorde(client,frame,{})
  for(const game of [g,restored,client]){
    assert.equal(game.enemies[0].hp,0)
    assert.deepEqual(resident(game),look)
  }
  travel(3)
  travel(0)
  assert.equal(g.enemies.length,0)
})

test('a transferred body matches the incremental solver for the same shape and every expression',()=>{
  const core=library.core,morph=createMorph(core)
  const descriptor=crowdPerson(dress(1,811),0).morphs
  const points=morph.set(descriptor).slice()
  const frozen=bakedMorph(core,points,descriptor)
  assert.equal(frozen.set({...descriptor}),points)
  assert.equal(frozen.changedCount,0)
  for(const id of core.expressions){
    const expression={[id]:.8}
    assert.deepEqual(frozen.pose(expression),morph.pose(expression))
  }
  assert.throws(()=>frozen.set({...descriptor,weight:.29}),/baked/)
  assert.throws(()=>bakedMorph({...core,adult:true},points,descriptor))
  assert.throws(()=>bakedMorph(core,points.subarray(1),descriptor))
  points[1]=NaN
  assert.throws(()=>bakedMorph(core,points,descriptor))
})

function fixture(infected=true,pool=null){
  const cam=new PerspectiveCamera(50,1,.1,100)
  cam.position.y=1
  cam.updateMatrixWorld()
  const view={scene:new Scene(),cam,frame:{height:960},origin:[0,0],quality:2,settings:{blood:true},
    material:uniforms=>new ShaderMaterial({uniforms})}
  const m=new Matrix4().makeTranslation(1,0,-3)
  const band=new InstancedMesh(new BoxGeometry(),view.material({poses:{value:{image:{data:sk.boneMatrices}}}}),4)
  for(const name of ['facade','opening','crossPose'])
    band.geometry.setAttribute(name,new InstancedBufferAttribute(new Float32Array(16),4))
  reference.scene.updateMatrixWorld(true)
  sk.update()
  const game={seedInt:3236,time:.4,day:1}
  const actor={id:'worker',attire:attireCode(game.seedInt,'worker',{preset:1}),model:1,hp:100}
  const idle=[]
  const room=new FittingRoom(view,[{mesh}],infected,pool)
  const humans=room.humans=new CrowdHumans(view,[{mesh}],infected,pool,{
    load:async()=>library,
    idle:fn=>{
      const slot=()=>{if(!slot.cancelled)fn()}
      idle.push(slot)
      return ()=>{slot.cancelled=true}
    }
  })
  const begin=()=>{
    room.begin()
    band.fittedCount=0
    band.setMatrixAt(0,m)
    game.time+=.016
  }
  const show=(a=actor)=>humans.show(game,a,0,band,0,m,actorOutfit(game,a,infected),null,view.settings.blood)
  return {room,humans,view,game,actor,m,band,idle,show,begin}
}

test('nearby actors replace exactly one instance and retain their palette as intact corpses',async()=>{
  for(const infected of [false,true]){
    const {room,humans,view,game,actor,m,band,idle,begin}=fixture(infected)
    const draw=keep=>room.show(game,actor,0,0,band,0,m,null,null,null,keep)
    try{
      begin()
      assert.ok(draw())
      const proxy=room.cache.get(actor.id).mesh
      assert.ok(proxy.visible)
      await humans.loaded
      begin()
      assert.ok(draw())
      idle.shift()()
      assert.ifError(humans.failed)
      const entry=humans.cache.get(actor.id)
      assert.equal(entry.mount.visible,false)
      band.layers.enable(3)
      begin()
      assert.ok(draw())
      assert.ok(entry.mount.visible)
      assert.equal(proxy.visible,false)
      assert.equal(band.fittedCount,1)
      assert.equal(band.instanceMatrix.array[15],3)
      assert.equal(humans.used,1)
      assert.equal(room.used,1)
      assert.equal(entry.avatar.body.layers.mask,band.layers.mask)
      entry.mount.traverse(o=>{if(o.isMesh)assert.equal(o.layers.mask,band.layers.mask)})
      const person=entry.avatar.person
      actor.hp=0
      actor.ragdoll={}
      m.elements[12]=12
      begin()
      assert.ok(draw())
      assert.equal(entry.avatar.person,person)
      assert.equal(entry.mount.matrix.elements[12],12)
      assert.equal(entry.input.dead,true)
      assert.equal(entry.input.ground,false)
      assert.equal(entry.avatar.face.blink,1)
      begin()
      assert.ok(draw(true))
      assert.ok(!entry.mount.visible&&proxy.visible)
      assert.equal(humans.used,0)
    }finally{
      room.reset()
      assert.equal(view.scene.children.length,0)
    }
  }
})

test('looting a fallen resident keeps their face, rest points and ragdoll while the visible gear changes',async()=>{
  const {room,humans,game,actor,m,band,idle,begin}=fixture()
  const draw=()=>{
    begin()
    return room.show(game,actor,0,0,band,0,m)
  }
  try{
    actor.gear='vest'
    game.cache={}
    draw()
    await humans.loaded
    draw()
    idle.shift()()
    assert.ok(draw())
    const first=humans.cache.get(actor.id)
    assert.ok(first.mount.visible)
    const body=first.avatar.morph.positions,person=first.avatar.person
    humans.pool={available:true,submitHuman(){assert.fail('Equipment cannot reroll the shape')}}
    actor.hp=0
    actor.ragdoll={}
    actor.dropped=true
    const id='drop/'+actor.id
    game.cache[id]={vest:1}
    draw()
    assert.equal(first.input.dead,true)
    assert.equal(first.gear,'vest')
    delete game.cache[id].vest
    draw()
    assert.equal(first.mount.visible,true)
    assert.equal(idle.length,1)
    // A correction restores the vest before the detached fit is finished.
    game.cache[id].vest=1
    draw()
    idle.shift()()
    assert.equal(humans.cache.get(actor.id),first)
    delete game.cache[id].vest
    m.elements[12]=1.37
    draw()
    assert.equal(first.mount.matrix.elements[12],1.37)
    idle.shift()()
    assert.ok(draw())
    const next=humans.cache.get(actor.id)
    assert.equal(next.gear,undefined)
    assert.equal(next.avatar.morph.positions,body)
    assert.equal(next.avatar.person,person)
    assert.equal(next.input.dead,true)
    assert.equal(next.input.ground,false)
    assert.equal(next.avatar.face.blink,1)
    assert.equal(next.mount.visible,true)
    assert.equal(first.mount.parent,null)
  }finally{room.reset()}
})

test('fade, wall, damage, frame pressure and identity recycling preserve the instanced path',async()=>{
  const {room,humans,game,actor,m,band,idle,show,begin,view}=fixture()
  try{
    begin()
    assert.equal(show(),false)
    await humans.loaded
    begin()
    assert.equal(show(),false)
    idle.shift()()
    assert.ifError(humans.failed)
    begin()
    assert.ok(show())
    const first=humans.cache.get(actor.id)
    const reject=()=>{
      begin()
      assert.equal(show(),false)
      assert.equal(first.mount.visible,false)
    }
    m.elements[15]=.94
    reject()
    m.elements[15]=1
    band.geometry.attributes.facade.setZ(0,.05)
    reject()
    band.geometry.attributes.facade.setZ(0,0)
    actor.missing=1
    reject()
    actor.missing=0
    view.crowd={inFrustum:1000}
    reject()
    view.crowd.inFrustum=1
    m.elements[14]=-72
    reject()
    m.elements[14]=5
    reject()
    m.elements[14]=-3
    game.day=99
    begin()
    assert.ok(show())
    assert.equal(first.mount.visible,true)
    idle.shift()()
    const infected=humans.cache.get(actor.id)
    assert.notEqual(infected,first)
    assert.equal(infected.stage,5)
    assert.deepEqual(infected.avatar.person.morphs,first.avatar.person.morphs)
    assert.equal(first.mount.parent,null)
    game.seedInt++
    reject()
    room.reset()
    idle.shift()()
    assert.equal(humans.cache.size,0)
    assert.equal(view.scene.children.length,0)
  }finally{room.reset()}
})

test('LOD 3 eases an existing fit toward distance and reuses its shape without additional baking',async()=>{
  const {room,humans,m,actor,view,idle,show,begin}=fixture()
  const draw=()=>{begin();assert.ok(show())}
  try{
    begin()
    show()
    await humans.loaded
    begin()
    show()
    idle.shift()()
    draw()
    const first=humans.cache.get(actor.id)
    assert.equal(first.lod,1)
    const body=first.avatar.morph.positions
    m.elements[14]=-28
    for(let k=0;k<11;k++)draw()
    assert.equal(idle.length,0)
    draw()
    assert.equal(idle.length,1)
    idle.shift()()
    draw()
    const far=humans.cache.get(actor.id)
    assert.equal(far.lod,3)
    assert.equal(first.mount.parent,null)
    assert.equal(far.avatar.person,first.avatar.person)
    assert.equal(far.avatar.morph.positions,body)
    const stamp=far.sampled
    m.elements[12]=2
    draw()
    assert.equal(far.mount.matrix.elements[12],2)
    assert.equal(far.sampled,stamp)
    actor.attack=.7
    draw()
    assert.ok(far.sampled>stamp)
    view.crowd={inFrustum:60}
    begin()
    assert.equal(show(),false)
    assert.equal(far.mount.visible,false)
    view.crowd.inFrustum=1
    m.elements[14]=-3
    for(let k=0;k<3;k++)draw()
    idle.shift()()
    draw()
    const close=humans.cache.get(actor.id)
    assert.equal(close.lod,1)
    assert.equal(close.avatar.morph.positions,body)
    assert.equal(view.scene.children.length,1)
  }finally{room.reset()}
})

test('street priority protects a visible named role without adding a draw or reordering encounters',async()=>{
  const {room,humans,actor,view,idle,show,begin}=fixture(false)
  const leader={...actor,id:'chief',role:'leader',hp:124,y:0,p:[0,-4]}
  let named={...leader,id:'named',name:'Alex',p:[0,-4.2]}
  const behind={...leader,id:'hidden',p:[0,1]}
  const list=[actor,behind,leader,named].map((a,j)=>({actor:a,d:[4,1,16,17.64][j]}))
  view.quality=0
  const draw=()=>{
    begin()
    humans.reserve(list)
    assert.equal(humans.reserved,named.id)
    assert.equal(show(actor),false)
    assert.equal(show(leader),false)
    return show(named)
  }
  try{
    assert.equal(draw(),false)
    await humans.loaded
    assert.equal(draw(),false)
    idle.shift()()
    assert.ok(draw())
    assert.equal(humans.used,1)
    const original=humans.cache.get(named.id)
    assert.equal(original.mount.visible,true)
    assert.deepEqual(list.map(e=>e.actor.id),['worker','hidden','chief','named'])
    // Leave the area long enough for both fit and library to be retired.
    const face=structuredClone(original.avatar.person)
    for(let i=0;i<100;i++)begin()
    assert.equal(humans.cache.size,0)
    list[3].actor=named=structuredClone(named)
    assert.equal(draw(),false)
    await humans.loaded
    assert.equal(draw(),false)
    idle.shift()()
    assert.ok(draw())
    const returned=humans.cache.get(named.id)
    assert.notEqual(returned.avatar,original.avatar)
    assert.deepEqual(returned.avatar.person,face)
  }finally{room.reset()}
})

test('injuries, exertion, rain and shelter update the rendered fit without mutating its recipe',async()=>{
  for(const infected of [true,false]){
    const {room,humans,game,actor,idle,show,begin}=fixture(infected)
    actor.p=[0,-3]
    actor.speed=2
    game.rain=.8
    try{
      begin()
      show()
      await humans.loaded
      begin()
      show()
      idle.shift()()
      begin()
      assert.ok(show())
      const entry=humans.cache.get(actor.id),avatar=entry.avatar
      const base=structuredClone(avatar.person)
      const skin=avatar.body.material.userData
      const cloth=avatar.outfit.group.children.find(m=>m.geometry.attributes.hmMotif).material.userData
      assert.ok(skin.hmComplexion.value.w>.5)
      assert.ok(skin.hmComplexion.value.z>.25)
      actor.hp=34
      actor.reaction={at:game.time}
      begin()
      assert.ok(show())
      assert.ok(skin.hmDamage.value.x>.35)
      assert.ok(skin.hmWeather.value.z>base.state.blood)
      assert.ok(Math.abs(cloth.exposure.z-skin.hmWeather.value.z)<.001)
      assert.ok(entry.input.pain>.8)
      actor.hp=0
      actor.room='shop'
      begin()
      assert.ok(show())
      assert.equal(avatar.face.blink,1)
      assert.equal(skin.hmComplexion.value.z,0)
      assert.equal(skin.hmComplexion.value.w,base.state.wetness)
      assert.ok(skin.hmWeather.value.y>=.38)
      assert.equal(entry,humans.cache.get(actor.id))
      assert.deepEqual(avatar.person,base)
      assert.equal(idle.length,0)
    }finally{room.reset()}
  }
})

test('one existing worker lane bakes the public shape, reuses the core and leaves wardrobe requests available',async()=>{
  const previous=globalThis.GAME_FILES,worker=globalThis.self,requests=[]
  const lanes=[]
  globalThis.GAME_FILES={human:{core:bytes('core').toString('base64'),extension:{secret:'private'}}}
  globalThis.self={postMessage(payload,transfer){lanes[0].onmessage({data:structuredClone(payload,{transfer})})}}
  const pool=new AssemblyPool(()=>{
    const lane={postMessage(data){requests.push(data)},terminate(){}}
    lanes.push(lane)
    return lane
  },2)
  try{
    await import('../src/wardrobe/fit-worker.js')
    const values={weight:.34}
    const first=pool.submitHuman(values)
    assert.ok(pool.available)
    assert.equal(pool.submitHuman(values),null)
    assert.deepEqual(Object.keys(requests[0]),['values','core'])
    await self.onmessage({data:requests.shift()})
    const expected=createMorph(library.core)
    assert.deepEqual(first.result.positions,expected.set(values))
    const second=pool.submitHuman({height:.75})
    assert.equal(requests[0].core,undefined)
    await self.onmessage({data:requests.shift()})
    assert.deepEqual(second.result.positions,expected.set({height:.75}))
    assert.notDeepEqual(second.result.positions,first.result.positions)
    const third=pool.submitHuman({})
    self.onmessage({data:{forget:true}})
    await self.onmessage({data:requests.shift()})
    assert.equal(third.result.shapeFailed,true)
    assert.equal(pool.failed,false)
  }finally{
    pool.stop()
    if(previous===undefined)delete globalThis.GAME_FILES
    else globalThis.GAME_FILES=previous
    if(worker===undefined)delete globalThis.self
    else globalThis.self=worker
  }
})

test('a pending worker result cannot create a visible fit for a retired actor or an old world',async()=>{
  const solver=createMorph(library.core),tickets=[]
  const pool={available:true,submitHuman(values){
    const ticket={result:null,points:solver.set(values).slice()}
    tickets.push(ticket)
    return ticket
  }}
  const {room,humans,game,actor,idle,show,begin}=fixture(true,pool)
  try{
    begin()
    show()
    await humans.loaded
    begin()
    show()
    assert.equal(tickets.length,1)
    game.seedInt++
    tickets[0].result={positions:tickets[0].points}
    begin()
    show()
    assert.equal(idle.length,0)
    assert.equal(tickets.length,2)
    tickets[1].result={positions:tickets[1].points}
    begin()
    show()
    idle.shift()()
    assert.ifError(humans.failed)
    begin()
    assert.ok(show())
    assert.equal(humans.cache.get(actor.id).avatar.morph.positions,tickets[1].points)
    for(let i=0;i<95;i++)begin()
    assert.equal(humans.cache.size,0)
    assert.equal(humans.loaded,null)
  }finally{room.reset()}
})
