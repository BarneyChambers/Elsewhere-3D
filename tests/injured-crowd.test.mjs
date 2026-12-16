import test from 'node:test'
import assert from 'node:assert/strict'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {Scene,Vector3,Vector4,ShaderMaterial,PerspectiveCamera} from 'three'
import {Crowd,library,rows} from '../src/crowd.js'
import {costumeRow} from '../src/infected-costumes.js'
import {outfits} from '../src/professions.js'
import {injuredRows,injuryRow} from '../src/injured-motion.js'
import {fragmentLimit} from '../src/wound-view.js'
import {world} from './fixture.mjs'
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
