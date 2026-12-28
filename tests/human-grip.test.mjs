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
import {selectGun} from '../src/field-state.js'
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
    let released=0
    for(const m of arms){
      assert.equal(m.skeleton,avatar.pose.skeleton)
      assert.ok(m.geometry.index.count)
      m.geometry.addEventListener('dispose',()=>released++)
    }
    eye.attach(actor)
    assert.equal(released,0)
    delete g.equip.hands
    aim(actor,g,'warden',.75)
    eye.attach(actor)
    assert.equal(released,arms.length)
    assert.ok(!eye.scene.getObjectByName('HM08 worn gear'))
    assert.ok(eye.scene.getObjectByName('HM08 body'))
    actor.dispose()
    assert.equal(eye.scene.children.length,0)
  }finally{library.dispose()}
})
