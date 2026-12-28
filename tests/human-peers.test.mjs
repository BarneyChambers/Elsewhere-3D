import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Group,PerspectiveCamera,Scene,Texture,Vector4} from 'three'
import {generateAppearance,encodeAppearance,modifiers,stateDefaults} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {createMorph} from '../src/human/core.js'
import {PeerHumans} from '../src/human/peers.js'
import {PeerPlayers} from '../src/peer-view.js'
import {Survivor} from '../src/survivor.js'
import {world} from './fixture.mjs'

const sample=(role,d)=>({role,p:[0,-d],y:0,yaw:0,speed:0,outfit:'hiker'})
function scene(players,peers){
  const g=world({mode:'explore'}),cam=new PerspectiveCamera(60,1,.1,100)
  cam.position.y=1
  cam.updateMatrixWorld()
  g.peers=peers
  const view={scene:new Scene(),cam,frame:{height:900},quality:0,citizens:{},origin:[0,0],settings:{},
    pos:([x,z],y,p)=>p.set(x,y,z),material:()=>({defines:{},dispose(){}})}
  const shadows=Array.from({length:6},()=>new Vector4(0,0,0,0))
  async function tick(count=1){
    for(let i=0;i<count;i++){
      g.time+=1/60
      for(const s of shadows)s.w=0
      players.sync(view,g,1/60,shadows)
      for(const p of players.order)if(p.pending)await p.pending
      if(players.humans?.loaded)await players.humans.loaded
    }
  }
  return {g,view,tick}
}

test('visible peers win over closer off-camera peers and the instanced fallback remains complete',async()=>{
  let decoded=0
  const players=new PeerPlayers(async()=>{
    decoded++
    const root=new Group()
    return {root,mesh:new Group(),pose(){},dispose(){root.removeFromParent()}}
  })
  const {view,g,tick}=scene(players,[sample('side',4),sample('back',-4),sample('a',18),sample('b',19),sample('c',20)])
  g.peers[0].p=[4,-1]
  await tick(15)
  assert.equal(decoded,3)
  assert.deepEqual(players.distant.map(v=>v.sample.role).sort(),['back','side'])
  view.cam.rotation.y=Math.PI
  view.cam.updateMatrixWorld()
  await tick()
  assert.ok(players.entries.get('back').actor?.root.visible)
  assert.equal(view.scene.children.length+players.distant.length,g.peers.length)
  assert.equal(decoded,3)
  players.reset()
})

test('outfit changes and a new connection share one rig decode across reset',async()=>{
  const gate=Promise.withResolvers()
  let pending=0,peak=0,disposed=0
  const players=new PeerPlayers(async(view,outfit)=>{
    peak=Math.max(peak,++pending)
    if(outfit==='fisherman')await gate.promise
    pending--
    const root=new Group()
    return {root,mesh:new Group(),pose(){},dispose(){disposed++;root.removeFromParent()}}
  })
  const {g,view,tick}=scene(players,[sample('a',2),sample('b',3),sample('c',4)])
  await tick(12)
  for(const p of g.peers)p.outfit='fisherman'
  players.sync(view,g,1/60,[])
  assert.equal(players.distant.length,3)
  players.reset()
  g.peers=[sample('new',2)]
  players.sync(view,g,1/60,[])
  assert.equal(peak,1)
  assert.equal(pending,1)
  gate.resolve()
  await players.decoding
  await tick(4)
  assert.equal(disposed,4)
  assert.equal(view.scene.children.length,1)
  players.reset()
})

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const library=await createLibrary(read,async()=>new Texture())
test.after(()=>library.dispose())
function code(height,privateValues=false){
  const person=generateAppearance(947,'Medic')
  person.morphs.height=height
  if(privateValues)person.morphs.cupsize=.95
  return encodeAppearance(person)
}
function fixture(t,{load=async()=>library,pool}={}){
  const idle=[]
  const humans=new PeerHumans({load,pool,idle:fn=>{
    const ticket={fn}
    idle.push(ticket)
    return ()=>{ticket.cancelled=true}
  }})
  const players=new PeerPlayers(async(view,name)=>{
    const {scene:root,mesh,animations}=await motionReference(name)
    return new Survivor(view,name,{root,mesh,animations})
  },humans)
  t.after(()=>players.reset())
  const peer={...sample('first',3),human:code(.1)}
  return {...scene(players,[peer]),humans,players,peer,idle}
}

test('only public worker fits attach, using the latest proportions and weather on the existing pose rig',async t=>{
  const solver=createMorph(library.core),tasks=[]
  const pool={submitHuman(shape){
    const ticket={shape,result:null}
    tasks.push(ticket)
    return ticket
  }}
  const {humans,players,peer,tick,idle}=fixture(t,{pool})
  await tick(5)
  const actor=players.entries.get(peer.role).actor
  assert.equal(tasks.length,1)
  assert.ok(actor.clothes.visible)
  assert.ok(!actor.humanAvatar)
  assert.equal(idle.length,0)
  for(const {id,adult} of modifiers)if(adult)assert.ok(!Object.hasOwn(tasks[0].shape,id))
  const finish=async ticket=>{
    ticket.result={positions:solver.set(ticket.shape).slice()}
    await tick()
    const item=idle.shift()
    assert.ok(item&&!item.cancelled)
    item.fn()
    assert.ok(actor.clothes.visible)
    assert.equal(humans.pending.ready.root.parent,null)
    await tick()
    assert.equal(actor.humanAvatar.root.parent,actor.root)
    assert.equal(actor.humanAvatar.morph.positions,ticket.result.positions)
    assert.ok(!actor.clothes.visible)
    return actor.humanAvatar
  }
  const first=await finish(tasks[0])
  peer.humanState={...stateDefaults,wetness:.8}
  await tick()
  assert.equal(actor.humanAvatar,first)
  assert.equal(tasks.length,1)
  assert.ok(first.body.material.userData.hmWeather.value.x>=.8)
  peer.human=code(.9)
  await tick()
  assert.ok(actor.clothes.visible)
  assert.equal(first.root.parent,null)
  const taller=await finish(tasks[1])
  assert.ok(taller.pose.height>first.pose.height+.12)
  assert.equal(taller.lod,1)
  peer.humanState={...stateDefaults,infection:5}
  await tick()
  assert.ok(tasks[2].shape.weight<tasks[1].shape.weight)
  peer.human=code(.3,true)
  await tick()
  assert.ok(actor.clothes.visible)
  assert.equal(humans.pending,null)
  assert.equal(humans.loaded,null)
  assert.equal(players.entries.get(peer.role).pose.human,undefined)
  tasks[2].result={positions:solver.set(tasks[2].shape).slice()}
  await tick(3)
  assert.equal(tasks.length,3)
  assert.equal(idle.length,0)
})

test('a changed code cancels idle work and discards a detached result on disconnect',async t=>{
  const {players,peer,humans,g,idle,tick,view}=fixture(t)
  await tick(4)
  const actor=players.entries.get(peer.role).actor
  assert.equal(idle.length,1)
  peer.human=code(.6)
  await tick()
  assert.equal(idle[0].cancelled,true)
  idle[0].fn()
  assert.ok(!humans.pending.ready)
  idle[1].fn()
  const ready=humans.pending.ready
  let disposed=0
  ready.body.geometry.addEventListener('dispose',()=>disposed++)
  g.peers=[]
  await tick()
  assert.equal(disposed,1)
  assert.equal(actor.root.parent,null)
  assert.equal(view.scene.children.length,0)
  assert.equal(humans.loaded,null)
  assert.equal(humans.pending,null)
  idle[1].fn()
  assert.equal(disposed,1)
})

test('the idle fallback survives a saturated lane, a camera turn and rig reuse across roles',async t=>{
  const pool={submitHuman:()=>null}
  const {players,peer,g,view,idle,tick,humans}=fixture(t,{pool})
  await tick(14)
  assert.equal(idle.length,1)
  idle.shift().fn()
  await tick()
  const actor=players.entries.get(peer.role).actor
  const prior=actor.humanAvatar
  assert.ok(prior?.root.visible)
  view.cam.rotation.y=Math.PI
  view.cam.updateMatrixWorld()
  await tick()
  assert.equal(prior.root.parent,null)
  assert.ok(actor.clothes.visible)
  assert.equal(humans.loaded,null)
  g.peers.push(sample('b',-4),sample('c',-5),{...sample('new',-2),human:code(.9)})
  await tick(14)
  assert.equal(players.entries.get('new').actor,actor)
  assert.equal(idle.length,1)
  idle.shift().fn()
  await tick()
  assert.ok(actor.humanAvatar.pose.height>prior.pose.height+.12)
  assert.equal(players.distant.length,1)
  assert.equal(players.distant[0].sample.role,peer.role)
  g.photo={subject:'free',hide:true}
  await tick()
  assert.ok(!actor.humanAvatar)
  assert.equal(humans.loaded,null)
  assert.equal(view.scene.children.length,0)
  assert.equal(players.distant.length,0)
})

test('late library resolution and a private bank cannot make a remote body',async t=>{
  const deferred=Promise.withResolvers()
  let attempts=0
  const {humans,peer,players,idle,g,tick,view}=fixture(t,{load:async()=>{
    if(!attempts++)return deferred.promise
    return {...library,core:{...library.core,adult:true}}
  }})
  await tick()
  players.sync(view,g,1/60,[])
  assert.ok(humans.loaded)
  const late=humans.loaded
  players.reset()
  deferred.resolve(library)
  await late
  assert.equal(humans.library,null)
  await tick(5)
  assert.equal(attempts,2)
  assert.ok(players.entries.get(peer.role).actor.clothes.visible)
  assert.equal(idle.length,0)
  assert.ok(humans.failed)
})
