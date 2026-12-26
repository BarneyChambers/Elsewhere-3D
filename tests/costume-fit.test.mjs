import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {Ray,ShaderMaterial,Triangle,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {hash} from '../src/geo.js'
import {Survivor} from '../src/survivor.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {Refinish} from '../src/wardrobe/refinish.js'
import {damage,dress,equip,remove} from '../src/wardrobe/wardrobe.js'
import {flat,input,world} from './fixture.mjs'

async function load(name,model){
  const io=new NodeIO(),doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const {scene:root,animations}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  const mesh=root.getObjectByProperty('isSkinnedMesh',true)
  return {name,model,root,animations,mesh,sk:mesh.skeleton}
}
const rigs=await Promise.all(['hiker','female-mechanic','fisherman'].map(load))
const tag=(id,seed)=>Math.fround((hash(id,seed)>>>0)/4294967296)

// Leave out the bodice and the hidden horizontal cap at its waist.
// The dress switches to the flex channel below the waist.
function skirt(geo,marker){
  const {uv}=geo.attributes,faces=[],idx=geo.index.array
  for(let j=0;j<idx.length;j+=3){
    if(uv.getY(idx[j])!==marker)continue
    const ids=idx.subarray(j,j+3)
    if(ids.some(i=>uv.getX(i)>0))faces.push(ids)
  }
  return faces
}

test('specialty pieces worn over starter kits and the complete costumes stay in one player draw',()=>{
  for(const {name,model,sk} of rigs)for(const build of [null,'Heavy','Skinny']){
    const dna=starterDNA(name)
    const {state,traits}=identity(build?changeBuild(dna,build):dna)
    for(const id of ['featherWings','bells','jesterHat',130,140]){
      const wear=typeof id==='string'?equip(state,id):dress(id,state.seed,-1)
      const geo=outfitMesh(sk,model,wear,{skinned:true,hero:true,traits})
      const {position,normal,skinWeight}=geo.attributes,n=position.count
      const label=[name,build||'stock',id].join('/')
      assert.equal(geo.groups.length,0)
      assert(geo.index.array instanceof Uint16Array)
      assert(n<=17000&&geo.index.count<=90000,label)
      assert(geo.index.array.every(i=>i<n),label)
      for(const attr of Object.values(geo.attributes))assert(attr.count===n&&attr.array.every(Number.isFinite),label)
      for(let i=0;i<n;i++){
        const length=normal.getX(i)**2+normal.getY(i)**2+normal.getZ(i)**2
        assert(length>.94&&length<1.06,label)
        assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6,label)
      }
      geo.dispose()
    }
  }
})

test('the full wing frame leaves space for a field jacket, protective plates or tools in the same draw',()=>{
  for(const {name,model,sk} of rigs){
    const {state,traits}=identity(starterDNA(name))
    const wings=equip(state,'featherWings'),marker=tag('featherWings',state.seed)
    for(const id of ['fieldJacket','plateCarrier','heavyPlate','toolRig']){
      const base=id==='fieldJacket'?remove(remove(wings,'coat'),'jacket'):wings
      const wear=equip(base,id)
      const geo=outfitMesh(sk,model,wear,{hero:true,skinned:true,traits})
      const {position,uv}=geo.attributes,label=name+'/'+id
      const gear=tag(id,state.seed)
      let feathers=0,kit=0
      for(let i=0;i<uv.count;i++){
        if(uv.getY(i)===marker)feathers++
        if(uv.getY(i)===gear)kit++
      }
      assert(feathers>=600&&kit>0,label)
      assert(position.count<=17000&&geo.index.count<=90000,label)
      assert.equal(geo.groups.length,0,label)
      geo.dispose()
    }
  }
})

test('flight feathers keep a wide notched silhouette, flexible tips and one rigid mounting across detail levels',()=>{
  for(const {sk,name,model} of rigs){
    const {state,traits}=identity(starterDNA(name)),wear=equip(state,'featherWings')
    const spine=sk.bones.findIndex(b=>b.name==='Spine'),lower=sk.bones.findIndex(b=>b.name==='Spine01')
    let previous=Infinity,width
    for(const lod of [0,1,2]){
      const geo=outfitMesh(sk,model,wear,{single:'featherWings',lod,skinned:true,traits})
      const {position,skinIndex,skinWeight,uv}=geo.attributes
      geo.computeBoundingBox()
      const span=geo.boundingBox.getSize(new Vector3())
      if(!lod)width=span.x
      assert(span.x>1.18&&span.x<1.55&&span.y>.86&&span.z>.14,name)
      assert(Math.abs(width-span.x)<.09)
      assert(geo.index.count<previous&&position.count<=[670,500,180][lod])
      previous=geo.index.count
      let tips=0
      for(let i=0;i<position.count;i++){
        assert.equal(skinIndex.getX(i),lower)
        assert.equal(skinIndex.getY(i),spine)
        assert(Math.abs(skinWeight.getY(i)-.69)<1e-5)
        if(uv.getX(i)>.13)tips++
      }
      assert(tips>=[22,16,10][lod])
      const tri=new Triangle(),idx=geo.index.array
      for(let i=0;i<idx.length;i+=3){
        tri.a.fromBufferAttribute(position,idx[i])
        tri.b.fromBufferAttribute(position,idx[i+1])
        tri.c.fromBufferAttribute(position,idx[i+2])
        assert(tri.getArea()>1e-9)
      }
      geo.dispose()
    }
  }
})

test('weathering the wing and jester sets in place matches a fresh fitting including metal trim',()=>{
  const {sk,name,model}=rigs[0],{state,traits}=identity(starterDNA(name))
  const opts={skinned:true,hero:true,traits}
  for(const costume of [130,140]){
    const wear=dress(costume,state.seed,-1),refinish=new Refinish(wear.items)
    const original=outfitMesh(sk,model,wear,{...opts,refinish})
    let wet=wear
    for(const slot of costume===130?['dress','backpack']:['headwear','neckwear','dress'])wet=damage(wet,slot,'wet',.63)
    assert(refinish.apply(original,wear,wet))
    const fresh=outfitMesh(sk,model,wet,opts)
    for(const key of ['position','finish','dye','fabricUV'])assert.deepEqual(original.attributes[key].array,fresh.attributes[key].array)
    const torn=outfitMesh(sk,model,damage(wet,'dress','torn',.9,'torso'),opts)
    const marker=tag(costume===130?'angelMini':'harlequinDress',wear.seed)
    // A tear adds loose threads at the torso but cuts a section out of
    // the hem. Inspect the latter independently of the new upper fringe.
    const hem=geo=>skirt(geo,marker).filter(ids=>ids.every(i=>geo.attributes.position.getY(i)<.88))
    assert(hem(torn).length<hem(fresh).length)
    assert(skirt(torn,marker).length>skirt(fresh,marker).length)
    torn.dispose();fresh.dispose();original.dispose()
  }
})

// Check actual crossings, including the stocking edge below the seat.
// An open hem can legitimately reveal the legs below it from a low view.
function skirtProbe(actor,wear,dressId,sockId){
  const mesh=actor.clothes,geo=mesh.geometry,idx=geo.index.array
  const {position,skinIndex,uv}=geo.attributes
  const {bones,boneInverses}=mesh.skeleton
  const scale=boneInverses[bones.findIndex(b=>b.name==='Hips')].clone().invert().elements[13]/.99
  const outer=tag(dressId,wear.seed),inside=[sockId,'briefs','skin'].map(id=>tag(id,wear.seed))
  const points=new Map(),under=[],seen=new Set()
  const point=i=>{
    if(!points.has(i))points.set(i,new Vector3())
    return points.get(i)
  }
  const cloth=skirt(geo,outer).map(ids=>new Triangle(...Array.from(ids,point)))
  for(let j=0;j<idx.length;j+=3){
    const ids=idx.subarray(j,j+3),key=uv.getY(ids[0])
    if(!ids.every(i=>position.getY(i)<.94*scale))continue
    if(inside.includes(key)&&ids.every(i=>position.getY(i)>.6*scale&&/Leg|Hips/.test(bones[skinIndex.getX(i)].name))){
      for(let k=0;k<3;k++){
        const i=ids[k],l=ids[(k+1)%3]
        const edge=Math.min(i,l)*position.count+Math.max(i,l)
        if(!seen.has(edge))under.push([point(i),point(l)])
        seen.add(edge)
      }
    }
  }
  assert(cloth.length>100&&under.length>500)
  const ray=new Ray(),hit=new Vector3()
  return ()=>{
    for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i))
    for(const {a,b,c} of cloth){
      const lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y)
      for(const [p,q] of under){
        if(p.y<lo&&q.y<lo||p.y>hi&&q.y>hi)continue
        ray.origin.copy(p)
        ray.direction.subVectors(q,p).normalize()
        if(ray.intersectTriangle(a,b,c,false,hit))assert(hit.distanceToSquared(p)>q.distanceToSquared(p),dressId+' cut through a leg')
      }
    }
  }
}

test('a full jog keeps the leading knee, waist and stockings under the two flared skirts',()=>{
  for(const [rig,costume,id,socks] of [[rigs[0],140,'harlequinDress','fishnets'],[rigs[1],130,'angelMini','whiteStockings']]){
    const actor=new Survivor({settings:{quality:2},material:uniforms=>new ShaderMaterial({uniforms})},rig.name,rig)
    actor.view.player=actor
    const g=world({mode:'explore',outfit:rig.name},flat())
    Object.defineProperty(g,'degrees',{value:18})
    g.dna=starterDNA(rig.name)
    g.wardrobe=dress(costume,identity(g.dna).state.seed,-1)
    const step=w=>{
      g.update(1/60,{...input,w})
      actor.root.position.set(g.p[0],g.y,g.p[1])
      actor.pose(g,g.time,1/60)
      actor.root.updateMatrixWorld(true)
    }
    for(let i=0;i<139;i++)step(false)
    assert(actor.fittedHero)
    const check=skirtProbe(actor,g.wardrobe,id,socks)
    check()
    for(let i=0;i<138;i++){
      step(true)
      if(i>=80&&i%6===0)check()
    }
    actor.dispose()
  }
})
