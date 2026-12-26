import test,{before} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Scene,Matrix4,Vector3 as V,Vector4,ShaderMaterial} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {Crowd,library,rows} from '../src/crowd.js'
import {advanceStride,crawlRate,injuredRate} from '../src/infected-motion.js'
import {injuryClip,injuryRow,lowPosture,sampleCount} from '../src/injured-motion.js'
import {disabled,leftArm,leftLeg,legs,rightArm,rightLeg} from '../src/injury.js'
import {contactProfile} from '../src/infected-hit.js'
import {infected,infectedSnapshot,infectedState,MAX_INFECTED} from '../src/horde.js'
import {advanceCrowd,decodeHorde,encodeHorde} from '../src/horde-wire.js'
import {decay,tile,TAU,turn} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {onStair,stairHeight} from '../src/stairs.js'
import {world} from './fixture.mjs'

const crowd=new Crowd()
const view={quality:2,origin:[0,0],cam:{position:new V(0,1.34,0)},scene:new Scene(),
  material:uniforms=>new ShaderMaterial({uniforms}),settings:{blood:true},
  depthMat:{uniforms:{wardrobe:{value:null}}},
  uniforms:{poses:{},soles:{value:Array.from({length:10},()=>new Vector4())}}}
before(async()=>{
  const names=['self','createImageBitmap','GAME_FILES']
  const old=names.map(k=>globalThis[k])
  try{
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    globalThis.GAME_FILES={rigs:Object.fromEntries(library.map(name=>[
      name,gzipSync(readFileSync('assets/characters/'+name+'.glb'),{level:1}).toString('base64')]))}
    await crowd.init(view)
    crowd.live.texture.onUpdate()
  }finally{
    names.forEach((k,i)=>{if(old[i]===undefined)delete globalThis[k];else globalThis[k]=old[i]})
  }
})
function draw(g,dt=0){
  g.time+=dt
  crowd.live.texture.clearUpdateRanges()
  crowd.sync(view,g)
  assert.equal(crowd.live.omitted,0)
}
function runners(g,n){
  view.origin=[0,0];view.cam.position.set(0,1.34,0);view.quality=2
  g.enemies=Array.from({length:n},(_,i)=>Object.assign(
    infected('line/'+i,[(i%8-4)*.79,-3.2-((i>>3)%5)*.82],g.seedInt,true),
    {model:i%4+1,scale:1,yaw:0,speed:4.05,phase:TAU*i/n}))
  return g.enemies
}

test('a staggered restart and a change of detail preserve all four rigs between consecutive frames',()=>{
  const g=world()
  for(const hz of [30,60,120]){
    const actors=runners(g,12),previous=new Map(),dt=1/hz
    draw(g)
    for(let frame=0;frame<hz*1.51;frame++){
      const time=frame*dt
      view.cam.position.z=time>1.09&&time<1.29?17:0
      for(const [i,z] of actors.entries()){
        const age=time-.198,stop=age>=0&&age<[.14,.27,.58][Math.floor(i/4)]
        const speed=stop?0:4.05
        z.stuck=stop?age:0
        z.speed=decay(z.speed,speed,9,dt)
        z.p[1]-=speed*dt
        advanceStride(z,speed*dt,false)
      }
      draw(g,dt)
      for(const z of actors){
        const {points}=crowd.live.capture(z),prior=previous.get(z)
        if(prior)for(const k of [0,2,5,9,13,17]){
          assert(points[k].distanceTo(prior[k])<24*dt,`${z.id} joint ${k} at ${time}s, ${hz} Hz`)
        }
        previous.set(z,points)
      }
    }
  }
})

test('nearby cross-fades respect every quality cap in a full moving crowd',()=>{
  const g=world(),actors=runners(g,MAX_INFECTED)
  assert(crowd.treads.byteLength<=65536)
  for(const quality of [2,1,0,2]){
    view.quality=quality
    for(let i=0;i<15;i++){
      for(const z of actors){z.speed=1.85;advanceStride(z,z.speed/60,false)}
      view.cam.position.x=Math.cos(i*.52)*3
      draw(g,1/60)
      assert.equal(crowd.visibleCount,MAX_INFECTED)
      const limit=[15,32,54][quality]
      assert(crowd.visible.filter(e=>e.poseLod===0).length<=limit)
      assert(crowd.visible.filter(e=>e.retain).length<=limit)
      assert(actors.filter(z=>crowd.blends.get(z).match>0).length<=limit)
      assert.equal(crowd.live.texture.updateRanges.length,0)
    }
  }
})

test('losing near detail during a swipe preserves the fade on two whole keys, then releases it',()=>{
  const g=world(),[z]=runners(g,1)
  view.quality=0;z.p=[0,-4]
  draw(g)
  const t=crowd.blends.get(z)
  z.attack=1
  for(let k=0;k<3;k++){draw(g,1/60);z.attack-=1.37/60}
  assert.equal(t.lod,0)
  const before=t.blend
  assert(before>.5)
  view.cam.position.z=5
  draw(g,1/60)
  assert.equal(t.lod,1)
  assert(t.blend>before-.36&&t.blend<before)
  assert.equal(t.fraction,0)
  assert.equal(t.fromFraction,0)
  assert(crowd.visible[0].retain)
  draw(g,.25)
  assert.equal(t.blend,0)
  assert(!crowd.visible[0].retain)
  assert.equal(crowd.live.texture.updateRanges.length,0)
})

test('uniform starting phases still produce independent standing and crawling idles',()=>{
  const g=world(),actors=runners(g,MAX_INFECTED)
  for(const z of actors){z.speed=0;z.phase=0}
  for(const missing of [0,legs]){
    for(const z of actors)z.missing=missing
    for(const quality of [0,1,2]){
      view.quality=quality
      draw(g,.31)
      const keys=new Set(actors.map(z=>{
        const t=crowd.blends.get(z)
        return t.last-t.start
      }))
      assert(keys.size>(missing?20:30))
      assert.equal(crowd.live.texture.updateRanges.length,0)
    }
  }
})

test('an injured restart completes its fade when the underlying gait crosses a threshold',()=>{
  const g=world(),masks=[leftArm,rightArm,leftLeg,rightLeg,legs]
  for(const hz of [30,60,120]){
    const dt=1/hz,actors=runners(g,10)
    for(const [i,z] of actors.entries()){z.speed=0;z.missing=masks[i%masks.length]}
    draw(g)
    const previous=actors.map(z=>crowd.live.capture(z).points)
    for(let frame=0;frame<hz;frame++){
      const speed=frame<hz*.32||frame>hz*.74?.86:0
      for(const z of actors){
        z.speed=decay(z.speed,speed,9,dt)
        z.p[1]-=speed*dt
        advanceStride(z,speed*dt,z.missing===legs)
      }
      draw(g,dt)
      for(const [i,z] of actors.entries()){
        const p=crowd.live.capture(z).points
        for(const k of [0,2,5,9,13,17])if(!(disabled[k]&z.missing)){
          assert(p[k].distanceTo(previous[i][k])<18*dt,`${z.id} lost joint ${k} at frame ${frame}, ${hz} Hz`)
        }
        previous[i]=p
      }
    }
  }
})

function treadHeight(model,frame,ankle){
  const {position,rigJoints}=crowd.bands[model*3].geometry.attributes
  const joint=crowd.live.rigs[model].lookup[ankle],m=new Matrix4(),a=new V(),b=new V()
  let low=Infinity
  for(let i=0;i<position.count;i++){
    if(position.getY(i)>.02||rigJoints.getX(i)!==joint||rigJoints.getZ(i)<0)continue
    a.fromBufferAttribute(position,i)
    b.copy(a).applyMatrix4(m.fromArray(frame,rigJoints.getY(i)*16))
    a.applyMatrix4(m.fromArray(frame,joint*16)).lerp(b,rigJoints.getZ(i))
    low=Math.min(low,a.y)
  }
  return low
}

test('a knock or an impact can tilt the body without driving a boot through the road',()=>{
  const g=world(),actors=runners(g,8)
  for(const z of actors)z.speed=0
  draw(g)
  const at=g.time
  for(let i=0;i<4;i++)actors[i].reaction={at,pause:.022,length:.42,side:i%2?1:-1}
  for(let k=1;k<=24;k++){
    for(let i=4;i<actors.length;i++)actors[i].press={phase:k/24,drive:Math.sin(Math.PI*k/24),reach:.176}
    draw(g,1/60)
    for(const z of actors){
      const frame=crowd.live.freeze(z)
      const low=Math.min(...[5,9].map(i=>treadHeight(z.model-1,frame,i)))
      assert(Math.abs(low)<.017,z.id+' tilted tread '+low)
    }
  }
})

test('crawler contacts and the single supporting boot follow the same speed as travel',()=>{
  const {live}=crowd,base=rows*library.length
  for(const model of library.keys()){
    const z={model:model+1},idle=live.capture(z,true).points
    const start=injuryRow(base,model,'crawl')
    for(let k=0;k<=sampleCount;k++){
      const phase=TAU*k/sampleCount,p=live.capture(z,false,start+k).points
      const expected=lowPosture(idle,phase)
      for(let i=11;i<19;i++)assert(p[i].distanceTo(expected[i])<.001,'display and contact disagree')
      for(const wrist of [13,17]){
        const t=phase-(wrist===13?0:Math.PI)
        if(t<0||t>Math.PI)continue
        const origin=lowPosture(idle,phase-t)[wrist]
        assert(Math.abs(p[wrist].z+t/crawlRate-origin.z)<.001,'sliding crawl')
      }
    }
    for(const [name,good] of [['hopL',9],['hopR',5]]){
      const row=injuryRow(base,model,name),origin=live.capture(z,false,row).points[good]
      for(let k=0;k<=sampleCount;k++){
        const offset=(row+k)*live.stride
        const floor=treadHeight(model,live.texture.image.data.subarray(offset,offset+live.stride),good)
        assert(floor>=0)
        if(k===sampleCount/2)assert(floor>.11)
        const t=k>sampleCount/2?k-sampleCount:k
        if(Math.abs(t)>3)continue
        assert(floor<.018)
        const foot=live.capture(z,false,row+k).points[good]
        assert(Math.abs(foot.z+t*TAU/(sampleCount*injuredRate)-origin.z)<.001)
      }
    }
  }
})

test('the observer follows the same stride and stair between updates, through wrap, loss and warp',()=>{
  const g=world(),server=world(),tx={},rx={}
  const [z]=runners(server,1)
  g.serverReplica=true
  let seq=0
  function receive(x,phase,y,delay=101){
    const a=g.enemies[0]
    if(a)a.netAt=performance.now()-delay
    z.p=[x,0];z.phase=phase;z.floorY=y
    const f={seq:++seq,p:[0,0],y:0,time:seq/10}
    encodeHorde(server,f,tx)
    assert.equal(f.hordeDelta.rows.length,32)
    decodeHorde(g,f,rx)
    assert.equal(g.enemies[0].phase,Math.fround(phase))
    assert.equal(g.enemies[0].floorY,y)
    return g.enemies[0]
  }
  const a=receive(0,6.08,0)
  assert.equal(a.blendPose,null)
  receive(.28,.44,.2)
  const sample=f=>advanceCrowd(g,rx,a.netAt+a.blendPose.span*f)
  sample(.5)
  assert(Math.abs(a.p[0]-.14)<1e-5)
  const mid=a.blendPose.stride
  assert(Math.abs(turn(6.08,mid)-turn(6.08,.44)*.5)<1e-5)
  draw(g,.05)
  assert(Math.abs(crowd.visible[0].y-.1)<1e-5)
  assert(Math.abs(crowd.blends.get(a).f-mid/TAU)<1e-5)
  assert.equal(injuryClip({...a,missing:leftLeg},1,g.time,mid)[1],mid/TAU)
  receive(1.72,3.91,.6,402)
  assert.equal(a.blendPose.stride,mid)
  assert(a.blendPose.step>Math.PI)
  sample(.5)
  assert(Math.abs(a.blendPose.height-.35)<1e-5)
  assert(Math.abs(a.blendPose.stride-(mid+3.91)*.5)<1e-5)
  sample(1.01)
  assert.equal(a.blendPose,null)
  receive(1.85,4,3.8)
  assert.equal(a.blendPose.height,undefined)
  receive(7,4.4,3.8)
  assert.equal(a.blendPose,null)
  assert.deepEqual(a.p,[7,0])
  receive(7.19,4.57,3.8,540)
  assert.equal(a.blendPose,null)
  z.hp=0;z.deadTime=server.time
  receive(7.27,4.77,3.8)
  assert.equal(a.blendPose,null)
})

function displayed(entry){
  const {z,slot,lod}=entry
  const mesh=crowd.bands[(z.model-1)*3+lod]
  const instance=new Matrix4().fromArray(mesh.instanceMatrix.array,slot*16)
  const m=instance.elements
  m[3]=m[7]=m[11]=0;m[15]=1
  m[12]+=view.origin[0];m[14]+=view.origin[1]
  return instance
}
function checkImpact(g,entry){
  const {z,y}=entry,{live}=crowd,{stride}=live
  const src=live.capture(z),frozen=live.freeze(z),raw=live.freeze(z,new Float32Array(stride))
  const instance=displayed(entry),matrix=new Matrix4()
  const root=new Matrix4().makeRotationY(Math.PI-z.yaw).scale(new V().setScalar(z.scale)).setPosition(z.p[0],y,z.p[1])
  const expected=new Map()
  for(const k of [0,1,3,4,5,6,7,8,9,10,11,13,15,17]){
    const j=src.layout.lookup[k],bind=src.layout.joints[j].bind
    const point=bind.clone().applyMatrix4(matrix.fromArray(raw,j*16)).applyMatrix4(instance)
    expected.set(k,point)
    assert(point.distanceTo(src.points[k].clone().applyMatrix4(root))<.0002)
    assert(point.distanceTo(bind.clone().applyMatrix4(matrix.fromArray(frozen,j*16)).applyMatrix4(root))<.0002)
  }
  const aim={p:g.p,y:y+1.24,axis:[0,0,-1]},profile=contactProfile(z,aim,y,live)
  assert(g.horde.contacts.scatter(g,z,[.45,-.89],5.4,1))
  for(const [k,p] of expected)assert(p.distanceTo(z.ragdoll.joints[k])<.0002)
  assert.deepEqual(contactProfile(z,aim,y,live),profile)
  const saved=infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))
  const row=a=>live.texture.image.data.slice(a*stride,(a+1)*stride)
  assert.deepEqual(row(live.write(z)),row(live.write(saved)))
  live.flush()
}

test('a turning runner carries the displayed boots and wrists into a hit, detachment and resume',()=>{
  const g=world(),actors=runners(g,4)
  draw(g)
  for(let i=0;i<9;i++){
    for(const [j,z] of actors.entries()){
      const sign=j%2?1:-1
      z.p[0]+=sign*.06;z.yaw+=sign*5.8/60
      advanceStride(z,.06,false)
      if(j===3&&i===2)z.reaction={at:g.time,pause:.032,length:.36,side:1}
    }
    draw(g,1/60)
  }
  for(const entry of crowd.visible){
    const {z}=entry,foot=crowd.blends.get(z).foot
    if(!z.reaction)assert(Math.sign(z.yaw)*foot.angle>.33)
    assert(Math.hypot(foot.ox,foot.oz)<=.074)
    checkImpact(g,entry)
  }
})

// Skin actual low mesh vertices with their heel and toe weights. A target
// or ankle alone would miss the toe crossing the next solid riser.
function soleGap(s,entry){
  const {z}=entry,frame=crowd.blends.get(z).steps.frame,instance=displayed(entry)
  const {position:p,rigJoints:j}=crowd.bands[(z.model-1)*3].geometry.attributes
  const rig=crowd.live.rigs[z.model-1],matrix=new Matrix4(),v=new V(),other=new V()
  let low=Infinity
  for(let i=0;i<p.count;i++){
    if(p.getY(i)>.016||!rig.joints[j.getX(i)].name.match(/Foot|Toe/))continue
    v.fromBufferAttribute(p,i)
    other.copy(v).applyMatrix4(matrix.fromArray(frame,j.getY(i)*16))
    v.applyMatrix4(matrix.fromArray(frame,j.getX(i)*16)).lerp(other,j.getZ(i)).applyMatrix4(instance)
    low=Math.min(low,v.y-(s?stairHeight(s,[v.x,v.z],z.floorY,true):entry.y))
  }
  return low
}

test('running swipes use the stride at the boots and the reach at the wrists without taking stair rows',()=>{
  for(const speed of [.72,3.03,5.65]){
    const g=world(),actors=runners(g,4)
    for(const [i,z] of actors.entries()){
      z.p=[(i-1.5)*.83,-2.52];z.speed=speed;z.swingSpeed=speed
    }
    draw(g)
    const stepping=new Set()
    for(let i=0;i<=23;i++){
      for(const z of actors){
        z.attack=1-i*1.37/60
        z.p[1]-=speed/60
        advanceStride(z,speed/60,false)
      }
      draw(g,1/60)
      for(const entry of crowd.visible){
        const {z}=entry,track=crowd.blends.get(z)
        assert.ok(track.steps?.swipe&&track.live>=0)
        const {points,reference}=crowd.live.capture(z)
        for(const k of [3,4,7,8])assert(Math.abs(points[k].distanceTo(points[k+1])-
          reference[k].distanceTo(reference[k+1]))<.00001)
        for(const k of [13,14,17,18])assert(points[k].distanceTo(reference[k])<.00001)
        if(points[5].distanceTo(reference[5])>.1)stepping.add(z)
        const low=soleGap(null,entry)
        assert(low>-.003&&low<.15,String(low))
      }
    }
    assert.equal(stepping.size,4)
    assert(crowd.steps.slots.every(slot=>!slot.track))
    draw(g)
    assert.equal(crowd.live.texture.updateRanges.length,0)
    checkImpact(g,crowd.visible[0])
    g.enemies=[];draw(g,1/60)
    assert(crowd.steps.running.every(slot=>!slot.track))
  }
})

test('18 Ash Street supports a bounded group on both flights and releases the rows after a hit or exit',()=>{
  const land=new Land(new World('Hollow-18PWFT0',{cacheScale:.1}))
  const [i,j]=[-3720890.76,8773177.25].map(tile),d=land.generate(i,j,0,'coarse')
  const g=world({mode:'explore'},d),s=d.rooms.find(r=>r.name==='18 Ash Street').stairs
  g.integrate(land.generate(i-1,j,0,'coarse'))
  g.p=s.p.slice();g.y=s.y
  const {live}=crowd
  for(const [side,speed] of [[1,1.27],[-1,3.06]]){
    const actors=runners(g,8)
    view.origin=s.p;view.cam.position.y=s.y+1.53
    const place=x=>{
      for(const z of actors){
        z.yaw=Math.atan2(s.u[0],-s.u[1]);z.speed=speed
        z.p=onStair(s,x,side*s.half*.52)
        z.floorY=stairHeight(s,z.p,s.y+(side<0?s.rise:0))
        advanceStride(z,speed/60,false)
      }
    }
    for(let x=.21;x<s.run-.21;x+=speed/60){
      place(x);draw(g,1/60)
      const active=crowd.visible.filter(e=>crowd.blends.get(e.z).steps)
      assert.equal(active.length,6)
      assert.equal(live.texture.updateRanges.reduce((n,r)=>n+r.count,0),6*live.stride)
      for(const entry of active){
        const gap=soleGap(s,entry)
        assert(gap>-.003&&gap<(speed<2?.04:.132),String(gap))
        const {points,reference}=live.capture(entry.z)
        for(const k of [3,4,7,8])assert(Math.abs(points[k].distanceTo(points[k+1])-
          reference[k].distanceTo(reference[k+1]))<.00001)
      }
    }
    draw(g)
    assert.equal(live.texture.updateRanges.length,0)
    const incoming=actors.find(z=>!crowd.blends.get(z).steps)
    const host=crowd.visible.find(e=>crowd.blends.get(e.z).steps)
    checkImpact(g,host)
    draw(g,1/60)
    assert(!crowd.blends.get(host.z).steps)
    draw(g,1/60)
    assert.equal(crowd.blends.get(incoming).steps.weight,0)
    draw(g,1/60)
    assert(crowd.blends.get(incoming).steps.weight<.15)
    g.enemies=[];draw(g,1/60)
    assert(crowd.steps.slots.every(slot=>!slot.track&&!slot.gait))
  }
})
