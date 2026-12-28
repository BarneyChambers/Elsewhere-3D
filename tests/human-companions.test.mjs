import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {PerspectiveCamera,Scene,Texture} from 'three'
import {decodeAppearance,encodeAppearance,generateAppearance,stateDefaults} from '../Elsewhere/characters/appearance.js'
import {createLibrary} from '../src/human/avatar.js'
import {PeerHumans} from '../src/human/peers.js'
import {CompanionHumans,crewIdentity} from '../src/human/companions.js'
import {validPublicHuman} from '../src/dna-format.mjs'
import {Game} from '../src/game.js'
import {PeerPlayers} from '../src/peer-view.js'
import {Survivor,outfits} from '../src/survivor.js'
import {companionPose} from '../src/partner.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {features} from '../src/wardrobe/portrait.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {flat,world} from './fixture.mjs'

test('a named contact retains the same public face and trade gear across travel, recovery and save copies',()=>{
  const codes=new Set()
  for(const outfit of Object.keys(outfits)){
    const expected=identity(starterDNA(outfit)).state
    for(let i=0;i<24;i++){
      const person={id:'crew/'+i,outfit,health:93,p:[1,-2]}
      const look=crewIdentity(381,person)
      assert.deepEqual(look.wardrobe,expected)
      assert.equal(validPublicHuman(look.human),true)
      assert.ok(look.dna.startsWith('A'))
      const appearance=decodeAppearance(look.human)
      const face=features(expected,outfit==='female-mechanic',identity(look.dna).traits)
      const cut={quiff:'short03',part:'short02',ponytail:'ponytail01'}[face.hairstyle]
      assert.equal(appearance.style.hair,cut)
      assert.equal(appearance.style.hairColor,face.hair)
      assert.equal(appearance.style.grey,0)
      assert.equal(appearance.style.irisLeft,face.eyes)
      assert.equal(appearance.style.beard,face.beard?'full':'none')
      assert.ok(appearance.morphs.age>=18&&appearance.morphs.age<=90)
      assert.equal(appearance.morphs.gender<.5,outfit==='female-mechanic')
      assert.deepEqual(crewIdentity(381,{...structuredClone(person),p:[9,42],ride:'van',health:0}),look)
      codes.add(look.human)
    }
  }
  assert.equal(codes.size,72)
})

test('a genuine expedition checkpoint reconstructs the contact without adding visual data to the save',()=>{
  const options={mode:'explore',outfit:'hiker',testKit:false}
  function street(){
    const tile=flat()
    tile.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
      {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
    return tile
  }
  const game=world(options,street())
  game.readyAtSpawn()
  const original=crewIdentity(game.seedInt,game.partner)
  const saved=structuredClone(game.snapshot())
  for(const key of ['dna','human','humanState','wardrobe'])assert.ok(!Object.hasOwn(saved.partner,key))
  const restored=new Game(saved,{...options,saved})
  restored.integrate(street())
  restored.readyAtSpawn(true)
  assert.deepEqual(crewIdentity(restored.seedInt,restored.partner),original)
})

const library=await createLibrary(id=>gunzipSync(readFileSync('assets/human/'+id+'.bin')),async()=>new Texture())
after(()=>library.dispose())
async function rig(view,name){
  const {scene:root,mesh,animations}=await motionReference(name)
  const actor=new Survivor(view,name,{root,mesh,animations})
  actor.mesh.layers.disable(3)
  view.scene.add(root)
  return actor
}
function contact(id,outfit){
  return {id,outfit,p:[0,-3],y:0,yaw:0,health:100,speed:0,velocity:[0,0],attack:0,stagger:0,
    immersion:0,damp:0,follow:false}
}

test('scripted and direct Team actors share a single public fit reservation and freeze in photo mode',async t=>{
  const g=world({mode:'explore'}),cam=new PerspectiveCamera(60,1,.1,100)
  cam.position.y=1
  cam.updateMatrixWorld()
  const view={scene:new Scene(),cam,frame:{height:900},quality:1,citizens:{},origin:[0,0],settings:{},
    pos:([x,z],y,p)=>p.set(x,y,z),material:()=>({defines:{},dispose(){}})}
  const friend=view.friend=await rig(view,'female-mechanic')
  const team=view.teamRig=await rig(view,'hiker')
  const member=g.partner=contact('crew/301',friend.name)
  const other={...contact('team',team.name),human:encodeAppearance(generateAppearance(138,'Officer'))}
  const jobs=[]
  let leases=0
  const humans=new PeerHumans({load:async()=>{leases++;return library},
    idle:fn=>{jobs.push(fn);return ()=>{}}})
  const peers=new PeerPlayers(undefined,humans)
  const crew=new CompanionHumans(humans)
  t.after(()=>{crew.reset();peers.reset();friend.dispose();team.dispose()})
  const dt=1/60
  async function frame({hidden=false,alone=false}={}){
    g.time+=dt
    peers.sync(view,g,dt,[],true)
    if(!g.photo){
      if(!hidden)crew.pose(view,g,friend,companionPose(g,member),dt)
      if(!alone)crew.pose(view,g,team,companionPose(g,other),dt)
    }
    crew.finish(view,g)
    if(humans.loaded)await humans.loaded
  }
  await frame()
  await frame()
  assert.equal(leases,1)
  assert.equal(jobs.length,1)
  assert.ok(friend.clothes.visible&&team.clothes.visible)
  assert.equal(Object.hasOwn(member,'human'),false)
  jobs.shift()()
  await frame()
  const avatar=friend.humanAvatar
  assert.equal(avatar.lod,1)
  assert.ok(avatar.gear.group.children.length)
  assert.equal(jobs.length,1)
  assert.equal(friend.fittedHero,false)
  jobs.shift()()
  await frame()
  assert.equal(team.humanFit.code,other.human)
  assert.equal(humans.active,2)
  assert.equal(leases,1)
  assert.equal(jobs.length,0)
  const look=friend.humanFit.code
  friend.clothWeather.value.y=.81
  await frame()
  assert.ok(avatar.body.material.userData.hmWeather.value.x>.8)
  friend.clothWeather.value.y=0
  // The passenger's walking point can lag behind the car during transfer.
  g.vehicles.van={id:'van',model:0,variant:0,scheme:0,p:[0,-3],y:0,yaw:0,u:[0,-1],v:0,steer:0,wheelAngle:0}
  member.p=[0,5]
  member.ride='van'
  await frame()
  assert.equal(friend.humanAvatar,avatar)
  assert.ok(avatar.pose.at.head.point.toArray().every(Number.isFinite))
  member.p=[0,-3]
  member.ride=null
  member.health=0
  member.damp=.75
  other.humanState={...stateDefaults,wetness:.9}
  await frame()
  assert.equal(friend.humanAvatar,avatar)
  assert.equal(friend.humanFit.code,look)
  const wet=avatar.body.material.userData.hmWeather.value
  assert.ok(wet.x>=.75&&wet.z>.3)
  assert.ok(team.humanAvatar.body.material.userData.hmWeather.value.x>.8)
  assert.equal(jobs.length,0)
  g.photo={hide:true,subject:'free'}
  const time=friend.time
  await frame()
  assert.equal(friend.time,time)
  assert.equal(friend.humanAvatar,avatar)
  assert.ok(humans.loaded)
  g.photo=null
  member.health=48
  await frame()
  assert.equal(friend.humanAvatar,avatar)
  assert.equal(leases,1)
  const privatePerson=generateAppearance(45)
  privatePerson.morphs.cupsize=.8
  other.human=encodeAppearance(privatePerson)
  await frame()
  assert.ok(team.clothes.visible&&!team.humanAvatar)
  assert.equal(jobs.length,0)
  await frame({hidden:true,alone:true})
  assert.ok(friend.clothes.visible&&!friend.humanAvatar)
  assert.equal(humans.loaded,null)
  assert.equal(avatar.root.parent,null)
  await frame({alone:true})
  await frame({alone:true})
  jobs.shift()()
  await frame({alone:true})
  assert.equal(friend.humanFit.code,look)
  assert.equal(leases,2)
  crew.reset()
  assert.ok(!friend.humanAvatar)
})
