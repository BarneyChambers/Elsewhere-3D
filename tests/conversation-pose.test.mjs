import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Scene,ShaderMaterial,Vector3 as V,Quaternion as Q} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {Gear} from '../src/gear.js'
import {gripOffset} from '../src/food-props.js'
import {companionPose} from '../src/partner.js'
import {speak} from '../src/company.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Game} from '../src/game.js'
import {flat,world} from './fixture.mjs'

const actors=new Map()
async function rig(name,view){
  if(!actors.has(name)){
    const {self,createImageBitmap}=globalThis
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    try{
      const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
      const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
      const mesh=root.getObjectByProperty('isSkinnedMesh',true)
      actors.set(name,new Survivor(view,name,{root,mesh,animations}))
    }finally{
      if(self===undefined)delete globalThis.self
      else globalThis.self=self
      if(createImageBitmap===undefined)delete globalThis.createImageBitmap
      else globalThis.createImageBitmap=createImageBitmap
    }
  }
  const actor=actors.get(name)
  actor.view=view
  actor.reset()
  return actor
}
function street(){
  const tile=flat()
  tile.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  return tile
}
async function exchange(name='hiker',saved=null){
  const outfit=Object.keys(outfits).find(k=>k!==name)
  const opts={mode:'explore',testKit:false,outfit}
  const g=saved?new Game(saved,{...opts,saved}):world(opts,street())
  if(saved)g.integrate(street())
  g.readyAtSpawn(!!saved)
  const a=g.partner
  if(!saved){
    a.outfit=name
    a.yaw=Math.PI
    g.p=[a.p[0],a.p[1]+1.57]
    g.camYaw=g.yaw=0
    g.updateContext()
  }
  g.torch=false
  const gear=Object.assign(new Gear(),{root:new Scene(),rations:new Map()})
  const view={gear,scene:new Scene(),cam:{position:new V(.144,1.62,1.35)},settings:{motion:true},
    mat:new ShaderMaterial(),material:uniforms=>new ShaderMaterial({uniforms})}
  const actor=view.friend=await rig(name,view)
  const listener=view.player=await rig(outfit,view)
  function frame(dt=1/60,visible=true){
    listener.root.position.set(0,0,1.57)
    listener.root.visible=!g.talking
    listener.pose(g,g.time,dt)
    listener.root.updateMatrixWorld(true)
    actor.root.visible=visible
    if(visible){
      actor.root.position.set(0,0,0)
      actor.pose(companionPose(g,a),g.time,dt)
      actor.root.updateMatrixWorld(true)
    }
    gear.sync(view,g)
  }
  g.talking=true
  return {actor,listener,g,a,view,gear,frame}
}
function snapshot(actor){
  return [...actor.face.state,...actor.face.intent,...actor.head.quaternion,
    ...actor.driver.arms.flatMap(arm=>arm.hand.matrixWorld.elements)]
}
const near=(p,q,r=.0001)=>assert.ok(p.distanceTo(q)<r,'gap '+p.distanceTo(q))
for(const name of Object.keys(outfits))test(name+' looks toward the other face, then listens without replaying the speech loop',async()=>{
  const {actor,listener,view,g,frame}=await exchange(name)
  let jaw=0,hand=0
  const f=actor.face
  for(let i=0;i<130;i++){
    frame()
    jaw=Math.max(jaw,f.state.w)
    hand=Math.max(hand,f.conversation.hand)
    assert(listener.face.state.w<.001)
    assert(!listener.talk)
  }
  assert.equal(f.conversation.kind,'meet')
  assert.equal(actor.outfitMaterial.uniforms.reaction.value,f.intent)
  assert(f.intent.x>.4&&f.intent.y<0&&jaw>.5&&hand>.52)
  const q=new Q().setFromRotationMatrix(actor.head.matrixWorld).multiply(f.conversation.bind)
  const gaze=new V(f.state.y,f.state.z,11.7).applyQuaternion(q)
  const eyes=new V(0,.101,.142).applyQuaternion(q).add(actor.head.getWorldPosition(new V()))
  assert(gaze.angleTo(view.cam.position.clone().sub(eyes))<.065)
  const frozen=snapshot(actor)
  frame(0);frame(0)
  assert.deepEqual(snapshot(actor),frozen)
  const visit=f.conversation.phrases.map(p=>p.start)
  for(let i=0;i<395;i++)frame()
  assert(f.listening>.99&&f.state.w<.001&&actor.talk<.001)
  g.talking=false
  for(let i=0;i<36;i++)frame()
  view.settings.motion=false
  g.talking=true
  for(let i=0;i<100;i++){
    frame()
    assert(f.conversation.hand<.25)
  }
  assert.notDeepEqual(f.conversation.phrases.map(p=>p.start),visit)
  g.talking=false
  g.focus=true
  frame()
  assert(!listener.face.conversation.active)
})

test('a confirmed water gift animates once across holds, equipment changes, saved games and actor replacement',async()=>{
  const {actor,a,view,gear,g,frame}=await exchange('fisherman')
  for(let i=0;i<51;i++)frame()
  g.bag.water=0
  assert(!speak(g,'join'))
  frame()
  assert(!gear.water&&!actor.motion)
  g.bag.water=1
  g.serverReplica=true
  assert(speak(g,'join'))
  frame()
  assert(!gear.water&&!actor.motion&&!a.joined)
  g.serverReplica=false
  assert(speak(g,'join'))
  g.talking=false
  frame(0)
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  assert(saved.partner.gesture&&!saved.partner.conversation)
  const start=actor.motion.start
  for(let i=0;i<45;i++){
    a.gesture={...a.gesture}
    frame()
    assert.equal(actor.motion.start,start)
  }
  const {water}=gear
  assert(water.visible&&actor.grip.contact>.99)
  const rim=new V(0,gripOffset('water'),0).applyQuaternion(water.quaternion).add(water.position)
  near(rim,actor.grip.lipPosition)
  frame(0,false)
  assert(!water.visible)
  view.cam.position.z=4
  a.wardrobe=dress(16)
  frame(0)
  assert(water.visible)
  assert.equal(actor.motion.start,start)
  g.time+=3
  frame()
  assert(!water.visible&&!actor.motion&&!actor.grip.enabled)
  for(const who of ['fisherman','female-mechanic']){
    const restored=await exchange(who,structuredClone(saved))
    for(let i=0;i<113;i++)restored.frame()
    assert(!restored.gear.water&&!restored.actor.motion&&!restored.actor.grip.enabled)
    assert.equal(restored.actor.face.conversation.kind,'guide')
  }
})
test('rescue follows a real aid debit, keeps the roll in the hand and releases on interruption',async()=>{
  for(const hz of [30,60,120]){
    const {g,a,actor,frame,gear}=await exchange()
    Object.assign(a,{joined:true,follow:false,health:0})
    g.cache[a.id]={}
    g.bag.bandage=1
    for(let i=0;i<hz;i++)frame(1/hz)
    assert.equal(actor.face.conversation.kind,'hurt')
    assert(!gear.bandage)
    assert(speak(g,'aid'))
    assert.equal(a.health,48)
    assert(!g.bag.bandage)
    g.talking=false
    frame(0)
    const c=actor.face.conversation
    for(let i=0;i<.85*hz;i++)frame(1/hz)
    assert.equal(c.kind,'helped')
    assert(c.hand>.9&&actor.face.intent.y>.43&&gear.bandage.visible)
    const arm=actor.driver.arms[c.sign===1?0:1]
    near(c.bandage.palm.clone().applyMatrix4(arm.hand.matrixWorld),gear.bandage.position)
    if(hz===60){
      a.stagger=.38
      frame()
      assert(!gear.bandage.visible&&!c.active)
      a.stagger=0
    }
    for(let i=0;i<1.24*hz;i++)frame(1/hz)
    assert(!gear.bandage.visible&&!gear.water&&c.aid==null)
  }
})
