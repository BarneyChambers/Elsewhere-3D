import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Mesh,PerspectiveCamera,Quaternion,ShaderMaterial,Vector3 as V} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world} from './fixture.mjs'
import {Survivor,outfits} from '../src/survivor.js'
import {selectGun} from '../src/field-state.js'
import {guns} from '../src/field-kit.js'
import {moves} from '../src/combat.js'
import {infected} from '../src/horde.js'
import {legs} from '../src/injury.js'
import {EyeView} from '../src/eye-view.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {equip} from '../src/wardrobe/wardrobe.js'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function load(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return new Survivor({material:uniforms=>new ShaderMaterial({uniforms})},name,{root,mesh,animations})
}
function scene(actor,id,gloves=null,hero=false){
  const g=world({mode:'explore',outfit:actor.name}),root=actor.root
  actor.view.player=hero?actor:null
  if(gloves)g.wardrobe=equip(identity(starterDNA(actor.name)).state,gloves)
  actor.reset()
  root.position.set(0,0,0)
  if(id)assert(selectGun(g,id))
  g.focus=!!id;g.pitch=g.camYaw=g.yaw=0
  function step(dt){
    g.time+=dt
    actor.pose(g,g.time,dt)
    root.updateMatrixWorld(true)
  }
  step(.64)
  assert.equal(actor.fittedHero,hero)
  return {g,step}
}
const pos=b=>new V().setFromMatrixPosition(b.matrixWorld)
const rot=b=>new Quaternion().setFromRotationMatrix(b.matrixWorld).normalize()
const project=(p,pose)=>p.sub(pose.position).applyQuaternion(pose.rotation.clone().invert())

// Match wardrobe/weave.js before skinning. A socket or the old imported
// hand alone cannot tell us whether the displayed fingers grip a handle.
function fingers(actor,arm){
  const mesh=actor.clothes,{position,skinIndex,uv,faceMotion,fabricUV}=mesh.geometry.attributes
  const bone=mesh.skeleton.bones.indexOf(arm.hand)
  const points=[],knuckles=new V()
  let count=0
  for(let i=0;i<position.count;i++){
    const flex=uv.getX(i)
    if(skinIndex.getX(i)!==bone||flex>=0)continue
    const p=new V().fromBufferAttribute(position,i)
    let bend=p.x>0?actor.bend.x:actor.bend.y
    if(fabricUV.getX(i)>0){
      const u=Math.max(0,Math.min(1,(bend-.844)/.15)),fist=u*u*(3-2*u)
      bend+=(1.12-bend)*fist
      p.x+=(fabricUV.getX(i)-.5)*.08*fist*(2-fist)
      p.z+=(fabricUV.getY(i)-.5)*.08*fist*fist
    }
    const angle=flex*bend*Math.sign(p.x)
    const c=Math.cos(angle)-1,s=Math.sin(angle)
    const x=faceMotion.getX(i)*.096,y=faceMotion.getY(i)*.096
    p.x+=c*x-s*y;p.y+=s*x+c*y
    mesh.applyBoneTransform(i,p).applyMatrix4(mesh.matrixWorld)
    points.push(p)
    if(flex>-.46){knuckles.add(p);count++}
  }
  assert(count>0)
  const wrist=pos(arm.hand)
  const flex=knuckles.multiplyScalar(1/count).sub(wrist).angleTo(wrist.sub(pos(arm.wrist)))
  return {points,flex}
}

for(const name of Object.keys(outfits)){
  test(name+' closes real fingers on a grip and braces the fore-end through a bolt stroke',async()=>{
    const actor=await load(name),[left,right]=actor.driver.arms
    for(const hero of [false,true])for(const gloves of [null,'workGloves'])for(const id of ['courier','fw125','warden']){
      const {g,step}=scene(actor,id,gloves,hero)
      const pose=id==='fw125'?actor.fight.weapon:actor.fieldPose
      const local=arm=>{
        const {points,flex}=fingers(actor,arm)
        assert(flex<.8,id+' wrist angle '+flex)
        return points.map(p=>project(p,pose))
      }
      const off=local(left),main=local(right)
      if(id==='fw125'){
        for(const [points,z] of [[off,.222],[main,0]]){
          // The shaft has a 19 mm radius, its binding is 21 mm.
          assert(points.some(p=>Math.abs(p.z-z)<.052&&Math.abs(Math.hypot(p.x,p.y)-.02)<.004))
        }
      }else if(id==='courier'){
        assert(main.some(p=>Math.abs(p.x)<.023&&Math.abs(p.y+.033)<.033&&Math.abs(p.z-.008)<.01))
        assert(off.some(p=>Math.abs(p.x)<.027&&p.y<-.032&&p.z<.02))
      }else{
        const head=project(pos(actor.head),pose)
        assert(head.x>.076&&head.x<.14,'stock and cheek '+head.x)
        const support=project(pos(left.hand),pose)
        g.shotFX={id,time:g.time,focused:true}
        for(const phase of [.28,.51,.74]){
          step(g.shotFX.time+phase*guns[id].period-g.time)
          assert(project(pos(left.hand),pose).distanceTo(support)<.029)
          assert(local(left).some(p=>p.x<-.019&&p.x>-.035&&Math.abs(p.z-.216)<.051&&p.y>.008))
          const knob=new V(-.043,.029,.029-.057*pose.mechanics.cycle)
          assert(local(right).some(p=>p.distanceTo(knob)<.012),'missed moving knob at '+phase)
        }
      }
    }
  })

  test(name+' raises, exchanges, interrupts and puts away gear without snapping the wrists',async()=>{
    const actor=await load(name),arms=actor.driver.arms
    const sockets=arms.map(arm=>arm.palm)
    for(const hz of [30,60,120]){
      const {g,step}=scene(actor)
      const advance=seconds=>{
        for(let i=0;i<seconds*hz;i++){
          const before=arms.map(({hand})=>pos(hand).sub(actor.root.position))
          const turn=arms.map(({wrist})=>rot(wrist))
          actor.root.position.x=i%4?0:128
          step(1/hz)
          for(const [j,{hand,wrist}] of arms.entries()){
            const travel=pos(hand).sub(actor.root.position).distanceTo(before[j])
            assert(travel*hz<10.5,'wrist speed '+travel*hz+' at '+hz+' Hz')
            assert(rot(wrist).angleTo(turn[j])*hz<39,'forearm flick at '+hz+' Hz')
          }
        }
      }
      assert(selectGun(g,'warden'))
      advance(.4)
      g.shotFX={id:'warden',time:g.time}
      advance(.6)
      assert(selectGun(g,'falcon'))
      g.focus=true
      advance(.4)
      for(let i=0;i<.4*hz;i++){
        g.reload={id:'falcon',progress:(i+1)/hz}
        step(1/hz)
      }
      g.reload=null
      advance(.3)
      assert.equal(actor.fieldPose.cycle.lower,0)
      g.focus=false
      delete g.equip.gun
      advance(.4)
      for(const [i,arm] of arms.entries())assert.equal(arm.palm,sockets[i])
    }
  })

  test(name+' meets a punch on the knuckles and recovers a low push without reversing the sleeve',async()=>{
    const actor=await load(name)
    for(const hero of [false,true])for(const kind of ['jab','cross','hook','shove']){
      const {g,step}=scene(actor,null,null,hero),move=moves[kind],push=kind==='shove'
      const point={p:[0,push?-.35:-.763],y:push?.89:1.316}
      if(push){g.crouch=true;step(.6)}
      for(let i=0;i<=30;i++){
        const age=i<=12?move.hit*i/12:move.hit+(move.end-move.hit)*(i-12)/18
        const last=actor.driver.arms.map(({wrist})=>rot(wrist))
        g.melee.active={kind,move,age,step:0,point}
        g.attack=1-age/move.end
        step(i<=12?move.hit/12:(move.end-move.hit)/18)
        for(const [j,arm] of actor.driver.arms.entries()){
          assert(rot(arm.wrist).angleTo(last[j])<1,kind+' forearm reversal at '+age)
          if(i!==12)continue
          if(push)assert(actor.bend.getComponent(j)<.18)
          else if(-arm.side===move.hand){
            const {points,flex}=fingers(actor,arm)
            const target=new V(0,point.y,point.p[1])
            assert(flex<.12&&points.some(p=>p.distanceTo(target)<.018),kind+' knuckles')
          }
        }
      }
    }
  })

  test(name+' meets a crawler with planted boots and keeps the wound and contact together',async()=>{
    const actor=await load(name)
    for(const glove of [null,'workGloves'])for(const crouch of [false,true])for(const shove of [false,true]){
      const {g,step}=scene(actor,null,glove,true)
      g.crouch=crouch
      step(.6)
      const z=Object.assign(infected('crawler',[0,-.85],7,true),
        {yaw:Math.PI,model:1,scale:1,missing:legs,hp:900,wait:8})
      g.enemies=[z]
      g.melee.start(g,shove)
      const a=g.melee.active
      for(let i=1;i<=8;i++){
        a.age=i*a.move.hit/8
        g.attack=1-a.age/a.move.end
        g.melee.impact(g)
        step(a.move.hit/8)
      }
      const hit=g.melee.event,fx=g.effects.impacts.at(-1)
      assert.deepEqual(fx.p,hit.p)
      assert.equal(fx.y,hit.y)
      assert(hit.y<.5)
      const target=new V(hit.p[0],hit.y,hit.p[1])
      for(const [j,arm] of actor.driver.arms.entries()){
        if(!shove&&-arm.side!==a.move.hand)continue
        if(shove)assert(actor.bend.getComponent(j)<.18)
        const points=fingers(actor,arm).points
        assert(points.some(p=>p.distanceTo(target)<(shove?.132:.025)))
      }
      let sole=Infinity
      const p=new V(),mesh=actor.mesh
      for(const leg of actor.feet.legs)for(const i of leg.indices){
        p.fromBufferAttribute(mesh.geometry.attributes.position,i)
        mesh.applyBoneTransform(i,p).applyMatrix4(mesh.matrixWorld)
        sole=Math.min(sole,p.y)
      }
      assert(sole>-.025&&sole<.035,'boot '+sole)
    }
  })

  test(name+' relaxes detailed fingers at rest and hits with the actual glove surface',async()=>{
    const actor=await load(name)
    const {g,step}=scene(actor,null,null,true)
    Object.defineProperty(g,'degrees',{value:18})
    step(1.2)
    assert(Math.max(actor.bend.x,actor.bend.y)<.29)
    g.focus=true
    step(.7)
    assert(Math.min(actor.bend.x,actor.bend.y)>.97)
    for(const arm of actor.driver.arms){
      const guard=fingers(actor,arm).points
      const bend=actor.bend.clone()
      actor.bend.setScalar(1.157)
      const strike=fingers(actor,arm).points
      actor.bend.copy(bend)
      assert(guard.every((p,i)=>p.distanceTo(strike[i])<.003),'overtravel at the fingertips')
    }
    for(const id of ['workGloves','mittens','boxingGloves'])for(const kind of ['jab','cross','hook']){
      const {g,step}=scene(actor,null,id,true),move=moves[kind]
      const point={p:[0,-.763],y:1.316}
      for(let i=0;i<=12;i++){
        const age=move.hit*i/12
        g.melee.active={kind,move,age,step:0,point}
        g.attack=1-age/move.end
        step(move.hit/12)
      }
      const arm=actor.driver.arms.find(arm=>-arm.side===move.hand)
      const target=new V(0,point.y,point.p[1])
      assert(fingers(actor,arm).points.some(p=>p.distanceTo(target)<.018),id+' '+kind)
    }
  })
}

test('curled fingers clear the eye at peak recoil, while racking and lifting a side box',async()=>{
  const player=await load('hiker'),eye=new EyeView(),prop=new Mesh()
  const cam=new PerspectiveCamera(37,16/9,.045,120)
  const view={player,cam,settings:{motion:true},eyeBlend:1,props:{get:()=>prop}}
  const shots=[['fw093',true,.052],['grouse',true,.091],['courier',false,.896],['fw186',false,.396,'workGloves']]
  const padded=[['courier',false,.895,'boxingGloves'],['fw093',true,.052,'boxingGloves'],['courier',false,.895,'mittens']]
  for(const hero of [false,true])for(const [id,kick,f,glove] of hero?shots.concat(padded):shots){
    const {g,step}=scene(player,id,glove,hero)
    g.firstPerson=true;g.aim={p:[0,0],y:1.5,axis:[0,0,-1]}
    if(kick)g.shotFX={id,time:g.time,focused:true}
    else g.reload={id,progress:f}
    step(kick?f:1/60)
    player.root.visible=false
    eye.sync(view,g,1/60)
    eye.scene.updateMatrixWorld(true)
    assert(eye.active)
    for(const arm of player.driver.arms)for(const p of fingers(player,arm).points){
      p.applyMatrix4(eye.arms.bindMatrixInverse).applyMatrix4(eye.arms.matrixWorld).project(eye.cam)
      assert(Math.hypot(p.x,p.y)>.04,id+' raised a finger into the reticle')
    }
  }
})
