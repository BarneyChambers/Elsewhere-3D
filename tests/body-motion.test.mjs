import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {companionPose} from '../src/partner.js'
import {roofAt} from '../src/vehicle-surface.js'
import {flat,input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const field=()=>world({mode:'explore'})
const dt=1/60
async function rig(name){
  const data=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(data.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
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
          const planted=a.used.find(x=>x.getClip().name==='Idle_Loop')
          assert(!planted||planted.weight<.01)
          assert(Math.min(...soles(a))<.044)
        }
      }
      assert(maxDrift<.03,JSON.stringify(keys)+' planted drift '+maxDrift)
      assert(contacts.length>=4,JSON.stringify(keys)+' crouched '+crouch+' '+hz+'Hz '+contacts.length)
      assert(contacts.every(({t,side},i)=>!i||(side!==contacts[i-1].side&&t-contacts[i-1].t>.152)))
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
