import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {AnimationMixer,Vector3,Triangle,Scene,ShaderMaterial,InstancedMesh,Matrix4,BoxGeometry} from 'three'
import {fitSurvivor,FittingRoom} from '../src/wardrobe/live.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {hasPattern,outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {torso,cuts,leg} from '../src/wardrobe/patterns.js'
import {Tailor} from '../src/wardrobe/tailor.js'
import {face,features} from '../src/wardrobe/portrait.js'
import {changeBuild,fields} from '../src/wardrobe/dna.js'
import {bodyTypes} from '../src/wardrobe/physique.js'
import {dress,equip,validateCatalogue,damage,remove} from '../src/wardrobe/wardrobe.js'
import {garments,presets} from '../src/wardrobe/catalogue.js'
import {library} from '../src/crowd.js'
import {input,world} from './fixture.mjs'
import {Survivor,outfits} from '../src/survivor.js'
import {recoverable} from '../src/wardrobe/ratings.js'
import {Ray} from 'three'
import {identity,starterDNA} from '../src/wardrobe/identity.js'
import {snap} from '../src/wardrobe/stitch.js'
import {motionClips,sprintClip} from '../src/stride.js'

async function rig(name){
  const io=new NodeIO()
  const doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const {scene,animations}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return {scene,animations,mesh,sk:mesh.skeleton}
}
const baseline=await rig(library[0])
const signature=geo=>createHash('sha256').update(geo.attributes.position.array).update(geo.index.array).digest('hex')
function check(geo,name){
  const n=geo.attributes.position.count
  assert(n>=3&&geo.index.count>0&&geo.index.count%3===0,name)
  for(const [k,attr] of Object.entries(geo.attributes)){
    assert.equal(attr.count,n,name+' '+k)
    assert(attr.array.every(Number.isFinite),name+' '+k)
  }
  assert(geo.index.array.every(x=>x<n),name)
  assert(geo.boundingSphere.radius<3,name)
}
test('each asset resolves to actual finite indexed geometry, independent of dye',t=>{
  validateCatalogue(hasPattern)
  const shapes=new Map()
  for(const g of Object.values(garments)){
    const state=equip({...dress(1),items:[]},g.id)
    const geo=outfitMesh(baseline.sk,0,state,{single:g.id})
    check(geo,g.id)
    const key=signature(geo)
    if(shapes.has(key))t.diagnostic(g.id+' shares geometry with '+shapes.get(key))
    shapes.set(key,g.id)
    geo.dispose()
  }
  t.diagnostic(shapes.size+' distinct position/index buffers, '+Object.keys(garments).length+' asset definitions')
  assert.equal(shapes.size,Object.keys(garments).length)
})
test('healthy faces vary in shape and the same face progressively loses cheek volume',()=>{
  const heads=new Set()
  for(let seed=0;seed<64;seed++){
    const base=features(dress(31,seed)),shapes=new Set()
    assert.deepEqual(base,features(dress(1,seed)))
    let width=Infinity,orbit=Infinity,priorLoss=-1
    for(let stage=-1;stage<=5;stage++){
      const profile=features(dress(31,seed,stage))
      for(const key of ['width','jaw','length','eyesApart','eyeSpan','tip','nose','mouth','style','part'])
        assert.equal(profile[key],base[key])
      assert(profile.loss>priorLoss)
      priorLoss=profile.loss
      const b=new Tailor(baseline.sk,0,0,seed)
      b.start({condition:{},color:profile.skin})
      face(b,profile,true)
      // Sample the actual skin vertices before the face attachments.
      // A colour-only change cannot pass the cheek or eye-depth checks.
      const cheek=b.points[6*24+5].x-b.points[6*24+19].x
      const eye=b.points[12*24+4].z
      assert(cheek<width&&eye<orbit)
      width=cheek;orbit=eye
      const geo=b.finish()
      check(geo,'portrait '+seed+' stage '+stage)
      const key=signature(geo)
      if(stage===-1)heads.add(key)
      shapes.add(key)
      geo.dispose()
    }
    assert.equal(shapes.size,7)
  }
  assert.equal(heads.size,64)
})
test('stains vary with the actor and garment but stay anchored through decay',()=>{
  const offset=(id,seed,stage)=>{
    const geo=outfitMesh(baseline.sk,0,dress(1,seed,stage),{single:id})
    const sample=geo.attributes.uv.getY(0)
    geo.dispose()
    return sample
  }
  const tee=offset('tee',93,2)
  assert.equal(offset('tee',93,5),tee)
  assert.notEqual(offset('tee',94,2),tee)
  assert.notEqual(offset('jeans',93,2),tee)
})
test('player outfits share the animated skeleton and reset cleanly',()=>{
  const actor={mesh:baseline.mesh,view:{material:()=>new ShaderMaterial(),settings:{blood:true}}}
  const game={wardrobe:dress(36,812)}
  fitSurvivor(actor,game)
  const original=actor.clothes
  let disposed=false
  original.geometry.addEventListener('dispose',()=>{disposed=true})
  assert.equal(original.skeleton,baseline.sk)
  assert(!actor.mesh.visible)
  fitSurvivor(actor,game)
  assert.equal(actor.clothes,original)
  actor.view.settings.blood=false
  fitSurvivor(actor,game)
  assert(disposed&&!original.parent)
  assert.notEqual(actor.clothes,original)
  fitSurvivor(actor,{})
  assert(actor.clothes?.visible&&!actor.mesh.visible)
  actor.outfitMaterial.dispose()
})
test('street fittings reuse active poses, throttle promotions and release stale actors',()=>{
  const view={scene:new Scene(),quality:1,material:uniforms=>new ShaderMaterial({uniforms})}
  const band=new InstancedMesh(new BoxGeometry(),view.material({poses:{value:{}}}),4)
  const room=new FittingRoom(view,[baseline],false)
  const world={seedInt:888},transform=new Matrix4().makeTranslation(2,3,4)
  const show=i=>room.show(world,{id:i,attire:attireCode(888,i)},0,0,band,i,transform)
  room.begin()
  assert(show(0)&&show(1)&&!show(2))
  assert.equal(band.fittedCount,2)
  assert.equal(band.instanceMatrix.array[15],3)
  const {mesh}=room.cache.get(0)
  assert.equal(mesh.material.uniforms.poses,band.material.uniforms.poses)
  assert.deepEqual(Array.from(mesh.instanceMatrix.array),transform.elements)
  room.begin()
  assert(!mesh.visible)
  assert(show(0)&&show(2))
  assert.equal(mesh,room.cache.get(0).mesh)
  room.begin()
  assert(room.show(world,{id:3,attire:attireCode(888,3)},0,1,band,3,transform))
  const medium=room.cache.get(3).mesh
  assert.equal(room.materials[0],mesh.material)
  assert.notEqual(medium.material,mesh.material)
  assert.equal(medium.material.defines.STATIC_PORTRAIT,1)
  assert.equal(medium.geometry.attributes.faceMotion,undefined)
  assert(mesh.geometry.attributes.faceMotion)
  assert.equal(mesh.material.defines.STATIC_PORTRAIT,undefined)
  medium.material.dispose()
  for(let i=0;i<101;i++)room.begin()
  assert.equal(room.cache.size,0)
  assert.equal(view.scene.children.length,0)
  band.geometry.dispose()
  band.material.dispose()
  mesh.material.dispose()
  band.dispose()
})
test('all complete presets render both healthy and decomposed at three detail levels',t=>{
  const sums=[0,0,0],shapes=new Set()
  for(const {id,name} of presets)for(const stage of [-1,5]){
    const state=dress(id,318,stage)
    for(const lod of [0,1,2]){
      const geo=outfitMesh(baseline.sk,0,state,{lod})
      check(geo,name)
      if(stage<0){
        sums[lod]+=geo.index.count/3
        if(!lod)shapes.add(signature(geo))
      }
      geo.dispose()
    }
  }
  t.diagnostic('Average triangles '+sums.map(n=>Math.ceil(n/presets.length))+' · '+shapes.size+' unique preset meshes')
  assert(sums[2]<sums[1]&&sums[1]<sums[0])
  assert.equal(shapes.size,presets.length)
})
test('outer layers cover the bib and straps while the dungaree legs stay visible',()=>{
  const base=equip(dress(1),'dungarees')
  // The stain offset identifies vertices from the same garment in a merged mesh.
  const single=outfitMesh(baseline.sk,0,base,{single:'dungarees'})
  const denim=single.attributes.uv.getY(0)
  single.dispose()
  for(const lod of [0,1,2]){
    const checkDenim=(state,exposed)=>{
      const geo=outfitMesh(baseline.sk,0,state,{lod})
      const {position,uv}=geo.attributes
      let low=Infinity,high=-Infinity
      for(const i of geo.index.array)if(uv.getY(i)===denim){
        low=Math.min(low,position.getY(i))
        high=Math.max(high,position.getY(i))
      }
      geo.dispose()
      assert(low<.25&&high>.9,'denim covers the legs from waist to cuffs')
      assert(exposed?high>1.35:high<1.1,state.items.at(-1).id+' at detail '+lod)
    }
    for(const id of ['hoodie','fieldJacket','raincoat','plateCarrier'])checkDenim(equip(base,id),false)
    checkDenim(remove(equip(base,'hoodie'),'midlayer'),true)
  }
})

test('ripped knees, one shoe, missing sleeves, and coat layers affect geometry',()=>{
  const state=equip(equip(equip(equip(dress(1),'hoodie'),'fieldJacket'),'plateCarrier'),'rucksack')
  const seen=new Set()
  for(const next of [state,remove(state,'footwear','left'),damage(state,'trousers','torn',1,'leftKnee'),
    damage(state,'jacket','torn',1,'rightSleeve')]){
    seen.add(signature(outfitMesh(baseline.sk,0,next)))
  }
  assert.equal(seen.size,4)
})
test('all seven rigs skin near clothing through native locomotion, combat, climb and falls',async t=>{
  let count=0
  for(const [i,name] of [...library,...Object.keys(outfits)].entries()){
    const {scene,animations,mesh,sk}=await rig(name),mixer=new AnimationMixer(scene)
    const v=new Vector3()
    for(const id of [2,31,36,49,86,91,93,...presets.filter(p=>p.stagewear).map(p=>p.id)]){
      const geo=outfitMesh(sk,i%4,dress(id,73,i<4?3:-1),{skinned:true})
      check(geo,name)
      mesh.geometry=geo
      for(const clip of animations.filter(c=>/walk|sprint|jog|crouch|jump|death|climb|punch|zombie|^run$/i.test(c.name))){
        const action=mixer.clipAction(clip).play()
        for(const f of [.2,.56,.88]){
          action.time=f*clip.duration
          mixer.update(0)
          scene.updateMatrixWorld(true)
          sk.update()
          const p=geo.attributes.position
          for(let j=0;j<p.count;j+=31){
            mesh.applyBoneTransform(j,v.fromBufferAttribute(p,j))
            assert(Number.isFinite(v.length())&&v.length()<7,name+' '+id+' '+clip.name)
          }
          count++
        }
        action.stop()
      }
      geo.dispose()
    }
    mixer.uncacheRoot(scene)
  }
  t.diagnostic(count+' posed frames')
})

test('long waves and plaits clear the moving shirt at full length and volume',async()=>{
  const name='female-mechanic'
  const {scene,mesh,sk,animations}=await rig(name)
  const {state,traits}=identity(changeBuild(starterDNA(name),'Heavy'))
  const {clips,fit}=motionClips(animations,sk,name,true)
  const mixer=new AnimationMixer(scene)
  traits[fields.indexOf('Lock length')]=traits[fields.indexOf('Hair volume')]=63
  for(const cut of [29,61]){
    traits[fields.indexOf('Haircut')]=cut
    fit(state,traits)
    const geo=mesh.geometry=outfitMesh(sk,1,state,{skinned:true,traits})
    const {position,finish}=geo.attributes,index=geo.index.array
    const tips=[],shirt=[],points=new Map()
    const tailor=new Tailor(sk,1,0,state.seed)
    const jaw=tailor.fit('Head',0,1550,0).y*.001
    for(let i=0;i<position.count;i++){
      const hair=finish.getX(i)===-3&&position.getY(i)<jaw
      if(!hair&&(finish.getX(i)<0||position.getY(i)<jaw-.18))continue
      const p=new Vector3()
      points.set(i,p)
      if(hair)tips.push(p)
    }
    for(let k=0;k<index.length;k+=3){
      const a=index[k],b=index[k+1],c=index[k+2]
      if(finish.getX(a)>=0&&points.has(a)&&points.has(b)&&points.has(c))
        shirt.push([points.get(a),points.get(b),points.get(c)])
    }
    assert(tips.length&&shirt.length)
    const ray=new Ray(new Vector3(),new Vector3(0,1,0)),hit=new Vector3()
    for(const clip of [clips.Standing,clips.Sprint_Loop]){
      const action=mixer.clipAction(clip).play()
      for(const phase of [0,.25,.5,.75]){
        mixer.setTime(clip.duration*phase)
        scene.updateMatrixWorld(true)
        for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
        for(const p of tips){
          ray.origin.copy(p)
          assert(!shirt.some(([a,b,c])=>p.y<=Math.max(a.y,b.y,c.y)&&ray.intersectTriangle(a,b,c,false,hit)),
            'hair below the shoulder in '+clip.name)
        }
      }
      action.stop()
    }
    geo.dispose()
  }
  mixer.uncacheRoot(scene)
})

test('the field jacket stays inside the moving back plate and returns intact after removal',async()=>{
  const name='hiker',starter=starterDNA(name),{scene,mesh,sk,animations}=await rig(name)
  const {clips,fit}=motionClips(animations,sk,name,true),mixer=new AnimationMixer(scene)
  for(const code of [starter,changeBuild(starter,'Heavy')]){
    const {state,traits}=identity(code),worn=equip(state,'vest')
    const tailor=new Tailor(sk,0,0,state.seed)
    const tag=id=>{
      tailor.start(worn.items.find(item=>item.id===id))
      return Math.fround(tailor.offset)
    }
    const coat=tag('fieldJacket'),armour=tag('vest'),height=y=>tailor.fit('Spine02',0,y,0).y*.001
    const low=height(1030),high=height(1330)
    const torso=new Set(['Hips','Spine02','Spine01','Spine'].map(j=>tailor.joints[j]))
    fit(worn,traits)
    for(const lod of [0,1,2]){
      const options={lod,traits,skinned:true}
      const geo=mesh.geometry=outfitMesh(sk,0,worn,options)
      const {position,uv,skinIndex}=geo.attributes,points=new Map(),shell=[],panel=[]
      const indices=geo.index.array
      for(const i of new Set(indices)){
        if(uv.getY(i)===armour)points.set(i,new Vector3())
        else if(uv.getY(i)===coat&&torso.has(skinIndex.getX(i))&&
          position.getY(i)>low&&position.getY(i)<high){
          points.set(i,new Vector3());panel.push(i)
        }
      }
      for(let k=0;k<indices.length;k+=3)if(uv.getY(indices[k])===armour)
        shell.push([points.get(indices[k]),points.get(indices[k+1]),points.get(indices[k+2])])
      assert.ok(shell.length&&panel.length)
      const ray=new Ray(),hit=new Vector3()
      ray.direction.set(0,0,-1)
      for(const clip of [clips.Standing,clips.Sprint_Loop]){
        const action=mixer.clipAction(clip).play()
        for(const phase of [0,.5]){
          mixer.setTime(clip.duration*phase)
          scene.updateMatrixWorld(true)
          for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
          for(const i of panel){
            ray.origin.copy(points.get(i))
            assert(shell.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)),[lod,clip.name,phase,i].join(' '))
          }
        }
        action.stop()
      }
      const off=outfitMesh(sk,0,remove(worn,'chestArmour'),options)
      const original=outfitMesh(sk,0,state,options)
      assert.equal(signature(off),signature(original))
      assert(off.index.count>geo.index.count-shell.length*3)
      geo.dispose();off.dispose();original.dispose()
    }
  }
  mixer.uncacheRoot(scene)
})

test('the Patrol shirt stays inside the vest from the front and sides during movement',async()=>{
  for(const [model,name] of Object.keys(outfits).entries()){
    const {scene,mesh,sk,animations}=await rig(name),mixer=new AnimationMixer(scene)
    const {clips,fit}=motionClips(animations,sk,name,true)
    const starter=starterDNA(name),{seed}=identity(starter).state,state=dress(31,seed)
    const tailor=new Tailor(sk,model,0,seed)
    const offset=id=>{
      tailor.start(state.items.find(g=>g.id===id))
      return Math.fround(tailor.offset)
    }
    const shirt=offset('uniformShirt'),vest=offset('vest')
    const height=y=>tailor.fit('Spine02',0,y,0).y*.001
    const belt=height(1018),chest=height(1300)
    const torso=new Set(['Hips','Spine02','Spine01','Spine'].map(j=>tailor.joints[j]))
    const samples=geo=>{
      const {position,uv,skinIndex}=geo.attributes,ids=[]
      for(let i=0;i<position.count;i++)if(uv.getY(i)===shirt&&torso.has(skinIndex.getX(i))&&
        position.getY(i)>belt&&position.getY(i)<chest)ids.push(i)
      return ids
    }
    for(const build of Object.keys(bodyTypes))for(const lod of build==='Heavy'?[0,1,2]:[0]){
      const {traits}=identity(changeBuild(starter,build))
      fit(state,traits)
      const opts={traits,skinned:true,lod}
      const geo=mesh.geometry=outfitMesh(sk,model,state,opts)
      const {position,uv}=geo.attributes,index=geo.index.array
      const ids=samples(geo),points=new Map(),shell=[]
      for(const i of ids)points.set(i,new Vector3())
      for(let i=0;i<position.count;i++)if(uv.getY(i)===vest)points.set(i,new Vector3())
      for(let i=0;i<index.length;i+=3)if(uv.getY(index[i])===vest)
        shell.push([points.get(index[i]),points.get(index[i+1]),points.get(index[i+2])])
      assert(shell.length&&ids.length)
      // A ray from any covered shirt vertex must meet the moving vest
      // before emerging in front or on either flank.
      const ray=new Ray(),hit=new Vector3()
      for(const clip of [clips.Standing,clips.walk,clips.Sprint_Loop]){
        const action=mixer.clipAction(clip).play()
        for(const phase of [0,.25,.5,.75]){
          mixer.setTime(clip.duration*phase)
          scene.updateMatrixWorld(true)
          for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
          for(const i of ids){
            ray.origin.copy(points.get(i))
            for(const x of [-1,0,1]){
              ray.direction.set(x,0,x?0:1)
              assert(shell.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)),[name,build,lod,clip.name,phase,i,x].join(' '))
            }
          }
        }
        action.stop()
      }
      if(build==='Heavy'){
        const exposed=outfitMesh(sk,model,remove(state,'chestArmour'),opts)
        assert(samples(exposed).some(i=>exposed.attributes.position.getY(i)<height(1120)))
        exposed.dispose()
      }
      geo.dispose()
    }
    mixer.uncacheRoot(scene)
  }
})

test('both tool pouches clear the raised thigh and cargo pockets through a sprint',async()=>{
  const names=Object.keys(outfits),looks=names.map(name=>[name])
  looks.push(['female-mechanic','Skinny'],['female-mechanic','Heavy'])
  for(const [name,build] of looks){
    const model=names.indexOf(name),starter=starterDNA(name)
    const {mesh,sk,scene,animations}=await rig(name)
    const {state,traits}=identity(build?changeBuild(starter,build):starter)
    const worn=name==='female-mechanic'?state:equip(state,'toolRig')
    const geo=mesh.geometry=outfitMesh(sk,model,worn,{skinned:true,traits})
    const {position,uv,fabricUV,skinIndex,skinWeight}=geo.attributes
    const tailor=new Tailor(sk,model,0,state.seed)
    const offset=slot=>{
      tailor.start(worn.items.find(g=>garments[g.id].slot===slot))
      return Math.fround(tailor.offset)
    }
    const rigKey=offset('specialist'),pants=offset('trousers')
    const points=new Map(),trousers=[],pouches=[[],[]],cargo=[[],[]]
    // Sample the hanging leather below the belt, including the flaps.
    const low=tailor.anchor.Hips.y*.001*.95
    for(let i=0;i<position.count;i++){
      const key=uv.getY(i),pouch=key===rigKey&&position.getY(i)<low
      if(!pouch&&key!==pants)continue
      const v=new Vector3(),left=position.getX(i)>0
      points.set(i,v)
      if(pouch){
        assert.equal(sk.bones[skinIndex.getX(i)].name,'Hips')
        assert.equal(sk.bones[skinIndex.getY(i)].name,left?'LeftUpLeg':'RightUpLeg')
        assert(skinWeight.getX(i)>.5&&skinWeight.getY(i)>0)
        pouches[+left].push(v)
      }else if(position.getY(i)<low&&!fabricUV.getX(i)&&!fabricUV.getY(i)){
        // The sewn pocket below the belt has no trouser panel print.
        cargo[+left].push(v)
      }
    }
    const index=geo.index.array
    for(let i=0;i<index.length;i+=3)if(uv.getY(index[i])===pants)
      trousers.push([points.get(index[i]),points.get(index[i+1]),points.get(index[i+2])])
    assert(trousers.length&&pouches.every(p=>p.length)&&cargo.every(p=>p.length))
    const clip=id=>animations.find(c=>c.name===id)
    const mixer=new AnimationMixer(scene),ray=new Ray(),hit=new Vector3()
    const sprint=sprintClip(clip('Sprint_Loop'),clip('run'))
    const action=mixer.clipAction(sprint).play()
    // Include the authored peaks of both knee lifts.
    const frames=sprint.tracks.find(t=>t.name==='LeftUpLeg.quaternion').times
    for(const [j,time] of frames.entries()){
      action.time=time
      mixer.update(0)
      scene.updateMatrixWorld(true)
      for(const [i,v] of points)mesh.applyBoneTransform(i,v.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
      for(const [side,pocket] of pouches.entries()){
        // A single flap corner can cross the leather without noticeably
        // obscuring it. Separate the two surfaces along the moving thigh.
        const leg=side?'Left':'Right'
        const up=sk.getBoneByName(leg+'UpLeg').getWorldPosition(new Vector3())
        up.sub(sk.getBoneByName(leg+'Leg').getWorldPosition(new Vector3())).normalize()
        const gap=Math.min(...pocket.map(v=>v.dot(up)))-Math.max(...cargo[side].map(v=>v.dot(up)))
        assert(gap>.005,[name,build,leg,j,gap].join(' '))
        // From the front quarter, only the inner wall of the pouch
        // should ever fall behind the trouser surface.
        ray.direction.set(side?1:-1,0,1).normalize()
        let obscured=0
        for(const v of pocket){
          ray.origin.copy(v)
          if(trousers.some(([a,b,c])=>v.y>=Math.min(a.y,b.y,c.y)&&v.y<=Math.max(a.y,b.y,c.y)&&
            ray.intersectTriangle(a,b,c,false,hit)))obscured++
        }
        assert(obscured<pocket.length*.16,name+' side '+side+' frame '+j)
      }
    }
    mixer.uncacheRoot(scene)
    geo.dispose()
  }
})

test('the healthy wardrobe body is the only visible player skin before and after a swap',async()=>{
  for(const name of Object.keys(outfits)){
    const {mesh,sk,scene}=await rig(name)
    const actor={mesh,name,view:{material:()=>new ShaderMaterial()}}
    const game={outfit:name,equip:{}}
    const fitted=()=>{
      fitSurvivor(actor,game)
      const visible=[]
      scene.traverseVisible(o=>{if(o.isSkinnedMesh)visible.push(o)})
      assert.equal(visible.length,1,name)
      assert.equal(visible[0],actor.clothes)
      assert.equal(actor.clothes.skeleton,sk)
      assert(!mesh.visible)
      assert.equal(actor.fitted.stage,-1)
      return actor.clothes
    }
    const original=fitted(),person=actor.identity
    fitSurvivor(actor,{...game})
    assert.equal(actor.clothes,original,'a new frame must reuse the same geometry')
    for(const [cut,{id,slot}] of recoverable){
      if(name!=='hiker'&&!['jeans','flannel','gymShorts','mittens','tie'].includes(cut))continue
      game.equip={[slot]:id}
      const skin=fitted()
      assert.equal(actor.identity,person)
      assert(actor.fitted.items.some(i=>i.id===cut),name+' '+cut)
      check(skin.geometry,name+' '+id)
      skin.geometry.computeBoundingBox()
      assert(skin.geometry.boundingBox.max.y>1.5,cut+' includes the head')
      assert(skin.geometry.boundingBox.min.y<.12,cut+' includes feet')
    }
    game.equip={}
    fitted()
    assert.equal(actor.fitted,person.state)
    actor.clothes.geometry.dispose()
    actor.outfitMaterial.dispose()
  }
})

test('both denim cuts stay under the moving field jacket at the back without shifting either boot',async()=>{
  for(const [model,name] of ['hiker','female-mechanic'].entries()){
    const {scene,mesh,sk,animations}=await rig(name),mixer=new AnimationMixer(scene)
    const {clips,fit}=motionClips(animations,sk,name,true)
    const {state,traits}=identity(starterDNA(name))
    const dressed=name==='hiker'?state:equip(state,'fieldJacket')
    const tailor=new Tailor(sk,model,0,state.seed)
    const hem=tailor.fit('Hips',0,cuts.fieldJacket[1],0).multiplyScalar(.001)
    const torso=new Set(['Hips','Spine02','Spine01','Spine'].map(j=>tailor.joints[j]))
    for(const id of ['jeans','skinnyJeans'])for(const lod of [0,1,2]){
      const worn=equip(dressed,id),opts={lod,traits,skinned:true},label=[name,id,lod].join('/')
      fit(worn,traits)
      const geo=mesh.geometry=outfitMesh(sk,model,worn,opts)
      const offset=id=>{
        tailor.start(worn.items.find(g=>g.id===id))
        return Math.fround(tailor.offset)
      }
      const jeans=offset(id),jacket=offset('fieldJacket'),boots=offset('workBoots')
      // Keep the same trouser cut on both sides of the comparison. Its
      // cuff determines how the boot shaft joins the leg.
      const bootData=({attributes:{uv,position,skinIndex,skinWeight}})=>{
        const data=[]
        for(let i=0;i<uv.count;i++)if(uv.getY(i)===boots){
          for(const a of [position,skinIndex,skinWeight])
            for(let k=0;k<a.itemSize;k++)data.push(a.array[i*a.itemSize+k])
        }
        return data
      }
      const bare=outfitMesh(sk,model,remove(worn,'jacket'),opts)
      const a=bootData(geo),b=bootData(bare)
      assert(a.length&&a.length===b.length&&a.every((v,i)=>v===b[i]),label+' boot fit')
      bare.dispose()

      // The rig origins differ. Cast from the actual rear denim towards
      // the jacket's back panel, excluding the sleeves and tool belt.
      const {position,uv,skinIndex}=geo.attributes,index=geo.index.array
      const points=new Map(),rear=[],shell=[]
      for(let i=0;i<position.count;i++){
        const key=uv.getY(i)
        if(key===jacket&&torso.has(skinIndex.getX(i)))points.set(i,new Vector3())
        if(key===jeans&&position.getY(i)>hem.y&&position.getZ(i)<hem.z){
          const p=new Vector3()
          points.set(i,p)
          rear.push(p)
        }
      }
      for(let i=0;i<index.length;i+=3)if(uv.getY(index[i])===jacket){
        const a=points.get(index[i]),b=points.get(index[i+1]),c=points.get(index[i+2])
        if(a&&b&&c)shell.push([a,b,c])
      }
      assert(rear.length&&shell.length,label)
      const ray=new Ray(new Vector3(),new Vector3(0,0,-1)),hit=new Vector3()
      for(const clip of [clips.Standing,clips.walk,clips.Sprint_Loop]){
        const action=mixer.clipAction(clip).play()
        for(const phase of [0,.25,.5,.75]){
          mixer.setTime(clip.duration*phase)
          scene.updateMatrixWorld(true)
          for(const [i,p] of points)mesh.applyBoneTransform(i,p.fromBufferAttribute(position,i)).applyMatrix4(mesh.matrixWorld)
          for(const p of rear){
            ray.origin.copy(p)
            assert(shell.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,hit)&&hit.z<p.z-.001),
              label+' '+clip.name+' '+phase+' rear denim exposed')
          }
        }
        action.stop()
      }
      geo.dispose()
    }
    mixer.uncacheRoot(scene)
  }
})

test('short coats have a continuous fabric back, an open vent and hems driven by the thighs',()=>{
  for(const id of ['raincoat','parka'])for(const lod of [0,1,2]){
    const state=equip({...dress(1),items:[]},id)
    const b=new Tailor(baseline.sk,0,lod,state.seed,true,features(state,false))
    const item=state.items[0]
    b.start(item)
    torso(b,item,0)
    const {grid,ys}=b.outer
    assert.equal(ys[0],cuts[id][1])
    const [front,back]=grid
    const adjacent=(a,d)=>{
      for(let i=0;i<b.triangles.length;i+=3){
        const tri=b.triangles.slice(i,i+3)
        if(tri.includes(a)&&tri.includes(d))return true
      }
      return false
    }
    const middle=Math.floor((front[0].length-1)/2)
    const opening=front.findIndex(row=>adjacent(row[middle],row[middle+1]))
    assert(opening>0,'open front below the last fastening')
    const right=middle+1,left=front[0].length-1-right
    const gap=row=>b.points[row[right]].x-b.points[row[left]].x
    assert(gap(front[opening])<10,'vent narrows to a slit at the top')
    for(let r=1;r<=opening;r++)assert(gap(front[r])<gap(front[r-1]),'vent widens towards the hem')
    for(let k=1;k<back[0].length;k++)assert(adjacent(back[0][k-1],back[0][k]))
    for(let r=1;ys[r]<=995;r++)assert(adjacent(back[r-1][middle],back[r][middle]),'back seam')
    const uv=v=>b.texels.slice(2*v,2*v+2)
    for(const [i,joint] of [[0,'RightUpLeg'],[front[0].length-1,'LeftUpLeg']]){
      const a=front[0][i],d=back[0][i]
      assert(b.points[a].distanceTo(b.points[d])<.01)
      assert.deepEqual(b.rig.slice(a*4,a*4+4),b.rig.slice(d*4,d*4+4))
      assert.equal(b.rig[4*a+1],b.joints[joint])
      assert(b.rig[4*a+2]>.95)
      if(id==='raincoat')for(let r=0;r<ys.length;r++){
        assert.deepEqual(uv(front[r][i]),uv(back[r][i]),'raincoat grain meets at the side')
      }
    }
  }
})

test('the Fisherman’s raincoat follows the thighs without pinching up at the centre back',async()=>{
  const {scene,animations,mesh,sk}=await rig('fisherman')
  const {state,traits}=identity(starterDNA('fisherman'))
  const b=new Tailor(sk,2,0,state.seed,true,features(state,false,traits))
  const coat=state.items.find(g=>g.id==='raincoat'),pants=state.items.find(g=>g.id==='workPants')
  b.start(coat)
  torso(b,coat,0)
  const [front,back]=b.outer.grid.map(rows=>rows[0])
  const middle=(front.length-1)/2
  const start=b.triangles.length
  b.start(pants)
  for(const side of [-1,1])leg(b,pants,side)
  mesh.geometry=b.finish(true)
  const points=b.points.map(()=>new Vector3()),nearest=new Vector3()
  const surface=[]
  for(let i=start;i<b.triangles.length;i+=3){
    const [a,d,e]=b.triangles.slice(i,i+3)
    surface.push(new Triangle(points[a],points[d],points[e]))
  }
  const mixer=new AnimationMixer(scene)
  for(const name of ['walk','run','Sprint_Loop','Running_Strafe_Left','Running_Strafe_Right']){
    const clip=animations.find(c=>c.name===name)
    const action=mixer.clipAction(clip).play()
    for(let frame=0;frame<8;frame++){
      mixer.setTime(frame*clip.duration/8)
      scene.updateMatrixWorld(true)
      points.forEach((p,i)=>mesh.applyBoneTransform(i,p.fromBufferAttribute(mesh.geometry.attributes.position,i)))
      // Check each moving corner against the actual trouser triangles.
      for(const index of [front[middle-1],front[middle+1]]){
        const p=points[index]
        const gap=Math.min(...surface.map(t=>t.closestPointToPoint(p,nearest).distanceTo(p)))
        assert(gap>.005&&gap<.035,`${name} frame ${frame} vent clearance ${gap} m`)
      }
      const y=k=>points[back[middle+k]].y
      assert(y(0)-(y(-4)+y(4))/2<.095,`${name} frame ${frame} pinches up at centre back`)
    }
    action.stop()
  }
  mixer.uncacheRoot(scene)
  mesh.geometry.dispose()
})

// Compare posed shading at each triangle centre with the actual surface.
// A normal borrowed too far down from the underside of the jaw can
// point away from the viewer even when the whole triangle faces them.
function checkThroat(mesh){
  const {position,normal,fabricUV,finish}=mesh.geometry.attributes
  const points=[],normals=[],indices=mesh.geometry.index.array
  for(let i=0;i<position.count;i++){
    if(finish.getX(i)!==-1||fabricUV.getX(i)<.9||Math.round(fabricUV.getY(i)*1600)<1466)continue
    const p=new Vector3().fromBufferAttribute(position,i)
    const end=p.clone().add(new Vector3().fromBufferAttribute(normal,i))
    points[i]=mesh.applyBoneTransform(i,p)
    normals[i]=mesh.applyBoneTransform(i,end).sub(p)
  }
  const out=new Vector3(),lit=new Vector3()
  let count=0
  for(let k=0;k<indices.length;k+=3){
    const a=indices[k],d=indices[k+1],e=indices[k+2]
    if(!points[a]||!points[d]||!points[e])continue
    Triangle.getNormal(points[e],points[d],points[a],out)
    lit.addVectors(normals[a],normals[d]).add(normals[e]).normalize()
    assert(out.dot(lit)>.82,'throat shading turns away from the surface')
    count++
  }
  assert.equal(count,224)
}

test('the Fisherman’s throat, cords and upper toggles follow a crouched step',async()=>{
  const name='fisherman',starter=starterDNA(name)
  for(const dna of [starter,changeBuild(starter,'Heavy')]){
    const {scene:root,mesh,animations,sk}=await rig(name)
    const actor=new Survivor({material:()=>new ShaderMaterial()},name,{root,mesh,animations})
    const game=world({mode:'explore',outfit:name})
    game.dna=dna
    const tick=keys=>{
      game.update(1/60,{...input,...keys})
      root.position.set(game.p[0],game.y,game.p[1])
      actor.pose(game,game.time,1/60)
      root.updateMatrixWorld(true)
    }
    for(let i=0;i<60;i++)tick()
    const coat=actor.clothes,geo=coat.geometry,index=geo.index.array
    const {uv,fabricUV,position}=geo.attributes
    const b=new Tailor(sk,2,0,actor.fitted.seed)
    b.start(actor.fitted.items.find(g=>g.id==='raincoat'))
    const key=Math.fround(b.offset)
    // Split the unprinted hardware by shared vertices. Keep the printed
    // placket in the fabric that can occlude the tips and toggles.
    const cloth=[],joints=new Map(),points=new Map()
    for(let i=0;i<index.length;i+=3){
      if(uv.getY(index[i])!==key)continue
      const ids=Array.from(index.subarray(i,i+3))
      if(ids.every(k=>position.getZ(k)<0||Math.abs(position.getX(k))>.15))continue
      for(const k of ids)if(!points.has(k))points.set(k,new Vector3())
      if(ids.some(k=>fabricUV.getX(k)))cloth.push(ids.map(k=>points.get(k)))
      else for(const k of ids){
        if(!joints.has(k))joints.set(k,[])
        joints.get(k).push(ids)
      }
    }
    const cords=[],horns=[]
    while(joints.size){
      const ids=new Set([joints.keys().next().value]),faces=new Set()
      for(const i of ids){
        for(const tri of joints.get(i)){
          faces.add(tri)
          for(const k of tri)ids.add(k)
        }
        joints.delete(i)
      }
      const xs=[...ids].map(i=>position.getX(i)),ys=[...ids].map(i=>position.getY(i))
      if(Math.max(...ys)-Math.min(...ys)>.1){
        // The root is intentionally tucked into the raised collar.
        const below=Math.max(...ys)-.03
        cords.push([...ids].filter(i=>position.getY(i)<below).map(i=>points.get(i)))
      }else if(Math.max(...xs)-Math.min(...xs)<.06){
        const tris=[...faces].map(t=>new Triangle(...t.map(i=>points.get(i))))
        horns.push({tris,y:Math.max(...ys)})
      }
    }
    assert.equal(cords.length,2,'each cord is joined to its end fitting')
    assert.equal(horns.length,4)
    const upper=horns.sort((a,d)=>d.y-a.y).slice(0,2)
    const ray=new Ray(),hit=new Vector3(),normal=new Vector3()
    const forward=new Vector3(0,0,1),centre=new Vector3()
    const covered=p=>{
      ray.set(p,forward)
      return cloth.some(([a,d,e])=>ray.intersectTriangle(a,d,e,false,hit))
    }
    const checkFront=()=>{
      checkThroat(coat)
      const model=root.matrixWorld.clone().invert().multiply(coat.matrixWorld)
      for(const [i,v] of points)coat.applyBoneTransform(i,v.fromBufferAttribute(position,i)).applyMatrix4(model)
      for(const p of cords.flat())assert(!covered(p),'drawstring under the coat')
      for(const {tris} of upper){
        // Approximate exposed area with one sample per triangle.
        // Count one side of the solid horn in square millimetres.
        let area=0
        for(const t of tris)if(!covered(t.getMidpoint(centre)))area+=t.getArea()*Math.abs(t.getNormal(normal).z)
        assert(area*1e6/2>280,'horn collapses into the fold')
      }
    }
    checkFront()
    game.crouch=true
    for(const keys of [{},{s:true},{s:true,a:true},{}])for(let i=0;i<60;i++){
      tick(keys)
      if(i%12===11)checkFront()
    }
    actor.dispose()
  }
})

test('the field jacket snaps stay round on a moving placket and the pocket flaps',()=>{
  const state=equip({...dress(1),items:[]},'fieldJacket')
  for(const fit of [.9,1.15]){
    const b=new Tailor(baseline.sk,0,0,state.seed,true,features(state,false))
    const item={...state.items[0],fit}
    b.start(item)
    torso(b,item,0)
    for(const [u,y,rise] of [[.5,1018,6],[.5,1353,6],[.323,1304,14],[.677,1304,14]]){
      const centre=b.points.length
      snap(b,b.outer.grid,u,y,rise)
      const first=b.points[centre],normal=b.normals[centre]
      const weights=k=>b.rig.slice(k*4,k*4+4)
      assert.equal(b.points.length-centre,17)
      for(let i=centre+1;i<b.points.length;i++){
        const d=b.points[i].clone().sub(first)
        assert.deepEqual(weights(i),weights(centre))
        const depth=d.dot(normal)
        assert(Math.abs(depth-(i<=centre+8?-3:.6))<1e-6)
        assert(Math.abs(d.addScaledVector(normal,-depth).length()-(i<=centre+8?8.4:6.2))<1e-6)
      }
    }
  }
})

test('fitted outerwear stays within the three starter mesh budgets',async()=>{
  const budget={hiker:[16315,9375],'female-mechanic':[17784,10150],fisherman:[16245,9043]}
  for(const [name,[tris,vertices]] of Object.entries(budget)){
    const {sk}=await rig(name)
    const {state,traits}=identity(starterDNA(name))
    const geo=outfitMesh(sk,name==='female-mechanic'?1:name==='hiker'?0:2,state,{skinned:true,traits})
    check(geo,name)
    assert(geo.attributes.position.count<=vertices)
    assert(geo.index.count<=tris*3)
    geo.dispose()
  }
})

test('shirt collar folds sit against the fitted front panel across jacket fits',()=>{
  for(const fit of [.9,1,1.15]){
    const state=equip({...dress(1),items:[]},'fieldJacket')
    const b=new Tailor(baseline.sk,0,0,state.seed,true,features(state,false))
    const item={...state.items[0],fit}
    b.start(item)
    torso(b,item,0)
    const panel=new Set(b.outer.grid.flat(2))
    const surface=[]
    for(let i=0;i<b.triangles.length;i+=3){
      const tri=b.triangles.slice(i,i+3)
      if(tri.every(v=>panel.has(v)))surface.push(new Triangle(...tri.map(v=>b.points[v])))
    }
    const nearest=new Vector3()
    const folds=b.points.filter((p,i)=>!panel.has(i)&&p.y>b.anchor.neck.y*.93&&p.z>0)
    assert(folds.length>=8)
    for(const p of folds){
      const distance=Math.min(...surface.map(t=>t.closestPointToPoint(p,nearest).distanceTo(p)))
      assert(distance<=13,`collar stands ${distance} mm away from the shirt`)
    }
  }
})
