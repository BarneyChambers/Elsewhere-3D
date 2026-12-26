import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4,Quaternion,Vector3 as V} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {bake,FRAMES,library,rows,slotStart,stanceKeys} from '../src/crowd.js'
import {bodyGeometry} from '../src/infected-body.js'
import {infectedFemale} from '../src/infected-identity.js'
import {chaseBlend,chooseCue,gait,gaitSlot,motionTrack,reachPair,restPhase,shuffle,strideRate,strides,transitionPose} from '../src/infected-motion.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {TAU} from '../src/geo.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const keys=Array.from({length:FRAMES},(_,k)=>k)
const sides=['Left','Right']
const range=a=>Math.max(...a)-Math.min(...a)

test('idles mix slow slumps and quick glances reproducibly per infected',()=>{
  const rates=keys.map(k=>{
    const id='platform/'+k
    const rate=motionTrack({id}).idleRate
    assert.equal(rate,motionTrack({id}).idleRate)
    return rate
  })
  assert(Math.min(...rates)<.18&&Math.max(...rates)>.33)
  assert(rates.every(r=>r>=.16&&r<=.38))
})

test('a simultaneous obstruction spreads the first and second recovery steps over the crowd',()=>{
  const first=new Set(),second=new Set(),poses=new Set()
  for(let i=0;i<120;i++){
    const id='rail/'+i,track=motionTrack({id})
    let initial=0
    poses.add(Math.floor(restPhase(track,0)*FRAMES))
    for(let j=0;j<=120;j++){
      const t=j/60
      const cue=chooseCue(Object.freeze({speed:0,hp:1,stuck:t}),track,t)
      if(!cue)continue
      assert(cue===shuffle||cue===shuffle+1)
      if(!initial){first.add(j);initial=cue}
      else if(cue!==initial){second.add(j);break}
    }
    assert.equal(restPhase(track,17.1),restPhase(motionTrack({id}),17.1))
  }
  assert(poses.size>29&&first.size>=12&&second.size>=20)
})

test('close-up motion matches distance through both gait boundaries in both directions',()=>{
  for(const style of [0,1,2])for(const descending of [false,true]){
    let previous=descending?3:1
    for(let j=0;j<=500;j++){
      const speed=.72+(descending?500-j:j)/100
      const clip=gait(speed,previous),f=(j*.037)%1
      const start=rows*3+slotStart(gaitSlot(style,clip))
      const track={clip,f,start,source:previous,since:clip===previous?-1:0,duration:.149}
      const z={speed,phase:f*TAU}
      transitionPose(track,z,0,0)
      const other=clip+Math.sign(chaseBlend(speed)-clip)
      assert(Math.abs(clip+track.dominant-chaseBlend(speed))<=.5)
      if(track.blend){
        const row=rows*3+slotStart(gaitSlot(style,other))+f*FRAMES
        assert.equal(track.from+track.fromFraction,Math.fround(row))
      }
      const stride=(1-track.blend)*strides[clip]+track.blend*strides[other]
      assert(Math.abs(stride*strideRate(speed)-TAU)<1e-6)
      transitionPose(track,z,0,2)
      assert.equal(track.blend,0)
      assert.equal(track.dominant,0)
      previous=clip
    }
  }
})

async function sample(model){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+library[model]+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true),sk=mesh.skeleton
  const bone=Object.fromEntries(sk.bones.map((b,i)=>[b.name,i]))
  const bind=sk.boneInverses.map(m=>new V().setFromMatrixPosition(m.clone().invert()))
  const data=new Float32Array(rows*sk.bones.length*16)
  // The studio reuses the live baker, starting each individual rig at row 0.
  bake({mesh,root,animations},model,data,0)
  assert(data.every(Number.isFinite))
  const frames=(slot,count=FRAMES)=>Array.from({length:count},(_,k)=>{
    const matrices=sk.bones.map((b,j)=>new Matrix4().fromArray(data,((slotStart(slot)+k)*sk.bones.length+j)*16))
    return {
      matrices,
      position:name=>bind[bone[name]].clone().applyMatrix4(matrices[bone[name]]),
      rotation:name=>new Quaternion().setFromRotationMatrix(matrices[bone[name]])
    }
  })
  return {sk,frames}
}

// Check actual skinning of both the fallback tread and a modular wardrobe
// shoe. The ankle joint alone cannot distinguish heel strike from toe-off.
function soles(geometry){
  const {position,rigJoints}=geometry.attributes
  const feet=[[],[]]
  for(let i=0;i<position.count;i++){
    const v=new V().fromBufferAttribute(position,i)
    if(v.y<.025)feet[v.x>0?0:1].push({v,heel:rigJoints.getX(i),toe:rigJoints.getY(i),w:rigJoints.getZ(i)})
  }
  return (poses,side,travel)=>{
    const samples=poses.map(({matrices:m})=>feet[side].map(({v,heel,toe,w})=>
      v.clone().applyMatrix4(m[heel]).lerp(v.clone().applyMatrix4(m[toe]),w)))
    return samples.map((points,k)=>{
      const prior=samples[(k+samples.length-1)%samples.length]
      for(const [i,p] of points.entries()){
        const q=prior[i]
        if(travel&&Math.max(p.y,q.y)<.018)assert(Math.hypot(p.x-q.x,p.z-q.z+travel)<.011,
          sides[side]+' tread slipped between loaded keys at '+k)
      }
      return Math.min(...points.map(p=>p.y))
    })
  }
}

for(const [model,name] of library.entries()){
  test(name+' keeps a crooked reach through the walk and one head drop per stride',async()=>{
    const {frames}=await sample(model)
    const chin=p=>new V(0,0,1).applyQuaternion(p.rotation('Head')).y
    const idle=frames(0)
    const hand=sides[model%2?0:1]+'Hand'
    assert(Math.max(...idle.map(p=>p.position(hand).z))>.27,name+' idle never feels forward')
    assert(idle[9].position(hand).distanceTo(idle[27].position(hand))>.29)
    const atRest=p=>p.matrices.every((m,j)=>m.elements.every((v,k)=>
      Math.abs(v-idle[0].matrices[j].elements[k])<.00001))
    assert(atRest(idle[18]),name+' gestures disagree at the idle seam')
    for(const slot of [4,5,13,15,16,17,18,19,20]){
      const poses=frames(slot,slot===13?8:slot<13?37:19)
      if(slot!==13)assert(atRest(poses[0])&&atRest(poses.at(-1)),name+' visible cue seam '+slot)
      for(const [i,side] of sides.entries()){
        const ankle=side+'Foot',wrist=side+'Hand'
        const travel=poses.map(p=>p.position(ankle).distanceTo(idle[0].position(ankle)))
        if(slot===shuffle+i)assert(Math.max(...travel)>.086)
        else assert(Math.max(...travel)<.001,name+' drifting support in '+slot)
        for(let k=1;k<poses.length;k++){
          const p=poses[k],q=poses[k-1]
          assert(p.position(wrist).distanceTo(q.position(wrist))<.255,name+' abrupt reach in '+slot)
          assert(p.rotation(wrist).angleTo(q.rotation(wrist))<.69,name+' wrist flip in '+slot)
        }
      }
    }
    for(const style of [0,1,2]){
      const walk=frames(gaitSlot(style,1))
      const ahead=walk.map(p=>Math.max(p.position('LeftHand').z,p.position('RightHand').z))
      assert(Math.min(...ahead)>.24,name+' arms both fell behind the shuffle')
      for(const clip of [1,2,3]){
        const stride=frames(gaitSlot(style,clip))
        const dips=stride.map(chin)
        assert(range(dips)>.28,name+' missing head recoil')
        // One bad step, then one recovery. Never snap across the loop seam.
        const next=i=>(i+1)%FRAMES
        assert.equal(dips.filter((v,i)=>v<-.25&&dips[next(i)]>=-.25).length,1)
        assert(stride.every((p,i)=>p.rotation('Head').angleTo(stride[next(i)].rotation('Head'))<.22))
      }
    }
    for(const [i,side] of sides.entries()){
      const reach=frames(reachPair+i),joint=side+'Hand'
      const hit=reach[10].position(joint)
      assert(hit.z-reach[10].position('Head').z>.37,name+' weak strike')
      assert(hit.z-reach[5].position(joint).z>.28,name+' missing wind-up')
    }
  })

  test(name+' pursues with readable hands, stable contacts and bounded flight',async()=>{
    const {sk,frames}=await sample(model)
    const boots=soles(bodyGeometry(sk,model,0))
    const shoes=soles(outfitMesh(sk,model,dress(1,182,3)))
    const uniforms=[0,1,2].map(lod=>soles(outfitMesh(sk,model,dress(1,182,3),{
      lod,crowd:true,female:infectedFemale(model)
    })))
    for(const style of [0,1,2]){
      const walk=frames(gaitSlot(style,1))
      for(const tread of [boots,...uniforms]){
        const floor=sides.map((_,i)=>tread(walk,i,strides[1]/FRAMES))
        assert(floor[0].every((v,k)=>Math.abs(Math.min(v,floor[1][k]))<.019),name+' missed walk support')
        for(const foot of floor)assert(range(foot)>.042,name+' no swing')
      }
    }
    for(const style of [0,1,2])for(const clip of [2,3]){
      const slot=gaitSlot(style,clip),poses=frames(slot)
      const label=name+' slot '+slot,head=poses.map(p=>p.position('Head'))
      const height=[],reach=[],floor=[]
      for(const [i,side] of sides.entries()){
        const hands=poses.map(p=>p.position(side+'Hand'))
        const tread=boots(poses,i,strides[clip]/FRAMES),shoe=shoes(poses,i)
        for(const uniform of uniforms)assert(Math.abs(Math.min(...uniform(poses,i,strides[clip]/FRAMES)))<.016,label+' fitted shoe')
        floor.push(tread)
        assert(Math.abs(Math.min(...tread)-.003)<.001,label+' boot misses floor')
        assert(tread.filter(y=>y<.021).length>=8,label+' stance too brief')
        assert(Math.abs(Math.min(...shoe))<.016,label+' wardrobe shoe')
        const planted=[-1,0,1].map(d=>poses[stanceKeys[i]+d].position(side+'Foot').z+d*strides[clip]/FRAMES)
        assert(range(planted)<.012,label+' sliding stance')
        height.push(Math.max(...hands.map((p,k)=>p.y-head[k].y)))
        reach.push(Math.max(...hands.map((p,k)=>p.z-head[k].z)))
        for(const joint of ['Arm','ForeArm','Hand','Leg','Foot']){
          const turns=poses.map(p=>p.rotation(side+joint))
          assert(turns.every((q,k)=>q.angleTo(turns[(k+1)%FRAMES])<.44),label+' snapped '+side+joint)
        }
      }
      assert(floor[0].every((h,k)=>Math.min(h,floor[1][k])<.108),label+' excess flight')
      assert(Math.max(...reach)>.37,label+' failed to reach past the head')
      if(style===0)assert(range(height)>.11,label+' trailing arm must stay low')
      if(style===1)assert(Math.min(...reach)<.1&&Math.min(...height)<-.32,label+' limp arm')
      if(style===2)assert(Math.max(...height)>.045&&Math.min(...reach)>.36,label+' high two-handed pounce')
    }
  })
}
