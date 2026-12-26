import {test} from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {library} from '../src/crowd.js'
import {heads} from '../src/infected-head.js'
import {infectedFemale,infectedRig} from '../src/infected-identity.js'
import {clothingKey} from '../src/wardrobe/distributions.js'
import {attireCode,infectionStage} from '../src/wardrobe/encounters.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {actorOutfit} from '../src/wardrobe/population.js'
import {features,proxyPortrait} from '../src/wardrobe/portrait.js'
import {dress,equip} from '../src/wardrobe/wardrobe.js'

test('the shared crowd slot retains the fitted skin, greying hair and cut as the infection advances',()=>{
  const game={seedInt:67},cuts=new Set(),tones=new Set()
  for(let i=0;i<96;i++){
    const id='street/'+i,model=1+i%8
    const actor={id,model,attire:attireCode(game.seedInt,id,{preset:i%5===0?13:1})}
    const key=clothingKey(game.seedInt,id),female=infectedFemale(infectedRig(model))
    let prior
    for(const day of [1,9,51]){
      game.day=day
      const expected=features(actorOutfit(game,actor,true),female)
      const look=proxyPortrait(key,infectionStage(key,day-1),actor.attire&1023,female)
      // The existing instanceColor is a three-float stream.
      const [skin,hair,shape]=Float32Array.of(look.skin,look.hair,look.shape)
      assert.equal(skin,expected.skin)
      assert.equal(hair,expected.hair)
      if(prior!==undefined)assert.equal(Math.floor(shape),prior)
      prior=Math.floor(shape)
      cuts.add(prior)
      tones.add(skin)
    }
  }
  assert.equal(cuts.size,4)
  assert(tones.size>32)
})

async function skeleton(name){
  const io=new NodeIO(),doc=await io.read('assets/characters/'+name+'.glb')
  for(const texture of doc.getRoot().listTextures())texture.dispose()
  const data=await io.writeBinary(doc)
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(data).buffer,'')
  return scene.getObjectByProperty('isSkinnedMesh',true).skeleton
}
const skeletons=await Promise.all(library.map(skeleton))
// Tee, rolled sleeves, polo and hood. Preserve their former close
// triangle and vertex ceilings across fresh and advanced infection.
const samples=[[1,3269081052,14257,8259],[4,2900452608,15962,9085],
  [6,1676204675,14682,8310],[2,2533110003,16663,9415]]

test('promotion keeps both eyes on the hit rig and the jaw on the same tooth gap',()=>{
  const gaps=new Set()
  for(const [model,sk] of skeletons.entries())for(const stage of [0,5]){
    const [preset,seed,triangles,vertices]=samples[model]
    const state=dress(preset,seed,stage),female=infectedFemale(model)
    const person=features(state,female),proxy=proxyPortrait(seed,stage,preset,female)
    const [x0,y0,z0]=heads[model]
    const gap=proxy.shape%1
    gaps.add(Math.round(gap*20))
    for(const lod of [0,1])for(const blood of [true,false]){
      const geo=outfitMesh(sk,model,state,{female,crowd:true,lod,blood})
      const {position:p,finish:f,faceMotion:motion,fabricUV:uv}=geo.attributes
      assert.equal(geo.groups.length,0)
      assert(geo.index.count<=3*triangles&&p.count<=vertices)
      assert.equal(!!motion,!lod)
      let left=false,right=false,mobile=0
      for(let i=0;i<p.count;i++){
        if(f.getX(i)>-11.75||f.getY(i)<.55)continue
        assert.equal(f.getX(i)<-13.5,blood)
        assert.equal(Math.floor(24*uv.getX(i))%8,person.iris)
        assert(Math.abs(uv.getY(i)-gap)<1/65535)
        const u=-1774*f.getZ(i)-(female?450:1342)
        const v=887*f.getW(i)-(female?254:232)
        if(Math.hypot(Math.abs(u)-180,v)<25){
          const x=p.getX(i)*1000-x0,z=p.getZ(i)*1000-z0
          assert(Math.abs(p.getY(i)*1000-y0)<6)
          assert(Math.abs(x-Math.sign(u)*32)<7&&z>67&&z<97)
          if(x<0)left=true
          else right=true
        }
        if(motion?.getY(i)<-.05){
          assert(p.getY(i)*1000<y0-42)
          mobile++
        }
      }
      assert(left&&right)
      if(!lod)assert(mobile>32)
      geo.dispose()
    }
  }
  assert(gaps.size>=4)
})

test('the moving neck is welded at both the skull and the opening of an intact shirt',()=>{
  const cases=samples.map(([preset,seed],model)=>[model,dress(preset,seed,0)])
  cases.push([3,equip(dress(13,2208561825,0),'cardigan')])
  for(const [model,state] of cases){
    const geo=outfitMesh(skeletons[model],model,state,{crowd:true,female:infectedFemale(model)})
    const {position:p,finish:f,faceMotion:m,rigJoints:j}=geo.attributes
    const shared=new Map()
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i))>.122||1000*p.getY(i)<heads[model][1]-273)continue
      // Positions alone would still split at a neck turn, jaw opening
      // or a missing limb. Include motion, both joints and region mask.
      const key=[p.getX(i),p.getY(i),p.getZ(i),j.getX(i),j.getY(i),j.getZ(i),j.getW(i),m.getX(i),m.getY(i)].join()
      const part=f.getX(i),lane=part< -11.75?1:part>=0?4:part> -2.5?2:0
      shared.set(key,(shared.get(key)||0)|lane)
    }
    const joins=mask=>[...shared.values()].filter(layers=>(layers&mask)===mask).length
    assert(joins(3)>=28,'skull '+library[model])
    assert(joins(6)>=28,'collar '+library[model])
    geo.dispose()
  }
})

test('the sun hat keeps its width and raised side across distance bands without changing healthy hats',()=>{
  const brim=(seed,stage,lod)=>{
    const state=equip(dress(1,seed,stage),'sunHat',{color:0xbda98f})
    const geo=outfitMesh(skeletons[0],0,state,{crowd:stage>=0,lod})
    const {position:p,rigJoints:j}=geo.attributes
    let left=0,right=0,low=0,high=0
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i)
      if(j.getW(i)!==16||Math.abs(x)<.12||y<1.616)continue
      low=Math.min(low,x)
      high=Math.max(high,x)
      if(x<0)left=Math.max(left,y)
      else right=Math.max(right,y)
    }
    geo.dispose()
    assert(high-low>.27&&right>0&&left>0)
    return [high-low,Math.sign(right-left)]
  }
  const sides=new Set()
  for(const seed of [1,2,3,4]){
    const [width,turn]=brim(seed,0,0)
    sides.add(turn)
    for(const lod of [1,2]){
      const [span,side]=brim(seed,5,lod)
      assert(Math.abs(width-span)<.011)
      assert.equal(side,turn)
    }
  }
  assert(sides.has(-1)&&sides.has(1))
  assert.deepEqual(brim(1,-1,0),brim(2,-1,0))
})
