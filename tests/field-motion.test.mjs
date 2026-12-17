import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ShaderMaterial,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world} from './fixture.mjs'
import {outfits,Survivor} from '../src/survivor.js'
import {gunIds,guns} from '../src/field-kit.js'
import {selectGun} from '../src/field-state.js'
import {reloadMotion,mechanism,recoil} from '../src/field-motion.js'
import {weaponFit} from '../src/weapon-design.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})

test('every mechanism returns home and can be sampled without advancing its clock',()=>{
  for(const id of gunIds){
    const style=guns[id]
    const g={equip:{gun:id},shotFX:{id,time:0},time:0}
    const idle=mechanism(g)
    const channels=reloadMotion(0,style)
    let stroke=0
    for(let frame=1;frame<=90;frame++){
      g.time=frame*style.period/90
      const m=mechanism(g)
      assert(m.cycle>=0&&m.cycle<=1)
      stroke=Math.max(stroke,m.cycle)
      assert.deepEqual(mechanism(g),m)
    }
    if(!['break','tube'].includes(style.action))assert(stroke>.96,id)
    g.time=1.2+style.period
    assert.deepEqual(mechanism(g),idle)
    assert.equal(recoil(g),null)
    for(let frame=0;frame<=90;frame++){
      const progress=frame/90
      g.reload={id,progress}
      const r=reloadMotion(progress,style,{},5)
      for(const x of Object.values(r))assert(x>=0&&x<=1,id)
      if(!frame||frame===90)assert.deepEqual(r,channels,id)
      const sample=mechanism(g,{},r)
      if(sample.feed>0){
        assert.equal(r.clasp,1)
        assert(style.number===30?sample.travelY>0:sample.travelY<0)
        assert(sample.travelX>0)
      }
    }
    assert.deepEqual(mechanism(g),idle,id)
  }
})

for(const outfit of Object.keys(outfits))test(outfit+' grips each model with both hands and tracks the moving parts',async()=>{
  const bytes=new Uint8Array(readFileSync('assets/characters/'+outfit+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  const actor=new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},outfit,{root,mesh,animations})
  const [left,right]=actor.driver.arms,pose=actor.fieldPose
  const palm=hand=>hand.palm.clone().applyMatrix4(hand.hand.matrixWorld)
  const g=world({mode:'explore',outfit})
  for(const id of gunIds){
    const style=guns[id],fit=weaponFit(id)
    assert(selectGun(g,id),id)
    actor.reset()
    g.focus=true;g.pitch=0
    const sample=(dt,contact)=>{
      g.time+=dt
      actor.pose(g,g.time,dt)
      root.updateMatrixWorld(true)
      assert(pose.show)
      assert(palm(right).distanceTo(pose.position)<.001,id)
      if(contact){
        const goal=new Vector3(...fit.support)
        const m=pose.mechanics
        if(style.action==='pump')goal.z-=.071*Math.max(m.cycle,m.cock)
        if(m.feed>0)goal.fromArray(fit.feed).add(new Vector3(.014+m.travelX,m.travelY,m.travelZ))
        const d=palm(left).distanceTo(goal.applyQuaternion(pose.rotation).add(pose.position))
        assert(d<.002,id+' left palm error '+d+' at pitch '+g.pitch+' reload '+g.reload?.progress)
      }
    }
    sample(.49,true)
    if(![2,10,21,28,30,37,48,51,72,74,77,85,86,91,93,94,100,176,182,185,186,188,189,190].includes(style.number))continue
    for(const p of [-.79,.3,.94,0]){
      g.pitch=p;sample(1/60,true)
    }
    g.shotFX={id,time:g.time,focused:true}
    for(let i=0;i<24;i++)sample(style.period/24,style.action!=='bolt')
    g.shotFX=null
    for(let i=0;i<40;i++){
      g.reload={id,progress:i/40}
      sample(style.reload/40,i===0||pose.mechanics.feed>0&&i<21)
    }
    g.reload={id,progress:.36};sample(1/60,false)
    g.reload=null;sample(1/60,false)
    assert(pose.cycle.lower>0&&pose.cycle.lower<1)
    sample(.41,true)
    assert.equal(pose.cycle.lower,0)
  }
})
