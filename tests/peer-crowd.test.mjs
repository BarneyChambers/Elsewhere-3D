import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Group,Scene,Vector4,ShaderMaterial} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {StreetActors} from '../src/street-actors.js'
import {world} from './fixture.mjs'
import {PeerPlayers} from '../src/peer-view.js'
import {PeerMotion,pose,trackPeer} from '../src/peer-motion.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {moves} from '../src/combat.js'

function scene(count){
  const g=world()
  g.p=[0,0];g.y=g.camYaw=0
  const view={scene:new Scene(),quality:0,origin:[0,0],settings:{},citizens:{},
    pos:([x,z],y,p)=>p.set(x,y,z)}
  let loads=0,disposed=0
  const players=new PeerPlayers(async()=>{
    loads++
    const root=new Group()
    return {root,mesh:new Group(),clips:{Interact:{}},pose(){},dispose(){root.removeFromParent();disposed++}}
  })
  g.peers=Array.from({length:count},(_,i)=>({
    role:'guest'+i,p:[(i%10)*.5,-1-Math.floor(i/10)],y:0,yaw:0,camYaw:.5,focus:true,pitch:.17,
    speed:3,velocity:[3,0],wear:[null,'ruck'],outfit:'hiker'}))
  const shadows=Array.from({length:10},()=>new Vector4(0,0,0,0))
  const sync=()=>{
    g.time+=1/60
    for(const shadow of shadows)shadow.w=0
    return players.sync(view,g,1/60,shadows)
  }
  const tick=async()=>{
    sync()
    for(const v of players.order)if(v.pending)await v.pending
  }
  return {g,view,players,sync,tick,counts:()=>({loads,disposed})}
}

test('199 remote players retain a visible fallback while rig decodes are staggered and bounded',async()=>{
  const {g,view,players,tick,counts}=scene(199)
  for(let n=0;n<60;n++){
    await tick()
    assert.ok(view.scene.children.length<=3)
    assert.equal(view.scene.children.length+players.distant.length,199)
    assert.ok(players.shadows<=3)
  }
  assert.deepEqual(counts(),{loads:3,disposed:0})
  assert.equal(players.distant.length,196)
  g.peers=[]
  await tick()
  assert.equal(players.entries.size,0)
  assert.equal(view.scene.children.length,0)
  assert.deepEqual(counts(),{loads:3,disposed:3})
})

test('batched peers retain aim, gesture and custom clothing on the real citizen palette',async()=>{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  const load=id=>new GLTFLoader().parseAsync(new Uint8Array(readFileSync('assets/characters/'+id+'.glb')).buffer,'')
  const [{animations},{scene:root}]=await Promise.all([load('hiker'),load('man-in-t-shirt')])
  const meshes=[]
  root.traverse(m=>{if(m.isSkinnedMesh)meshes.push(m)})
  const {view,g}=scene(1)
  view.player={clips:Object.fromEntries(animations.map(c=>[c.name,c]))}
  view.material=uniforms=>new ShaderMaterial({uniforms})
  const street=new StreetActors(view,[{root,mesh:meshes[0],meshes}])
  g.traffic=null
  const sample=g.peers[0],peers=[{sample,distance:4,phase:.33}]
  sample.kit=['fw003',null,null,'idle']
  sample.wardrobe=dress(1,31)
  street.sync(view,g,0,peers)
  const layer=street.fittings.cache.get('remote/'+sample.role).mesh
  const pose=layer.geometry.attributes.crossPose
  const aim=pose.getX(0)
  assert.ok(aim>0&&pose.getY(0)>0)
  assert.equal(street.bands[1].visible,false)
  sample.reach=['Interact']
  street.sync(view,g,0,peers)
  assert.notEqual(pose.getX(0),aim)
  delete sample.wardrobe
  street.sync(view,g,0,peers)
  assert.equal(layer.visible,false)
  // Clearing a custom outfit restores the peer's healthy starter body.
  // Check movement on the visible skin, including the seated transform.
  const restored=street.fittings.cache.get('remote/'+sample.role)
  assert(restored.mesh.visible&&restored.mesh!==layer)
  assert.equal(restored.state.stage,-1)
  assert.equal(street.bands[1].visible,false)
  const band=street.bands[1],m=restored.mesh.instanceMatrix.array
  assert.deepEqual([...band.instanceColor.array.slice(0,3)],[Math.fround(.86),1,1])
  delete sample.reach
  delete sample.kit
  sample.vault={progress:.25}
  street.sync(view,g,0,peers)
  const first=m[3]+m[7]
  sample.vault.progress=.7
  street.sync(view,g,0,peers)
  assert(m[3]+m[7]>first)
  const last=m[3]+m[7]
  delete sample.vault
  sample.seat={seat:{depth:.66,y:.46},phase:'idle',time:0,weight:1,depth:.78,across:0}
  street.sync(view,g,0,peers)
  assert(m[3]>last&&m[3]<band.material.uniforms.poses.value.image.height)
  assert(Math.abs(m[14]-sample.p[1]-.58)<1e-5)
  assert.equal(street.bands[1].count,1)
})

test('same-outfit changes in priority recycle already decoded rigs',async()=>{
  const {g,players,tick,counts}=scene(10)
  for(let i=0;i<20;i++)await tick()
  assert.equal(counts().loads,3)
  for(let round=0;round<8;round++){
    for(let i=0;i<10;i++)g.peers[i].p=[0,-1-(i+round)%10]
    for(let frame=0;frame<30;frame++)await tick()
  }
  assert.equal(counts().loads,3)
  assert.ok(players.reused>=6)
})

test('separate camera and strafe, bare hands, reaching a latch, clothing and stagger drive the remote rig',async()=>{
  const {g,players,tick}=scene(1)
  const p=g.peers[0]
  await tick()
  p.fist=['jab',.21]
  await tick()
  const s=players.entries.get(p.role).pose
  assert.equal(s.melee.active.move,moves.jab)
  assert.deepEqual(s.velocity,[3,0]);assert.equal(s.camYaw,.5);assert.equal(s.yaw,0)
  assert.equal(s.equip.back,'ruck')
  p.fist=null;p.reach=['Interact',[2,1,-3],.42,.98,true]
  await tick()
  assert.equal(s.gesture.name,'Interact')
  assert.deepEqual(s.interaction.target,{p:[2,-3],y:1})
  const gesture=s.gesture
  await tick()
  assert.equal(s.gesture,gesture)
  p.reach=null;p.stagger=.43
  await tick()
  assert.equal(s.stagger,.43)
  assert.equal(s.interaction,null)
})

test('automatic graphics preserve the selected voice budget for nearby shots and blast warnings',async()=>{
  for(const quality of [0,2]){
    const {g,view,tick}=scene(2),sounds=[]
    view.settings.quality=quality
    view.quality=0
    g.sound=id=>sounds.push(id)
    g.peers[0].events=Array.from({length:4},(_,i)=>[i+1,100,'shot','fw003',i+1,'air'])
    g.peers[1].events=[[1,100,'blast',[2,1,-7],9,1,0,false]]
    await tick()
    await tick()
    const expected=Array(4).fill('fw003')
    if(quality===2)expected.push('boom')
    assert.deepEqual(sounds,expected)
  }
})

test('rapid fire and blast cues play once on a repeated draw, in independent world coordinates',async()=>{
  const {g,view,players,tick}=scene(2),sounds=[]
  g.sound=(id,p)=>sounds.push([id,p])
  g.camYaw=.42
  await tick()
  g.peers[0].events=[[1,100,'shot','fw003',2,'actor',[3,1,-4]],[2,100,'blast',[2,1,-7],9,1,0,false]]
  g.peers[1].events=[[1,100,'shot','fw003',1,'wall',[8,1,-4]]]
  await tick()
  await tick()
  assert.equal(players.bursts.length,2)
  assert.equal(g.effects.blasts.length,1)
  assert.equal(sounds.length,3)
  assert.equal(g.camYaw,.42)
  assert.equal(g.shotFX,null)
  const puffs=[],plumes={puff:(...args)=>puffs.push(args),ribbon(){}}
  view.origin=[128,-128]
  players.drawBursts(plumes,view,g)
  assert.equal(puffs.length,4)
  assert.equal(puffs[1][0],3-128)
  assert.equal(puffs[1][2],-4+128)
  for(let i=0;i<20;i++)await tick()
  assert.equal(players.bursts.length,0)
})

test('a skipped wardrobe delta preserves visible clothes, null explicitly removes them',()=>{
  const g=world()
  g.wardrobe=dress(1,31)
  const motion=new PeerMotion()
  const src={...pose(g,false,true),seq:1}
  motion.add(src,0)
  g.time+=.1
  const next={...pose(g,false,true),seq:2}
  delete next.appearance
  motion.add(next,100)
  assert.deepEqual(motion.sample(210).wardrobe,g.wardrobe)
  delete g.wardrobe
  g.time+=.1
  motion.add({...pose(g,false,true),seq:3},200)
  assert.equal(motion.sample(310).wardrobe,undefined)
})

test('the action tail stays bounded under a long burst and emits no repeats after playback',()=>{
  const g=world(),motion=new PeerMotion()
  let count=0
  for(let n=0;n<1800;n++){
    g.time=n/30
    if(n%3===0)g.shotFX={time:g.time,id:'fw003',serial:++count}
    if(n%10===0)g.gesture={name:'Interact',length:.8}
    assert.ok(trackPeer(g).length<=24)
    if(n%3===0)motion.add({...pose(g,false,true),seq:n},1000*g.time)
  }
  assert.ok(motion.pending.length<=32)
  const events=motion.sample(g.time*1000+160).events
  assert.ok(events.length>0&&events.length<=24)
  assert.equal(motion.sample(g.time*1000+170).events.length,0)
})
