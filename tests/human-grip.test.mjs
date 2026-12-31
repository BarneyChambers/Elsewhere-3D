import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ShaderMaterial,Texture,Vector3} from 'three'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {Survivor} from '../src/survivor.js'
import {equipHuman} from '../src/human/persistence.js'
import {selectGun,reloadField,updateField} from '../src/field-state.js'
import {world} from './fixture.mjs'

const V=Vector3
const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
async function fighter(rig,library){
  const {scene:root,mesh,animations}=await motionReference(rig)
  const view={settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})}
  const actor=view.player=new Survivor(view,rig,{root,mesh,animations})
  actor.humanAssets=library
  return actor
}
function aim(actor,g,id,height){
  const person=generateAppearance(992,'Builder')
  person.morphs.height=height
  equipHuman(g,encodeAppearance(person))
  assert.ok(selectGun(g,id))
  g.focus=true;g.pitch=.08;g.camYaw=g.yaw=.73
  actor.reset()
  actor.root.position.set(1.56,12.3,-4.2)
  for(let i=0;i<7;i++){
    const dt=i?.06:.64
    g.time+=dt
    actor.pose(g,g.time,dt)
    actor.root.updateMatrixWorld(true)
  }
  return actor.humanAvatar
}
const pos=bone=>bone.getWorldPosition(new V())
function checkHands(actor,id,h){
  const {pose,body}=actor.humanAvatar,base=actor.blade?actor.fight.weapon:actor.fieldPose
  const shift=actor.humanPropOffset??new V()
  const message=actor.name+' '+id+' height '+h
  for(const {hand,arm,fore} of pose.limbs){
    const old=pos(hand.src).add(shift)
    assert.ok(pos(hand.bone).distanceTo(old)<.055,message+' wrist reach '+pos(hand.bone).distanceTo(old))
    assert.ok(Math.abs(pos(arm.bone).distanceTo(pos(fore.bone))-fore.offset.length())<1e-5)
    assert.ok(Math.abs(pos(fore.bone).distanceTo(pos(hand.bone))-hand.offset.length())<1e-5)
  }
  // Measure actual deformed finger vertices around the grip, independent
  // of the wrist reach test and of the source mesh's invisible hands.
  const {skinIndex}=body.geometry.attributes
  const fingers=pose.nodes.map(j=>/^(thumb|index|middle|ring|pinky)_\d+_r$/.test(j.name))
  const q=base.rotation.clone().invert(),p=new V()
  let close=0
  for(let i=0;i<skinIndex.count;i++){
    if(!fingers[skinIndex.getX(i)])continue
    body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld).sub(base.position).sub(shift).applyQuaternion(q)
    if(Math.abs(p.x)<.034&&Math.abs(p.z)<.033&&p.y>-.084&&p.y<.025)close++
  }
  assert.ok(close>4,message+' has '+close+' fingers near the prop')
  if(id==='courier'||id==='warden'){
    const local=name=>pos(pose.at[name].bone).sub(base.position).sub(shift).applyQuaternion(q)
    const thumb=local('thumb_03_r')
    const support=local('middle_01_l')
    assert.ok(thumb.y<.022,message+' thumb hides the rear of the receiver '+thumb.y)
    if(id==='courier'){
      assert.ok(support.x<.065&&support.x>.012,message+' pistol support '+support.x)
    }else{
      assert.ok(Math.abs(support.z-.231)<.026,message+' forearm support '+support.z)
    }
  }
  if(id==='courier'){
    // A fingertip crossing the back plane is visible through the handle
    // in the eye pass. Probe the real skinned surface of both hands.
    const digit=pose.nodes.map(j=>/^(thumb|index|middle|ring|pinky)_/.test(j.name))
    const tip=pose.nodes.map(j=>j.name.includes('_03_'))
    let deep=0,through=0,total=0
    for(let i=0;i<skinIndex.count;i++){
      if(!digit[skinIndex.getX(i)])continue
      body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld).sub(base.position).sub(shift).applyQuaternion(q)
      total++
      if(p.y>-.072&&p.y<.022&&Math.abs(p.x)<.015&&p.z<.003){
        // The heel of the palm rests behind the prop by design.
        if(p.z<-.044){if(tip[skinIndex.getX(i)])through++}
        else deep++
      }
    }
    assert.ok(through===0,message+' fingers behind the grip '+through)
    assert.ok(deep<total*.018,message+' finger samples inside '+deep+' of '+total)
  }
  const head=pos(pose.at.head.bone),height=head.y-base.position.y-shift.y
  assert.ok(height>-.14&&height<.48,message+' head to held item height '+height)
}
test('both hands and the visible prop stay together as adult height varies, including under a nonzero world transform',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  try{
    for(const rig of ['hiker','female-mechanic','fisherman']){
      const actor=await fighter(rig,library),g=world({mode:'explore',outfit:rig})
      try{
        for(const id of ['courier','warden','fw125'])for(const h of [0,.5,1]){
          aim(actor,g,id,h)
          checkHands(actor,id,h)
        }
      }finally{actor.dispose()}
    }
  }finally{library.dispose()}
})

// Probe the clothed actor after both stages of IK. The source rig's palm
// socket alone can be correct with a visible thumb hanging off the shaft.
test('the frying pan and sledgehammer stay inside closed fitted hands through a strike',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  const actor=await fighter('hiker',library),g=world({mode:'explore',outfit:'hiker'})
  try{
    for(const id of ['fw149','fw125']){
      const {body,pose}=aim(actor,g,id,.5)
      const weapon=actor.fight.weapon
      g.focus=false
      g.melee.start(g)
      const strike=g.melee.active
      for(const t of [0,.48,1,1.3,1.9]){
        strike.age=t<1?t*strike.move.hit:strike.move.hit+(t-1)*(strike.move.end-strike.move.hit)
        g.time+=1/60
        actor.pose(g,g.time,1/60)
        actor.root.updateMatrixWorld(true)
        const q=weapon.rotation.clone().invert()
        const local=p=>p.sub(weapon.position).sub(actor.humanPropOffset).applyQuaternion(q)
        const {skinIndex}=body.geometry.attributes
        for(const side of id==='fw149'?['r']:['r','l']){
          const offset=side==='l'?.222:0,radius=id==='fw149'?.017:.019
          const finger=pose.nodes.map(j=>j.name.endsWith('_'+side)&&j.name.match(/^(thumb|index|middle|ring|pinky)_/)?.[1])
          const closest=new Map(),p=new V()
          let inside=0,total=0
          for(let i=0;i<skinIndex.count;i++){
            const digit=finger[skinIndex.getX(i)]
            if(!digit)continue
            local(body.getVertexPosition(i,p).applyMatrix4(body.matrixWorld))
            if(Math.abs(p.z-offset)>.063)continue
            const r=Math.hypot(p.x,p.y)
            if(r<radius-.005)inside++
            total++
            closest.set(digit,Math.min(r,closest.get(digit)??Infinity))
          }
          const tag=id+' '+side+' phase '+t
          assert.equal(closest.size,5,tag)
          for(const [digit,r] of closest)assert.ok(r<radius+.01,tag+' '+digit+' misses grip at '+r)
          assert.ok(inside<.025*total,tag+' buried finger samples '+inside+'/'+total)
        }
      }
      g.melee.reset(g)
    }
  }finally{actor.dispose();library.dispose()}
})

test('long handles do not flip the palm or sleeve on a backhand or its recovery',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  const actor=await fighter('hiker',library),g=world({mode:'explore',outfit:'hiker'})
  try{
    for(const id of ['fw122','fw125']){
      const {pose}=aim(actor,g,id,.5)
      g.focus=false
      const dt=1/60
      for(let i=0;i<24;i++){g.time+=dt;actor.pose(g,g.time,dt)}
      const joints=pose.limbs.flatMap(({hand,fore})=>[hand,fore])
      const last=joints.map(j=>j.rotation.clone())
      g.melee.linkUntil=g.time+.1
      g.melee.index=1
      g.melee.start(g)
      const swing=g.melee.active
      assert.equal(swing.kind,'return')
      for(let age=0;age<swing.move.end;age+=dt){
        swing.age=age
        g.time+=dt
        actor.pose(g,g.time,dt)
        joints.forEach((j,i)=>{
          assert.ok(last[i].angleTo(j.rotation)<.95,id+' '+j.name+' at '+age)
          last[i].copy(j.rotation)
        })
      }
      g.melee.reset(g)
    }
  }finally{actor.dispose();library.dispose()}
})

test('a tall survivor reaches a nearby target without folding the wrist under the handle',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  const actor=await fighter('hiker',library),g=world({mode:'explore',outfit:'hiker'})
  const person=generateAppearance(992,'Builder')
  person.morphs.height=.88
  equipHuman(g,encodeAppearance(person))
  const dt=1/60
  try{
    for(const id of ['fw142','fw143','fw125','fw149']){
      assert.ok(selectGun(g,id))
      actor.reset()
      for(let i=0;i<18;i++){g.time+=dt;actor.pose(g,g.time,dt)}
      const {at}=actor.humanAvatar.pose
      g.melee.linkUntil=g.time+.1
      g.melee.index=id==='fw142'||id==='fw125'?2:0
      g.melee.start(g)
      const swing=g.melee.active
      swing.point={p:[0,-1.13],y:1.21}
      for(let age=0;age<swing.move.end;age+=dt){
        swing.age=age
        g.time+=dt
        actor.pose(g,g.time,dt)
        actor.root.updateMatrixWorld(true)
        const wrist=pos(at.hand_r.bone)
        const fore=wrist.clone().sub(pos(at.lowerarm_r.bone))
        const palm=pos(at.middle_01_r.bone).sub(wrist)
        const flex=fore.angleTo(palm)
        assert.ok(flex<(id==='fw149'?1.1:1.5),id+' folds through '+flex+' rad at '+age)
      }
      g.melee.reset(g)
    }
  }finally{actor.dispose();library.dispose()}
})

test('fitted hands leave the prop on reload and settle on their original contacts',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  const actor=await fighter('hiker',library),g=world({mode:'explore',outfit:'hiker'})
  try{
    for(const id of ['courier','warden'])for(const h of [0,.5,1]){
      const {pose}=aim(actor,g,id,h)
      const support=()=>{
        const {position,rotation}=actor.fieldPose
        return pos(pose.at.middle_01_l.bone).sub(position).sub(actor.humanPropOffset).applyQuaternion(rotation.clone().invert())
      }
      const rest=support()
      g.loaded[id]=0
      assert.ok(reloadField(g))
      const dt=g.reload.length/24
      let travel=0
      for(let i=0;i<29;i++){
        g.time+=dt
        updateField(g,dt,{})
        actor.pose(g,g.time,dt)
        actor.root.updateMatrixWorld(true)
        travel=Math.max(travel,support().distanceTo(rest))
        if(id==='courier'){
          const {position,rotation}=actor.fieldPose
          const palm=pos(pose.at.middle_01_r.bone).sub(position).sub(actor.humanPropOffset)
          palm.applyQuaternion(rotation.clone().invert())
          assert.ok(palm.distanceTo(new V(-.043,-.023,-.002))<.016,'sidearm hand releases its grip')
        }
      }
      assert.ok(travel>.12,id+' support hand travelled '+travel)
      assert.ok(g.loaded[id]>0&&!g.reload)
      assert.ok(support().distanceTo(rest)<.01,id+' returned within 10 mm')
      checkHands(actor,id,h)
    }
  }finally{actor.dispose();library.dispose()}
})

test('first-person clothing, gloves and bare arms all share the new palette, then retire after refitting',async()=>{
  const library=await createLibrary(read,async()=>new Texture())
  const actor=await fighter('hiker',library),g=world({mode:'explore',outfit:'hiker'})
  const {EyeView}=await import('../src/eye-view.js')
  const eye=new EyeView()
  actor.view.eyeView=eye
  try{
    g.equip.hands='gloves'
    const avatar=aim(actor,g,'warden',.25)
    eye.attach(actor)
    const arms=eye.scene.children.filter(o=>o.isSkinnedMesh)
    assert.ok(arms.length>=2)
    assert.ok(arms.some(m=>m.name==='HM08 worn gear'))
    let released=0,materials=0,bent=0,still=0
    for(const m of arms){
      assert.equal(m.skeleton,avatar.pose.skeleton)
      assert.ok(m.geometry.index.count)
      const drop=m.geometry.getAttribute('sleeveDrop')
      assert.ok(drop,'each visible sleeve uses the same camera correction')
      for(const i of m.geometry.index.array){
        const w=drop.getX(i)
        if(w>.9)bent++
        if(w===0)still++
      }
      const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:''}
      m.material.onBeforeCompile(shader)
      assert.match(shader.vertexShader,/mvPosition.xyz.*sleeveDrop/)
      assert.equal(shader.uniforms.hmSleeve,eye.sleeve)
      m.material.addEventListener('dispose',()=>materials++)
      m.geometry.addEventListener('dispose',()=>released++)
    }
    assert.ok(still>500&&bent>100)
    eye.attach(actor)
    assert.equal(released,0)
    delete g.equip.hands
    aim(actor,g,'warden',.75)
    eye.attach(actor)
    assert.equal(released,arms.length)
    assert.equal(materials,arms.length)
    assert.ok(!eye.scene.getObjectByName('HM08 worn gear'))
    assert.ok(eye.scene.getObjectByName('HM08 body'))
    actor.dispose()
    assert.equal(eye.scene.children.length,0)
  }finally{library.dispose()}
})
