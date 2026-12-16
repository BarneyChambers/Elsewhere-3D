import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Matrix4,PerspectiveCamera,Quaternion,Scene,Vector3 as V} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {outfits,Survivor} from '../src/survivor.js'
import {bake,library,rows} from '../src/crowd.js'
import {infected} from '../src/horde.js'
import {Impact,contactKick} from '../src/impact.js'
import {input,world} from './fixture.mjs'

globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
async function load(name){
  const bytes=new Uint8Array(readFileSync('assets/characters/'+name+'.glb'))
  const {scene:root,animations}=await new GLTFLoader().parseAsync(bytes.buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return {root,mesh,animations}
}
const position=b=>b.getWorldPosition(new V())
const orientation=b=>b.getWorldQuaternion(new Quaternion())

function checkSkin(actor){
  const {mesh}=actor
  const {position,skinIndex,skinWeight,fistDelta,fistNormal}=mesh.geometry.attributes
  const hands=new Set()
  for(let i=0;i<position.count;i++){
    const weight=skinWeight.getX(i)+skinWeight.getY(i)+skinWeight.getZ(i)+skinWeight.getW(i)
    assert.ok(Math.abs(weight-1)<.001)
    if(!fistNormal.getW(i))continue
    const part=mesh.skeleton.bones[skinIndex.getX(i)].name
    hands.add(part)
    assert.ok(new V().fromBufferAttribute(fistDelta,i).length()<.25)
  }
  assert.deepEqual(hands,new Set(['LeftHand','RightHand']))
}
function checkContact(actor,g){
  const a=g.melee.active
  const target=new V(a.point.p[0]-g.p[0],a.point.y-g.y,a.point.p[1]-g.p[1]).add(actor.root.position)
  const {mesh}=actor,base=mesh.geometry.attributes.position
  for(const leg of actor.feet.legs){
    let sole=Infinity
    for(const i of leg.indices){
      const p=new V().fromBufferAttribute(base,i)
      mesh.applyBoneTransform(i,p).applyMatrix4(mesh.matrixWorld)
      sole=Math.min(sole,p.y-g.y)
    }
    assert.ok(sole>-.025&&sole<.04,'sole contact '+sole)
  }
  // This catches backwards body lean and over-rotation on the final swing.
  assert.ok(position(actor.hips).z-position(actor.chest).z>.073)
  assert.ok(position(actor.fight.look).sub(position(actor.head)).normalize().z<-.87)
  for(const {side,hand,axis,palm,length} of actor.fight.arms){
    const rotation=orientation(hand)
    const direction=axis.clone().applyQuaternion(rotation)
    if(a.kind==='shove'){
      assert.ok(actor.fist.value<.05)
      assert.ok(direction.y>.85&&palm.clone().applyQuaternion(rotation).z<-.85)
    }else if(side===a.move.hand){
      const knuckles=position(hand).addScaledVector(direction,length)
      assert.ok(knuckles.distanceTo(target)<.082,'hand misses '+a.kind)
      assert.ok(actor.fist.value>.95)
    }
  }
}
for(const outfit of Object.keys(outfits)){
  test(outfit+' matches simulation contact after a render origin change, then opens both palms',async()=>{
    const actor=new Survivor({material:()=>({defines:{}})},outfit,await load(outfit))
    checkSkin(actor)
    const g=world({mode:'survival',outfit})
    const z=infected('test',[0,-1.39],3,true)
    z.hp=180;z.yaw=Math.PI;z.wait=0;g.enemies=[z]
    const events=[]
    for(let i=-24;i<118;i++){
      if(i>=0)g.update(1/60,{...input,hit:i<70,shove:i===89})
      actor.root.position.set(g.p[0]+(i>=27?128:0),g.y,g.p[1]-(i>=53?64:0))
      actor.pose(g,g.time,1/60)
      actor.root.updateMatrixWorld(true)
      if(g.melee.event?.at!==g.time)continue
      events.push(g.melee.event.kind)
      checkContact(actor,g)
    }
    assert.deepEqual(events,['jab','cross','hook','shove'])
  })
}

test('all infected palette rows warn before contact and recoil from impact',async()=>{
  assert.ok(Math.ceil(rows*library.length/2)<=2048)
  for(const [i,name] of library.entries()){
    const rig=await load(name),sk=rig.mesh.skeleton,stride=sk.bones.length*16
    const atlas=new Float32Array(stride*rows*library.length)
    bake(rig,i,atlas)
    const joint=(clip,frame,n)=>{
      const k=sk.bones.findIndex(b=>b.name===n)
      const m=new Matrix4().fromArray(atlas,(i*rows+clip*37+frame)*stride+k*16)
      return new V().setFromMatrixPosition(m.multiply(sk.boneInverses[k].clone().invert()))
    }
    const hand=i%2?'LeftHand':'RightHand'
    const idle=Array.from({length:37},(_,k)=>joint(0,k,hand))
    assert(idle[0].distanceTo(idle[36])<1e-4)
    assert(idle.every((p,k)=>Math.abs(p.x)>.22&&(!k||p.distanceTo(idle[k-1])<.102)))
    assert(Math.max(...idle.map(p=>p.z))-Math.min(...idle.map(p=>p.z))>.192,name+' should visibly feel ahead while resting')
    const warning=joint(4,11,hand),reach=joint(4,19,hand)
    assert.ok(warning.y-reach.y>.24&&reach.z-warning.z>.33,name)
    assert.ok(joint(5,11,'Head').z<joint(5,19,'Head').z-.049,name)
    const start=joint(13,0,hand),raised=joint(13,1,hand),contact=joint(13,3,hand)
    assert.ok(contact.z-raised.z>.175&&raised.y-contact.y>.07,name+' stops short of the pane')
    assert.ok(start.distanceTo(joint(13,7,hand))<1e-4,name+' discontinuous press loop')
    if(i===1)assert.ok(joint(13,4,'RightHand').z-joint(13,1,'RightHand').z>.193)
    if(i===2)assert.ok(contact.y-joint(13,5,hand).y>.25)
  }
})

test('heavy, uneven and forward pursuits differ in stance and weight transfer on every rig',async()=>{
  for(const [i,name] of library.entries()){
    const rig=await load(name),sk=rig.mesh.skeleton
    const atlas=new Float32Array(sk.bones.length*16*rows*library.length)
    bake(rig,i,atlas)
    const joint=(clip,key,n)=>{
      const k=sk.bones.findIndex(b=>b.name===n)
      const offset=((i*rows+clip*37+key)*sk.bones.length+k)*16
      return new V().setFromMatrixPosition(new Matrix4().fromArray(atlas,offset).multiply(sk.boneInverses[k].clone().invert()))
    }
    for(const gait of [1,2,3]){
      const stats=[gait,gait+6,gait+9].map(clip=>{
        let width=0,height=0,low=Infinity,high=-Infinity
        for(let j=0;j<36;j++){
          const hip=joint(clip,j,'Hips')
          width+=joint(clip,j,'LeftFoot').x-joint(clip,j,'RightFoot').x
          height+=hip.y
          low=Math.min(low,hip.x);high=Math.max(high,hip.x)
        }
        return {width:width/36,height:height/36,sway:high-low}
      })
      const [heavy,uneven,forward]=stats
      const label=name+' gait '+gait+' '+JSON.stringify(stats)
      assert(heavy.width>uneven.width+.045&&uneven.width>forward.width+.04,label)
      assert(heavy.height<forward.height-.03,label)
      assert(uneven.sway>forward.sway+.03,label)
    }
  }
})

test('paired gait samples align the step and keep the supporting boot on the floor',async()=>{
  for(const [i,name] of library.entries()){
    const rig=await load(name),sk=rig.mesh.skeleton
    const atlas=new Float32Array(sk.bones.length*16*rows*library.length)
    bake(rig,i,atlas)
    const {position,skinIndex,skinWeight}=rig.mesh.geometry.attributes
    for(const [foot,side] of ['LeftFoot','RightFoot'].entries()){
      const k=sk.bones.findIndex(b=>b.name===side)
      const sole=[]
      for(let n=0;n<position.count;n++)if(position.getY(n)<.1&&(position.getX(n)>0)===!foot)sole.push(n)
      const pose=(slot,j,b)=>new Matrix4().fromArray(atlas,((i*rows+slot*37+j)*sk.bones.length+b)*16)
      const ankle=(slot,j)=>new V().setFromMatrixPosition(pose(slot,j,k).multiply(sk.boneInverses[k].clone().invert()))
      const clearance=(slot,j)=>{
        const m=sk.bones.map((b,index)=>pose(slot,j,index)),p=new V()
        let low=Infinity
        for(const n of sole){
          let y=0
          for(let c=0;c<4;c++)y+=skinWeight.getComponent(n,c)*p.fromBufferAttribute(position,n)
            .applyMatrix4(m[skinIndex.getComponent(n,c)]).y
          low=Math.min(low,y)
        }
        return low
      }
      for(const first of [1,7,10]){
        let delta=0
        for(let j=0;j<36;j++)delta+=ankle(first,j).distanceTo(ankle(first+1,j))
        assert(delta/36<.315,name+' '+side+' walk to jog '+delta/36)
        for(const slot of [first,first+1,first+2]){
          const heights=Array.from({length:36},(_,j)=>clearance(slot,j))
          const label=name+' '+side+' slot '+slot
          assert(Math.min(...heights)>-.017,label+' floor penetration')
          assert(Math.max(...heights)>.04,label+' missing swing')
          assert(Math.min(...heights.slice(foot*18,foot*18+7))<.019,label+' missed support')
        }
      }
    }
  }
})

test('one instanced contact burst expires on time and camera impulse leaves the controls alone',()=>{
  const g=world(),cam=new PerspectiveCamera()
  const view={scene:new Scene(),cam,pos:([x,z],y,p)=>p.set(x,y,z)}
  const effect=new Impact(view)
  const yaw=g.camYaw,pitch=g.pitch
  effect.update(view,g)
  assert.equal(effect.mesh.visible,false)
  g.melee.event={at:g.time,p:[0,-1],y:1.2,kind:'counter',side:-1}
  g.time+=.025
  effect.update(view,g)
  assert.ok(effect.mesh.visible&&effect.mesh.count===25&&effect.mesh.isInstancedMesh)
  assert.ok(effect.mesh.instanceMatrix.array.every(Number.isFinite))
  contactKick(g,cam)
  assert.ok(Math.abs(cam.rotation.z)>.002)
  assert.equal(g.camYaw,yaw);assert.equal(g.pitch,pitch)
  g.photo={hide:true}
  cam.rotation.set(0,0,0)
  contactKick(g,cam)
  assert.equal(cam.rotation.z,0)
  effect.update(view,g)
  assert.equal(effect.mesh.visible,false)
  g.photo=null;g.time+=.13
  effect.update(view,g)
  assert.ok(effect.mesh.visible&&effect.mesh.count<25)
  g.time+=.14
  effect.update(view,g)
  assert.equal(effect.mesh.visible,false)
})
