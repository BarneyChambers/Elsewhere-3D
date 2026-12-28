import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {Euler,Quaternion,ShaderMaterial,Texture,Vector3} from 'three'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {createLibrary} from '../src/human/avatar.js'
import {Survivor} from '../src/survivor.js'
import {equipHuman} from '../src/human/persistence.js'
import {boarding,updateBoard} from '../src/boarding.js'
import {carRotation} from '../src/driver.js'
import {cabins,wheelCenter,ringPoint,rim,turnRange,shiftPoint} from '../src/cabin.js'
import {coachPlan} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {footPoint,gripPoint} from '../src/cycles/rig.js'
import {lever} from '../src/gearbox.js'
import {makeBoat} from '../src/boats/motion.js'
import {boatOrder,boatTypes} from '../src/boats/catalogue.js'
import {boatRider} from '../src/boats/rig.js'
import {world,flat} from './fixture.mjs'

const read=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const library=await createLibrary(read,async()=>new Texture())
after(()=>library.dispose())
const anchor=[9625240.7,-1440609.4]
async function person(t,rig,height){
  const {scene:root,mesh,animations}=await motionReference(rig)
  const view={settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})}
  const actor=view.player=new Survivor(view,rig,{root,mesh,animations})
  t.after(()=>actor.dispose())
  actor.humanAssets=library
  const g=world({mode:'explore',outfit:rig,testKit:false},flat())
  const p=generateAppearance(992,'Builder')
  p.morphs.height=height
  p.style.feet='shoes'
  equipHuman(g,encodeAppearance(p))
  actor.reset()
  return {actor,g}
}

function pose(actor,g,v,rotation,i){
  const origin=new Vector3(i%2?113:-62,v.y+(v.ride||0),17)
  g.p=[v.p[0]+.07,v.p[1]-.14]
  g.y=.77
  g.camYaw=g.yaw=v.yaw
  actor.root.position.set(origin.x+g.p[0]-v.p[0],g.y,origin.z+g.p[1]-v.p[1])
  actor.pose(g,i*.127,.127)
  actor.root.updateMatrixWorld(true)
  const q=new Quaternion().setFromEuler(rotation),inv=q.clone().invert()
  return {
    world:p=>new Vector3(...p).applyQuaternion(q).add(origin),
    local:p=>p.sub(origin).applyQuaternion(inv)
  }
}

// Inspect actual vertices in the moving hull, including hair, gloves,
// trousers and shoes. The simulation and fitted body share no matrices.
const point=new Vector3()
function inspect(actor,seat,targets){
  const a=actor.humanAvatar,{pose}=a
  const palm=[Infinity,Infinity],shoe=[Infinity,Infinity]
  let top=-Infinity,bottom=Infinity,dash=-Infinity
  for(const mesh of [a.body,...a.outfit.group.children]){
    if(mesh!==a.body&&!/cloth|hair/.test(mesh.name))continue
    const {attributes,index,drawRange}=mesh.geometry
    for(const id of new Set(index.array.subarray(0,drawRange.count))){
      const j=attributes.position.getX(id)>0?0:1
      const name=pose.nodes[attributes.skinIndex.getX(id)].name
      mesh.getVertexPosition(id,point).applyMatrix4(mesh.matrixWorld)
      if(targets&&/^(hand|thumb|index|middle|pinky|ring)/.test(name))
        palm[j]=Math.min(palm[j],point.distanceTo(targets[j]))
      const {x,y,z}=seat.local(point)
      top=Math.max(top,y-seat.roof)
      if(/^(pelvis|thigh)/.test(name)&&Math.abs(x)<.19&&z>-.14&&z<.17)
        bottom=Math.min(bottom,y-seat.level)
      if(/^(foot|ball)/.test(name))shoe[j]=Math.min(shoe[j],y-seat.deck)
      if(!seat.boat&&/^(thigh|calf|foot|ball)/.test(name)){
        if(y>seat.sill-.337&&y<seat.sill-.078)dash=Math.max(dash,z-.605)
        if(y>seat.sill-.091&&y<seat.sill-.023)dash=Math.max(dash,z-.5815)
      }
    }
  }
  const details=JSON.stringify({top,bottom,shoe,palm,dash,scale:a.root.scale.x})
  assert.ok(bottom>-.004&&bottom<.009&&top<.001&&dash<.002,details)
  assert.ok(shoe.every(h=>h>-.004&&h<.109),details)
  if(targets)assert.ok(palm.every(d=>d<.032),details)
  for(const {thigh,calf,foot,arm,fore,hand} of pose.limbs)
    for(const [p,c] of [[thigh,calf],[calf,foot],[arm,fore],[fore,hand]])
      assert.ok(Math.abs(c.point.distanceTo(p.point)-c.offset.length())<1e-6)
}

function sockets(actor,targets){
  const a=actor.humanAvatar
  for(const [j,limb] of a.pose.limbs.entries()){
    point.copy(a.motion.seat.socket[j]).applyMatrix4(limb.hand.bone.matrixWorld)
    const delta=point.distanceTo(targets[j])
    assert.ok(delta<.002,'grip error '+delta)
  }
}

const builds=[['hiker',0],['fisherman',.5],['female-mechanic',1]]
for(const [rig,height] of builds){
  test(rig+' sits in banked cars, tracks the wheel and selector and clears the dashboard',async t=>{
    const {actor,g}=await person(t,rig,height)
    const code=g.human
    for(const [k,variant] of [[0],[2],[4],[2,5],[6,5]])for(const passenger of [false,true]){
      const v=g.vehicles.test={id:'test',p:anchor.slice(),model:k,variant,u:[.6,-.8],
        yaw:Math.atan2(.6,.8),bank:-.11,pitch:.17,y:1.57,ride:.014,manual:3}
      g.driving=v.id
      g.passenger=passenger
      const plan=coachPlan(v),[x,y,z]=plan.hip,c=cabins[k]
      let size
      for(let i=0;i<3;i++){
        v.steer=i-1
        v.brake=i===2
        v.throwAge=i===1?.18:null
        v.throwDir=1
        v.p[0]+=.227
        v.pitch-=.037
        const f=pose(actor,g,v,carRotation(v),i)
        const local=p=>{
          f.local(p)
          return p.set((passenger?-z:z)-p.z,p.y-y,p.x-x)
        }
        const centre=wheelCenter(plan.hip,c.column)
        const targets=passenger?null:[-1,1].map(side=>{
          if(side===-1&&i===1)return f.world(shiftPoint(plan.hip,lever(v)*.311))
          return f.world(ringPoint(rim,v.steer*turnRange+side*1.476).map((a,j)=>a+centre[j]))
        })
        const deck=variant?Math.max(plan.floor+.031-y,-.286)+.0385:
          (k<2?.118:k<4?.412:Math.max(.079,y-.367))+.003-y
        const roof=(variant?plan.roof:c.roof)-y
        if(targets)sockets(actor,targets)
        inspect(actor,{local,roof,sill:(variant?plan.sill:c.sill)-y,level:-.089,deck},targets)
        const scale=actor.humanAvatar.root.scale
        size??=scale.x
        assert.deepEqual(scale.toArray(),[size,size,size])
        assert.ok(size>=.76&&size<=1)
        if(height<=.5)assert.equal(size,1)
      }
      if(height===1&&!variant)assert.ok(size<1)
    }
    assert.equal(g.human,code)
  })

  test(rig+' holds controls on all hulls with driver and passenger contact on representative seats',async t=>{
    const {actor,g}=await person(t,rig,height)
    let i=0
    for(const {key} of boatTypes){
      const b=g.helm=makeBoat({id:'boat/'+key,p:anchor.slice(),y:0,yaw:.513,site:'launch',
        water:'sea',order:boatOrder(93,{key})})
      const plan=b.plan,check=['skiff','runabout','race','cabin'].includes(key)
      b.y=.857
      b.pitch=.14
      b.roll=-.192
      for(const seat of check?[0,plan.seats.length-1]:[0])for(const steer of seat?[0]:[-1,0,1]){
        b.steer=steer
        g.helmSeat=seat
        b.p[1]-=.17
        b.roll+=.011
        const f=pose(actor,g,b,new Euler(b.pitch,-b.yaw,b.roll,'YXZ'),++i)
        const target=boatRider(plan,seat,steer),[x,y,z]=target.p
        const targets=seat?null:[f.world(target.leftHand),f.world(target.rightHand)]
        if(targets)sockets(actor,targets)
        if(!check||steer)continue
        const local=p=>{
          f.local(p)
          return p.set(x-p.x,p.y-y,z-p.z)
        }
        const covered=plan.layout==='house'||plan.layout==='race'&&plan.details.includes('canopy')
        inspect(actor,{boat:true,local,roof:covered?plan.roof-y:Infinity,
          deck:target.leftFoot[1]-y,level:plan.layout==='bench'?-.105:-.0895},targets)
        if(!covered)assert.equal(actor.humanAvatar.root.scale.x,1)
      }
    }
  })
}

test('a fitted cabin adjustment fades on exit and never changes the standing shape or the actor root',async t=>{
  const {actor,g}=await person(t,'hiker',1)
  const v=g.vehicles.test={id:'test',p:[0,0],model:0,u:[1,0],yaw:Math.PI/2,y:0,ride:0,steer:0}
  const tick=()=>{
    actor.root.position.set(g.p[0],g.y,g.p[1])
    actor.pose(g,g.time+=1/60,1/60)
    actor.root.updateMatrixWorld(true)
    assert.deepEqual(actor.root.scale.toArray(),[1,1,1])
    return actor.humanAvatar.root.scale.x
  }
  g.p=[0,1.7]
  g.yaw=g.camYaw=0
  assert.equal(tick(),1)
  const a=actor.humanAvatar,height=a.pose.height,shape=a.morph.version
  const b=g.board=boarding(g,v,false,{side:1,goal:[0,1.4]})
  const sizes=[]
  for(let i=0;i<=60;i++){
    b.elapsed=b.travel+b.duration*i/60
    updateBoard(b,v)
    const scale=tick()
    if(i)assert.ok(Math.abs(scale-sizes.at(-1))<.05)
    sizes.push(scale)
  }
  assert.ok(sizes.at(-1)<1)
  b.exit=true
  for(let i=0;i<=60;i++){
    b.elapsed=b.duration*i/60
    updateBoard(b,v)
    assert.ok(Math.abs(tick()-sizes[60-i])<1e-5)
  }
  g.board=null
  assert.equal(tick(),1)
  assert.equal(a.pose.height,height)
  assert.equal(a.morph.version,shape)
  assert.ok(actor.humanPose.terrain)
})

// A pedal may sit entirely between shoe vertices. Interpolate the
// actual drawn triangles at the cleats or the rounded top of a peg.
function platform(a,b,c,foot,pedal){
  const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z
  const det=ux*vz-uz*vx
  let gap=Infinity
  if(Math.abs(det)<1e-10)return gap
  for(const x of pedal?[-.038,-.032,-.026,0,.026,.032,.038]:[-.01,0,.01]){
    const top=pedal?(x?.015:.011):Math.sqrt(.02*.02-x*x)
    for(const z of [-.036,-.018,0,.018,.036]){
      const dx=foot[0]+x-a.x,dz=foot[2]+z-a.z
      const u=(dx*vz-dz*vx)/det,v=(dz*ux-dx*uz)/det
      if(u<0||v<0||u+v>1)continue
      const y=a.y+u*(b.y-a.y)+v*(c.y-a.y)
      gap=Math.min(gap,y-foot[1]-top)
    }
  }
  return gap
}

function cycleContact(actor,v,p,frame,passenger){
  const a=actor.humanAvatar,feet=[-1,1].map(side=>footPoint(p,side,v.crank))
  const grips=[-1,1].map(side=>frame.world(passenger?[p.seatX+.226,.654,p.sideZ+side*.266]:
    gripPoint(p,side,v.wheelAngle)))
  sockets(actor,grips)
  const palm=[Infinity,Infinity],peg=[Infinity,Infinity],road=[Infinity,Infinity]
  const seatX=passenger?p.seatX+.061:p.seatX,seatZ=passenger?p.sideZ:0
  const seatY=passenger?.5855:p.seat+(p.pedal?0:.01)
  let bottom=Infinity
  for(const m of [a.body,a.outfit.group.getObjectByName('HM08 cloth')]){
    const {attributes,index,drawRange}=m.geometry
    const vertices=new Map(),ids=index.array.subarray(0,drawRange.count)
    for(const id of new Set(ids)){
      const name=a.pose.nodes[attributes.skinIndex.getX(id)].name
      if(!/^(hand|middle|thumb|pinky|index|ring|foot|ball|pelvis)/.test(name))continue
      const j=attributes.position.getX(id)>0?0:1
      m.getVertexPosition(id,point).applyMatrix4(m.matrixWorld)
      if(/^(hand|middle|thumb|pinky|index|ring)/.test(name))
        palm[j]=Math.min(palm[j],point.distanceTo(grips[j]))
      const {x,y,z}=frame.local(point)
      if(name==='pelvis'&&Math.abs(x-seatX)<.123&&Math.abs(z-seatZ)<(passenger?.17:p.pedal?.063:.119))
        bottom=Math.min(bottom,y-seatY)
      if(!/^(foot|ball)/.test(name))continue
      if(passenger)assert.ok(Math.abs(z-p.sideZ)<.278&&x-p.seatX<.752)
      road[j]=Math.min(road[j],y)
      vertices.set(id,point.clone())
    }
    if(passenger)continue
    for(let i=0;i<ids.length;i+=3){
      const a=vertices.get(ids[i]),b=vertices.get(ids[i+1]),c=vertices.get(ids[i+2])
      if(!a||!b||!c)continue
      const j=attributes.position.getX(ids[i])>0?0:1
      peg[j]=Math.min(peg[j],platform(a,b,c,feet[j],p.pedal))
    }
  }
  const message=JSON.stringify({bike:p.key,phase:v.crank,peg,bottom,palm,road})
  assert.ok(palm.every(x=>x<.028),message)
  if(passenger)assert.ok(road.every(y=>y>.314&&y<.33),message)
  else{
    assert.ok(peg[1]>-.002&&peg[1]<.009,message)
    const left=v.v?peg[0]:road[0]
    assert.ok(left>-.002&&left<.01,message)
  }
  const hip=frame.local(point.setFromMatrixPosition(a.pose.at.pelvis.bone.matrixWorld))
  if(a.motion.seat.standing)assert.ok(hip.x-seatX>.241&&bottom===Infinity,message)
  else if(v.v)assert.ok(bottom>-.006&&bottom<.016,message)
  assert.deepEqual(a.root.scale.toArray(),[1,1,1])
  for(const {thigh,calf,foot} of a.pose.limbs)
    for(const [j,k] of [[thigh,calf],[calf,foot]])assert.ok(Math.abs(k.point.distanceTo(j.point)-k.offset.length())<1e-6)
}

for(const [rig,height] of builds)test(rig+' rides turning handlebars, full crank circles, pegs and a sidecar',async t=>{
  const {actor,g}=await person(t,rig,height)
  for(const key of ['citybike','mountain','cargo','bmx','superbike','chopper','sidecar']){
    const v=orderVehicle(buildOrder('low-tide',key)),p=coachPlan(v)
    Object.assign(v,{p:anchor.slice(),y:1.757,bank:-.135,pitch:.117,ride:.011,u:[.6,-.8],
      yaw:Math.atan2(.6,.8),v:4,hp:100,fuel:100,pedalling:p.pedal})
    g.vehicles[v.id]=v
    g.driving=v.id
    g.passenger=key==='sidecar'
    for(let i=0;i<(p.pedal?12:3);i++){
      v.wheelAngle=[-.44,0,.44][i%3]
      v.crank=Math.PI*i/6
      v.p[0]+=.09
      cycleContact(actor,v,p,pose(actor,g,v,carRotation(v),i),g.passenger)
    }
    if(g.passenger){
      g.passenger=false
      cycleContact(actor,v,p,pose(actor,g,v,carRotation(v),13),false)
    }else{
      v.v=v.bank=v.pitch=v.ride=v.wheelAngle=v.crank=0
      v.pedalling=false
      cycleContact(actor,v,p,pose(actor,g,v,carRotation(v),13),false)
    }
  }
})
