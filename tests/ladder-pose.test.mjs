import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Quaternion} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Survivor,outfits} from '../src/survivor.js'
import {startVault,travelFrame} from '../src/traversal.js'
import {peerAction,sampleAction} from '../src/peer-actions.js'
import {add,facing,right,turn} from '../src/geo.js'
import {dress,equip,remove} from '../src/wardrobe/wardrobe.js'
import {world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function rig(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({settings:{motion:true},material:()=>({defines:{}})},name,{root,mesh,animations})
}

// The two banks at Brierwood have opposite normals. Use the actual climb
// curve, positioning the renderer's origin independently of the sim.
function setup(actor,hz,high,heading,angle=0){
  const g=world({mode:'explore',testKit:false,outfit:actor.name}),dt=1/hz
  const ledge=[8709.075,131763.99],u=facing(heading),r=right(heading),top=2.36,y=top-high
  const start=add(add(ledge,u,-.76),r,.26),land=add(ledge,u,1.02)
  const v={kind:'ladder',start,land,y,top,floor:top,high,heading,u,ledge,duration:1.14+.62*high,progress:0}
  Object.assign(g,{p:start,y,yaw:heading+angle,camYaw:heading+angle,swimming:true,immersion:.21,
    speed:1.14,velocity:[.36,.91],torch:false})
  const pose=(elapsed,dx=0,dz=0)=>{
    g.time+=elapsed
    actor.root.position.set(g.p[0]-ledge[0]+dx,g.y,g.p[1]-ledge[1]+dz)
    actor.pose(g,g.time,elapsed)
    actor.root.updateMatrixWorld(true)
    const local=p=>new Vector3((p.x-dx)*r[0]+(p.z-dz)*r[1],p.y-top,(p.x-dx)*u[0]+(p.z-dz)*u[1])
    const point=b=>local(new Vector3().setFromMatrixPosition(b.matrixWorld))
    const palms=actor.driver.arms.map(a=>local(a.palm.clone().applyMatrix4(a.hand.matrixWorld)))
    const soles=actor.feet.legs.map(l=>{
      const p=point(l.boot)
      p.y-=l.profile.bottom
      return p
    })
    return {palms,soles,hips:point(actor.hips),elbows:actor.driver.arms.map(a=>point(a.wrist)),
      wrists:actor.driver.arms.map(a=>new Quaternion().setFromRotationMatrix(a.hand.matrixWorld))}
  }
  actor.reset()
  for(let j=0;j<hz*.36;j++)pose(dt)
  startVault(g,v)
  const step=(elapsed=dt)=>{
    const {y,distance}=travelFrame(g,elapsed)
    g.y=y;g.speed=elapsed?distance/elapsed:0;g.velocity=[0,0]
    return pose(elapsed)
  }
  const seek=f=>step(Math.abs(f-v.progress)*v.duration)
  return {g,v,dt,step,seek,pose}
}

test('wet boots alternate fixed rungs and loaded hands trade the rails before the lip',async()=>{
  for(const name of Object.keys(outfits)){
    const actor=await rig(name)
    for(const hz of [30,60,120]){
      const {g,v,step,pose}=setup(actor,hz,2.555,1.578)
      const rungs=new Set()
      let prev=pose(0),grips=0,frames=0
      while(g.vault){
        assert.ok(++frames<=Math.ceil(v.duration*hz)+1,'climb failed to release')
        const q=step(),f=v.progress
        if(f>=.18&&f<=.705){
          const gap=Math.min(...q.palms.map(({x,y,z})=>Math.min(
            Math.hypot(Math.abs(x)-.31,z),Math.hypot(Math.abs(x)-.31,y-.43,Math.max(0,-z,z-.51)))))
          assert.ok(gap<.05,'lost both rails')
          assert.ok(Math.min(...q.palms.map((p,i)=>p.distanceTo(prev.palms[i])))<.004,'both grips slid')
          grips++
        }
        if(f>=.18&&f<=.60){
          const bearing=q.soles.filter(({y,z})=>z>-.201&&z<-.09&&Math.abs(y-.016+.31*Math.round((.016-y)/.31))<.012)
          assert.ok(bearing.length,'neither sole on a tread')
          for(const p of bearing)rungs.add(Math.round((.024-p.y)/.31))
        }
        if(f>.799&&f<.84){
          assert.ok(q.soles[1].z>.3&&Math.abs(q.soles[1].y-.035)<.009)
          assert.ok(q.soles[1].distanceTo(prev.soles[1])<.004)
        }
        assert.ok(q.hips.distanceTo(prev.hips)*hz<6)
        prev=q
      }
      assert.ok(grips>hz&&rungs.size>=6&&rungs.has(1))
      assert.ok(prev.soles.every(p=>p.z>.84))
      assert.ok(actor.move<.01,'crest velocity leaked into a run')
    }
  }
})

test('the fitted toe boxes load the last two rungs even after a change of shoes',async()=>{
  for(const name of Object.keys(outfits)){
    const actor=await rig(name)
    const {g,v,seek,pose}=setup(actor,60,1.083,-1.564)
    seek(.594)
    // Inventory boots otherwise win the slot over every costume here.
    const boots=dress(1)
    for(const outfit of [null,boots,dress(16),dress(100),remove(boots,'footwear'),equip(boots,'skates')]){
      if(outfit){
        delete g.equip.feet
        g.wardrobe=outfit
      }
      pose(0)
      if(outfit)assert.equal(actor.fitted,outfit)
      const mesh=actor.clothes,{position,skinIndex}=mesh.geometry.attributes,p=new Vector3()
      for(const [j,leg] of actor.feet.legs.entries()){
        const top=v.top-.31*(j+1)+.0215
        let low=Infinity
        for(let i=0;i<position.count;i++){
          const bone=mesh.skeleton.bones[skinIndex.getX(i)]
          if(bone!==leg.boot&&bone!==leg.profile.toe)continue
          mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
          if(Math.abs(p.x*v.u[0]+p.z*v.u[1])<=.0355)low=Math.min(low,p.y-top)
        }
        assert.ok(low>-.001&&low<.004,name+' shoe '+j+' clearance '+low)
      }
    }
    // Neither loaded ankle should be dragged up by the pelvis while
    // waiting for the first toe to withdraw from the final pair of rungs.
    const last=pose(0)
    const next=seek(.606)
    assert.ok(next.soles.every((p,i)=>p.distanceTo(last.soles[i])<.001))
  }
})

test('turning from a backward stroke has the same timing at each rate without wrist or elbow flips',async()=>{
  const actor=await rig('hiker'),angles=[]
  for(const hz of [30,60,120]){
    const {v,dt,pose,step,seek}=setup(actor,hz,1.973,-1.564,-Math.PI+.00001)
    let prev=pose(0)
    const check=q=>{
      for(let i=0;i<2;i++){
        assert.ok(q.wrists[i].angleTo(prev.wrists[i])*hz<34)
        assert.ok(q.elbows[i].distanceTo(prev.elbows[i])*hz<13)
      }
      prev=q
    }
    while(v.progress+dt/v.duration<.08)check(step())
    check(seek(.08))
    angles.push(actor.poseYaw)
    while(v.progress<.18)check(step())
    assert.ok(Math.abs(turn(actor.poseYaw,v.heading))<1e-6)
  }
  assert.ok(Math.max(...angles)-Math.min(...angles)<1e-6)
})

test('both palms press the top returns and blocked, paused and peer frames keep their contact points',async()=>{
  for(const name of Object.keys(outfits)){
    const actor=await rig(name)
    actor.view.settings.motion=false
    const {g,v,seek,pose}=setup(actor,60,1.083,-1.564,.41)
    const up=seek(.39)
    assert.ok(Math.abs(up.hips.x)<.007)
    const a=peerAction(g)
    const q=seek(.68),b=peerAction(g)
    assert.ok(q.palms.every(p=>Math.abs(Math.abs(p.x)-.31)<.05&&Math.abs(p.y-.43)<.05&&p.z>.064))
    const held=pose(0,255.25,-128.5)
    for(const key of ['palms','soles','elbows'])for(let i=0;i<2;i++)
      assert.ok(held[key][i].distanceTo(q[key][i])<1e-6)
    v.returning=true
    const down=seek(.39)
    for(let i=0;i<2;i++)assert.ok(down.soles[i].distanceTo(up.soles[i])<1e-5)
    const peer={yaw:v.heading,p:g.p}
    sampleAction(peer,b,a,.5,0)
    assert.ok(Math.abs(peer.vault.progress-.535)<1e-6)
    g.vault=peer.vault;g.p=peer.p;g.y=peer.y
    const replica=pose(0)
    g.vault=v;v.returning=false
    const local=seek(.535)
    for(const key of ['palms','soles'])for(let i=0;i<2;i++)
      assert.ok(replica[key][i].distanceTo(local[key][i])<1e-5)
  }
})
