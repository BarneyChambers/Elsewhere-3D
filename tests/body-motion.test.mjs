import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {AnimationMixer,Box3,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {PackStage} from '../src/pack-stage.js'
import {motionClips,standingClip,travelLoops} from '../src/stride.js'
import {equip,remove} from '../src/wardrobe/wardrobe.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {companionPose} from '../src/partner.js'
import {roofAt} from '../src/vehicle-surface.js'
import {flat,input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const field=()=>world({mode:'explore'})
const dt=1/60
async function rig(name,inspect){
  const data=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(data.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  inspect?.(animations,mesh.skeleton)
  return new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
}
function pose(a,g,step=dt,offset=0){
  a.root.position.set(g.p[0]+offset,g.y,g.p[1])
  a.pose(g,g.time,step)
  a.root.updateMatrixWorld(true)
}
function tick(a,g,keys={},step=dt,offset=0){
  g.update(step,{...input,...keys})
  pose(a,g,step,offset)
}
const position=bone=>bone.getWorldPosition(new Vector3())
const soles=a=>a.feet.legs.map(leg=>{
  const v=new Vector3(),m=a.mesh
  let y=Infinity
  for(const i of leg.indices){
    m.applyBoneTransform(i,v.fromBufferAttribute(m.geometry.attributes.position,i)).applyMatrix4(m.matrixWorld)
    y=Math.min(y,v.y)
  }
  return y
})
const boots=a=>a.feet.legs.map(l=>position(l.boot).sub(a.root.position).setY(0))

function standing(a){
  const inverse=a.root.quaternion.clone().invert()
  const relative=(b,c)=>position(b).sub(position(c)).applyQuaternion(inverse)
  const bend=(x,y,z)=>relative(y,x).angleTo(relative(z,y))
  const [left,right]=a.feet.legs
  const stance=relative(left.boot,right.boot)
  assert(stance.x>.21&&stance.x<.3,'ankle spacing '+stance.x)
  assert(Math.abs(stance.z)<.12,'stagger '+stance.z)
  for(const [i,{upper,lower,boot}] of a.feet.legs.entries()){
    const arm=a.swing.arms[i],wrist=relative(arm.hand,upper)
    const knee=bend(upper,lower,boot),elbow=bend(arm.upper,arm.hand.parent,arm.hand)
    assert(knee>.015&&knee<.4,'knee flexion '+knee)
    assert(elbow>.15&&elbow<.43,'elbow flexion '+elbow)
    assert(Math.abs(wrist.z)<.123&&Math.abs(wrist.x)<.24&&wrist.y<.087,'wrist '+wrist.toArray())
  }
  assert(soles(a).every(y=>Math.abs(y)<.014),'sole heights '+soles(a))
}

// Test the fitted hands and clothing, not just the imported clearance hull.
function fittedClearance(a,moving=false,material=null){
  const m=a.clothes,{position:p,skinIndex}=m.geometry.attributes
  const hands=[[],[]],body=[],floor=[Infinity,Infinity]
  for(let i=0;i<p.count;i++){
    const side=p.getX(i)>0?0:1,y=p.getY(i)
    if(y>.06&&(y<.55||!moving&&y>1.14))continue
    const b=m.skeleton.bones[skinIndex.getX(i)].name
    const v=m.applyBoneTransform(i,new Vector3().fromBufferAttribute(p,i)).applyMatrix4(m.matrixWorld)
    if(y<.06)floor[side]=Math.min(floor[side],v.y)
    else if(b.endsWith('Hand')||moving&&b.endsWith('ForeArm'))hands[side].push(v)
    else if(material!==null?m.geometry.attributes.uv.getY(i)===material:/Hips|UpLeg|Spine/.test(b))body.push(v)
  }
  if(!moving)assert(floor.every(y=>Math.abs(y)<.015),'fitted boot heights '+floor)
  assert(body.length)
  for(const points of hands){
    assert(points.length)
    const box=new Box3().setFromPoints(points).expandByScalar(.008)
    for(const v of body)if(box.containsPoint(v))
      assert(points.every(p=>p.distanceToSquared(v)>.008**2),'hand too close to clothing')
  }
}

for(const name of Object.keys(outfits)){
  test(name+' stands at ease in the pack and studio, keeping refits independent of the source idle',async()=>{
    const a=await rig(name),g=world({mode:'explore',outfit:name})
    const stage=Object.assign(new PackStage(),{name,pending:Promise.resolve(a),paint(){}})
    await stage.draw({game:g,view:{player:a}},{isConnected:true,clientWidth:200})
    standing(a);fittedClearance(a)
    const sk=a.mesh.skeleton,inverse=sk.boneInverses[sk.bones.indexOf(a.head)]
    const gaze=new Vector3(0,0,1).transformDirection(inverse).transformDirection(a.head.matrixWorld)
    assert(Math.abs(gaze.y)<.07,'raised or tucked chin '+gaze.y)
    const source=a.clips.Idle_Loop,original=source.tracks.map(t=>t.clone())
    const clip=standingClip(source,a.mesh.skeleton,name)
    clip.fit(a.fitted,a.identity.traits)
    assert.deepEqual(clip.tracks,a.clips.Standing.tracks)
    const mixer=new AnimationMixer(a.root),action=mixer.clipAction(clip).play()
    const breath=[],start=boots(a)
    for(let i=0;i<=24;i++){
      mixer.setTime(i*clip.duration/24)
      a.root.updateMatrixWorld(true)
      standing(a)
      if(i%4===0)fittedClearance(a)
      boots(a).forEach((p,j)=>assert(p.distanceTo(start[j])<.002))
      breath.push(new Vector3(0,-.1,.125).applyMatrix4(a.chest.matrixWorld).y)
    }
    const lift=Math.max(...breath)-Math.min(...breath)
    assert(lift>.002&&lift<.012,'chest rise '+lift)
    mixer.setTime(.86)
    const at=action.time
    const arm=clip.tracks.find(t=>t.name==='RightArm.quaternion')
    const initial=arm.values.slice(),starter=starterDNA(name)
    g.camYaw=g.yaw=Math.PI
    for(const build of ['Heavy','Skinny',null]){
      g.dna=build?changeBuild(starter,build):starter
      pose(a,g,0)
      clip.fit(a.fitted,a.identity.traits)
      clip.fit(a.fitted,a.identity.traits)
      assert.deepEqual(clip.tracks,a.clips.Standing.tracks)
      assert.equal(action.time,at)
      if(build)assert.notDeepEqual(arm.values,initial)
      else assert.deepEqual(arm.values,initial)
      fittedClearance(a)
    }
    assert.deepEqual(source.tracks,original)
  })

  test(name+' keeps the arm swing low and looks along the stride after each turn',async()=>{
    const a=await rig(name),sk=a.mesh.skeleton
    const bind=sk.boneInverses[sk.bones.indexOf(a.head)]
    for(const [speed,hz] of [[{slow:true},30],[{},60],[{run:true},120]]){
      a.reset()
      const g=world({mode:'explore',outfit:name})
      Object.defineProperty(g,'degrees',{value:18})
      let previous
      for(const key of ['w','d','s','a']){
        let front=0,back=0
        for(let i=0;i<1.65*hz;i++){
          tick(a,g,{[key]:true,...speed},1/hz)
          const inverse=a.root.quaternion.clone().invert()
          const local=b=>position(b).sub(a.root.position).applyQuaternion(inverse)
          const face=new Vector3(0,0,1).transformDirection(bind).transformDirection(a.head.matrixWorld).applyQuaternion(inverse)
          assert(Math.abs(face.x)<.31&&face.z>.9,'excessive gaze on turn '+face.toArray())
          const wrists=a.swing.arms.map(arm=>local(arm.hand))
          if(previous)wrists.forEach((p,j)=>assert(p.distanceTo(previous[j])*hz/60<.125,'wrist jump'))
          previous=wrists
          if(i<.58*hz)continue
          assert(Math.abs(face.x)<.085&&face.y<.055&&face.y>-.225,'off-axis gaze '+face.toArray())
          const [left,right]=a.feet.legs
          const stride=local(left.boot).z-local(right.boot).z
          const swing=wrists[0].z-wrists[1].z
          if(Math.abs(stride)>.4)assert(swing*stride<0,'same-side hand and foot advanced together')
          front=Math.max(front,swing);back=Math.min(back,swing)
          for(const [j,{upper,hand}] of a.swing.arms.entries()){
            const elbow=local(hand.parent),arm=elbow.clone().sub(local(upper))
            const bend=arm.angleTo(wrists[j].clone().sub(elbow))
            assert(arm.y<-.11&&Math.abs(arm.x)<.095,'high or wide elbow '+arm.toArray())
            assert(bend>(speed.slow?.12:.9)&&bend<(speed.slow?.82:2.2),'elbow bend '+bend)
          }
        }
        assert(front>.24&&back<-.24,'limited arm travel '+[front,back])
      }
    }
  })

  test(name+' shares fitted walk and sprint arcs with the studio without changing source keys or playback',async()=>{
    let source,original,preview
    const a=await rig(name,(animations,sk)=>{
      source=animations.filter(clip=>travelLoops.includes(clip.name)||clip.name==='Idle_Talking_Loop')
      original=source.map(clip=>clip.clone().tracks)
      preview=motionClips(animations,sk,name,true)
    })
    const g=world({mode:'explore',outfit:name}),starter=starterDNA(name)
    const mixer=new AnimationMixer(a.root)
    const upper=clip=>clip.tracks.filter(t=>/Hand|Arm|Shoulder|Head/.test(t.name))
    for(const key of ['walk','Sprint_Loop']){
      const clip=preview.clips[key],action=mixer.clipAction(clip).play()
      const native=source.find(c=>c.name===key)
      assert.equal(clip.duration,native.duration)
      let stock,outfit
      for(const build of [null,'Heavy','Skinny','tools',null]){
        g.dna=build&&build!=='tools'?changeBuild(starter,build):starter
        g.wardrobe=build==='tools'?(name==='female-mechanic'?remove(outfit,'specialist'):equip(outfit,'toolRig')):null
        pose(a,g,0)
        outfit??=a.fitted
        const at=action.time
        preview.fit(a.fitted,a.identity.traits)
        preview.fit(a.fitted,a.identity.traits)
        assert.equal(action.time,at)
        assert.deepEqual(upper(clip),upper(a.clips[key]))
        const arm=clip.tracks.find(t=>t.name==='RightArm.quaternion')
        stock??=arm.values.slice()
        if(build)assert.notDeepEqual(stock,arm.values)
        else assert.deepEqual(stock,arm.values)
        for(let i=0;i<16;i++){
          mixer.setTime(i*clip.duration/16)
          a.root.updateMatrixWorld(true)
          fittedClearance(a,true)
        }
      }
      mixer.stopAllAction()
    }
    const talk=source.find(c=>c.name==='Idle_Talking_Loop')
    const fitted=preview.clips.Idle_Talking_Loop
    const {state,traits}=identity(changeBuild(starter,'Heavy'))
    const gear=name==='female-mechanic'?state:equip(state,'toolRig')
    preview.fit(gear,traits)
    const gesture=fitted.tracks.find(t=>t.name==='LeftArm.quaternion')
    const raised=gesture.values.slice()
    preview.fit(remove(gear,'specialist'),traits)
    assert.notDeepEqual(gesture.values,raised)
    assert.deepEqual(fitted.tracks,talk.tracks)
    preview.fit(gear,traits)
    assert.deepEqual(gesture.values,raised)
    assert.deepEqual(source.map(c=>c.tracks),original)
  })

  test(name+' releases the resting lean into the first step and settles facing forward after turning',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120]){
      const g=world({mode:'explore',outfit:name})
      Object.defineProperty(g,'degrees',{value:18})
      a.reset()
      let previous
      const frame=keys=>{
        tick(a,g,keys,1/hz)
        const inverse=a.root.quaternion.clone().invert()
        const wrists=a.swing.arms.map(arm=>position(arm.hand).sub(a.root.position).applyQuaternion(inverse))
        if(previous)wrists.forEach((p,i)=>assert(p.distanceTo(previous[i])*hz/60<.055,'wrist jump at '+a.time))
        previous=wrists
      }
      for(let i=0;i<hz;i++)frame({})
      for(const key of ['w','d','s'])for(let i=0;i<1.48*hz;i++)frame({[key]:true,slow:true})
      assert.equal(a.actions.Standing.weight,0)
      for(let i=0;i<1.65*hz;i++)frame({})
      assert(a.actions.Standing.weight>.99)
      assert(Math.abs(a.look)<.1&&Math.cos(a.poseYaw-g.camYaw)<-.99)
      standing(a);fittedClearance(a)
    }
  })

  test(name+' recovers a quiet stance one boot at a time after landing or stopping in a crouch',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120])for(const jump of [true,false]){
      const g=world({mode:'explore',outfit:name})
      const frame=keys=>tick(a,g,keys,1/hz)
      a.reset()
      g.crouch=!jump
      if(!jump)for(let i=0;i<hz;i++)frame({w:true})
      for(let i=0;i<hz;i++)frame({})
      g.crouch=false
      const steps=new Set()
      for(let i=0;i<hz*2.7;i++){
        const previous=boots(a)
        frame({jump:jump&&i===0})
        if(a.balance.idle<.8)continue
        const heights=soles(a)
        assert(Math.min(...heights)<.018)
        for(const [j,p] of boots(a).entries()){
          if(heights[j]>.032)steps.add(j)
          if(heights[1-j]>.032)assert(p.distanceTo(previous[j])<.004,'support boot slid')
        }
      }
      assert.equal(steps.size,2)
      standing(a)
    }
  })
}

for(const name of Object.keys(outfits)){
  test(name+' plants both boots while resting and crouching, then steps to turn',async()=>{
    const a=await rig(name),g=field()
    for(let i=0;i<32;i++)tick(a,g)
    const facing=boots(a)
    a.reset()
    g.camYaw=g.yaw=Math.PI*.5
    for(let i=0;i<32;i++)tick(a,g)
    const feet=boots(a),hips=[]
    const inverse=a.root.quaternion.clone().invert()
    const flip=new Vector3(-1,1,-1)
    feet.forEach((p,j)=>assert(p.clone().applyQuaternion(inverse).multiply(flip).distanceTo(facing[j])<.008))
    let last=a.hips.position.y
    for(let i=0;i<602;i++){
      g.crouch=i>453&&i<534
      tick(a,g,{},dt,i>109?128:0)
      if(i<452)hips.push(a.hips.position.x)
      if(i===496)assert(a.hips.position.y<.62)
      assert(Math.abs(a.hips.position.y-last)<.051)
      last=a.hips.position.y
      boots(a).forEach((p,j)=>assert(p.distanceTo(feet[j])<.008))
      assert(Math.abs(Math.min(...soles(a)))<.017)
    }
    assert(Math.max(...hips)-Math.min(...hips)>.075)
    const steps=new Set()
    for(let i=0;i<110;i++){
      if(i<48)g.camYaw+=.039
      tick(a,g)
      const legs=a.feet.legs
      assert(Math.min(...legs.map(l=>l.lift))<.025)
      for(const leg of legs)if(leg.lift>.057)steps.add(leg)
    }
    assert.equal(steps.size,2)
    assert(a.poseYaw-g.yaw>.68&&g.yaw===Math.PI*.5)
    assert(a.feet.legs.every(l=>l.lift<.01))
    g.focus=true
    for(let i=0;i<28;i++){
      const angle=a.poseYaw
      tick(a,g)
      assert(a.poseYaw>=angle-.005&&a.poseYaw-angle<.19)
    }
    assert(Math.abs(a.poseYaw-g.camYaw)<.01)
  })

  test(name+' takes a repeatable first step, brakes on one foot and catches the next',async()=>{
    const a=await rig(name),phases=[]
    for(const wait of [34,145]){
      const g=field()
      a.reset()
      for(let i=0;i<wait;i++)tick(a,g)
      let swing=0,plant=0
      const first=position(a.feet.legs[0].boot).setY(0)
      for(let i=0;i<54;i++){
        tick(a,g,{w:true,run:true})
        if(i===0)phases.push(a.phase)
        if(i<7){
          const [l,r]=soles(a)
          if(i<4)assert(position(a.feet.legs[0].boot).setY(0).distanceTo(first)<.016)
          swing=Math.max(swing,r);plant=Math.max(plant,l)
        }
      }
      assert(swing>.09&&plant<.03)
      const held=[]
      for(let i=0;i<32;i++){
        tick(a,g,{},dt,i>2?128:0)
        const b=a.balance.brake
        if(b&&b.age<.128){
          const p=position(b.lead.boot)
          held.push(Math.hypot(p.x-(i>2?128:0)-b.x,p.z-b.z))
        }
      }
      assert(held.length>=6&&Math.max(...held)<.04)
      assert(!a.balance.brake)
      assert(soles(a).every(v=>Math.abs(v)<.022))
    }
    assert.equal(phases[0],phases[1])
  })

  test(name+' brakes over either boot, shifts onto the catch step and can move again immediately',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120]){
      const sides=new Set(),drift=[]
      const step=1/hz
      // Sample different release phases, including the end of toe-off in a sprint.
      for(const frames of [.5,.68,.86,1.04])for(const keys of [{w:true,slow:true},{w:true},{w:true,run:true}]){
        const g=field()
        a.reset()
        for(let i=0;i<hz*.3;i++)tick(a,g,{},step)
        for(let i=0;i<Math.round(hz*frames);i++)tick(a,g,keys,step)
        let load=0,catchStep=0,contact=Infinity
        for(let i=0;i<hz*.47;i++){
          tick(a,g,{},step)
          const b=a.balance.brake
          if(!b)continue
          const side=b.lead.offset?-1:1
          sides.add(side)
          // Compare the solved hip with the sampled clip, in the rig's local frame.
          const lean=(a.hips.position.x-a.rootSample.x)*side
          if(b.age<.14){
            load=Math.max(load,lean)
            const p=position(b.lead.boot)
            drift.push(Math.hypot(p.x-b.x,p.z-b.z))
            contact=Math.min(contact,Math.abs(soles(a)[side===1?0:1]))
          }
          if(b.age>.2)catchStep=Math.max(catchStep,-lean)
        }
        assert(load>.009&&catchStep>.004,'expected transfer over both feet, got '+[load,catchStep])
        assert(contact<.03,'braking foot missed floor by '+contact)
        assert(!a.balance.brake)
      }
      assert.equal(sides.size,2)
      assert(drift.sort((x,y)=>x-y)[Math.floor(drift.length*.95)]<.03,'planted ankle drift')
      const g=field()
      a.reset()
      for(let i=0;i<hz;i++)tick(a,g,{w:true},step)
      for(let i=0;i<Math.ceil(hz*.1);i++)tick(a,g,{},step)
      assert(a.balance.brake)
      const x=g.p[0]
      tick(a,g,{d:true},step)
      assert(g.p[0]>x)
    }
  })

  test(name+' prepares both feet before contact and compresses on landing across frame rates',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120]){
      a.reset()
      const g=field()
      for(let i=0;i<hz;i++)tick(a,g,{},1/hz)
      let wasAir=false,touch=false,height=Infinity,low=Infinity
      for(let i=0;i<hz*1.25;i++){
        const feet=boots(a)
        tick(a,g,{jump:i===0},1/hz)
        if(wasAir&&!g.air){
          touch=true
          height=a.hips.position.y
          boots(a).forEach((p,j)=>assert(p.distanceTo(feet[j])<.09))
        }
        if(touch)low=Math.min(low,a.hips.position.y)
        wasAir=g.air
      }
      assert(touch&&height-low>.089)
      assert(a.hips.position.y-low>.19)
      assert(soles(a).every(v=>Math.abs(v)<.026))
    }
  })

  test(name+' braces on low and tall fence rails with the leading palm',async()=>{
    const a=await rig(name)
    for(const h of [.72,1.98]){
      const solid={a:[-3,-.67],b:[3,-.67],r:.055,h,y:0,fence:h}
      const g=world({mode:'explore'},flat(0,0,[solid]))
      a.reset()
      for(let i=0;i<51;i++)tick(a,g)
      const arm=a.driver.arms[1]
      let count=0
      for(let i=0;i<98;i++){
        const shift=i>7?128:0
        tick(a,g,{jump:i===0},dt,shift)
        if(!g.vault)break
        const p=arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
        if(p.distanceTo(new Vector3(shift+.203,h+.022,-.642))<.039)count++
        assert(Math.min(...soles(a))>-.013)
      }
      assert(count>=4)
      assert(!g.vault)
      for(let i=0;i<6;i++)tick(a,g)
      if(h>1)assert(a.hips.position.y<.842)
    }
  })

  test(name+' keeps a supporting sole on the sloped bonnet through turning and crouching',async()=>{
    const a=await rig(name),tile=flat()
    tile.vehicles.push({id:'parked',p:[0,-2.85],u:[0,1],model:2,y:0,yaw:Math.PI})
    const g=world({mode:'explore'},tile),v=new Vector3()
    for(let i=0;i<25;i++)tick(a,g)
    tick(a,g,{jump:true})
    assert(g.vault)
    for(let i=0;i<112&&g.vault;i++)tick(a,g)
    const deck=g.space.decks.get(g.support)
    assert(deck)
    for(let i=0;i<184;i++){
      g.crouch=i>77&&i<143
      if(i>30&&i<81)g.camYaw+=.036
      const shift=i>66?128:0
      tick(a,g,{},dt,shift)
      let gap=Infinity
      for(const leg of a.feet.legs)for(const j of leg.indices){
        a.mesh.applyBoneTransform(j,v.fromBufferAttribute(a.mesh.geometry.attributes.position,j)).applyMatrix4(a.mesh.matrixWorld)
        const surface=roofAt(g.space,deck,[v.x-shift,v.z])
        if(Math.abs(surface.x)<2.114&&Math.abs(surface.z)<.816)gap=Math.min(gap,v.y-surface.y)
      }
      assert(gap>-.012&&gap<.027,'support gap '+gap+' frame '+i)
    }
  })

  test(name+' shelters the eyes outdoors and releases the gesture indoors for either actor',async()=>{
    const a=await rig(name),g=field()
    Object.defineProperty(g,'degrees',{value:18})
    g.rain=1
    const friend={p:[0,1.5],yaw:0,speed:0,velocity:[0,0],immersion:0,health:100,y:0,attack:0,stagger:0}
    for(const companion of [false,true]){
      const actor=companion?companionPose(g,friend):g
      a.reset()
      const arm=a.driver.arms[1]
      let count=0
      for(let i=0;i<236;i++){
        actor.time=i*dt
        if(i===211)actor.room={y:0}
        pose(a,actor)
        const target=a.shade.brow.clone().applyMatrix4(a.head.matrixWorld)
        const palm=arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
        if(palm.distanceTo(target)<.051)count++
      }
      assert(count>10,name+' shield duration '+count)
      assert(a.balance.shield<.003)
      assert(position(arm.hand).y<position(a.head).y-.25)
      actor.room=null
    }
  })
}

test('idle gaze tracks a visible pursuer without pulling the camera or hopping between close targets',async()=>{
  const a=await rig('hiker'),g=field()
  const decoy={p:[-1,-2],see:false,hp:42}
  const behind={p:[-.52,.46],see:true,hp:42}
  const right={p:[4,-5],see:true,hp:42}
  const left={p:[-4.25,-5],see:true,hp:42}
  g.enemies=[right,decoy,left,behind]
  g.horde.alerted=4;g.horde.nearest=.68
  const observe=()=>{
    for(let i=0;i<26;i++){
      g.time+=dt
      pose(a,g)
    }
    assert.equal(g.camYaw,0)
    assert.equal(g.yaw,0)
  }
  observe()
  assert(a.look>.47&&a.balance.attention===right)
  left.p=[-3.84,-5]
  observe()
  assert(a.look>.47&&a.balance.attention===right)
  right.see=false
  observe()
  assert(a.look<-.4&&a.balance.attention===left)
  g.focus=true
  observe()
  assert(!a.balance.attention&&Math.abs(a.look)<.08)
})

test('a cold idle folds the arms, a hot daylight idle shields the eyes and a night idle does neither',async()=>{
  const a=await rig('hiker')
  for(const [degrees,dark] of [[-6,false],[32,false],[32,true]]){
    const g=field()
    Object.defineProperties(g,{degrees:{value:degrees},dark:{value:dark}})
    a.reset()
    let shelter=0,fold=0
    for(let i=0;i<348;i++){
      g.time+=dt
      pose(a,g)
      shelter=Math.max(shelter,a.balance.shield)
      fold=Math.max(fold,a.fold)
    }
    assert.equal(fold>.84,degrees<0)
    assert.equal(shelter>.84,degrees>24&&!dark)
  }
})

test('airborne anticipation uses the upstairs landing height',async()=>{
  const a=await rig('fisherman'),g=field()
  g.room={stairs:{},level:1,y:3.1}
  g.space.ground=(_p,y)=>y>=3?3.1:0
  g.air=true;g.y=3.18;g.vertical=-3.8
  let reach=0
  a.balance.jump(a,g,dt,(name,weight)=>{if(name==='Jump_Land')reach=weight})
  assert(reach>.9)
})

for(const name of Object.keys(outfits)){
  test(name+' uses supported travel exactly once, even over several simulation steps, a stall and a rebase',async()=>{
    const a=await rig(name),g=field()
    for(let i=0;i<91;i++)tick(a,g,{w:true,slow:true})
    const phase=a.phase,x=g.p[1]
    for(const amount of [.013,.017,.02])g.update(amount,{...input,w:true,slow:true})
    pose(a,g,.05,128)
    const delta=(a.phase-phase+Math.PI*2)%(Math.PI*2)
    assert(Math.abs(delta-(x-g.p[1])/1.42*Math.PI*2)<.0001)
    const held=a.phase
    pose(a,g,.05,256)
    assert.equal(a.phase,held,'second render spent the same travel twice')
    g.p[0]+=73
    g.space.move=p=>[p[0]+.061,p[1]]
    tick(a,g,{w:true,slow:true},.025)
    assert.equal(a.phase,held,'depenetration and teleport must not pay for a step')
    for(const leg of a.feet.legs)assert(leg.target.distanceTo(a.root.position)<1,'old plant survived a teleport')
    g.air=true;g.vertical=3
    tick(a,g,{w:true},.025)
    assert.equal(a.phase,held)
  })

  test(name+' pushes from the outside boot for each lateral start and keeps turns planted',async()=>{
    const a=await rig(name)
    for(const side of [-1,1]){
      const g=field()
      a.reset()
      for(let i=0;i<25;i++)tick(a,g)
      const support=a.feet.legs[side===1?0:1]
      const planted=position(support.boot).setY(0)
      for(let i=0;i<4;i++){
        tick(a,g,{a:side<0,d:side>0})
        assert(a.balance.takeoff?.lead===support)
        assert(position(support.boot).setY(0).distanceTo(planted)<.03)
      }
      assert(g.p[0]*side>.025)
      for(let i=0;i<60;i++)tick(a,g)
      for(const angle of [Math.PI/2,Math.PI-.0001]){
        g.focus=true
        g.camYaw=g.yaw+side*angle
        let both=0,peak=0
        const lifted=new Set()
        for(let i=0;i<70;i++){
          const prev=a.poseYaw
          tick(a,g)
          peak=Math.max(peak,Math.abs(Math.atan2(Math.sin(a.poseYaw-prev),Math.cos(a.poseYaw-prev))))
          const h=soles(a)
          if(Math.min(...h)>.029)both++
          h.forEach((height,index)=>{if(height>.047)lifted.add(index)})
        }
        assert(peak<.152,'unloaded spin '+peak)
        assert.equal(both,0)
        assert.equal(lifted.size,2)
        assert(Math.abs(Math.sin(a.poseYaw-g.camYaw))<.01)
      }
    }
  })

  test(name+' alternates measured side and backward steps, also crouched and across a 50ms stall',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120])for(const crouch of [false,true])for(const keys of [{a:true},{d:true},{s:true},{s:true,d:true}]){
      const g=field(),contacts=[]
      a.reset()
      g.focus=true;g.crouch=crouch
      const stance=[null,null]
      let maxDrift=0
      g.footfall=(p,side)=>contacts.push({p,side,t:g.time})
      for(let i=0;i<3*hz;i++){
        const d=i===hz?.05:1/hz
        tick(a,g,keys,d)
        if(i>hz)for(const [j,leg] of a.feet.legs.entries()){
          const phase=(a.phase/(2*Math.PI)+leg.offset+.5)%1-.5
          if(Math.abs(phase)>.12){stance[j]=null;continue}
          const ankle=position(leg.boot).setY(0)
          if(stance[j])maxDrift=Math.max(maxDrift,ankle.distanceTo(stance[j]))
          else stance[j]=ankle
        }
        if(i>hz&&keys.a){
          assert(a.actions.Idle_Loop.weight<.01&&a.actions.Standing.weight<.01)
          assert(Math.min(...soles(a))<.044)
        }
      }
      assert(maxDrift<.03,JSON.stringify(keys)+' planted drift '+maxDrift)
      assert(contacts.length>=4,JSON.stringify(keys)+' crouched '+crouch+' '+hz+'Hz '+contacts.length)
      assert(contacts.every(({t,side},i)=>!i||(side!==contacts[i-1].side&&t-contacts[i-1].t>.152)))
    }
  })

  test(name+' keeps the loaded ankle still while following a curve across a world rebase',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120])for(const keys of [{w:true,slow:true},{w:true},{w:true,run:true},{d:true}]){
      const g=field(),anchors=[null,null]
      a.reset()
      g.focus=!!keys.d
      let drift=0,measured=0
      for(let i=0;i<hz*2.7;i++){
        const dt=i===hz?.05:1/hz
        const offset=i%7<3?128:0
        g.camYaw+=dt*2.5
        tick(a,g,keys,dt,offset)
        if(i<hz*.8)continue
        for(const [j,leg] of a.feet.legs.entries()){
          const phase=(a.phase/(2*Math.PI)+leg.offset+.5)%1-.5
          if(Math.abs(phase)>(keys.run?.053:.092)){anchors[j]=null;continue}
          const ankle=position(leg.boot).setY(0)
          ankle.x-=offset
          if(anchors[j]){
            drift=Math.max(drift,anchors[j].distanceTo(ankle))
            measured++
          }else anchors[j]=ankle
        }
      }
      assert(measured>2)
      assert(drift<.022,hz+'Hz '+JSON.stringify(keys)+' drift '+drift)
    }
  })

  test(name+' lands each lateral footfall and keeps the passing boot outside the support through reversals',async()=>{
    const a=await rig(name)
    // Adjacent 60 Hz inputs catch both sides of a stance transition.
    const turns=[[1.05,null],[68/60,'Stocky'],[69/60,null],[1.25,'Heavy'],[1.45,null]]
    for(const hz of [30,60,120])for(const dir of [-1,1])for(const [delay,build] of turns){
      const options={mode:'explore',outfit:name}
      const g=world(options),reference=world(options),sounds=[]
      const swap=Math.round(hz*delay)
      a.reset()
      if(build){
        g.dna=reference.dna=changeBuild(starterDNA(name),build)
        g.wardrobe=identity(g.dna).state
        reference.wardrobe=identity(reference.dna).state
      }
      g.focus=reference.focus=true
      const footfall=g.footfall.bind(g)
      g.footfall=(p,side)=>{
        sounds.push({p,side,t:g.time})
        footfall(p,side)
      }
      let last,min=1,max=0,travel=0,load=0
      for(let i=0;i<hz*2.5;i++){
        const right=(i<swap)===(dir===1)
        const keys={...input,a:!right,d:right}
        const count=sounds.length
        tick(a,g,keys,1/hz)
        reference.update(1/hz,keys)
        assert.deepEqual(g.p,reference.p)
        assert.equal(g.volume,reference.volume)
        assert.equal(g.speed,reference.speed)
        if(sounds.length>count){
          const {side}=sounds[count]
          const height=soles(a)[side>0?1:0]
          assert(Math.abs(height)<.014,hz+'Hz footfall at frame '+i+' was '+height+' m above the floor')
        }
        const feet=a.feet.legs.map(leg=>position(leg.boot).setY(0))
        const span=feet[1].x-feet[0].x
        min=Math.min(min,span);max=Math.max(max,span)
        if(i>.6*hz&&i<swap)load=Math.max(load,Math.abs(a.hips.position.x-a.rootSample.x))
        if(last)feet.forEach((p,j)=>{travel=Math.max(travel,p.distanceTo(last[j])*hz/60)})
        last=feet
      }
      assert(min>.14&&max<.91&&max-min>.43,'lateral stance '+[min,max])
      assert(load>.03&&travel<.122,'weight shift, ankle travel '+[load,travel])
      assert(sounds.length>=7&&sounds.length<=10)
      assert.equal(sounds[0].side,dir)
      sounds.forEach(({p,t,side},i)=>{
        assert(p.every(Number.isFinite))
        if(i)assert(side!==sounds[i-1].side&&t-sounds[i-1].t>.19)
      })
    }
  })

  test(name+' takes a short catch step when reversing a sprint in mid-flight',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120]){
      let caught=0,peak=0
      for(const interval of [.76,.88,1,1.12]){
        const g=field()
        a.reset()
        for(let i=0;i<Math.round(interval*hz);i++)tick(a,g,{w:true,run:true},1/hz)
        let last=a.feet.legs.map(l=>position(l.boot).setY(0))
        for(let i=0;i<hz*.29;i++){
          const offset=i>=2?128:0
          tick(a,g,{s:true,run:true},1/hz,offset)
          const feet=a.feet.legs.map(l=>position(l.boot).setY(0))
          for(const [j,p] of feet.entries()){
            p.x-=offset
            peak=Math.max(peak,p.distanceTo(last[j])*hz/60)
          }
          if(a.balance.cutAge>.064&&a.balance.cutAge<.104){
            const side=a.balance.cutFoot.offset?1:0
            assert(Math.abs(soles(a)[side])<.024,'catch step missed the floor')
            caught++
          }
          last=feet
        }
      }
      assert(caught>0,'no mid-flight catch at '+hz+' Hz')
      assert(peak<.245,'reversal moved an ankle '+peak+' m per 1/60 s')
    }
  })
}

test('a breath after travel yields to danger and focus, then a quiet glance without a recurring beat',async()=>{
  const g=field(),a=await rig('hiker')
  Object.defineProperty(g,'degrees',{value:16})
  for(let i=0;i<140;i++)tick(a,g,{w:true,run:true})
  for(let i=0;i<32;i++)tick(a,g)
  assert(a.balance.afterRun>.5)
  g.horde.alerted=1;g.horde.nearest=3
  for(let i=0;i<10;i++)pose(a,g)
  assert(a.balance.urgent>.5&&a.balance.afterRun<.12)
  g.focus=true
  for(let i=0;i<16;i++)pose(a,g)
  assert(a.balance.urgent<.01&&a.balance.listening<.01)
  g.focus=false;g.horde.alerted=0;g.horde.nearest=Infinity
  const glances=[]
  let last=false
  for(let i=0;i<60*55;i++){
    pose(a,g)
    if(a.balance.listening>.52&&!last)glances.push(i)
    last=a.balance.listening>.52
  }
  assert(glances.length>=3)
  assert.notEqual(glances[1]-glances[0],glances[2]-glances[1])
})

test('a companion looks back, pauses between phrases and returns to travel without dragging the player camera',async()=>{
  const a=await rig('fisherman'),g=field()
  const friend={p:[.94,1.86],yaw:0,speed:0,velocity:[0,0],immersion:0,health:100,y:0,attack:0,stagger:0}
  g.talking=true
  const pause=[],speaking=[]
  for(let i=0;i<600;i++){
    pose(a,companionPose(g,friend))
    if(a.face.state.w>.55)speaking.push(a.talk)
    if(a.face.listening>.75)pause.push(a.face.state.w)
  }
  assert(pause.length>40&&Math.max(...pause)<.12)
  assert(speaking.length>90&&Math.max(...speaking)>.92)
  assert(a.look<-.16)
  g.talking=false;friend.speed=2.5;friend.velocity=[0,-2.5]
  for(let i=0;i<70;i++)pose(a,companionPose(g,friend))
  assert(a.talk<.01&&Math.abs(a.look)<.05)
  assert.equal(g.camYaw,0)
})

test('the resting wrist follows the fitted hand when a coat stays on and gloves change',async()=>{
  for(const name of Object.keys(outfits)){
    const a=await rig(name),g=world({mode:'explore',outfit:name})
    Object.defineProperty(g,'degrees',{value:18})
    a.view.player=a
    const coat=equip(identity(starterDNA(name)).state,'parka')
    for(const quality of [0,2]){
      a.view.settings={quality}
      a.reset()
      g.wardrobe=coat
      for(let i=0;i<183;i++)tick(a,g)
      assert(a.balance.repose>.98)
      const seam=()=>a.restingArm.seam.clone().applyMatrix4(a.restingArm.hip.clone().invert()).x
      const bare=seam()
      g.wardrobe=equip(coat,'mittens')
      tick(a,g)
      const delta=seam()-bare
      assert(delta>.005&&delta<.09,name+' mitten allowance '+delta)
      fittedClearance(a)
      g.wardrobe=coat
      tick(a,g)
      assert(Math.abs(seam()-bare)<.0001)
    }
  }
})

test('resting hands settle beside the belt and leave room for a padded glove over a parka',async()=>{
  const name='hiker',a=await rig(name),g=world({mode:'explore',outfit:name},flat())
  Object.defineProperty(g,'degrees',{value:18})
  a.view.player=a
  const reach=()=>position(a.hips).sub(position(a.swing.arms[1].hand)).applyQuaternion(a.root.quaternion.clone().invert()).x
  for(const quality of [0,2]){
    a.view.settings={quality}
    a.reset()
    g.dna=starterDNA(name)
    g.wardrobe=equip(identity(g.dna).state,'toolRig')
    for(let i=0;i<76;i++)tick(a,g)
    assert(reach()>.24&&reach()<.349,'wrist offset '+reach())
    fittedClearance(a)
    g.dna=changeBuild(g.dna,'Heavy')
    g.wardrobe=equip(equip(identity(g.dna).state,'parka'),'boxingGloves')
    for(let i=0;i<192;i++){
      tick(a,g)
      if(i%24===0)fittedClearance(a)
    }
  }
})

test('a raised guard carries the previous lean and a tap releases folded arms without snapping',async()=>{
  const step=1/120
  for(const name of Object.keys(outfits)){
    const a=await rig(name),g=world({mode:'explore',outfit:name},flat())
    Object.defineProperty(g,'degrees',{value:18})
    a.view.player=a
    a.view.settings={quality:2}
    g.dna=starterDNA(name)
    g.wardrobe=equip(identity(g.dna).state,'toolRig')
    const hands=()=>a.swing.arms.map(arm=>position(arm.hand).sub(a.root.position))
    for(const [wait,frames] of [[6.24,43],[11.6,3]]){
      a.reset()
      g.focus=false
      for(let i=0;i<Math.round(wait*30);i++)tick(a,g,{},1/30)
      if(wait>10)assert(a.fold>.7)
      for(const pressed of [true,false]){
        g.focus=pressed
        const last=hands()
        tick(a,g,{},step)
        const jump=Math.max(...hands().map((v,j)=>v.distanceTo(last[j])))
        assert(jump<.041,name+' guard transition '+jump)
        if(!pressed)break
        for(let i=1;i<frames;i++)tick(a,g,{},step)
        if(frames>40){
          const jaw=position(a.head)
          for(const {hand,axis,length} of a.fight.arms){
            const fist=position(hand).addScaledVector(axis.clone().transformDirection(hand.matrixWorld),length)
            assert(Math.abs(fist.y-jaw.y)<.055,'both fists rise to the jaw')
          }
        }
      }
    }
  }
})

test('the fitted hands clear the tool pouches while speaking, listening, folding and lowering the arms',async()=>{
  for(const [name,coat,turn] of [
    ['female-mechanic',null,'a'],['female-mechanic','parka','d'],['hiker','parka','a'],['fisherman','parka','d']
  ]){
    const a=await rig(name),g=world({mode:'explore',outfit:name})
    Object.defineProperty(g,'degrees',{value:18})
    g.dna=changeBuild(starterDNA(name),'Heavy')
    g.wardrobe=identity(g.dna).state
    for(const id of ['toolRig',coat]){
      if(id&&!g.wardrobe.items.some(i=>i.id===id))g.wardrobe=equip(g.wardrobe,id)
    }
    for(let i=0;i<46;i++)tick(a,g)
    for(let i=0;i<101;i++)tick(a,g,{s:true,run:true})
    for(let i=0;i<46;i++)tick(a,g,{[turn]:true,run:true})
    // A folded arm may touch the chest. Measure only against the belt.
    const tailor=new Tailor(a.clothes.skeleton,Object.keys(outfits).indexOf(name),0,a.fitted.seed)
    tailor.start(a.fitted.items.find(g=>g.id==='toolRig'))
    const belt=Math.fround(tailor.offset)
    let listened=false,folded=false
    for(let i=0;i<920;i++){
      tick(a,g)
      if(a.balance.listening>.5)listened=true
      if(a.fold>.95)folded=true
      if(i%12===0)fittedClearance(a,true,belt)
    }
    assert(listened&&folded&&a.fold<.01)
    g.talking=true
    for(let i=0;i<240;i++){
      pose(a,g)
      if(i%6===0)fittedClearance(a,true,belt)
    }
    assert(a.talk>.1)
  }
})

test('a crouched step carries both hands ahead of the raincoat and the knees below the chest',async()=>{
  for(const build of [null,'Heavy']){
    const name='fisherman',a=await rig(name),g=world({mode:'explore',outfit:name})
    Object.defineProperty(g,'degrees',{value:18})
    g.dna=build?changeBuild(starterDNA(name),build):starterDNA(name)
    g.crouch=true
    const local=bone=>a.root.worldToLocal(position(bone))
    for(const keys of [{},{w:true},{s:true,a:true},{d:true},{}]){
      let last
      for(let i=0;i<68;i++){
        tick(a,g,keys)
        if(i<18)continue
        const wrists=a.swing.arms.map(arm=>local(arm.hand))
        const hips=local(a.hips)
        for(const [j,wrist] of wrists.entries()){
          assert(wrist.z>hips.z+.19,'hand behind the waist '+wrist.z)
          assert(wrist.y>.39,'hand dropped to the shin '+wrist.y)
          if(last)assert(wrist.distanceTo(last[j])<.075,'wrist jump '+wrist.distanceTo(last[j]))
        }
        last=wrists
        for(const leg of a.feet.legs){
          const knee=local(leg.lower)
          assert(knee.y<hips.y-.03,'knee through the coat '+(hips.y-knee.y))
        }
        if(i%9===0)fittedClearance(a,true)
      }
    }
  }
})

test('a slow sideways crouch keeps the Hiker cuffs above the raised knee',async()=>{
  const a=await rig('hiker'),g=world({mode:'explore',outfit:'hiker'})
  Object.defineProperty(g,'degrees',{value:18})
  g.crouch=true
  for(let i=0;i<270;i++){
    tick(a,g,i<60?{}:{d:true,slow:true})
    if(i<42)continue
    for(const {hand,knee} of a.swing.arms){
      const cuff=position(hand).lerp(position(hand.parent),.3),joint=position(knee)
      assert(cuff.y>joint.y+.05&&cuff.distanceTo(joint)>.12,'cuff through the knee at '+i)
    }
  }
})
