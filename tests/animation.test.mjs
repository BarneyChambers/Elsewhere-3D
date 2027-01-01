import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bake,rows,library,slotStart} from '../src/crowd.js'
import {roofAt} from '../src/vehicle-surface.js'
import {Matrix4,Quaternion} from 'three'
import {lever} from '../src/gearbox.js'
import {cabins,shiftPoint} from '../src/cabin.js'
import {onStair,stairHeight} from '../src/stairs.js'
import {carDoors} from '../src/boarding.js'
import {coats} from '../src/paint-range.js'
import {dress,equip} from '../src/wardrobe/wardrobe.js'
import {restAngle} from '../src/cycles/balance.js'
import {settleBike} from '../src/cycles/contact.js'
import {mountBike} from '../src/cycles/mount.js'
import {tickBoard} from '../src/boarding.js'
import {cycles} from '../src/cycles/catalogue.js'
import {footPoint,gripPoint} from '../src/cycles/rig.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {carRotation} from '../src/driver.js'
import {Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {basis,dot,normal,rect} from '../src/geo.js'
import {world,advance,flat,aimAt,input} from './fixture.mjs'

// Decode the real bones, curves and geometry in Node. Only the images and
// material compilation need a browser. No renderer is used in this test.
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:()=>({defines:{}})},name,{root:scene,mesh,animations})
}
test('riders keep both hands on steered grips and both boots on moving pedals or pegs',async()=>{
  const heights={hiker:.161,fisherman:.151,'female-mechanic':.141}
  for(const [name,height] of Object.entries(heights)){
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    for(const {key} of cycles){
      const v=orderVehicle(buildOrder('low-tide',key))
      const p=coachPlan(v)
      Object.assign(v,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:4,hp:100,fuel:100})
      g.camYaw=g.yaw=v.yaw;g.driving=v.id;g.vehicles[v.id]=v
      const label=name+' / '+key
      for(const angle of [-.44,0,.44]){
        for(let n=0;n<(p.pedal?6:1);n++){
          v.wheelAngle=angle;v.crank=Math.PI*n/3;v.pedalling=p.pedal
          actor.root.position.set(0,0,0)
          actor.pose(g,n/10,1/60);actor.root.updateMatrixWorld(true)
          for(const arm of actor.driver.arms){
            const grip=arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
            assert(grip.distanceTo(new Vector3(...gripPoint(p,arm.side,angle)))<.005,label+' hand')
          }
          for(const [i,leg] of actor.feet.legs.entries()){
            const boot=new Vector3().setFromMatrixPosition(leg.boot.matrixWorld)
            const [x,y,z]=footPoint(p,i?1:-1,v.crank)
            assert(boot.distanceTo(new Vector3(x-(p.pedal?.061:.046),y+height,z))<.005,label+' foot')
          }
        }
      }
    }
  }
})

test('all three survivor rigs brace the handlebar and saddle while lifting from either side',async()=>{
  for(const name of ['hiker','fisherman','female-mechanic']){
    const actor=await rig(name)
    for(const key of ['chopper','superbike','scrambler','cargo','citybike','bmx','minimoto']){
      for(const side of [-1,1]){
        const g=world({mode:'explore',outfit:name})
        const v=orderVehicle(buildOrder('light rain',key)),p=coachPlan(v)
        Object.assign(v,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:0,hp:100,fuel:100,tip:restAngle(p,side)})
        g.p=[.1,side*1.8];g.camYaw=g.yaw=v.yaw;g.vehicles[v.id]=v
        settleBike(g.space,v,p)
        g.reindex()
        const b=g.board=mountBike(g,v)
        const k=b.pickup
        for(const phase of [0,.25,.5,.75,1]){
          tickBoard(g,input,b.travel+k.bend+k.lift*phase-b.elapsed)
          actor.root.position.set(g.p[0],g.y,g.p[1])
          actor.pose(g,b.elapsed,1/60)
          actor.root.updateMatrixWorld(true)
          const hands=actor.driver.arms.map(({hand,palm,goal})=>{
            const grip=palm.clone().applyMatrix4(hand.matrixWorld)
            assert(grip.distanceTo(goal)<.005,[name,key,side,phase].join(' / '))
            return grip
          })
          assert(hands[0].distanceTo(hands[1])>.24)
          assert(!g.driving)
        }
      }
    }
  }
})

test('an interrupted heave releases the last solved pose smoothly and hands control back immediately',async()=>{
  const actor=await rig('hiker')
  for(const phase of [.1,.57,.91]){
    const g=world({mode:'explore'}),v=orderVehicle(buildOrder('2','superbike')),p=coachPlan(v)
    Object.assign(v,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:0,hp:100,fuel:100,tip:restAngle(p,1)})
    g.p=[.1,1.8];g.camYaw=g.yaw=v.yaw;g.vehicles[v.id]=v
    settleBike(g.space,v,p)
    g.reindex()
    const b=g.board=mountBike(g,v),k=b.pickup
    tickBoard(g,input,b.travel+k.bend+k.lift*phase)
    function pose(dt){
      actor.root.position.set(g.p[0]+20,g.y,g.p[1]-70)
      actor.pose(g,g.time,dt)
      actor.root.updateMatrixWorld(true)
      return [actor.hips,actor.head,...actor.driver.arms.map(a=>a.hand)].map(a=>a.getWorldPosition(new Vector3()))
    }
    const held=pose(1/60)
    g.interact()
    assert(!g.board&&!g.driving&&v.fall)
    const letGo=pose(1/60)
    for(let i=0;i<held.length;i++)assert(held[i].distanceTo(letGo[i])<.068)
    for(let i=0;i<24;i++)pose(1/60)
    assert.equal(actor.balance.release.weight,0)
  }
})

test('a riding helmet replaces loose headwear only for the ride and respects fitted helmets',async()=>{
  const actor=await rig('hiker'),g=world({mode:'explore'})
  const base=dress(1,701),hat=equip(base,'stetson')
  const shape=()=>actor.clothes.geometry.attributes.position.array.slice()
  const fit=state=>{
    g.wardrobe=state
    actor.pose(g,g.time,1/60)
    return shape()
  }
  const onFoot=fit(hat)
  for(const key of ['citybike','superbike']){
    const v=orderVehicle(buildOrder('bright sky',key))
    Object.assign(v,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:1,hp:100,fuel:50})
    g.driving=v.id;g.vehicles[v.id]=v
    const riding=fit(hat)
    assert(actor.helmet.mesh&&!actor.mesh.visible)
    assert.notEqual(riding.length,onFoot.length)
    const same=actor.clothes
    actor.pose(g,g.time,1/60)
    assert.equal(actor.clothes,same)
    assert.deepEqual(riding,fit(base))
    const own=fit(equip(base,'hardHat'))
    assert(!actor.helmet.mesh)
    assert.notEqual(own.length,riding.length)
    assert.deepEqual(fit(hat),riding)
    g.driving=null
    assert.deepEqual(fit(hat),onFoot)
    assert(!actor.helmet.mesh)
    assert.deepEqual(g.wardrobe,equip(base,'stetson'))
  }
})

test('sidecar boots stay inside the footwell and taking the helmet off restores the head',async()=>{
  for(const name of ['hiker','fisherman','female-mechanic']){
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const {mesh}=actor,geo=mesh.geometry,original=geo.index.array.slice()
    const feet=[]
    for(let i=0;i<geo.attributes.position.count;i++){
      const bone=mesh.skeleton.bones[geo.attributes.skinIndex.getX(i)]
      if(/Foot|Toe/.test(bone.name))feet.push(i)
    }
    assert(feet.length)
    for(const key of ['sidecar','outfit','superbike','citybike']){
      const v=orderVehicle(buildOrder('10',key)),p=coachPlan(v)
      Object.assign(v,{p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:3,hp:100,fuel:100})
      g.camYaw=g.yaw=v.yaw;g.driving=v.id;g.vehicles[v.id]=v
      g.p=[0,0];g.y=0;g.passenger=p.sidecar
      actor.root.position.set(0,0,0)
      actor.pose(g,0,1/60);actor.root.updateMatrixWorld(true)
      assert.equal(actor.helmet.mesh.parent,actor.head)
      assert.notDeepEqual(geo.index.array,original)
      if(p.sidecar){
        for(const i of feet){
          const a=new Vector3().fromBufferAttribute(geo.attributes.position,i)
          mesh.applyBoneTransform(i,a).applyMatrix4(mesh.matrixWorld)
          assert(a.y>.298&&a.x-p.seatX<.752&&Math.abs(a.z-p.sideZ)<.278,name+' / '+key)
        }
      }
      const first=actor.helmet.mesh
      v.finish=3
      actor.pose(g,.25,1/60)
      assert.notEqual(actor.helmet.mesh,first)
      const paint=actor.helmet.mesh.geometry.attributes.surfaceData
      assert(Array.from({length:paint.count},(_,i)=>paint.getY(i)).includes(coats[3][1]))
      g.driving=null;g.passenger=false
      actor.pose(g,.5,1/60)
      assert(!actor.helmet.mesh)
      assert.deepEqual(geo.index.array,original)
    }
  }
})

function clearance(actor,g){
  const mesh=actor.mesh,pos=mesh.geometry.attributes.position,v=new Vector3()
  actor.root.updateMatrixWorld(true)
  return actor.feet.legs.map(leg=>{
    let min=Infinity
    for(const i of leg.indices){
      mesh.applyBoneTransform(i,v.fromBufferAttribute(pos,i)).applyMatrix4(mesh.matrixWorld)
      min=Math.min(min,v.y-g.space.height([v.x+g.p[0]-actor.root.position.x,v.z+g.p[1]-actor.root.position.z]))
    }
    return min
  })
}
function pose(actor,g,input,frame){
  advance(g,1/60,input)
  actor.root.position.set(g.p[0]+(frame>66?128:0),g.y,g.p[1])
  actor.pose(g,g.time,1/60)
}
for(const name of Object.keys(outfits)){
  test(name+' carries the same joint transforms across every locomotion loop seam',async()=>{
    const actor=await rig(name)
    for(const id of ['walk','run','Sprint_Loop','Crouch_Fwd_Loop','Running_Strafe_Left','Running_Strafe_Right','Walking_Backwards']){
      const clip=actor.clips[id]
      for(const track of clip.tracks){
        const values=track.values,d=track.getValueSize(),end=values.length-d
        if(d===4){
          const a=new Quaternion().fromArray(values).normalize(),b=new Quaternion().fromArray(values,end).normalize()
          assert.ok(a.angleTo(b)<.00001,id+' '+track.name+' seam '+a.angleTo(b))
        }else for(let j=0;j<d;j++)assert(Math.abs(values[j]-values[end+j])<.00001,id+' '+track.name)
      }
    }
  })
  test(name+' keeps both walk samples and a continuous pose on stair approach and exit',async()=>{
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const s={id:'home',p:[0,0],u:[0,-1],v:[1,0],y:0,levels:3,rise:3.3,steps:9,half:1.383,run:9*.263,length:9*.263+1.42}
    g.room={id:s.id,stairs:s,y:0}
    g.footfall=()=>{}
    const hands=['LeftHand','RightHand'].map(n=>actor.root.getObjectByName(n))
    const position=()=>hands.map(h=>h.getWorldPosition(new Vector3()))
    for(const hz of [60,30,120,0])for(const dir of [1,-1])for(const speed of [1.48,1.087,3.03]){
      actor.reset()
      g.speed=speed
      g.yaw=g.camYaw=dir>0?0:Math.PI
      let prev,inside=false,boundaries=0
      // Start well outside the fade. The zero case injects occasional 50 ms frames.
      for(let i=0,t=-80/60;t*speed<s.run+.85;i++){
        const dt=hz?1/hz:i%13===0?.05:1/60
        if(i)t+=dt
        const x=dir>0?t*speed:s.run-t*speed
        g.time=100+t
        g.p=onStair(s,x,.691)
        g.y=stairHeight(s,g.p,0)-dir*.023
        actor.root.position.set(g.p[0],g.y,g.p[1])
        actor.pose(g,g.time,dt)
        const total=Object.values(actor.actions).reduce((n,a)=>n+a.getEffectiveWeight(),0)
        assert(Math.abs(total-1)<.001,'action weight '+total+' at x='+x+' speed='+speed)
        const current=position()
        if(inside!==!!actor.treads){
          inside=!!actor.treads
          boundaries++
          if(speed<=1.48)for(const [j,p] of current.entries()){
            const travel=p.distanceTo(prev[j])/(60*dt)
            assert(travel<.10,'hand moved '+travel+' m per 1/60 s at x='+x)
          }
        }
        prev=current
      }
      assert.equal(boundaries,2)
    }
  })

  test(name+' places alternate boots on the actual steps of both flights in both directions',async()=>{
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const s={id:'home',p:[0,0],u:[0,-1],v:[1,0],y:0,levels:3,rise:3.3,steps:9,half:1.383,run:9*.263,length:9*.263+1.42}
    g.room={id:s.id,stairs:s,y:0}
    const pos=actor.mesh.geometry.attributes.position,v=new Vector3()
    const indices=[]
    for(let j=0;j<pos.count;j+=6)if(pos.getY(j)<.177)indices.push(j)
    for(const lane of [-1,1])for(const dir of [-1,1]){
      actor.reset();g.yaw=g.camYaw=dir===1?0:Math.PI;g.speed=1.087
      let steps=0
      g.footfall=()=>steps++
      for(let i=-39;i<=130;i++){
        const x=dir===1?i*g.speed/60:s.run-i*g.speed/60
        g.time=100+i/60
        g.p=onStair(s,x,lane*.691)
        g.y=stairHeight(s,g.p,lane>0?0:3.3)-dir*lane*.023
        actor.root.position.set(g.p[0],g.y,g.p[1]);actor.pose(g,g.time,1/60)
        actor.root.updateMatrixWorld(true)
        if(i<0)continue
        let error=Infinity
        for(const j of indices){
          actor.mesh.applyBoneTransform(j,v.fromBufferAttribute(pos,j)).applyMatrix4(actor.mesh.matrixWorld)
          error=Math.min(error,v.y-stairHeight(s,[v.x,v.z],g.y,true))
        }
        assert(error>-.018&&error<.064,'support sole height '+error)
      }
      assert(steps>=8&&steps<=13)
    }
  })
  test(name+' alternates footfalls at a jog and sprint across the split-level house',async()=>{
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const s={p:[0,0],u:[0,-1],v:[1,0],y:0,rise:1.87,steps:11,half:.78,run:3.19,indoor:true}
    g.space.get(g.p).surfaces=[{flight:s,box:[-.78,-s.run,.78,0],p:[[0,0],[0,-s.run]],r:.78,
      structure:{a:s.p,b:[0,-s.run],start:0,end:s.rise}}]
    for(const hz of [30,60,120,0])for(const dir of [1,-1])for(const speed of [1.48,3.03,5.69]){
      actor.reset()
      const strikes=[],hands=['LeftHand','RightHand'].map(n=>actor.root.getObjectByName(n))
      let before,onSteps=false
      g.yaw=g.camYaw=dir===1?0:Math.PI;g.speed=speed;g.sprint=speed>4
      g.footfall=(p,side,material)=>{
        if(-p[1]>=0&&-p[1]<=s.run)strikes.push({p,side,material})
      }
      for(let i=0,t=-.78/speed;t*speed<s.run+.66;i++){
        const dt=hz?1/hz:i%7===0?.05:1/60
        t+=dt
        const x=dir>0?t*speed:s.run-t*speed
        g.time=100+t
        g.p=onStair(s,x,.03)
        g.y=s.rise*Math.min(1,Math.max(0,x/s.run))
        actor.root.position.set(g.p[0],g.y,g.p[1]);actor.pose(g,g.time,dt)
        const at=hands.map(hand=>hand.getWorldPosition(new Vector3()))
        if(speed<2&&before&&!!actor.treads!==onSteps){
          for(const [j,p] of at.entries())assert.ok(p.distanceTo(before[j])/(60*dt)<.1,'abrupt hand transition at '+x)
        }
        before=at;onSteps=!!actor.treads
      }
      const stats=JSON.stringify({hz,dir,speed,strikes})
      assert.ok(strikes.length>=(speed<2?10:speed<4?4:3),stats)
      for(const [j,hit] of strikes.entries()){
        assert.equal(hit.material,'floor',stats)
        if(j)assert.notEqual(hit.side,strikes[j-1].side,stats)
      }
    }
  })

  test(name+' steps through a moving vehicle door and stands back on the ground',async()=>{
    const actor=await rig(name)
    for(let k=0;k<cabins.length;k++){
      const t=flat()
      t.vehicles=[{p:[0,0],yaw:Math.PI*.5,id:'ride',y:0,model:k}]
      const g=world({mode:'explore',outfit:name},t)
      g.p=[carDoors[k][0]-.39,1.839];g.yaw=g.camYaw=0
      const v=g.vehicles.ride
      for(const exit of [false,true]){
        g.drive(v)
        assert.equal(g.board.exit,exit)
        let open=0,prev,accum=0
        const {mesh}=actor,position=mesh.geometry.attributes.position
        const pt=new Vector3()
        for(let i=0;i<121&&g.board;i++){
          pose(actor,g,{},i)
          open=Math.max(open,g.board?.door||0)
          actor.root.updateMatrixWorld(true)
          const hip=actor.hips.getWorldPosition(new Vector3()).sub(actor.root.position)
          assert(Number.isFinite(hip.length()))
          if(prev)accum+=hip.distanceTo(prev)
          prev=hip
          if(i%5!==0)continue
          for(let j=0;j<position.count;j+=19){
            mesh.applyBoneTransform(j,pt.fromBufferAttribute(position,j)).applyMatrix4(mesh.matrixWorld)
            assert(pt.y>-.026,'boot below pavement')
            if(Math.abs(pt.z)<.623)assert(pt.y<cabins[k].roof,'head through roof of car '+k)
          }
        }
        assert.equal(open,1)
        assert.equal(g.board,null)
        assert(accum>.12&&accum<6)
      }
    }
  })
  test(name+' fits the passenger seat without reaching across to the driver',async()=>{
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const car=g.vehicles.test={id:'test',p:g.p.slice(),model:0,u:[.6,-.8],yaw:Math.atan2(.6,.8),bank:-.11,pitch:.17,y:g.y,ride:.014,steer:0}
    g.passenger=car;g.driving='test';g.yaw=g.camYaw=car.yaw
    const {mesh,root}=actor,v=new Vector3(),q=new Quaternion().setFromEuler(carRotation(car)).invert()
    const p=mesh.geometry.attributes.position
    for(let k=0;k<cabins.length;k++){
      car.model=k
      for(let i=0;i<=6;i++){
        car.steer=(i-3)/3
        root.position.set(0,0,0)
        actor.pose(g,i*.273,.18)
        root.updateMatrixWorld(true)
        for(let j=0;j<p.count;j+=i?12:1){
          mesh.applyBoneTransform(j,v.fromBufferAttribute(p,j)).applyMatrix4(mesh.matrixWorld)
          v.y-=car.ride;v.applyQuaternion(q)
          assert(v.y<cabins[k].roof&&v.y>.05&&v.z<.02&&v.z>-.74,'seat clearance at '+k)
        }
      }
    }
  })
  test(name+' works the short lever through both shifts with the other hand still steering',async()=>{
    const actor=await rig(name),g=world({mode:'explore',outfit:name})
    const v=g.vehicles.test={id:'test',p:g.p.slice(),model:0,u:[.6,-.8],yaw:Math.atan2(.6,.8),bank:.08,pitch:-.119,y:g.y,ride:.012,manual:3}
    g.driving='test';g.yaw=g.camYaw=v.yaw
    const {root}=actor,point=new Vector3(),q=new Quaternion().setFromEuler(carRotation(v)).invert()
    for(let k=0;k<cabins.length;k++)for(const dir of [-1,1])for(let i=0;i<24;i++){
      v.model=k;v.throwDir=dir;v.throwAge=i*.02;v.steer=.9*dir
      root.position.set(0,g.y,0)
      actor.pose(g,v.throwAge,.02)
      root.updateMatrixWorld(true)
      for(const hand of actor.driver.arms){
        point.copy(hand.palm).applyMatrix4(hand.hand.matrixWorld)
        const gap=point.distanceTo(hand.goal)
        assert(gap<.003,k+' / '+dir+' / '+i+' hand gap '+gap)
        if(hand.side===-1&&i>=8&&i<13){
          point.y-=v.ride+g.y
          point.applyQuaternion(q)
          assert(point.distanceTo(new Vector3(...shiftPoint(cabins[k].hip,lever(v)*.311)))<.003)
        }
      }
    }
  })
  test(name+' steers every car without losing the rim, clipping the roof or retaining the bank on exit',async()=>{
    const actor=await rig(name)
    const g=world({mode:'explore',outfit:name})
    const v=g.vehicles.test={id:'test',p:g.p.slice(),model:0,u:[.6,-.8],yaw:Math.atan2(.6,.8),bank:-.11,pitch:.17,y:g.y,ride:.014,steer:0}
    g.driving='test';g.yaw=g.camYaw=v.yaw
    const {mesh,root}=actor,point=new Vector3()
    const q=new Quaternion().setFromEuler(carRotation(v)).invert()
    const p=mesh.geometry.attributes.position
    for(let k=0;k<cabins.length;k++){
      v.model=k
      let highest=0,lowest=Infinity
      for(let i=0;i<=10;i++){
        v.steer=(i-5)/5;v.brake=i>7
        const origin=new Vector3(i%2?66:-62,g.y+v.ride,-26)
        root.position.copy(origin);root.position.y=g.y
        actor.pose(g,i*.21,.21)
        root.updateMatrixWorld(true)
        for(const grip of actor.driver.arms){
          point.copy(grip.palm).applyMatrix4(grip.hand.matrixWorld)
          assert(point.distanceTo(grip.goal)<.001,'hand came off wheel')
        }
        for(let j=0;j<p.count;j+=i?9:1){
          mesh.applyBoneTransform(j,point.fromBufferAttribute(p,j)).applyMatrix4(mesh.matrixWorld)
          point.sub(origin).applyQuaternion(q)
          highest=Math.max(highest,point.y)
          lowest=Math.min(lowest,point.y)
        }
      }
      assert(highest<cabins[k].roof&&lowest>.05,'seated driver within car '+k)
    }
    g.driving=null
    pose(actor,g,{w:true},1)
    assert(Math.abs(root.rotation.x)<.001&&Math.abs(root.rotation.z)<.001)
    assert(!actor.actions.Driving_Loop.getEffectiveWeight())
  })
  test(name+' operates the latch then crosses the frame without hitting a jamb',async()=>{
    const actor=await rig(name)
    for(const sign of [1,-1])for(const w of [1.42,1.83]){
      const t=flat(),a=[-sign*w/2,-1.52],b=[-a[0],a[1]]
      const f={id:'entry',p:[0,-1.52],a,b,u:[sign,0],out:[0,1],w,y:.08,name:'Shop'}
      t.doors.push(f)
      t.solids.push({a,b,y:.08,h:2.37,r:.055,door:f.id})
      for(const p of [a,b])t.solids.push({a:p,b:[p[0]*6,p[1]],y:0,h:3,r:.055})
      const g=world({mode:'explore',outfit:name},t)
      g.interact()
      assert(g.interaction&&!g.space.open.has(f.id))
      let error
      for(let i=0;i<114;i++){
        pose(actor,g,{},i)
        if(g.interaction?.done&&error===undefined)error=actor.grip.touchDistance
      }
      assert(error<.018,'latch clearance '+error)
      assert(g.space.open.has(f.id))
      assert(!g.interaction)
      advance(g,.74,{w:true})
      assert(g.p[1]<-2.28,'stuck at '+g.p)
    }
  })
  test(name+' touches the display case itself when approaching a counter at an angle',async()=>{
    const actor=await rig(name)
    for(const [x,z,angle] of [[.58,1.4,2.08],[-.32,1.82,0],[1.51,1.19,-.42],[-1.48,.23,1.7]]){
      const t=flat(),u=[Math.cos(angle),Math.sin(angle)],p=[0,0]
      const item={id:'store/shelf',room:'store',p,y:1.29,fitting:'shelf',counter:true,kind:'parts',name:'Gift shop'}
      const cabinet={type:'displayCase',p,u,w:1.92,d:.79,h:item.y,counter:true}
      const edges=rect(p,u,cabinet.w,cabinet.d)
      for(let i=0;i<4;i++)t.solids.push({a:edges[i],b:edges[(i+1)%4],y:0,h:item.y,r:.055,entity:item.id})
      t.rooms.push({id:item.room,name:item.name,y:0,box:[-4,-4,4,4],p:rect(p,u,6,6),fittings:[cabinet]})
      t.containers.push(item)
      const g=world({mode:'explore',outfit:name},t)
      g.p=basis(p,u)(x,z)
      aimAt(g,p,item.y)
      g.yaw=g.camYaw
      let count=0
      g.onPanel=(id,f)=>{assert.equal(id,'loot');assert.equal(f.id,item.id);count++}
      actor.reset()
      g.interact()
      assert(g.interaction)
      let gap
      for(let i=0;i<150&&g.interaction;i++){
        pose(actor,g,{},i)
        if(count&&gap===undefined){
          const hand=actor.grip.touchPosition,root=actor.root.position
          const q=[hand.x-root.x+g.p[0],hand.z-root.z+g.p[1]]
          // Check the top board in displayCase independently of the animation target.
          gap=Math.hypot(Math.max(0,Math.abs(dot(q,u))-.954),Math.max(0,Math.abs(dot(q,normal(u)))-.3905),hand.y-1.288)
        }
      }
      assert.equal(count,1)
      assert(gap<.04,'gap from counter '+gap+' at '+[x,z])
      assert.deepEqual(item.p,[0,0])
    }
  })
  test(name+' reaches each container before its contents appear',async()=>{
    const actor=await rig(name)
    for(const [y,kind,r] of [[.18,'bag',.22],[.7,'crate',.42],[.99,'scrap',.44],[1.36,'food',.3]]){
      const t=flat(),p=[0,-1.74]
      t.containers.push({id:kind,p,y,kind,name:'Storage'})
      t.solids.push({a:p,b:p,y:0,h:y,r})
      const g=world({mode:'explore',outfit:name},t)
      aimAt(g,p,y)
      let calls=0
      g.onPanel=(id,f)=>{assert.equal(id,'loot');assert.equal(f.kind,kind);calls++}
      g.interact()
      assert(g.interaction)
      assert.equal(calls,0)
      let error
      for(let i=0;i<142;i++){
        pose(actor,g,{},i)
        if(calls&&error===undefined)error=actor.grip.touchDistance
      }
      assert(error<.022,kind+' grip clearance '+error)
      assert.equal(calls,1)
      assert(!g.interaction)
    }
  })
  test(name+' cancels before touch, releases the sampled pose and retries without a duplicate sound or reveal',async()=>{
    const actor=await rig(name)
    for(const y of [.18,.69,.99,1.36])for(const hz of [30,60,120]){
      const tile=flat(),p=[0,-1.74]
      tile.containers.push({id:'tin',p,y,kind:'food',name:'Shelf'})
      tile.solids.push({a:p,b:p,y:0,h:y,r:.3})
      const g=world({mode:'explore',outfit:name},tile)
      actor.reset()
      const events=[]
      g.onPanel=id=>events.push([id,g.time])
      g.sound=id=>{if(id==='pack')events.push([id,g.time])}
      const tick=(keys={},dt=1/hz)=>{
        const substeps=Math.ceil(35*dt)
        advance(g,dt,keys,substeps/dt)
        actor.root.position.set(g.p[0],g.y,g.p[1])
        actor.pose(g,g.time,dt)
        return actor.hand.getWorldPosition(new Vector3())
      }
      for(let i=0;i<hz*.39;i++)tick()
      aimAt(g,p,y)
      g.interact()
      const first=g.interaction
      assert(first)
      while(first.progress<first.contactAt-.09&&first.time<2)tick()
      const hand=actor.hand.getWorldPosition(new Vector3())
      const z=g.p[1],after=tick({s:true})
      assert(g.p[1]>z&&!g.interaction)
      assert.equal(events.length,0)
      assert(hand.distanceTo(after)*hz/60<.12,'one-frame release '+[y,hz,hand.distanceTo(after)])
      for(let i=0;i<hz*.46;i++)tick()
      aimAt(g,p,y);g.interact()
      const retry=g.interaction
      assert(retry)
      let hit=false
      for(let i=0;i<hz*3&&g.interaction;i++){
        const stall=retry.time<retry.duration+retry.length*retry.contactAt&&
          retry.time+.05>=retry.duration+retry.length*retry.contactAt
        tick({},stall?.05:1/hz)
        if(events.length&&!hit){
          hit=true
          assert(retry.progress>=retry.contactAt&&retry.progress<=retry.markers.hold)
          assert(actor.grip.touchDistance<.04,'hand error '+[name,y,hz,actor.grip.touchDistance])
        }
      }
      assert(hit&&!g.interaction)
      assert.deepEqual(events.map(e=>e[0]),['pack','loot'])
      assert.equal(events[0][1],events[1][1])
    }
  })
  test(name+' enters water gradually and breathes while swimming or treading',async()=>{
    const actor=await rig(name),t=flat()
    t.features.push({kind:'line',p:[[-64,-10],[64,-10]],tags:{waterway:'river',width:10}})
    const g=world({mode:'explore'},t)
    let wading=0,swim=0,still=0,exited=false
    for(let i=0;i<620;i++){
      const moving=i<242||i>353,previous=g.y
      pose(actor,g,{w:moving,run:i<95},i)
      assert(Math.abs(g.y-previous)<.057,'sudden step '+(g.y-previous))
      if(g.immersion>.94){
        const h=actor.head.getWorldPosition(new Vector3()).y
        assert(h>.073&&h<.18,'neck at '+h)
        if(moving)swim++
        else still++
      }else if(g.swimming)wading++
      if(swim&&!g.swimming)exited=true
    }
    assert(wading>40&&still>80&&swim>120&&exited)
    assert(g.immersion===0&&actor.swim<.001&&Math.abs(g.y)<.001)
  })
  test(name+' keeps a compact arm swing and a continuous finger curve at full speed',async()=>{
    const actor=await rig(name),g=world({mode:'explore'})
    g.speed=5.69;g.velocity=[0,-g.speed]
    let low=Infinity,high=-Infinity
    for(let i=0;i<192;i++){
      g.time+=1/120
      actor.pose(g,g.time,1/120)
      if(i<102)continue
      for(const arm of actor.swing.arms){
        const p=arm.hand.getWorldPosition(new Vector3())
        low=Math.min(low,p.y);high=Math.max(high,p.y)
        assert(p.x*arm.s<0&&Math.abs(p.x)<.386,'shoulder spread '+p.x)
        assert(arm.points.length>16)
        assert(arm.range<.132)
      }
      assert(Math.min(actor.bend.x,actor.bend.y)>.61)
    }
    assert(high-low>.29)
    const {position,fingerArc}=actor.mesh.geometry.attributes
    const ids=actor.mesh.geometry.index.array
    const bent=i=>{
      const arm=actor.swing.arms[fingerArc.getW(i)>0?0:1]
      const p=new Vector3().fromBufferAttribute(position,i)
      const u=fingerArc.getX(i),k=fingerArc.getZ(i)
      if(k<=.001)return p
      const r=1/k-fingerArc.getY(i)
      return p.addScaledVector(arm.a,r*Math.sin(k*u)-u).addScaledVector(arm.c,r*(1-Math.cos(k*u)))
    }
    const p=new Vector3(),q=new Vector3()
    for(let i=0;i<ids.length;i++){
      const x=ids[i],y=ids[i-i%3+(i+1)%3]
      if(!fingerArc.getW(x)&&!fingerArc.getW(y))continue
      const length=p.fromBufferAttribute(position,x).distanceTo(q.fromBufferAttribute(position,y))
      if(length>.00065)assert(bent(x).distanceTo(bent(y))<length*2.3)
    }
  })
  test(name+' reaches a bench, plants both feet and stands without intersecting the seat',async()=>{
    const actor=await rig(name),t=flat()
    t.solids.push({a:[-.92,-1.28],b:[.92,-1.28],h:1.08,y:0,r:.055})
    t.fixtures.push({p:[0,-1.57],type:'seat',id:'bench',name:'Bench',front:[0,1],span:.49,depth:.653,floor:0,y:.492})
    const g=world({mode:'explore'},t)
    g.energy=52
    g.interact()
    assert.equal(g.seat.phase,'approach')
    for(let i=0;i<122;i++)pose(actor,g,{},i)
    assert.equal(g.seat.phase,'idle')
    assert(!g.space.solid(g.p,g.y,.33))
    const hip=actor.hips.getWorldPosition(new Vector3())
    assert(Math.abs(hip.z+1.37)<.04,'hip z '+hip.z)
    assert(hip.y>.64&&hip.y<.76,'hip y '+hip.y)
    assert(clearance(actor,g).every(d=>Math.abs(d)<.029),'boot gap '+clearance(actor,g))
    const energy=g.energy,clock=g.clock
    pose(actor,g,{jump:true},132)
    assert(g.clock>clock+29&&g.energy>energy)
    const reloaded=world({saved:structuredClone(g.snapshot())},t)
    assert(!reloaded.seat&&!reloaded.space.solid(reloaded.p,reloaded.y,.33))
    g.interact()
    for(let i=0;i<61;i++)pose(actor,g,{},141+i)
    assert(!g.seat&&actor.hips.position.y>.86)
  })
  test(name+' reaches a tucked chair from behind and returns to the aisle',async()=>{
    const actor=await rig(name),t=flat()
    // The physics body stays on the aisle side of the shared desk footprint.
    // Simulate a chair slightly off centre, with the survivor facing the work.
    const chair={p:[.173,-.817],stand:[0,0],type:'seat',id:'desk/chair/0',name:'Sit at desk',
      place:'desk',unit:'desk',front:[0,-1],span:0,depth:.478,floor:0,y:.493}
    t.solids.push({a:[-.93,-.53],b:[.93,-.53],h:1.34,y:0,r:.055,entity:'desk'})
    t.fixtures.push(chair)
    const g=world({mode:'explore'},t)
    aimAt(g,chair.p,chair.y)
    assert.equal(g.prompt?.item.id,chair.id)
    g.interact()
    for(let i=0;i<122;i++)pose(actor,g,{},i)
    assert.equal(g.seat.phase,'idle')
    const hip=actor.hips.getWorldPosition(new Vector3()).sub(actor.root.position)
    assert(Math.abs(hip.x-chair.p[0])<.052,'hip x '+hip.x)
    assert(hip.z<chair.p[1]&&hip.z>chair.p[1]-.191,'hip z '+hip.z)
    assert(hip.y>.637&&hip.y<.761,'hip y '+hip.y)
    assert(clearance(actor,g).every(d=>Math.abs(d)<.029),'boot gap '+clearance(actor,g))
    g.interact()
    for(let i=0;i<61;i++)pose(actor,g,{},141+i)
    assert(!g.seat&&!g.space.solid(g.p,g.y,.33))
    assert(actor.hips.position.y>.86)
  })
  test(name+' keeps a drawn bottle in the palm while walking, drinking and returning to rest',async()=>{
    const actor=await rig(name),g=world({mode:'explore'})
    g.water=15
    g.bag.water=2
    assert(g.holdItem('water'))
    let near=0
    for(let i=0;i<132;i++){
      if(i===24)assert(g.useFromPack('water'))
      pose(actor,g,i<16?{forward:1}:{},i)
      const grip=actor.grip
      assert(grip.enabled,'grip missing on frame '+i)
      assert.equal(grip.item,'water')
      assert.equal(grip.scale,1)
      assert.equal(actor.gripWeight.value,1)
      const wrist=actor.hand.getWorldPosition(new Vector3())
      assert(Math.abs(wrist.distanceTo(grip.position)-grip.palm.length())<1e-4)
      if(grip.contact>.999){
        const rim=new Vector3(0,.129,0).applyQuaternion(grip.rotation).add(grip.position)
        assert(rim.distanceTo(grip.lipPosition)<.015)
        near++
      }
      if(i<24||i>121){
        assert.equal(grip.contact,0)
        const bottle=actor.root.worldToLocal(grip.position.clone())
        assert(bottle.z>.14&&bottle.z<.52,'distance from body '+bottle.z)
        assert(bottle.y>.7&&bottle.y<1.4,'height '+bottle.y)
      }
    }
    assert(near>19)
    assert.equal(g.bag.water,1)
    assert(g.holdItem('water'))
    pose(actor,g,{},132)
    assert(!actor.grip.enabled)
    assert.equal(actor.gripWeight.value,0)
  })
  test(name+' brings a bottle rim to the moving face using a fixed arm length',async()=>{
    const actor=await rig(name),g=world({mode:'explore'})
    g.water=10
    assert(g.use('water'));assert(g.gesture.drink)
    let near=0,last=null
    for(let i=0;i<102;i++){
      g.camYaw=i*.008
      pose(actor,g,{},i)
      const grip=actor.grip
      if(!grip.enabled)continue
      assert(grip.position.toArray().every(Number.isFinite))
      if(grip.contact>.999){
        const rim=new Vector3(0,.129,0).applyQuaternion(grip.rotation).add(grip.position)
        const distance=rim.distanceTo(grip.lipPosition)
        assert(distance<.015,'lip clearance '+distance)
        near++
      }
      const arm=actor.hand.getWorldPosition(new Vector3()).distanceTo(actor.elbow.getWorldPosition(new Vector3()))
      if(last!==null)assert(Math.abs(arm-last)<.0001)
      last=arm
    }
    assert(near>19&&!actor.grip.enabled)
    const {position,gripDelta}=actor.mesh.geometry.attributes
    const ids=actor.mesh.geometry.index.array,x=new Vector3(),y=new Vector3(),d=new Vector3()
    assert(gripDelta.array.some(n=>Math.abs(n)>.032))
    for(let i=0;i<ids.length;i++){
      const a=ids[i],b=ids[i-i%3+(i+1)%3]
      x.fromBufferAttribute(position,a);y.fromBufferAttribute(position,b)
      const length=x.distanceTo(y)
      if(length<.001)continue
      x.add(d.fromBufferAttribute(gripDelta,a));y.add(d.fromBufferAttribute(gripDelta,b))
      assert(x.distanceTo(y)<length*2.1,'deformation at vertex '+a)
    }
  })
  test(name+' shifts weight one boot at a time and holds a still pose without drift',async()=>{
    const actor=await rig(name),g=world({mode:'explore'})
    g.focus=true
    const stepped=new Set()
    for(let i=0;i<148;i++){
      if(i>=12&&i<=54)g.camYaw+=.047
      pose(actor,g,{},i)
      const legs=actor.feet.legs
      for(const leg of legs)if(leg.lift>.051)stepped.add(leg)
      assert(Math.min(...legs.map(l=>l.lift))<.026)
      assert(legs.every(l=>Math.abs(l.twist)<.82))
    }
    assert.equal(stepped.size,2)
    assert(clearance(actor,g).every(d=>Math.abs(d)<.025))
    const bones=actor.mesh.skeleton.bones
    const held=bones.map(b=>b.quaternion.clone())
    const pelvis=actor.hips.position.clone()
    for(let i=0;i<80;i++)actor.pose(g,g.time,0)
    assert(pelvis.distanceTo(actor.hips.position)<1e-5)
    for(const [i,b] of bones.entries()){
      assert(Math.abs(held[i].dot(b.quaternion))>.99999,'changed '+b.name)
    }
  })
  test(name+' binds the entire wardrobe body to the same joints and only shows carried gear when worn',async()=>{
    const a=await rig(name),g=world({mode:'explore',outfit:name})
    pose(a,g,{},0)
    assert(!a.mesh.visible&&a.clothes.visible)
    assert(!a.fitted.items.some(i=>i.id==='daypack'))
    const empty=a.clothes
    g.equip.back='pack'
    pose(a,g,{w:true},1)
    assert(a.fitted.items.some(i=>i.id==='daypack'))
    assert.equal(empty.parent,null)
    const geo=a.clothes.geometry,n=geo.attributes.position.count
    const {skinWeight,skinIndex}=geo.attributes
    const bonded=new Set()
    for(const attr of Object.values(geo.attributes))assert.equal(attr.count,n)
    for(let i=0;i<n;i++){
      let total=0
      for(let j=0;j<4;j++)total+=skinWeight.getComponent(i,j)
      assert(Math.abs(total-1)<.005)
      bonded.add(a.clothes.skeleton.bones[skinIndex.getX(i)].name)
    }
    for(const joint of ['Head','LeftForeArm','RightForeArm','LeftFoot','RightFoot'])assert(bonded.has(joint),joint)
    assert(geo.index.array.every(i=>i<n))
    assert(geo.attributes.position.array.every(Number.isFinite))
    assert(geo.attributes.normal.array.every(Number.isFinite))
    delete g.equip.back
    pose(a,g,{},2)
    assert(!a.fitted.items.some(i=>i.id==='daypack'))
    assert.equal(a.clothes.geometry.index.count,empty.geometry.index.count)
  })
  test(name+' keeps the equipment fitted to the same joints across movement and rebases',async()=>{
    const actor=await rig(name)
    const g=world({mode:'explore'})
    g.equip={body:'vest',hands:'gloves',feet:'boots',back:'pack',gun:'warden'}
    assert(actor.mesh.skeleton.bones.some(b=>b.name==='Spine01'))
    for(let i=0;i<149;i++){
      g.focus=i>84
      pose(actor,g,{w:i<85,run:true,a:i>85},i)
      actor.root.updateMatrixWorld(true)
      const poseData=actor.fieldPose
      assert(poseData.show)
      const palm=actor.driver.arms[1],joint=palm.hand
      const p=joint.getWorldPosition(new Vector3()).add(palm.palm.clone().applyQuaternion(joint.getWorldQuaternion(new Quaternion())))
      const distance=p.distanceTo(poseData.position)
      assert(distance<.002,'held prop lost contact with animated hand by '+distance)
      for(const id of ['workGloves','workBoots','vest'])assert(actor.fitted.items.some(i=>i.id===id),id)
    }
  })
  test(name+' clears both edges of a low bench during a vault',async()=>{
    const actor=await rig(name)
    const solids=[-.58,-1.22].map(z=>({a:[-1,z],b:[1,z],y:0,h:1.08,r:.055}))
    const g=world({mode:'explore'},flat(0,0,solids))
    const p=actor.mesh.geometry.attributes.position,v=new Vector3()
    const indices=[]
    for(let i=0;i<p.count;i++)if(p.getY(i)<.255)indices.push(i)
    for(let i=0;i<19;i++)pose(actor,g,{},i)
    let air=false
    for(let i=0;i<66;i++){
      pose(actor,g,{w:true,jump:i===0},i)
      actor.root.updateMatrixWorld(true)
      if(!g.vault)break
      air=true
      for(const j of indices){
        v.fromBufferAttribute(p,j)
        actor.mesh.applyBoneTransform(j,v).applyMatrix4(actor.mesh.matrixWorld)
        if(v.z<=-.58&&v.z>=-1.22)assert(v.y>=1.08,'collision at '+g.vault.progress)
      }
    }
    assert(air&&!g.vault&&g.p[1]<-1.7)
  })
  test(name+' anchors boots on grades and alternates footfalls in each direction',async()=>{
    const actor=await rig(name)
    const g=world({mode:'explore'})
    g.space.height=([x,z])=>x*.088+z*.036
    for(let i=0;i<45;i++)pose(actor,g,{},i)
    const resting=clearance(actor,g)
    assert(resting.every(h=>Math.abs(h)<.02),'idle clearance '+resting)
    for(const controls of [{a:true},{d:true},{s:true},{w:true},{w:true,run:true}]){
      const game=world({mode:'explore'})
      game.focus=!controls.w
      const sounds=[]
      game.sound=(name,p)=>sounds.push({name,p})
      actor.reset()
      const lowest=[Infinity,Infinity]
      for(let i=0;i<135;i++){
        pose(actor,game,controls,i)
        if(i>33)clearance(actor,game).forEach((v,j)=>lowest[j]=Math.min(lowest[j],v))
      }
      assert(lowest.every(v=>Math.abs(v)<.02),JSON.stringify(controls)+' boot contact '+lowest)
      assert(sounds.length>=3&&sounds.length<=10,JSON.stringify(controls)+' footfalls '+sounds.length)
      assert(sounds.every(s=>s.name==='grass'&&s.p.every(Number.isFinite)))
      assert(actor.mesh.skeleton.bones.every(b=>b.matrixWorld.elements.every(Number.isFinite)))
    }
  })
}
test('each survivor plants a hand on the van lip and both boots clear it after a coordinate rebase',async()=>{
  const dt=1/60
  for(const name of Object.keys(outfits)){
    const actor=await rig(name),t=flat()
    t.vehicles.push({id:'van',p:[0,-1.62],yaw:Math.PI/2,model:2,y:0})
    const g=world({mode:'explore',outfit:name},t)
    for(let i=0;i<31;i++)pose(actor,g,{},i)
    advance(g,dt,{jump:true})
    const plan=g.vault,deck=g.space.decks.get(plan.support)
    let closest=Infinity,lowest=Infinity
    for(let i=0;i<100&&g.vault;i++){
      const shift=i<10?0:128
      actor.root.position.set(g.p[0]+shift,g.y,g.p[1])
      actor.pose(g,g.time,dt);actor.root.updateMatrixWorld(true)
      for(const arm of actor.driver.arms){
        const point=arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
        const goal=new Vector3(plan.ledge[0]+shift+.203*arm.side,plan.top+.022,plan.ledge[1])
        closest=Math.min(closest,point.distanceTo(goal))
      }
      for(const leg of actor.feet.legs)for(const j of leg.indices){
        const m=actor.mesh,v=new Vector3().fromBufferAttribute(m.geometry.attributes.position,j)
        m.applyBoneTransform(j,v).applyMatrix4(m.matrixWorld)
        const q=roofAt(g.space,deck,[v.x-shift,v.z])
        if(Math.abs(q.z)<.79)lowest=Math.min(lowest,v.y-q.y)
      }
      advance(g,dt)
    }
    assert.equal(g.support,'van')
    assert(closest<.094,name+' hand missed the lip by '+closest)
    assert(lowest>-.031&&lowest<.045,name+' boot clearance was '+lowest)
  }
})

test('three pursuit styles use directed gaze and seamless foot cycles on every crowd rig',async()=>{
  const samples=37
  assert(Math.ceil(rows*library.length/2)<=2048)
  for(const [i,name] of library.entries()){
    const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
    const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
    const mesh=root.getObjectByProperty('isSkinnedMesh',true)
    const joints=mesh.skeleton.bones,head=joints.findIndex(b=>b.name==='Head')
    const atlas=new Float32Array(joints.length*16*rows*library.length)
    bake({root,mesh,animations},i,atlas)
    const frame=(clip,j)=>((i*rows+clip*samples+j)*joints.length)*16
    assert(atlas.every(Number.isFinite))
    assert(animations.some(a=>a.name==='ClimbUp_1m'))
    const stride=joints.length*16
    // The face must still be visible under a brim during an idle, a
    // window press or a search. Keep lateral glances and a natural dip.
    const facingAt=(slot,key,bone=head)=>new Vector3(0,0,1).transformDirection(new Matrix4()
      .fromArray(atlas,(i*rows+slotStart(slot)+key)*stride+bone*16))
    const neck=joints.indexOf(joints[head].parent)
    for(const [slot,end] of [[0,36],[13,7],[15,18],[16,18],[17,18],[18,18],[19,18],[20,18]]){
      const xs=[]
      for(let j=0;j<=end;j++){
        const aim=facingAt(slot,j)
        assert(aim.y>-.45&&aim.z>.57,name+' buried face in pose '+slot+' key '+j)
        assert(aim.angleTo(facingAt(slot,j,neck))<.82,name+' bent at the skull instead of the neck')
        if(j)assert(aim.angleTo(facingAt(slot,j-1))<(slot===13?.42:.32),name+' snapped between samples')
        xs.push(aim.x)
      }
      if(slot===0||slot===13)assert(facingAt(slot,0).distanceTo(facingAt(slot,end))<.0001)
      if(slot===0||slot===15||slot===16)assert(Math.max(...xs)-Math.min(...xs)>(slot?.48:.18))
    }
    const takeoff=(i*rows+slotStart(14))*stride
    const brace=takeoff-8*stride
    for(const side of ['LeftHand','RightHand']){
      const offset=brace+joints.findIndex(b=>b.name===side)*16
      let movement=0
      for(let k=0;k<16;k++){
        movement+=Math.abs(atlas[offset+k]-atlas[offset+3*stride+k])
        assert(Math.abs(atlas[offset+k]-atlas[offset+7*stride+k])<.0001)
      }
      assert(movement>.14,name+' should move '+side+' at the window')
    }
    const knee=joints.findIndex(b=>b.name==='LeftLeg')*16
    const start=new Matrix4().fromArray(atlas,takeoff+knee)
    const lift=new Matrix4().fromArray(atlas,takeoff+knee+stride*8)
    assert(start.elements.some((value,index)=>Math.abs(value-lift.elements[index])>.19))
    for(const clip of [1,2,3,7,8,9,10,11,12]){
      const initial=frame(clip,0),end=frame(clip,samples-1)
      for(let n=0;n<16*joints.length;n++)assert(Math.abs(atlas[initial+n]-atlas[end+n])<.00005)
      if(clip%3===1)continue
      for(let j=0;j<samples;j++){
        const matrix=new Matrix4().fromArray(atlas,frame(clip,j)+head*16)
        const forward=new Vector3(0,0,1).transformDirection(matrix)
        assert(forward.z>.79&&forward.y>-.46,name+' must look toward the chase direction')
      }
    }
  }
})


