import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {BoxGeometry,InstancedBufferAttribute,InstancedMesh,Matrix4,Scene,ShaderMaterial} from 'three'
import {infected,infectedState,infectedSnapshot} from '../src/horde.js'
import {infectedBuilds,infectedFemale,infectedRig,rollInfectedBody} from '../src/infected-identity.js'
import {costumeTexture,crowdRow,costumeRow} from '../src/infected-costumes.js'
import {hash,random} from '../src/geo.js'
import {library} from '../src/crowd.js'
import {outfits} from '../src/professions.js'
import {FittingRoom} from '../src/wardrobe/live.js'
import {actorOutfit,basics,basicPalette,generateOutfit} from '../src/wardrobe/population.js'
import {garments} from '../src/wardrobe/catalogue.js'
import {clothingKey} from '../src/wardrobe/distributions.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {features} from '../src/wardrobe/portrait.js'
import {dress,infect} from '../src/wardrobe/wardrobe.js'

test('the same 10,000 ordinary spawns keep their original motion rolls and evenly sample four builds',t=>{
  const counts=infectedBuilds.map(()=>0)
  assert.equal(counts.length,library.length)
  for(let i=0;i<10000;i++){
    const id='z/'+i,z=infected(id,[0,0],42)
    const old=random(hash(id,42))
    assert.equal(z.hp,old()<.23?69:98)
    assert.equal(z.scale,old(.91,1.095))
    assert.equal(z.model,old.int(1,8))
    assert.equal(z.yaw,old(-Math.PI,Math.PI))
    counts[infectedRig(z.model)]++
    if(i<64){
      const resumed=infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))
      assert.equal(resumed.model,z.model)
      assert.equal(rollInfectedBody(random(hash(id,42))).model,z.model)
    }
  }
  const women=counts.reduce((sum,n,i)=>sum+(infectedFemale(i)?n:0),0)
  assert.ok(counts.every(n=>n>2300&&n<2700))
  assert.ok(women>=4800&&women<=5200)
  t.diagnostic(women+' female and '+(10000-women)+' male, rigs '+counts.join('/'))
})

test('a change of occupation never rerolls the body',()=>{
  const ids=Object.keys(outfits)
  const seen=new Set()
  for(let i=0;i<64;i++){
    const id='front/'+i
    const z=infected(id,[0,0],73)
    for(const role of ids){
      const other=infected(id,[0,0],73,false,role)
      assert.equal(other.outfit,role)
      assert.equal(other.model,z.model)
      assert.equal(other.scale,z.scale)
    }
    seen.add(z.model)
  }
  assert.equal(seen.size,8)
})

test('live horde fittings use the same sex, proportions and hair as the studio on all four rigs',async()=>{
  const view={quality:1,scene:new Scene(),material:uniforms=>new ShaderMaterial({uniforms})}
  const band=new InstancedMesh(new BoxGeometry(),view.material({poses:{value:{}}}),4)
  for(const attr of ['crossPose','facade','opening'])
    band.geometry.setAttribute(attr,new InstancedBufferAttribute(new Float32Array(16),4))
  const io=new NodeIO(),rigs=[]
  for(const name of library){
    const doc=await io.read('assets/characters/'+name+'.glb')
    for(const t of doc.getRoot().listTextures())t.dispose()
    const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
    rigs.push({mesh:scene.getObjectByProperty('isSkinnedMesh',true)})
  }
  const room=new FittingRoom(view,rigs,true)
  const game={seedInt:7,day:1}
  for(const [rig,{mesh}] of rigs.entries()){
    const id='street/'+rig
    const actor={id,model:rig+1,attire:attireCode(game.seedInt,id,{preset:1})}
    room.begin()
    assert(room.show(game,actor,rig,0,band,rig,new Matrix4()))
    const state=actorOutfit(game,actor,true),female=rig===1||rig===3
    const expected=outfitMesh(mesh.skeleton,rig,state,{female,crowd:true})
    const studio=outfitMesh(mesh.skeleton,rig,state,{female})
    const live=room.cache.get(id)
    for(const attr of ['position','dye','rigJoints','finish','faceMotion'])
      assert.deepEqual(live.mesh.geometry.attributes[attr].array,expected.attributes[attr].array)
    // Only fitted crowd cheeks have fewer samples. Every non-face
    // vertex must still match the studio, except for hair roots that
    // follow the smoothed surface by less than one millimetre.
    const body=(geo,key)=>{
      const {finish}=geo.attributes,a=geo.attributes[key]
      return a.array.filter((_,j)=>finish.getZ(Math.floor(j/a.itemSize))>=0)
    }
    const fitted=live.mesh.geometry
    assert.equal(studio.attributes.position.count-fitted.attributes.position.count,272)
    for(const key of ['dye','rigJoints','finish','faceMotion'])
      assert.deepEqual(body(fitted,key),body(studio,key))
    const a=body(fitted,'position'),b=body(studio,'position'),finish=body(studio,'finish')
    assert.equal(a.length,b.length)
    for(let j=0;j<a.length;j+=3){
      const diff=Math.hypot(a[j]-b[j],a[j+1]-b[j+1],a[j+2]-b[j+2])
      assert(diff===0||finish[j/3*4]===-3&&diff<.001)
    }
    if(female)assert(!features(state,female).stubble)
    expected.dispose()
    studio.dispose()
    room.release(id,live)
    room.materials[rig].dispose()
  }
  band.geometry.dispose()
  band.material.dispose()
  band.dispose()
})

test('distant everyday outfits retain their dye family without occupational props and military helmets remain visible',()=>{
  const texture=costumeTexture(),{data,width,height}=texture.image
  assert(data.byteLength<=2*1024*1024)
  for(let i=0;i<128;i++){
    const id='street/'+i,seed=62,model=i%4,outfit='CIV-01'
    assert.equal(crowdRow({id,outfit},model,seed),costumeRow(outfit,model))
    for(const preset of [1,7,41,42,43,45]){
      const row=crowdRow({id,outfit,attire:preset},model,seed)
      assert(row>0&&row<height)
      const start=row*width*4
      if(preset<=7){
        const family=basics[basicPalette(clothingKey(seed,id))]
        assert.equal(data[start],family[preset===1?0:2])
        assert.equal(data[start+1],family[1])
        assert(data.subarray(start+4,start+width*4).every(n=>n===0))
      }else{
        assert(data[start+3]&4194304)
        assert(data[start+7]>0)
      }
    }
  }
  texture.dispose()
})

test('a rainy or freezing street still has varied ordinary silhouettes',()=>{
  for(const degrees of [1,14]){
    const layers=new Map()
    for(let i=0;i<256;i++){
      const outfit=generateOutfit(7,'front/'+i,{preset:1,stage:0,degrees,weather:'Rain'})
      const top=outfit.items.find(g=>['jacket','coat','midlayer'].includes(garments[g.id].slot))
      if(top)layers.set(top.id,(layers.get(top.id)??0)+1)
      if(degrees<8)assert(top)
    }
    assert(layers.size>=6)
    assert(Math.max(...layers.values())<128)
  }
})

test('infection leaves headgear less stained than the torso, without erasing original blood',()=>{
  for(let i=0;i<60;i++){
    const state=dress(31,i,2)
    const hat=state.items.find(g=>g.id==='policeCap')
    const shirt=state.items.find(g=>g.id==='uniformShirt')
    assert(hat.condition.blood>0&&hat.condition.blood<.4)
    assert(shirt.condition.blood>.2)
    assert.deepEqual(infect(state,-1),dress(31,i))
    const disguise=dress(75,i)
    assert(infect(disguise,2).items.every((g,j)=>g.condition.blood>=(disguise.items[j].condition.blood||0)))
  }
})
