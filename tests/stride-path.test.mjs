import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Quaternion,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {outfits,Survivor} from '../src/survivor.js'
import {selectGun} from '../src/field-state.js'
import {GRID,SIZE} from '../src/geo.js'
import {flat,input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
const level=()=>0,grade=(x,z)=>.095*x-.116*z
const position=bone=>new Vector3().setFromMatrixPosition(bone.matrixWorld)
const rotation=bone=>new Quaternion().setFromRotationMatrix(bone.matrixWorld).normalize()
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:()=>({defines:{}})},name,{root,mesh,animations})
}

function trial(a,hz,floor=level){
  const tile=flat()
  if(floor!==level)for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++)
    tile.heights[j*(GRID+1)+i]=floor(SIZE*(i/GRID-.5),SIZE*(j/GRID-.5))
  const g=world({mode:'explore',outfit:a.name},tile)
  a.reset()
  let frame=0,offset,hit
  g.footfall=(p,side)=>{hit=side>0?1:0}
  const tick=keys=>{
    hit=-1
    g.update(1/hz,{...input,...keys})
    offset=frame++%9<3?128:0
    a.root.position.set(g.p[0]+offset,g.y,g.p[1])
    a.pose(g,g.time,1/hz)
    a.root.updateMatrixWorld(true)
    return hit
  }
  const vertex=i=>{
    const m=a.clothes,v=new Vector3().fromBufferAttribute(m.geometry.attributes.position,i)
    m.applyBoneTransform(i,v).applyMatrix4(m.matrixWorld)
    v.x-=offset
    return v
  }
  const gap=v=>v.y-floor(v.x,v.z)
  return {g,tick,vertex,gap}
}

// Track the same material point for the entire contact. The ankle moves
// with the roll of the shoe and can hide a slide at the ball of the foot.
function shoes(a){
  const {skeleton,geometry}=a.clothes,p=geometry.attributes.position
  return a.feet.legs.map(({boot})=>{
    const bind=skeleton.boneInverses[skeleton.bones.indexOf(boot)].clone().invert()
    const sole=[]
    let heel,ball
    for(let i=0;i<p.count;i++)if(p.getY(i)<.04&&p.getX(i)*bind.elements[12]>0){
      sole.push(i)
      const z=p.getZ(i)-bind.elements[14]
      if(z<0&&(heel===undefined||p.getY(i)<p.getY(heel)))heel=i
      if(z>.06&&(ball===undefined||p.getY(i)<p.getY(ball)))ball=i
    }
    assert(Number.isInteger(heel)&&Number.isInteger(ball))
    return {sole,heel,ball}
  })
}

for(const name of Object.keys(outfits)){
  test(name+' plants the fitted heel and forefoot, including slow focused steps',async()=>{
    const a=await rig(name)
    const cases=[
      [{w:true,slow:true}],[{w:true}],[{w:true,run:true}],[{w:true},true],[{s:true,a:true},true],
      [{w:true,slow:true},true,true],[{s:true,slow:true},true,true],[{d:true,slow:true},true,true]
    ]
    for(const hz of [30,60,120])for(const [keys,focus=false,crouch=false] of cases){
      const {g,tick,vertex,gap}=trial(a,hz,hz===60?grade:level)
      g.focus=focus;g.crouch=crouch
      for(let i=0;i<1.2*hz;i++)tick(keys)
      const boots=shoes(a),anchors=new Map(),samples=new Set(),heard=new Set()
      let slide=0,sound=0,low=Infinity
      for(let i=0;i<2.6*hz;i++){
        const hit=tick(keys)
        for(const [j,{heel,ball,sole}] of boots.entries()){
          for(const id of [heel,ball]){
            const v=vertex(id),height=gap(v)
            low=Math.min(low,height)
            if(height>.016){anchors.delete(id);continue}
            if(!anchors.has(id)){anchors.set(id,v);continue}
            samples.add(id)
            slide=Math.max(slide,v.distanceTo(anchors.get(id)))
          }
          if(j===hit){
            let contact=Infinity
            for(const id of sole)contact=Math.min(contact,gap(vertex(id)))
            heard.add(j)
            sound=Math.max(sound,Math.abs(contact))
            low=Math.min(low,contact)
          }
        }
      }
      const why=JSON.stringify({hz,keys,focus,crouch,slide,sound,low})
      assert.equal(samples.size,4,why)
      assert.equal(heard.size,2,why)
      assert(slide<(crouch?.022:.041)&&sound<.013&&low>-.007,why)
    }
  })

  test(name+' carries a moving pose through reversal, guard, takeoff and landing',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120])for(const mode of ['reverse','sprint','guard','jump','leap','pivot']){
      const pivot=mode==='pivot',jump=mode==='jump'||mode==='leap'
      const {g,tick,vertex,gap}=trial(a,hz,jump&&hz===60?grade:level)
      const run=mode==='sprint'||mode==='leap'
      g.focus=pivot
      for(let i=0;i<1.2*hz;i++)tick({w:!pivot,run})
      const boots=shoes(a)
      if(pivot)g.camYaw=Math.PI-.01
      if(mode==='guard')g.focus=true
      const tracked=[a.root,a.head,...a.feet.legs.map(l=>l.boot),...a.swing.arms.map(l=>l.upper)]
      const peak=tracked.map(()=>0)
      let last=tracked.map(rotation),span=Infinity,low=Infinity,touch=Infinity,landed=false
      for(let i=0;i<1.3*hz;i++){
        const air=g.air,back=mode==='reverse'||mode==='sprint'
        tick({w:!pivot&&!back,s:back,run,jump:jump&&i===0})
        const q=tracked.map(rotation)
        q.forEach((r,j)=>{peak[j]=Math.max(peak[j],r.angleTo(last[j])*hz/60)})
        last=q
        const [left,right]=a.feet.legs.map(l=>position(l.boot))
        span=Math.min(span,left.sub(right).applyQuaternion(a.root.quaternion.clone().invert()).x)
        if(jump){
          let bottom=Infinity
          for(const {sole} of boots)for(const id of sole)bottom=Math.min(bottom,gap(vertex(id)))
          low=Math.min(low,bottom)
          if(air&&!g.air){touch=bottom;landed=true}
        }
      }
      const why=JSON.stringify({mode,hz,span,peak,low,touch})
      assert(peak[0]<.22&&peak[1]<.29&&span>.10,why)
      assert(Math.max(peak[2],peak[3])<(pivot?.46:.40),why)
      if(mode==='guard')assert(Math.max(peak[4],peak[5])<.24,why)
      if(jump)assert(landed&&low>-.009&&touch<.018,why)
    }
  })

  test(name+' transfers a loaded heel from the air into recovery without dragging the sole',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,60,120])for(const moving of [false,true]){
      const {g,tick,vertex,gap}=trial(a,hz,grade)
      const keys={w:moving,run:moving}
      for(let i=0;i<1.5*hz;i++)tick(keys)
      const boots=shoes(a),anchors=new Map()
      let landed=false,slide=0,count=0
      for(let i=0;i<1.18*hz;i++){
        const air=g.air
        tick({...keys,jump:i===0})
        if(air&&!g.air)landed=true
        for(const {heel,ball} of boots)for(const id of [heel,ball]){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id)){anchors.set(id,v);continue}
          if(landed)count++
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
        }
      }
      assert(landed&&count>hz*.2&&slide<.022,JSON.stringify({hz,moving,slide,count}))
    }
  })

  test(name+' transfers the load on interrupted walking and crouching steps',async()=>{
    const a=await rig(name)
    for(const hz of [30,60,120])for(const crouch of [false,true]){
      const {g,tick,vertex,gap}=trial(a,hz)
      g.crouch=crouch
      for(let i=0;i<1.2*hz;i++)tick({})
      const boots=shoes(a),anchors=new Map()
      let last=a.feet.legs.map(leg=>rotation(leg.lower)),peak=0,slide=0
      for(let i=0;i<2*hz;i++){
        tick({w:i/hz%.34<.125,slow:!crouch})
        const next=a.feet.legs.map(leg=>rotation(leg.lower))
        next.forEach((q,j)=>{peak=Math.max(peak,q.angleTo(last[j])*hz/60)})
        last=next
        for(const {heel,ball} of boots)for(const id of [heel,ball]){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id))anchors.set(id,v)
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
        }
      }
      assert(peak<.36&&slide<.06,JSON.stringify({hz,crouch,peak,slide}))
    }
  })

  test(name+' keeps each planted shoe through turns, starts and stops while carrying gear',async()=>{
    const a=await rig(name)
    // Reverse at several points in the support and recovery arcs. A
    // change of heading immediately after a heel strike is the worst
    // case for a fresh world anchor, especially on a lowered weapon.
    const cases=[
      [.87,{w:true,slow:true},{s:true,slow:true}],
      [1.36,{w:true},{a:true}],
      [.87,{w:true,run:true},{s:true,run:true}],
      [1.2,{w:true},{s:true},'warden'],
      [1.2,{w:true},{s:true},'fw125'],
      [2.4,{},{s:true,run:true}],
      [1.2,{w:true,run:true},{},'warden'],
      [1.2,{d:true},{},null,true],[1.36,{s:true},{},null,true]
    ]
    for(const hz of [24,60,120])for(const [delay,before,after,held,focus=false] of cases){
      const {g,tick,vertex,gap}=trial(a,hz)
      if(held)assert(selectGun(g,held))
      g.focus=focus
      for(let i=0;i<Math.round(delay*hz);i++)tick(before)
      const boots=shoes(a),anchors=new Map()
      let turn=0,spin=0,span=Infinity,slide=0,count=0
      const joints=[a.root,...a.feet.legs.map(l=>l.boot)]
      let last=joints.map(rotation)
      for(let i=0;i<.68*hz;i++){
        tick(after)
        const current=joints.map(rotation)
        turn=Math.max(turn,current[0].angleTo(last[0])*hz/60)
        for(let j=1;j<3;j++)spin=Math.max(spin,current[j].angleTo(last[j])*hz/60)
        last=current
        const [left,right]=a.feet.legs.map(l=>position(l.boot))
        span=Math.min(span,left.sub(right).applyQuaternion(a.root.quaternion.clone().invert()).x)
        for(const {heel,ball} of boots)for(const id of [heel,ball]){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id)){anchors.set(id,v);continue}
          count++
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
        }
      }
      const why=JSON.stringify({hz,before,after,held,count,slide,turn,spin,span})
      assert(count>2&&slide<.039&&span>.106,why)
      assert(turn<.211&&spin<.4,why)
    }
  })

  test(name+' carries wrist and hip momentum through interrupted pushes',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,60,120])for(const slow of [false,true]){
      const {g,tick}=trial(a,hz)
      Object.defineProperty(g,'degrees',{value:18})
      let last,velocity,wrist=0,pelvis=0
      for(let i=-Math.round(2.24*hz);i<.89*hz;i++){
        tick({w:i>=0&&i/hz%.34<.125,slow})
        if(i< -2)continue
        const local=b=>position(b).sub(a.root.position).applyQuaternion(a.root.quaternion.clone().invert())
        const [l,r]=a.feet.legs.map(leg=>local(leg.upper))
        const points=[local(a.swing.arms[0].hand),l.lerp(r,.5)]
        if(last){
          const next=points.map((p,j)=>p.clone().sub(last[j]).multiplyScalar(hz))
          if(velocity){
            wrist=Math.max(wrist,next[0].distanceTo(velocity[0])*hz)
            pelvis=Math.max(pelvis,next[1].distanceTo(velocity[1])*hz)
          }
          velocity=next
        }
        last=points
      }
      assert(wrist<(slow?212:310)&&pelvis<199,JSON.stringify({hz,slow,wrist,pelvis}))
    }
  })

  test(name+' lifts the passing foot before reversing a focused strafe',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,30,60,120])for(const diagonal of [false,true]){
      const {g,tick,gap,vertex}=trial(a,hz,hz===60?grade:level)
      g.focus=true;g.crouch=hz===120
      for(let i=0;i<Math.round((diagonal?1.29:1.08)*hz);i++)tick({d:true,w:diagonal})
      const ids=shoes(a).flatMap(({heel,ball})=>[heel,ball]),anchors=new Map()
      let slide=0,span=Infinity,count=0
      for(let i=0;i<.58*hz;i++){
        tick({a:true,s:diagonal})
        const [l,r]=a.feet.legs.map(leg=>position(leg.boot))
        span=Math.min(span,l.sub(r).applyQuaternion(a.root.quaternion.clone().invert()).x)
        for(const id of ids){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id)){anchors.set(id,v);continue}
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
          count++
        }
      }
      assert(span>.13&&slide<.034&&count>3,JSON.stringify({hz,diagonal,span,slide,count}))
    }
  })

  test(name+' rests a hand at the waist and looks ahead over a lowered prop',async()=>{
    const a=await rig(name),sk=a.mesh.skeleton
    const head=sk.boneInverses[sk.bones.indexOf(a.head)]
    const bend=(upper,lower,end)=>position(lower).sub(position(upper)).angleTo(position(end).sub(position(lower)))
    for(const hz of [24,60,120]){
      const {g,tick}=trial(a,hz)
      Object.defineProperty(g,'degrees',{value:18})
      for(let i=0;i<2.2*hz;i++)tick({})
      const [left,right]=a.swing.arms
      const height=position(left.hand).y-position(right.hand).y
      assert(height>.084&&height<.3,'resting wrist height '+height)
      assert(bend(left.upper,left.hand.parent,left.hand)>1.1)
      assert(bend(right.upper,right.hand.parent,right.hand)<.46)
      assert(a.bend.x<.2&&a.bend.y>.28)
      for(let i=0;i<.58*hz;i++)tick({w:true,slow:true})
      assert(a.balance.repose<.015)
      g.camYaw=g.yaw-1.15
      for(const id of ['warden','fw125']){
        assert(selectGun(g,id))
        for(let i=0;i<1.3*hz;i++)tick({})
        const gaze=new Vector3(0,0,1).transformDirection(head).transformDirection(a.head.matrixWorld)
          .applyQuaternion(a.root.quaternion.clone().invert())
        assert(gaze.z>.88&&Math.abs(gaze.y)<.22,id+' gaze '+gaze.toArray())
        for(const {upper,lower,boot} of a.feet.legs){
          const knee=bend(upper,lower,boot)
          assert(knee>.25&&knee<.85,id+' knee '+knee)
        }
      }
    }
  })

  test(name+' holds one palm ahead of the other while stepping low',async()=>{
    const a=await rig(name),{g,tick}=trial(a,60)
    g.crouch=true
    for(const w of [false,true]){
      for(let i=0;i<136;i++){
        tick({w})
        if(i<40)continue
        const [left,right]=a.swing.arms.map(arm=>position(arm.hand))
        const lead=right.sub(left).applyQuaternion(a.root.quaternion.clone().invert())
        assert(lead.z>(w?.08:.17),'palm lead '+lead.z)
      }
    }
  })

  test(name+' steps into a rifle stance and rolls the rear heel into a squat',async()=>{
    const a=await rig(name)
    a.view.player=a
    const local=bone=>position(bone).sub(a.root.position).applyQuaternion(a.root.quaternion.clone().invert())
    const bend=(u,v,w)=>position(v).sub(position(u)).angleTo(position(w).sub(position(v)))
    for(const hz of [24,60,120]){
      const {g,tick,vertex,gap}=trial(a,hz)
      Object.defineProperty(g,'degrees',{value:18})
      for(let i=0;i<2.35*hz;i++)tick({})
      assert(a.fittedHero)
      for(const {upper,lower,boot} of a.feet.legs)assert(bend(upper,lower,boot)<.31)
      assert(selectGun(g,'warden'))
      for(let i=0;i<hz;i++)tick({})
      const [off,main]=a.driver.arms
      assert(bend(off.upper,off.wrist,off.hand)>.45,'straight support arm at low ready')
      const [front,rear]=shoes(a)
      g.focus=true
      let hip=local(a.hips),speed=0
      const lifted=new Set()
      for(let i=0;i<.85*hz;i++){
        tick({})
        const next=local(a.hips)
        speed=Math.max(speed,next.distanceTo(hip)*hz)
        hip=next
        const heights=[front,rear].map(({heel})=>gap(vertex(heel)))
        assert(Math.min(...heights)<.018)
        heights.forEach((h,j)=>{if(h>.035)lifted.add(j)})
      }
      assert.deepEqual([...lifted],[1,0])
      assert(speed<1.6,'hip speed when taking aim '+speed)
      const [left,right]=a.feet.legs.map(l=>local(l.boot))
      assert(left.x-right.x>.31&&left.z-right.z>.27)
      for(const {upper,lower,boot} of a.feet.legs){
        const flex=bend(upper,lower,boot)
        assert(flex>.24&&flex<.71,'knee bend '+flex)
      }
      const anchor=vertex(front.ball)
      g.crouch=true
      for(let i=0;i<.58*hz;i++){
        tick({})
        assert(vertex(front.ball).distanceTo(anchor)<.018)
      }
      const shoulders=local(off.upper).lerp(local(main.upper),.5)
      const [lead,trail]=a.feet.legs.map(l=>local(l.boot))
      assert(shoulders.z-local(a.hips).z>.137)
      assert(local(a.head).z>(lead.z+trail.z)*.5)
      assert(bend(off.upper,off.wrist,off.hand)>.48)
      assert(gap(vertex(rear.heel))>.055)
      assert(rear.sole.some(id=>Math.abs(gap(vertex(id)))<.015))
      g.focus=false
      for(let i=0;i<.58*hz;i++)tick({})
      assert(gap(vertex(rear.heel))>.055)
      assert(vertex(front.ball).distanceTo(anchor)<.018)
    }
  })

  test(name+' pivots on fitted soles without spinning the loaded boot under an aimed rifle',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,60,120])for(const sign of [-1,1])for(const low of [false,true]){
      const {g,tick,vertex,gap}=trial(a,hz,hz===60?grade:level)
      assert(selectGun(g,'warden'))
      g.focus=true;g.crouch=low
      for(let i=0;i<hz;i++)tick({})
      const ids=shoes(a).flatMap(boot=>[boot.heel,boot.ball]),anchors=new Map()
      let slide=0,spin=0,previous=rotation(a.root)
      for(let i=0;i<.65*hz;i++){
        for(const id of ids){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id))anchors.set(id,v)
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
        }
        g.camYaw=sign*(Math.PI-.01)
        tick({})
        const q=rotation(a.root)
        spin=Math.max(spin,q.angleTo(previous)*hz)
        previous=q
      }
      const aim=new Vector3(0,0,1).applyQuaternion(a.fieldPose.rotation)
      const error=Math.abs(Math.sin(Math.atan2(aim.x,-aim.z)-g.camYaw))
      assert(aim.z>0&&error<.025&&spin<8&&slide<.024,JSON.stringify({hz,sign,low,spin,slide,error}))
    }
  })

  test(name+' transfers a firing pivot onto the toe without dragging the loaded boot',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,60,120])for(const sign of [-1,1])for(const ready of [false,true]){
      const {g,tick,gap,vertex}=trial(a,hz,hz===60?grade:level)
      assert(selectGun(g,'warden'))
      g.focus=ready;g.crouch=ready&&hz!==60
      for(let i=0;i<Math.round(1.2*hz);i++)tick({})
      const ids=shoes(a).flatMap(({heel,ball})=>[heel,ball]),anchors=new Map()
      const frame=Math.round((ready?.08:.21)*hz)
      let slide=0,span=Infinity,support=0
      for(let i=0;i<.61*hz;i++){
        // Shoot against the last displayed camera ray, after the free
        // foot has begun to turn and before the stance has caught up.
        const axis=new Vector3(Math.sin(g.camYaw),0,-Math.cos(g.camYaw))
        g.aim={p:g.p.slice(),y:1.37,axis:axis.toArray(),fov:66,aspect:1.5}
        g.camYaw=sign*(Math.PI-.01)*Math.min(1,(i+1)/(ready?1:.2*hz))
        tick({tap:i===frame})
        if(i===frame){
          assert.equal(g.shotFX?.time,g.time)
          const muzzle=new Vector3(0,0,1).applyQuaternion(a.fieldPose.rotation)
          assert(muzzle.angleTo(axis)<.023)
          const [off,main]=a.driver.arms,palm=arm=>arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
          assert(palm(main).distanceTo(a.fieldPose.position)<.002)
          assert(palm(off).distanceTo(a.fieldPose.left.socket.clone().add(a.fieldPose.position))<.002)
        }
        const [l,r]=a.feet.legs.map(leg=>position(leg.boot))
        span=Math.min(span,l.sub(r).applyQuaternion(a.root.quaternion.clone().invert()).x)
        for(const id of ids){
          const v=vertex(id)
          if(gap(v)>.016){anchors.delete(id);continue}
          if(!anchors.has(id)){anchors.set(id,v);continue}
          support++
          slide=Math.max(slide,v.distanceTo(anchors.get(id)))
        }
      }
      assert(slide<.026&&span>.094&&support>hz*.26,JSON.stringify({hz,sign,ready,slide,span,support}))
    }
  })

  test(name+' puts a snap shot on the firing ray while the feet turn underneath',async()=>{
    const a=await rig(name)
    a.view.player=a
    for(const hz of [24,60,120])for(const sign of [-1,1])for(const focus of [false,true]){
      const {g,tick}=trial(a,hz)
      assert(selectGun(g,focus?'warden':'courier'))
      g.focus=focus;g.pitch=.11
      for(let i=0;i<hz;i++)tick({})
      if(!focus){
        assert(selectGun(g,'warden'))
        tick({})
      }
      const yaw=sign*(Math.PI-.01),pitch=focus?g.pitch:-.13
      const axis=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
      // The camera ray can still describe the previous displayed frame
      // after another mouse event. That is the ray consumed by shoot().
      if(!focus)g.aim={p:g.p.slice(),y:1.37,axis:axis.toArray(),fov:66,aspect:1.5}
      g.camYaw=focus?yaw:yaw-sign*.43
      tick({tap:true})
      assert.equal(g.shotFX?.time,g.time)
      const pose=a.fieldPose,[off,main]=a.driver.arms
      const palm=arm=>arm.palm.clone().applyMatrix4(arm.hand.matrixWorld)
      const muzzle=new Vector3(0,0,1).applyQuaternion(pose.rotation)
      assert(muzzle.angleTo(axis)<.023,'shot error '+muzzle.angleTo(axis))
      assert(palm(main).distanceTo(pose.position)<.002)
      assert(palm(off).distanceTo(pose.left.socket.clone().add(pose.position))<.002)
      const across=pair=>position(pair[0].upper).sub(position(pair[1].upper)).setY(0)
      assert(across(a.feet.legs).angleTo(across(a.driver.arms))<1.32)
    }
  })
}
