import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Texture,ShaderMaterial,Vector3} from 'three'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {terrainTarget} from '../src/human/terrain.js'
import {Survivor} from '../src/survivor.js'
import {equipHuman} from '../src/human/persistence.js'
import {onStair,stairHeight} from '../src/stairs.js'
import {GRID,SIZE} from '../src/geo.js'
import {world,flat,input} from './fixture.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const library=await createLibrary(read,async()=>new Texture())
after(()=>library.dispose())
const grade=(x,z)=>.095*x-.116*z
const stairs={id:'home',p:[0,0],u:[0,-1],v:[1,0],y:0,levels:3,rise:3.3,steps:9,half:1.383,run:9*.263,length:9*.263+1.42}

async function create(t,rig,height,steps=false,feet='shoes'){
  const {scene:root,mesh,animations}=await motionReference(rig)
  const view={settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})}
  const actor=view.player=new Survivor(view,rig,{root,mesh,animations})
  t.after(()=>actor.dispose())
  actor.humanAssets=library
  const tile=flat()
  if(!steps)for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)
    tile.heights[j*(GRID+1)+i]=grade(SIZE*(i/GRID-.5),SIZE*(j/GRID-.5))
  const g=world({mode:'explore',outfit:rig,testKit:false},tile)
  const p=generateAppearance(992,'Builder')
  p.morphs.height=height
  p.style.feet=feet
  equipHuman(g,encodeAppearance(p))
  actor.reset()
  if(steps)g.room={stairs,y:0}
  return {actor,g}
}

// Independently sample the rendered skin and clothing through Three's full
// skinning palette. Cross a floating origin repeatedly during each trial.
const samples=new WeakMap(),point=new Vector3()
function frame(actor,g,i){
  const offset=i%13<4?128:0
  actor.root.position.set(g.p[0]+offset,g.y,g.p[1])
  actor.pose(g,g.time,1/30)
  actor.root.updateMatrixWorld(true)
  const a=actor.humanAvatar,{pose}=a
  const result=pose.limbs.map(({thigh,calf,foot,toe})=>{
    for(const [p,c] of [[thigh,calf],[calf,foot],[foot,toe]])
      assert.ok(Math.abs(c.point.distanceTo(p.point)-c.offset.length())<1e-6)
    const ankle=new Vector3().setFromMatrixPosition(foot.bone.matrixWorld)
    ankle.x-=offset
    return {ankle,gap:Infinity}
  })
  for(const mesh of [a.body,a.outfit.group.getObjectByName('HM08 cloth')]){
    const {index,attributes,drawRange}=mesh.geometry
    let ids=samples.get(mesh)
    if(!ids){
      ids=[...new Set(index.array.subarray(0,drawRange.count))].filter(i=>
        attributes.position.getY(i)<pose.minY+pose.height*.085)
      samples.set(mesh,ids)
    }
    for(const id of ids){
      const foot=result[attributes.position.getX(id)>0?0:1]
      mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld)
      point.x-=offset
      const floor=g.room?stairHeight(stairs,[point.x,point.z],g.y,true):grade(point.x,point.z)
      foot.gap=Math.min(foot.gap,point.y-floor)
    }
  }
  return result
}

function checkPlant(planted,j,{ankle,gap}){
  const first=planted[j]??=ankle
  const drift=Math.hypot(first.x-ankle.x,first.z-ankle.z)
  assert.ok(drift<.001&&gap>-.001&&gap<.014,JSON.stringify({j,drift,gap}))
}

for(const [rig,height,shoe] of [['hiker',0,'boots'],['female-mechanic',1,'shoes']]){
  test(rig+' anchors both feet on a grade through a crouch and lifts them in a pivot',async t=>{
    const {actor,g}=await create(t,rig,height,false,shoe)
    const planted=[],peak=[0,0]
    for(let i=0;i<84;i++){
      g.crouch=i>12&&i<37
      g.focus=i>35
      if(i>52)g.camYaw=Math.PI-.0001
      g.update(1/30,input)
      const feet=frame(actor,g,i)
      assert.ok(actor.humanPose.terrain)
      for(const [j,b] of feet.entries()){
        assert.ok(b.gap>-.002)
        if(i>=4&&i<=47)checkPlant(planted,j,b)
        if(i>52)peak[j]=Math.max(peak[j],b.gap)
      }
    }
    assert.ok(peak.every(h=>h>.04))
  })

  for(const dir of [1,-1])test(rig+' crosses individual treads '+(dir>0?'uphill':'downhill'),async t=>{
    const {actor,g}=await create(t,rig,height,true,shoe)
    const speed=1.27,side=.324,planted=[],steps=new Set()
    g.focus=true
    g.yaw=g.camYaw=dir>0?0:Math.PI
    g.speed=Math.hypot(speed,speed*side)
    g.velocity=[dir*speed*side,-dir*speed]
    let peak=0,lastHip
    for(let i=0;i<72;i++){
      const time=i/30,x=dir>0?-.41+time*speed:stairs.run+.41-time*speed
      g.time=10+time
      g.p=onStair(stairs,x,.691+side*(x-1.19))
      g.y=stairHeight(stairs,g.p,0)-dir*.023
      const u=x/.263-.5,step=Math.round(u)
      const bearing=time<.59||time>1.965||Math.abs(u-step)>=.43?-1:step%2
      const feet=frame(actor,g,i),a=actor.humanAvatar
      const hip=a.pose.at.pelvis.point.y+a.root.position.y
      if(lastHip!==undefined)assert.ok(Math.abs(hip-lastHip)<.08)
      assert.ok(a.root.position.y+a.pose.minY>-.06)
      lastHip=hip
      for(const [j,b] of feet.entries()){
        assert.ok(b.gap>-.002,JSON.stringify({i,j,gap:b.gap}))
        peak=Math.max(peak,b.gap)
        if(j!==bearing){planted[j]=null;continue}
        assert.ok(actor.feet.legs[j].tread.edge>0)
        steps.add(step)
        checkPlant(planted,j,b)
      }
    }
    assert.ok(peak>.2&&steps.size>=6)
  })
}

test('barefoot running retains swing and jump lift and rejects stale contacts',async t=>{
  const {actor,g}=await create(t,'hiker',0,false,'none')
  let lift=0,swing=0
  for(let i=0;i<40;i++){
    g.update(1/30,{...input,w:true,run:true,jump:i===12})
    const [l,r]=frame(actor,g,i)
    if(g.air){
      assert.equal(actor.humanPose.terrain,null)
      assert.equal(actor.humanPose.ground,false)
      lift=Math.max(lift,Math.min(l.gap,r.gap))
    }else{
      assert.ok(actor.humanPose.terrain)
      swing=Math.max(swing,l.gap,r.gap)
    }
  }
  assert.ok(lift>.25&&swing>.12)
  const leg=actor.feet.legs[0]
  leg.target.x+=128
  assert.equal(terrainTarget(actor,actor.humanAvatar,g),undefined)
  leg.target.x=NaN
  assert.equal(terrainTarget(actor,actor.humanAvatar,g),undefined)
})

test('short strides release at toe-off without forcing the hips down at a sprint',async t=>{
  const {actor,g}=await create(t,'female-mechanic',0)
  actor.view.settings.quality=0
  let lastHip
  for(let i=0;i<54;i++){
    g.update(1/30,i<5?input:{...input,w:true,run:true})
    const feet=frame(actor,g,i),a=actor.humanAvatar
    assert.equal(a.lod,1)
    const hip=a.pose.at.pelvis.point.y+a.root.position.y
    if(lastHip!==undefined)assert.ok(Math.abs(hip-lastHip)<.065)
    lastHip=hip
    for(const b of feet)assert.ok(b.gap>-.002)
  }
})

test('wide idle in the equipment preview keeps both soles on a flat floor',async t=>{
  for(const h of [0,1]){
    const {actor,g}=await create(t,'hiker',h)
    frame(actor,g,0)
    const a=actor.humanAvatar,clip=actor.clips.Idle_Loop
    actor.mixer.stopAllAction()
    actor.mixer.clipAction(clip).reset().play()
    actor.mixer.setTime(.26*clip.duration)
    a.update(.26*clip.duration)
    assert.equal(a.motion.terrain,undefined)
    const [left,right]=a.pose.limbs
    const span=(left.foot.point.x-right.foot.point.x)/a.pose.height
    assert.ok(span>.19&&span<.27)
    a.soles.scan()
    for(const ground of a.soles.heights)assert.ok(Math.abs(ground+a.root.position.y)<.003)
  }
})
