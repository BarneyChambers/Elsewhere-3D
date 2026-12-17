import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {features,face} from '../src/wardrobe/portrait.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {dress} from '../src/wardrobe/wardrobe.js'
import {presets} from '../src/wardrobe/catalogue.js'

async function skeleton(name){
  const io=new NodeIO(),doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const bytes=await io.writeBinary(doc)
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')
  return scene.getObjectByProperty('isSkinnedMesh',true).skeleton
}
const tall=await skeleton('mechanic')
const signature=geo=>createHash('sha256').update(geo.attributes.position.array).update(geo.index.array).digest('hex')
function inspect(geo){
  for(const key of ['position','normal','dye','finish','uv','rigJoints']){
    const a=geo.attributes[key]
    assert.equal(a.count,geo.attributes.position.count)
    assert(a.array.every(Number.isFinite),key)
  }
  assert(geo.index.array.every(i=>i<geo.attributes.position.count))
  assert(geo.boundingSphere.radius<3)
  const result=signature(geo)
  geo.dispose()
  return result
}

test('both appearance profiles retain seeded identity across occupations and decomposition',()=>{
  const sets=[new Set(),new Set()],bodies=[new Set(),new Set()]
  for(let seed=0;seed<256;seed++){
    const man=features(dress(1,seed)),woman=features(dress(1,seed),true)
    assert(!man.female&&woman.female&&!woman.beard&&!woman.stubble)
    assert.equal(woman.skin,man.skin)
    assert(woman.jaw<man.jaw&&woman.length<man.length)
    assert(woman.physique.waist<man.physique.waist&&woman.physique.hip>man.physique.hip)
    assert(woman.physique.shoulder<man.physique.shoulder)
    for(const f of [man,woman]){
      const changed=features(dress(41,seed,5),f.female)
      assert.equal(changed.hairstyle,f.hairstyle)
      assert.equal(changed.eyesApart,f.eyesApart)
      assert.deepEqual(changed.physique,f.physique)
      assert.deepEqual(features(dress(31,seed),f.female),f)
      sets[+f.female].add(f.hairstyle)
      bodies[+f.female].add(f.physique.waist)
    }
  }
  assert(sets[0].size>=10&&sets[1].size>=12)
  assert(bodies.every(set=>set.size===256))
})

test('haircuts change the mesh independently of face shape, and tuck under protective equipment',()=>{
  for(const female of [false,true]){
    const base=features(dress(3,18),female)
    const styles=new Set(),bare=new Set(),helmet=new Set()
    for(let seed=0;seed<128;seed++){
      const {hairstyle}=features(dress(3,seed),female)
      if(styles.has(hairstyle))continue
      styles.add(hairstyle)
      for(const covered of [false,true]){
        const b=new Tailor(tall,3,0,18,true,base)
        face(b,{...base,hairstyle},covered?{helmet:'combatHelmet'}:{})
        const key=inspect(b.finish())
        if(covered)helmet.add(key)
        else bare.add(key)
      }
    }
    assert.equal(helmet.size,1)
    assert.equal(bare.size,styles.size)
  }
})

test('same rig and outfit yield distinct fitted body, facial and garment geometry',()=>{
  const state=dress(1,93)
  const shape=(model,female,single)=>inspect(outfitMesh(tall,model,state,{female,single}))
  assert.equal(shape(1),shape(1,true))
  assert.equal(shape(0),shape(0,false))
  for(const id of [undefined,'tee','jeans']){
    assert.notEqual(shape(3,false,id),shape(3,true,id))
  }
  const fit=female=>new Tailor(tall,3,0,state.seed,true,features(state,female))
  const f=fit(true),m=fit(false)
  assert(f.fit('Hips',170,926,0).x>m.fit('Hips',170,926,0).x)
  assert(f.fit('Spine02',156,1080,0).x<m.fit('Spine02',156,1080,0).x)
  assert(f.fit('Spine02',0,1245,130).z>m.fit('Spine02',0,1245,130).z)
  for(const [joint,x,y] of [['LeftHand',371,782],['RightFoot',-100,38]]){
    assert.deepEqual(f.fit(joint,x,y,31),m.fit(joint,x,y,31))
  }
})

test('base layers remain fitted after unequipping every garment without creating inventory',()=>{
  for(const female of [false,true]){
    const state={...dress(1,48),items:[]}
    const geo=outfitMesh(tall,3,state,{female})
    const {position,dye}=geo.attributes
    const covered=y=>{
      let count=0
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getY(i)-y)<.065&&Math.abs(position.getX(i))<.19&&dye.getX(i)<.2)count++
      }
      return count
    }
    assert(covered(.91)>10)
    if(female)assert(covered(1.28)>10)
    assert.deepEqual(state.items,[])
    inspect(geo)
  }
})

test('all presets can dress both profiles on the same infected skeleton',()=>{
  for(const {id} of presets){
    const state=dress(id,1000+id,4),before=structuredClone(state)
    const shapes=[false,true].map(female=>inspect(outfitMesh(tall,3,state,{lod:1,female})))
    assert.notEqual(...shapes)
    assert.deepEqual(state,before)
  }
})
