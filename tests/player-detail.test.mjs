import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {ShaderMaterial,Vector3} from 'three'
import {hash} from '../src/geo.js'
import {fitSurvivor,survivorMaterial,surfaceWater} from '../src/wardrobe/live.js'
import {weatherOutfit} from '../src/wardrobe/gameplay.js'
import {outfitMesh} from '../src/wardrobe/outfit-mesh.js'
import {starterDNA,identity} from '../src/wardrobe/identity.js'
import {bodyTypes} from '../src/wardrobe/physique.js'
import {changeBuild} from '../src/wardrobe/dna.js'
import {damage,dress,equip} from '../src/wardrobe/wardrobe.js'

async function rig(name,model){
  const io=new NodeIO()
  const doc=await io.read('assets/characters/'+name+'.glb')
  for(const image of doc.getRoot().listTextures())image.dispose()
  const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
  const mesh=scene.getObjectByProperty('isSkinnedMesh',true)
  return {name,model,mesh,sk:mesh.skeleton,...identity(starterDNA(name))}
}
const rigs=await Promise.all(['hiker','female-mechanic','fisherman'].map(rig))
const outfit=({sk,model,state,traits},extra={})=>outfitMesh(sk,model,state,{skinned:true,hero:true,traits,...extra})

function check(geo,sk){
  const {position:p,normal:n,skinIndex,skinWeight}=geo.attributes
  const len=p.count
  assert(geo.index.count%3===0&&geo.index.array.every(i=>i<len))
  for(const a of Object.values(geo.attributes))assert(a.count===len&&a.array.every(Number.isFinite))
  for(let i=0;i<len;i++){
    assert(skinIndex.getX(i)<sk.bones.length&&skinIndex.getY(i)<sk.bones.length)
    assert(skinWeight.getX(i)>=0&&skinWeight.getY(i)>=0)
    assert(Math.abs(skinWeight.getX(i)+skinWeight.getY(i)-1)<1e-6)
    const q=n.getX(i)**2+n.getY(i)**2+n.getZ(i)**2
    assert(q>.94&&q<1.06,'normal at '+i)
  }
}

function bootSeams(geo,state){
  const {position:p,skinIndex,skinWeight,uv}=geo.attributes
  const key=id=>Math.fround((hash(id,state.seed)>>>0)/4294967296)
  const boots=key('workBoots'),leg=key(state.items.some(g=>g.id==='cargos')?'cargos':'workPants')
  const sample=i=>[p.getX(i),p.getY(i),p.getZ(i),skinIndex.getX(i),skinIndex.getY(i),skinWeight.getX(i)].join('/')
  for(const s of [-1,1]){
    const leather=new Set(),cloth=[]
    let low=Infinity
    for(let i=0;i<p.count;i++){
      if(p.getX(i)*s<=0)continue
      if(uv.getY(i)===boots){
        leather.add(sample(i))
        low=Math.min(low,p.getY(i))
      }else if(uv.getY(i)===leg)cloth.push(i)
    }
    assert(low>=0&&low<.002,'sole should land on the existing floor')
    const join=cloth.filter(i=>leather.has(sample(i)))
    assert.equal(new Set(join.map(sample)).size,20,'closed weighted cuff')
  }
}

for(const base of rigs){
  const {name,sk}=base
  test(name+' keeps the tailored waist on the Performance grid without spending extra triangles',()=>{
    const street=outfit(base,{hero:false})
    const low=outfit(base,{hero:false,performance:true}),high=outfit(base)
    assert.equal(low.groups.length,0)
    assert(low.index.count<=street.index.count)
    assert(low.attributes.position.count<=street.attributes.position.count)
    check(low,sk)
    const id=['fieldJacket','rolledShirt','raincoat'][base.model]
    const key=Math.fround((hash(id,base.state.seed)>>>0)/4294967296)
    const waist=geo=>{
      const {position:p,uv,skinIndex}=geo.attributes
      let half=0
      for(let i=0;i<p.count;i++){
        if(uv.getY(i)!==key||Math.abs(p.getY(i)-1.05)>.024)continue
        if(/Hips|Spine/.test(sk.bones[skinIndex.getX(i)].name))half=Math.max(half,Math.abs(p.getX(i)))
      }
      assert(half>.1&&half<.23)
      return half
    }
    assert(Math.abs(waist(high)-waist(low))<.006,'silhouette widens on a detail change')
    assert(waist(street)>waist(low)+.002,'local player has the street cut')
    street.dispose();low.dispose();high.dispose()
  })
  test(name+' keeps a single indexed draw, valid skin weights and moving boot seams across every build',()=>{
    for(const build of [null,...Object.keys(bodyTypes)]){
      const current=build?{...base,...identity(changeBuild(starterDNA(name),build))}:base
      const geo=outfit(current)
      assert.equal(geo.groups.length,0)
      assert(geo.index.count/3<=30000&&geo.attributes.position.count<=17000)
      assert(geo.index.array instanceof Uint16Array)
      check(geo,sk)
      bootSeams(geo,current.state)
      geo.dispose()
    }
  })
  test(name+' keeps left and right boot contacts on the same ground as the lower detail cut',()=>{
    const low=outfit(base,{hero:false}),high=outfit(base)
    const point=new Vector3()
    const contacts=geo=>{
      const {position:p}=geo.attributes
      const ranges=[[],[]]
      for(let i=0;i<p.count;i++){
        point.fromBufferAttribute(p,i)
        if(point.y<.006)ranges[+(point.x>0)].push(point.z)
      }
      return ranges.flatMap(list=>[Math.min(...list),Math.max(...list)])
    }
    const original=contacts(low)
    contacts(high).forEach((z,i)=>assert(Math.abs(z-original[i])<.036,'contact extent '+i))
    low.dispose();high.dispose()
  })
}

test('only a change in the selected player detail budget refits the starter rig',()=>{
  const {mesh,name,sk}=rigs[0]
  const view={material:()=>new ShaderMaterial(),settings:{quality:0}}
  const actor={view,name,mesh},game={outfit:name}
  view.player=actor
  fitSurvivor(actor,game)
  const simple=actor.clothes
  let disposed=0
  simple.geometry.addEventListener('dispose',()=>disposed++)
  const count=simple.geometry.index.count
  assert(count/3<=16315)
  view.settings.quality=1
  fitSurvivor(actor,game)
  assert.equal(disposed,1)
  const hero=actor.clothes
  assert.equal(hero.skeleton,sk)
  assert.equal(simple.parent,null)
  assert.equal(hero.material,simple.material)
  assert(hero.geometry.index.count>count)
  for(const quality of [2,1,2]){
    view.settings.quality=quality
    fitSurvivor(actor,game)
    assert.equal(actor.clothes,hero)
  }
  view.player={}
  fitSurvivor(actor,game)
  assert.equal(actor.clothes.geometry.index.count,count,'remote player')
  assert.equal(hero.parent,null)
  const remote=actor.clothes
  view.settings.quality=0
  fitSurvivor(actor,game)
  assert.equal(actor.clothes,remote)
  view.player=actor
  fitSurvivor(actor,game)
  assert.equal(remote.parent,null,'switching to local should fit the player at the same budget')
  assert.equal(actor.fittedPerformance,true)
  sameAsNew(rigs[0],actor)
  const local=actor.clothes
  fitSurvivor(actor,game)
  assert.equal(actor.clothes,local)
  view.player={}
  fitSurvivor(actor,game)
  assert.equal(local.parent,null)
  assert.equal(actor.fittedPerformance,false)
  sameAsNew(rigs[0],actor)
  actor.clothes.removeFromParent()
  actor.clothes.geometry.dispose()
  actor.clothes.material.dispose()
})

function sameAsNew(base,actor){
  const fresh=outfit({...base,state:actor.fitted},{hero:actor.fittedHero,performance:actor.fittedPerformance,
    blood:actor.fittedBlood,helmet:actor.fittedHelmet})
  const worn=actor.clothes.geometry
  assert.deepEqual(worn.index.array,fresh.index.array)
  for(const [key,attr] of Object.entries(fresh.attributes))assert.deepEqual(worn.attributes[key].array,attr.array,key)
  fresh.dispose()
}

for(const base of rigs)test(base.name+' rain, immersion and drying repaint the original clothing without refitting',()=>{
  let fits=0
  const view={material:()=>new ShaderMaterial(),settings:{quality:1}}
  const actor=view.player={name:base.name,mesh:base.mesh,view,fitMotion:()=>fits++}
  const game={outfit:base.name,wardrobe:base.state}
  for(const equipped of [false,true]){
    if(equipped)game.equip={back:'ruck',feet:'boots',hands:'gloves',body:'jacket',armour:'vest'}
    fitSurvivor(actor,game)
    const skin=actor.clothes,initial=fits
    const {dye,finish,position,normal}=skin.geometry.attributes
    const version=dye.version,pos=position.version,norm=normal.version
    for(const [minutes,rain,swim] of [[5,.9,false],[1,0,true],[90,0,false],[2,.5,false]]){
      weatherOutfit(game,minutes,rain,1.4,.8,swim)
      if(equipped)game.garments={boots:{dirt:56,wet:swim?100:rain*100,wear:40},vest:{dirt:30,wet:70,wear:20}}
      const original=JSON.stringify(game)
      fitSurvivor(actor,game)
      assert.equal(fits,initial)
      assert.equal(actor.clothes,skin)
      assert.equal(position.version,pos)
      assert.equal(normal.version,norm)
      assert.equal(JSON.stringify(game),original)
      sameAsNew(base,actor)
    }
    assert(dye.version>version&&finish.version>0)
    const clean=dye.version
    game.wardrobe=structuredClone(game.wardrobe)
    fitSurvivor(actor,game)
    assert.equal(dye.version,clean,'no upload for an identical save')
    assert.equal(actor.clothes,skin)
  }
  actor.clothes.removeFromParent()
  actor.clothes.geometry.dispose()
  actor.clothes.material.dispose()
})

test('rain and sky follow each wearer across shelter without changing the wardrobe or its buffers',()=>{
  const {name,mesh,state}=rigs[1]
  const awning={p:[0,1],span:4,depth:2,y:2.6,left:0,right:0}
  const sector={doors:[{awning,out:[0,1]}]}
  const space={get:p=>Math.abs(p[0])<12&&Math.abs(p[1])<12?sector:null}
  const cabCrown={value:{w:0}}
  const view={material:uniforms=>new ShaderMaterial({uniforms}),settings:{quality:1},uniforms:{day:{value:0},cabCrown}}
  const actor=view.player={name,mesh,view},other={view}
  const game={time:2,p:[4,0],y:0,space,outfit:name,wardrobe:state}
  const friend={p:[0,0],y:0,space}
  const save=JSON.stringify(game.wardrobe)
  fitSurvivor(actor,game)
  const skin=actor.clothes,attributes=skin.geometry.attributes
  const version=()=>Object.values(attributes).map(a=>a.version)
  const before=version()
  const wet=skin.material.uniforms.surfaceWater.value
  const dry=survivorMaterial(other).uniforms.surfaceWater.value
  surfaceWater(actor,game,game,.9)
  surfaceWater(other,game,friend,.9)
  assert.notEqual(wet,dry)
  assert.deepEqual(wet.toArray(),[0,.9,1])
  assert.deepEqual(dry.toArray(),[0,0,0],'the companion stands under a cloth awning')
  surfaceWater(actor,{time:game.time,photo:{}},game,0)
  assert.equal(wet.y,0)
  surfaceWater(actor,game,game,.9)
  assert.equal(wet.y,.9,'a dry photo leaves the live coat wet')
  game.room={};game.time+=.1
  surfaceWater(actor,game,game,.9)
  assert(wet.y>.8&&wet.y<.9&&wet.z<.5,'drops linger longer than the sky key')
  friend.p=[4,0];friend.speed=2
  surfaceWater(other,game,friend,.9)
  assert(dry.y>0&&dry.y<.9&&dry.z>.5,'leaving the awning while the player shelters')
  game.room=null;game.driving='car';cabCrown.value.w=1.5;game.time++
  surfaceWater(actor,game,game,.9)
  assert.deepEqual(wet.toArray(),[0,0,0],'closed cabin')
  cabCrown.value.w=0;game.time++
  surfaceWater(actor,game,game,.9)
  assert.deepEqual(wet.toArray(),[0,.9,1],'open top')
  fitSurvivor(actor,game)
  assert.equal(skin,actor.clothes)
  assert.equal(wet,skin.material.uniforms.surfaceWater.value)
  assert.deepEqual(version(),before)
  assert.equal(JSON.stringify(game.wardrobe),save)
  skin.removeFromParent();skin.geometry.dispose();skin.material.dispose()
  other.outfitMaterial.dispose()
})

test('a waterline stays near the shins when wading and recedes over the same cloth after swimming',()=>{
  const view={material:uniforms=>new ShaderMaterial({uniforms}),uniforms:{day:{value:1}}}
  const actor={view,swim:0}
  const water=survivorMaterial(actor).uniforms.surfaceWater.value
  const game={time:1,damp:.32,immersion:.2}
  surfaceWater(actor,game,game,0)
  assert(water.x>.16&&water.x<.21)
  game.time+=.1;game.immersion=1;game.damp=1;actor.swim=1
  surfaceWater(actor,game,game,0)
  assert(water.x>1.4&&water.x<1.61)
  const peak=water.x
  game.time+=.1;game.immersion=0;game.damp=.84;actor.swim=0
  surfaceWater(actor,game,game,0)
  assert(Math.abs(water.x-peak*game.damp)<1e-6)
  game.time=0
  surfaceWater(actor,game,game,0)
  assert(water.x<.6,'a clock rewind cannot inherit the previous swim')
  game.damp=0
  surfaceWater(actor,game,game,0)
  assert.equal(water.x,0)
  actor.outfitMaterial.dispose()
})

test('frays, a single replacement boot, split cuffs and hardware keep their colours at both detail levels',()=>{
  const base=rigs[0]
  const view={material:()=>new ShaderMaterial(),settings:{quality:0,blood:false}}
  const actor=view.player={name:base.name,mesh:base.mesh,view}
  const game={outfit:base.name}
  for(const state of [dress(63,5499),dress(74,5510),equip(base.state,'combatBoots',{side:'right'}),
    damage(base.state,'trousers','torn',.83,'leftKnee'),equip(base.state,'silverChain')]){
    for(const quality of [0,2]){
      view.settings.quality=quality
      game.wardrobe=state
      fitSurvivor(actor,game)
      const skin=actor.clothes
      weatherOutfit(game,10,.87,1,1)
      fitSurvivor(actor,game)
      assert.equal(actor.clothes,skin)
      sameAsNew(base,actor)
    }
  }
  actor.clothes.removeFromParent()
  actor.clothes.geometry.dispose()
  actor.clothes.material.dispose()
})

test('tears, colour changes and helmets still replace the mesh on the next frame',()=>{
  const base=rigs[1]
  const view={material:()=>new ShaderMaterial(),settings:{quality:2}}
  const actor=view.player={name:base.name,mesh:base.mesh,view}
  const game={outfit:base.name,wardrobe:base.state}
  fitSurvivor(actor,game)
  for(const change of ['tear','dye','helmet']){
    if(change==='tear')game.wardrobe=damage(game.wardrobe,'trousers','torn',.83,'rightKnee')
    if(change==='dye')game.wardrobe={...game.wardrobe,items:game.wardrobe.items.map(i=>({...i,color:0x194734}))}
    const previous=actor.clothes
    fitSurvivor(actor,game,change==='helmet'?'closed':null)
    assert.equal(previous.parent,null)
    assert(actor.clothes!==previous)
    sameAsNew(base,actor)
  }
  actor.clothes.removeFromParent()
  actor.clothes.geometry.dispose()
  actor.clothes.material.dispose()
})

test('single items, unskinned crowds, infected and distance meshes never pick up extra tailoring',()=>{
  const base=rigs[0]
  const cases=[
    [base,{single:'fieldJacket'}],[base,{skinned:false,crowd:true}],
    [{...base,state:dress(62,711,2)},{}],[base,{lod:1}],[base,{lod:2}]
  ]
  for(const [actor,options] of cases){
    const a=outfit(actor,{...options,hero:false})
    for(const hero of [false,true]){
      const b=outfit(actor,{...options,hero,performance:!hero})
      assert.deepEqual(a.index.array,b.index.array)
      for(const [name,attr] of Object.entries(a.attributes))assert.deepEqual(attr.array,b.attributes[name].array)
      b.dispose()
    }
    a.dispose()
  }
})

test('damage, layered armour and mixed footwear keep valid moving vertices without altering saves',()=>{
  for(const base of rigs){
    const states=[
      damage(base.state,'trousers','torn',.81,'leftKnee'),
      equip(base.state,'combatBoots',{side:'right'}),
      equip(base.state,'vest'),equip(base.state,'workGloves')
    ]
    for(const state of states){
      const before=JSON.stringify(state)
      const geo=outfit({...base,state})
      check(geo,base.sk)
      assert.equal(JSON.stringify(state),before)
      geo.dispose()
    }
  }
})
