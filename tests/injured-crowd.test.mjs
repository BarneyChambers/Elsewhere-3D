import test from 'node:test'
import assert from 'node:assert/strict'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Scene,Vector3,Vector4,ShaderMaterial,PerspectiveCamera} from 'three'
import {Crowd,library,rows,slotStart} from '../src/crowd.js'
import {neutral} from '../src/ragdoll.js'
import {contact,chooseCue,motionTrack,reachPair} from '../src/infected-motion.js'
import {firstSwipe,fitSwipe} from '../src/swipe-contact.js'
import {selectGun} from '../src/field-state.js'
import {costumeRow,crowdRow} from '../src/infected-costumes.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {outfits} from '../src/professions.js'
import {injuredRows,injuryRow} from '../src/injured-motion.js'
import {fragmentLimit} from '../src/wound-view.js'
import {flat,world} from './fixture.mjs'
import {contactProfile} from '../src/infected-hit.js'
import {head,limbs,trunk} from '../src/injury.js'
import {seamLayout} from '../src/skin-seams.js'

async function renderCrowd(){
  const view={quality:2,origin:[0,0],cam:{position:new Vector3(0,1.34,0)},scene:new Scene(),
    depthMat:{uniforms:{wardrobe:{value:null}}},
    material:uniforms=>new ShaderMaterial({uniforms}),settings:{blood:true},
    uniforms:{poses:{},soles:{value:Array.from({length:10},()=>new Vector4())}}}
  const crowd=new Crowd()
  const names=['self','createImageBitmap','GAME_FILES']
  const before=names.map(k=>globalThis[k])
  try{
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    globalThis.GAME_FILES={rigs:Object.fromEntries(library.map(name=>[
      name,gzipSync(readFileSync('assets/characters/'+name+'.glb'),{level:1}).toString('base64')]))}
    await crowd.init(view)
  }finally{
    names.forEach((name,i)=>{if(before[i]===undefined)delete globalThis[name];else globalThis[name]=before[i]})
  }
  return {view,crowd,live:crowd.live}
}

test('a reaching hand crossing the near plane leaves the chest hittable on the live and headless poses',async()=>{
  const {live}=await renderCrowd()
  for(let model=1;model<=4;model++)for(const swipe of [1,-1]){
    const z=Object.assign(infected('cue'+model,[0,-.74],7,true),{
      model,swipe,scale:1,yaw:Math.PI,attack:1-contact})
    const cue=chooseCue(z,motionTrack(z),0)
    assert.equal(firstSwipe(z),cue===reachPair?1:-1)
    const row=(model-1)*rows+slotStart(reachPair+(swipe<0?1:0))+10
    const frame=live.capture(z,false,row),sample=neutral(model)
    fitSwipe(z,sample)
    for(const i of [2,swipe>0?14:18])assert(frame.points[i].distanceTo(sample[i])<.01)
    if(model!==1||swipe<0)continue
    for(const palette of [null,{capture:()=>frame}])for(const offset of [0,1.45,4.45]){
      const g=world({mode:'explore'})
      assert(selectGun(g,'courier'))
      g.focus=g.crouch=true;g.firstPerson=!offset
      g.horde.contacts.palette=palette
      const eye=1.072,pitch=Math.atan2(eye-(offset===1.45?1.37:.65),.74)
      const a=-Math.sin(pitch),b=-Math.cos(pitch)
      g.aim={p:[0,-offset*b],y:eye-offset*a,axis:[0,a,b]}
      const target={...z,p:[offset?.05:0,-.74],hp:1000}
      g.enemies=[target]
      g.horde.shoot()
      assert.equal(g.shotFX.count,1)
      assert(g.shotFX.point.p[1]<0)
      assert(target.hp<1000)
    }
  }
})

test('only an intervening pursuer fades when the shoulder camera looks away from the movement axis',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const z=infected('close',[0,0],17,true)
  z.scale=1;g.enemies=[z]
  view.cam.position.set(0,1.31,1.24)
  view.camDistance=1.24
  const coverage=(at,aim)=>{
    z.p=[0,at]
    g.aim={axis:aim}
    crowd.sync(view,g)
    return crowd.bands.find(b=>b.bodies).instanceMatrix.array[15]
  }
  for(const aim of [[0,0,1],[0,-.96,-.28],[0,0,-1]]){
    assert.equal(coverage(0,aim),1)
    assert.equal(coverage(-.62,aim),1)
    assert.equal(coverage(1.17,aim),0)
  }
})

test('four complete rigs pack idle, injury, flight and detached rows on minimum WebGL2 hardware',async()=>{
  const {view,crowd,live}=await renderCrowd()
  const {data,width,height}=live.texture.image
  assert(width<=2048&&height<=2048)
  assert.equal(live.start,(rows+injuredRows)*library.length)
  assert(live.slots.length>=MAX_INFECTED+fragmentLimit)
  assert(data.every(Number.isFinite))
  assert.equal(crowd.bands.length,12)
  for(const b of crowd.bands){
    assert.equal(b.material.uniforms.wardrobe.value,view.depthMat.uniforms.wardrobe.value)
    const {rigJoints}=b.geometry.attributes
    const pieces=new Set()
    for(let i=0;i<rigJoints.count;i++)pieces.add(rigJoints.getW(i))
    assert.deepEqual(pieces,new Set([...limbs,head,trunk]))
    for(const seam of Object.values(seamLayout(b.geometry)))assert(seam.list.length>=12)
  }
  for(let model=0;model<4;model++){
    const pose=(name,n=5)=>live.capture({model:model+1},false,injuryRow(rows*4,model,name)+n).points
    assert(pose('crawl')[2].y<.59)
    assert(pose('expire',24)[2].y<.23)
    assert(pose('hopL')[0].x>.05&&pose('hopR')[0].x<-.05)
    assert(pose('crawl',0)[13].distanceTo(pose('crawl',12)[13])>.18)
    assert(pose('snap',12)[2].y>pose('rest',12)[2].y)
  }

  const g=world()
  const ids=Object.keys(outfits)
  const actors=g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>({
    ...infected('mob'+i,[i%15-7,-5-Math.floor(i/15)*2],11,true),model:i%8+1,outfit:ids[i%ids.length]
  }))
  live.texture.onUpdate()
  crowd.sync(view,g)
  const expectedRows=actors.map(z=>costumeRow(z.outfit,(z.model-1)%4)).sort()
  const rowsInUse=()=>crowd.bands.flatMap(b=>
    Array.from({length:b.count},(_,i)=>b.geometry.attributes.crossPose.getW(i))).sort()
  assert.deepEqual(rowsInUse(),expectedRows)
  for(const [i,z] of actors.entries()){
    const part=limbs[i%4]
    const shot={id:'warden',part,contact:{p:z.p,y:1}}
    g.horde.hurt(z,148,1,null,false,false,shot)
    // Put even the distant actors in flight to stress the last atlas row.
    if(!z.ragdoll)assert(g.horde.contacts.scatter(g,z,[0,-1],3,1))
  }
  g.time+=.18
  crowd.sync(view,g)
  const {seams,pieces}=crowd.wounds
  const expected=MAX_INFECTED+fragmentLimit
  assert.equal(crowd.bands.reduce((n,m)=>n+m.count,0),expected)
  assert(rowsInUse().every(row=>row>0&&expectedRows.includes(row)))
  assert.equal(live.lastCount,expected)
  assert(seams.mesh.visible&&pieces.visible&&seams.mesh.geometry.drawRange.count>96)
  assert(seams.vertices.array.every(Number.isFinite))
  assert(data.every(Number.isFinite))
  assert(live.texture.updateRanges.every(r=>r.start+r.count<=data.length))
  for(const b of crowd.bands){
    assert(b.instanceMatrix.array.every(Number.isFinite))
    for(let i=0;i<b.count;i++){
      const mask=Math.floor(-b.instanceMatrix.array[16*i+11])-1
      assert(limbs.includes(mask)||limbs.includes(63^mask))
    }
  }
  view.settings.blood=false
  crowd.sync(view,g)
  assert.equal(crowd.bands.reduce((n,m)=>n+m.count,0),MAX_INFECTED)
  assert.deepEqual(rowsInUse(),expectedRows)
  assert.equal(crowd.bloodOn.value,0)
  assert.equal(seams.mesh.material.uniforms.bleed.value,0)
  assert(!pieces.visible&&!crowd.wounds.marks.visible)
  assert(actors.every(z=>z.missing&&z.hp>0))
})

test('a turn changes the colour batch immediately without trimming shadow casters or mixing costumes',async()=>{
  const {view,crowd}=await renderCrowd()
  const g=world(),cam=view.cam=new PerspectiveCamera(60,1,.065,8200)
  cam.position.y=1.6
  // Alternate near and far bodies on both sides of the camera. One body
  // straddles the frustum edge and should remain in the colour draw.
  const ids=Object.keys(outfits)
  g.enemies=[[0,12],[0,-26],[0,-12],[0,26],[7,-12]].map((p,i)=>({
    ...infected('turn'+i,p,11,true),model:1,outfit:ids[i],scale:1
  }))
  for(const yaw of [0,Math.PI,0]){
    cam.rotation.y=-yaw;cam.updateMatrixWorld()
    g.camYaw=yaw
    crowd.sync(view,g)
    const rows=()=>crowd.bands.flatMap(b=>Array.from({length:b.count},(_,i)=>{
      const a=b.instanceMatrix.array
      const z=g.enemies.find(z=>z.p[0]===a[i*16+12]&&z.p[1]===a[i*16+14])
      assert.equal(b.geometry.attributes.crossPose.getW(i),costumeRow(z.outfit,0))
      return z.id
    })).sort()
    assert.deepEqual(rows(),g.enemies.map(z=>z.id))
    for(const b of crowd.bands)if(b.count){
      const {crossPose,facade,opening}=b.geometry.attributes
      for(const a of [b.instanceMatrix,b.instanceColor,crossPose,facade,opening]){
        assert.deepEqual(a.updateRanges,[{start:0,count:b.count*a.itemSize}])
      }
    }
    crowd.colourPass()
    assert.deepEqual(rows(),yaw?['turn0','turn3']:['turn1','turn2','turn4'])
    assert.equal(crowd.submitted,crowd.inFrustum)
  }
})

test('near transitions advance both phases, middle poses interpolate and distant actors keep one key',async()=>{
  const {view,crowd,live}=await renderCrowd()
  const g=world(),z=infected('wanderer',[0,-3],7)
  g.enemies=[z];z.phase=.29;z.speed=1.22
  const pose=(speed,dt=1/60)=>{
    g.time+=dt;z.speed=speed;z.phase=(z.phase+dt*5.1)%(Math.PI*2)
    crowd.sync(view,g)
    return crowd.blends.get(z)
  }
  const t=pose(1.22)
  for(const speed of [1.48,1.42,1.49,1.46])assert.equal(pose(speed).clip,1)
  pose(1.86)
  assert.equal(t.clip,2)
  const old=t.from
  pose(1.81,.065)
  assert(t.from!==old&&t.blend>0&&t.blend<1&&t.fraction>0&&t.fromFraction>0)
  const frozen=live.freeze(z),data=live.texture.image.data
  for(let j=0;j<frozen.length;j++){
    const at=(row,f)=>data[row*live.stride+j]*(1-f)+data[(row+1)*live.stride+j]*f
    const sample=at(t.last,t.fraction)*(1-t.blend)+at(t.from,t.fromFraction)*t.blend
    assert(Math.abs(frozen[j]-sample)<.00001)
  }
  pose(2.8,.18)
  assert.equal(t.blend,0)
  for(const speed of [3.42,3.36,3.5])assert.equal(pose(speed).clip,2)
  assert.equal(pose(3.8).clip,3)
  z.p=[0,-23];pose(4)
  assert(t.fraction>0)
  z.p=[0,-56];pose(4)
  assert.equal(t.fraction,0)
})

test('an alert, two blocked recoveries and two reaches retain identity and yield to a reaction',async()=>{
  const {view,crowd,live}=await renderCrowd()
  const g=world(),z=infected('waiter',[.4,-3],10)
  g.enemies=[z]
  const sync=(dt=.04)=>{
    g.time+=dt;crowd.sync(view,g)
    return crowd.blends.get(z).clip
  }
  assert.equal(sync(),0)
  z.see=true;z.alert=2
  const alert=sync()
  assert(alert>14)
  assert.equal(sync(.68),0)
  z.stuck=.5
  const blocked=sync()
  assert(blocked>14&&blocked!==alert)
  sync(.94)
  assert.notEqual(sync(.35),blocked)
  z.stuck=0;z.attack=.98
  const reach=sync()
  assert(reach>14&&reach!==blocked&&reach!==alert)
  z.attack=.46;sync(.38)
  const a=live.capture(z)
  z.attack=0;sync(.31)
  z.attack=1
  const other=sync(1.1)
  assert(other>14&&other!==reach)
  z.attack=.46;sync(.38)
  const b=live.capture(z)
  assert(a.points[14].distanceTo(b.points[14])>.19)
  z.stagger=.36;z.attack=0
  assert.equal(sync(),5)
  assert(live.freeze(z).every(Number.isFinite))
})

test('automatic effects preserve a scoped target and the sampled hit capsules of a moving threat',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  g.integrate(flat(0,-1))
  const walker=infected('walker',[0,-23],7),target=infected('scope',[0,-130],11)
  walker.speed=1.22;walker.phase=.29
  g.enemies=[walker,target]
  g.aim={p:[0,0],y:1.34,axis:[0,0,-1]}
  view.settings.quality=2
  const sample=()=>{
    crowd.sync(view,g)
    let coverage=0
    for(const b of crowd.bands)for(let i=0;i<b.bodies;i++){
      const a=b.instanceMatrix.array
      if(a[i*16+14]===target.p[1])coverage=a[i*16+15]
    }
    return {coverage,fraction:crowd.blends.get(walker).fraction,
      capsules:contactProfile(walker,g.aim,0,g.horde.contacts.palette)}
  }
  const high=sample()
  assert(high.coverage>0&&high.fraction>0)
  for(const quality of [1,0,1,2]){
    view.quality=quality
    assert.deepEqual(sample(),high)
  }
  view.quality=view.settings.quality=0
  const manual=sample()
  assert.equal(manual.coverage,0)
  assert.equal(manual.fraction,0)
})

test('the closest visible threat keeps detail as the quality budget fills',async()=>{
  const {view,crowd}=await renderCrowd()
  view.quality=0
  const g=world()
  g.enemies=Array.from({length:30},(_,i)=>infected('lane'+i,[(i-15)*.1,-2],7))
  const threat=g.enemies[29];threat.p[1]=-3.48;threat.attack=.84;threat.see=true
  crowd.sync(view,g)
  const detailed=()=>crowd.visible.filter(e=>e.lod===0)
  assert.equal(detailed().length,15)
  assert(detailed().some(e=>e.z===threat))
  const chosen=new Set(detailed().map(e=>e.z))
  for(const z of g.enemies)z.p[1]+=chosen.has(z)?-.045:.045
  g.time+=.06
  crowd.sync(view,g)
  assert(detailed().filter(e=>chosen.has(e.z)).length>=14)
})

test('infected fill free ground contacts without displacing peers or planted feet',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const slots=view.uniforms.soles.value
  slots.push(new Vector4(),new Vector4())
  g.enemies=Array.from({length:12},(_,i)=>infected('near'+i,[i*.4,1],17+i,true))
  for(const mask of [0,1,7,341,1023]){
    slots.forEach((v,i)=>v.set(80+i,0,0,i>=10||mask&(1<<i)?.75:0))
    crowd.sync(view,g)
    slots.forEach((v,i)=>{
      if(i>=10||mask&(1<<i))assert.deepEqual(v.toArray(),[80+i,0,0,.75])
      else assert.ok(v.w===1&&Math.abs(v.x)<10)
    })
  }
})

test('a newly detailed body holds through slight camera bob but releases on time and distance',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const z=infected('edge',[0,-7.9],17,true)
  z.scale=1;z.speed=1.22;z.phase=.29;g.enemies=[z];view.quality=0
  g.aim={p:[0,0],y:1.34,axis:[0,0,-1]}
  view.cam.position.y=.94
  function at(distance,seconds){
    g.time+=seconds
    z.p[1]=-distance
    crowd.sync(view,g)
    return crowd.visible[0].lod
  }
  assert.equal(at(8.1,0),1)
  assert.equal(at(7.9,.02),0)
  assert.equal(at(8.1,.1),0)
  const track=crowd.blends.get(z)
  assert.equal(track.lod,1)
  assert.equal(track.fraction,0)
  const profile=()=>contactProfile(z,g.aim,0,g.horde.contacts.palette)
  const held=profile()
  track.meshLod=1
  assert.equal(at(8.1,0),1)
  assert.deepEqual(profile(),held)
  track.meshLod=0
  assert.equal(at(8.1,.13),1)
  assert.equal(at(7.9,.02),0)
  assert.equal(at(8.5,.02),1)
})

test('shrinking a wave releases even the unsent candidates from the entry pool',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  g.enemies=Array.from({length:MAX_INFECTED+5},(_,i)=>infected('wave'+i,[0,-3],17+i,true))
  crowd.sync(view,g)
  assert.equal(crowd.omitted,5)
  g.enemies.length=0
  crowd.sync(view,g)
  assert.equal(crowd.pool.length,MAX_INFECTED+5)
  assert.ok(crowd.pool.every(entry=>entry.z===null))
})

test('secondary views share silhouette buffers and restore every original body on failure',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const ref=view.refCam=new PerspectiveCamera(57,1.6,.065,200)
  ref.updateMatrixWorld()
  view.reflect={height:280}
  for(let i=0;i<crowd.bands.length;i+=3){
    const near=crowd.bands[i],mid=crowd.bands[i+1].geometry,proxy=near.secondaryBody
    assert.equal(proxy.index,mid.index)
    assert(proxy.index.count<near.geometry.index.count)
    for(const [name,attribute] of Object.entries(mid.attributes)){
      assert.equal(proxy.attributes[name],attribute.isInstancedBufferAttribute?near.geometry.attributes[name]:attribute)
    }
  }
  const z=infected('secondary',[0,-12],13,true)
  z.model=1;z.scale=1;g.enemies=[z]
  const b=crowd.bands[0],source=b.geometry,pose=crowd.live
  let shown
  view.gl={render(){shown=b.geometry}}
  const draw=(camera,photo=false)=>{
    crowd.sync(view,g)
    const before=pose.capture(z)
    crowd.drawSecondary(view,camera,photo)
    assert.equal(b.geometry,source)
    assert.deepEqual(pose.capture(z),before)
    return shown
  }
  assert.equal(draw({}),b.secondaryBody)
  assert.equal(draw(ref),b.secondaryBody)
  ref.fov=17;ref.updateProjectionMatrix()
  assert.equal(draw(ref),source)
  assert.equal(draw({},true),source)
  z.missing=limbs[0]
  assert.equal(draw({}),source)
  z.missing=0;crowd.sync(view,g)
  view.gl.render=()=>{assert.equal(b.geometry,b.secondaryBody);throw Error('driver')}
  assert.throws(()=>crowd.drawSecondary(view,{},false),/driver/)
  assert.equal(b.geometry,source)
  let released=false
  b.secondaryBody.addEventListener('dispose',()=>{released=true})
  source.dispatchEvent({type:'dispose',contextLost:true})
  assert(released)
})

test('a close fitted infected keeps its full body in photographs, nearby reflections and after a failed shadow draw',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const ref=view.refCam=new PerspectiveCamera(57,1.6,.065,200)
  ref.layers.set(2)
  ref.updateMatrixWorld()
  const light=view.lightCam=ref.clone()
  light.layers.set(1)
  view.reflect={height:280}
  const z=Object.assign(infected('outfit',[0,-10],13,true),{
    model:1,scale:1,attire:attireCode(888,0),outfit:Object.keys(outfits)[0]})
  g.enemies=[z]
  const room=crowd.fittings
  room.pool=null
  // Prime a middle fit on the same live band, then walk forward.
  z.p[1]=-23
  crowd.sync(view,g)
  const middle=room.cache.get(z.id).mesh.geometry
  z.p[1]=-10
  crowd.sync(view,g)
  const entry=room.cache.get(z.id),body=entry.mesh
  assert.equal(entry.lod,0)
  assert.equal(entry.caster.geometry,middle)
  const main=body.geometry,shirt=body.material
  const pose=crowd.live.capture(z)
  function draw(camera,expected,photo=false,fail=false){
    let renders=0
    view.gl={render(){
      renders++
      assert.equal(body.geometry,expected)
      assert.equal(body.material,expected===main?shirt:entry.caster.material)
      if(fail)throw Error('driver')
    }}
    if(fail)assert.throws(()=>crowd.drawSecondary(view,camera,photo),/driver/)
    else crowd.drawSecondary(view,camera,photo)
    assert.equal(renders,1)
    assert.equal(body.geometry,main)
    assert.equal(body.material,shirt)
    assert.equal(crowd.swapped.length,0)
    assert.deepEqual(crowd.live.capture(z),pose)
  }
  draw(light,middle)
  draw(ref,middle)
  draw(ref,main,true)
  draw(light,main,true)
  draw(light,middle,false,true)
  ref.fov=12;ref.updateProjectionMatrix()
  draw(ref,main)
  ref.fov=57;ref.updateProjectionMatrix()
  ref.position.z=-9;ref.updateMatrixWorld()
  draw(ref,main)
  ref.position.z=0;ref.updateMatrixWorld()
  z.missing=limbs[0]
  crowd.sync(view,g)
  assert(entry.keepSilhouette)
  view.gl={render(){assert.equal(body.geometry,main)}}
  crowd.drawSecondary(view,light,false)
  crowd.drawSecondary(view,ref,false)
  room.reset()
  assert.equal(room.casters.size,0)
  assert.equal(room.cache.size,0)
  assert.equal(body.parent,null)
})

test('fitted actors release their base rows without overwriting off-camera casters or poses',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const cam=view.cam=new PerspectiveCamera(57,1.6,.065,200)
  cam.position.y=1.6;cam.updateMatrixWorld()
  view.frame={height:720};view.scale=1
  // Test with real fitting geometry, including the workerless fallback.
  crowd.fittings.pool=null
  const ids=Object.keys(outfits)
  g.enemies=[-3,8,-11,-13,12].map((depth,i)=>({
    ...infected('fit'+i,[0,depth],17,true),model:1,scale:1,outfit:ids[i],
    attire:i===0||i===2?attireCode(888,i):0
  }))
  const b=crowd.bands[0]
  const slots=()=>Array.from({length:b.count},(_,i)=>{
    const z=g.enemies.find(actor=>actor.p[1]===b.instanceMatrix.array[16*i+14])
    assert(z&&!z.attire)
    assert.equal(b.geometry.attributes.crossPose.getW(i),costumeRow(z.outfit,0))
    assert(b.instanceMatrix.array[16*i+15]<=1)
    return z.id
  }).sort()
  crowd.sync(view,g)
  assert.equal(b.fittedCount,2)
  assert.deepEqual(slots(),['fit1','fit3','fit4'])
  assert.equal(b.instanceMatrix.updateRanges[0].count,48)
  const near=crowd.fittings.cache.get('fit0'),back=crowd.fittings.cache.get('fit2')
  assert.equal(near.lod,0)
  assert.equal(back.lod,1)
  assert.equal(back.mesh.layers.mask,b.layers.mask)
  assert.equal(back.mesh.instanceMatrix.array[14],-11)
  const z=g.enemies[2],track=crowd.blends.get(z),pose=track.lod
  assert.equal(pose,0)
  crowd.colourPass()
  assert.deepEqual(slots(),['fit3'])
  assert.equal(crowd.submitted,3)
  assert.equal(crowd.visibleCount,5)
  view.frame.height=360;view.scale=.5
  z.p[1]=-9
  crowd.sync(view,g)
  assert(track.staticFace)
  assert.equal(track.lod,pose)
  g.focus=true
  crowd.sync(view,g)
  assert.equal(crowd.fittings.cache.get(z.id).lod,0)
  assert.equal(track.lod,pose)
  g.focus=false
  g.enemies=[g.enemies[0]]
  crowd.sync(view,g)
  assert.equal(b.count,0)
  assert(!b.visible)
  crowd.colourPass()
  assert.equal(crowd.submitted,1)
  assert(near.mesh.visible)
})

test('a drive past pooled residents retains one costume selection in the visible and shadow bands',async()=>{
  const {view,crowd}=await renderCrowd(),g=world()
  const z=infected('highway/0',[0,-3],17,true)
  g.enemies=[z];z.scale=1;z.model=1;z.gear='ruck'
  z.attire=attireCode(g.seedInt,z.id,{preset:2,infected:true,degrees:2})
  // Keep the shared rig visible, as when all fitting slots are occupied.
  crowd.fittings=null
  const frame=(distance,lod)=>{
    g.time+=.15
    z.p[1]=-distance
    crowd.sync(view,g)
    const model=(z.model-1)%4,band=crowd.bands[model*3+lod]
    assert.equal(crowd.visibleCount,1)
    assert.equal(band.count,1)
    const packed=crowdRow(z,model,g.seedInt)
    assert.equal(band.geometry.attributes.crossPose.getW(0),packed)
    if(!lod)assert.equal(band.secondaryBody.attributes.crossPose.getW(0),packed)
    assert.equal(crowd.packs.meshes.get('ruck').count,z.dropped?0:1)
    return packed
  }
  for(const quality of [0,2]){
    view.quality=quality
    const row=frame(60,2)
    assert(!Number.isInteger(row))
    assert.equal(frame(20,1),row)
    assert.equal(frame(3,0),row)
    assert.equal(frame(60,2),row)
    const old=crowd.blends.get(z)
    z.id+='/reused'
    frame(3,0)
    assert.notEqual(crowd.blends.get(z),old)
    z.model++
    z.dropped=true
    frame(3,0)
    z.dropped=false
  }
})
