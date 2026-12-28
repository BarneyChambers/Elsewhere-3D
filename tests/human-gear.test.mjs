import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {AnimationMixer,Texture} from 'three'
import {garments,materials,patterns} from '../src/wardrobe/catalogue.js'
import {dress,equip,infect} from '../src/wardrobe/wardrobe.js'
import {motionClips} from '../src/stride.js'
import {decodeCore,createMorph} from '../src/human/core.js'
import {decodeRig} from '../src/human/rig.js'
import {AdaptiveSkeleton} from '../src/human/pose.js'
import {decodeOutfit,fitOutfit} from '../src/human/outfit.js'
import {shapeFor} from '../src/human/avatar.js'
import {inspectCoverage} from '../src/human/outfit-coverage.js'
import {fitGear,gearCover,gearItems} from '../src/human/gear.js'
import {ClothSurface} from '../src/human/gear-surface.js'
import {humanStyle,wornHuman} from '../src/human/wardrobe.js'
import {skull} from '../src/human/gear-fit.js'
import {motionReference} from '../tools/human/benchmark.mjs'
import {auditOutfits,coverageCases} from '../tools/human/outfit-audit.mjs'
import {generateAppearance,stateDefaults,styleDefaults} from '../Elsewhere/characters/appearance.js'

const read=id=>new Uint8Array(gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url))))
const core=decodeCore(read('core')),rig=decodeRig(read('rig'))
const pack=await decodeOutfit(read('outfit'),async()=>new Texture())
const {skeleton}=await motionReference()
const blank={...dress(1,321,-1),items:[]}
const outfitFor=(positions,options={})=>fitOutfit(pack,{...rig,positions},
  {style:{...styleDefaults,beard:'full',hat:'cap'},state:stateDefaults},null,options)
const gear=(...ids)=>ids.reduce((s,id)=>equip(s,id),blank)
const poseFor=shape=>new AdaptiveSkeleton(rig,skeleton).fit(createMorph(core).set(shape))

function wearing(shape,check){
  const pose=poseFor(shape)
  let outfit,layer
  const wear=(state,lod=0)=>{
    const style=humanStyle(styleDefaults,state)
    outfit=fitOutfit(pack,{...rig,positions:pose.positions},{style,state:stateDefaults},outfit,{lod,...gearCover(state)})
    layer=fitGear(pose,state,layer,{core,rig,outfit,lod})
    assert.ok(layer.group.children.length<=1)
    return {outfit,geometry:layer.group.children[0]?.geometry}
  }
  try{check(pose,wear)}finally{outfit?.dispose();layer?.dispose();pose.dispose()}
}

test('numeric sleeves, base layers and the uppermost inset remain stable after a dye edit',()=>{
  const initial=Object.freeze({...styleDefaults,outer:'coat',feet:'boots'})
  const skin=top=>humanStyle(initial,gear(top))
  assert.equal(skin('tank').top,'vest')
  assert.equal(skin('thermal').top,'longshirt')
  assert.equal(skin('thermal').outer,'none')
  assert.equal(skin('rolledShirt').top,'shirt')
  assert.equal(skin('blouse').top,'longshirt')
  assert.equal(skin('refereeShirt').top,'shirt')
  assert.equal(skin('skates').feet,'boots')
  const fitted=gear('thermal','rolledShirt','hoodie','fieldJacket','cargos','trainers')
  const style=humanStyle(initial,fitted)
  assert.deepEqual(style,humanStyle(initial,{...fitted,items:[...fitted.items].reverse()}))
  assert.equal(style.topColor,fitted.items[2].color)
  assert.equal(style.outerColor,fitted.items[3].color)
  assert.equal(style.outer,'jacket')
  const worn=wornHuman({equip:{base:'found_thermal',body:'jacket'}},fitted)
  assert.deepEqual(worn.items.map(g=>g.id),['thermal','fieldJacket'])
  assert.equal(humanStyle(initial,worn).topColor,fitted.items[0].color)
  assert.equal(humanStyle(initial,worn).feet,'boots')
  assert.equal(humanStyle(initial,wornHuman({},fitted)),initial)
})

test('shirt, jacket, trousers and footwear keep separate saved condition, fabric and print',()=>{
  const wet=equip(blank,'tee',{material:'cotton',pattern:'stripe',condition:{wet:.93,dirty:.38}})
  const suit=equip(wet,'fieldJacket',{material:'leather',condition:{worn:.7,blood:.62}})
  const wardrobe=equip(equip(suit,'jeans',{condition:{torn:.9}}),'workBoots',{condition:{muddy:.74}})
  const p={state:stateDefaults,style:humanStyle(styleDefaults,wardrobe)},body={...rig,positions:core.base}
  const fit=fitOutfit(pack,body,p)
  try{
    const cloth=fit.group.getObjectByName('HM08 cloth'),{hmLocal,hmFabric,exposure}=cloth.material.userData
    const {hmMotif}=cloth.geometry.attributes,{jacket}=pack.items
    for(let i=0;i<jacket.vertices;i++){
      const value=hmMotif.getX(i)
      assert.equal(value>>4,jacket.zone[i]?1:2)
      if(jacket.zone[i])assert.equal(value&15,patterns.indexOf('stripe'))
    }
    assert.equal(hmLocal[4],Math.fround(.93))
    assert.equal(hmLocal[5],Math.fround(.38))
    assert.equal(hmLocal[8],0)
    assert.equal(hmLocal[10],Math.fround(.62))
    assert.equal(hmLocal[11],Math.fround(.7))
    assert.equal(hmLocal[15],Math.fround(.9))
    assert.equal(hmLocal[17],Math.fround(.74))
    assert.equal(hmFabric[4],Math.fround(materials.cotton.roughness))
    assert.equal(hmFabric[8],Math.fround(materials.leather.roughness))
    const version=hmMotif.version
    p.style=humanStyle(styleDefaults,wardrobe,false)
    fitOutfit(pack,body,p,fit)
    assert.equal(hmMotif.version,version)
    assert.equal(hmLocal[10],0)
    fit.weather({...stateDefaults,blood:1,wetness:.72,infection:5})
    assert.deepEqual(exposure.toArray(),[.72,.45,0,.7])
    assert.equal(hmLocal[4],Math.fround(.93))
    p.style={...p.style,fabric:undefined}
    fitOutfit(pack,body,p,fit)
    assert.equal(hmLocal.every(value=>value===0),true)
    assert.ok(hmMotif.array.every(v=>v<16))
  }finally{fit.dispose()}
})

test('the merged equipment keeps distinct fastener finishes and accepts weather without a rebuild',()=>{
  const pose=poseFor({}),outfit=outfitFor(pose.positions)
  const state=equip(gear('workGloves','daypack'),'hardHat',{material:'steel'})
  const gearLayer=fitGear(pose,state,null,{rig,core,outfit})
  try{
    const mesh=gearLayer.group.children[0],g=mesh.geometry
    const {exposure}=mesh.material.userData
    const {hmFinish}=g.attributes
    assert.ok(hmFinish.array.some((v,i)=>i%2&&v===0))
    assert.ok(hmFinish.array.some((v,i)=>i%2&&v>100))
    const weather={...stateDefaults,dirt:.4,blood:.92,wetness:.7,wear:.46,infection:5}
    gearLayer.weather(weather,true)
    assert.equal(mesh.geometry,g)
    assert.equal(exposure.z,.92)
    assert.equal(exposure.w,1)
    gearLayer.weather(weather,false)
    assert.equal(exposure.z,0)
    assert.equal(exposure.x,.7)
    assert.equal(g.attributes.hmFinish,hmFinish)
    gearLayer.weather(stateDefaults)
    assert.deepEqual(exposure.toArray(),[0,0,0,0])
  }finally{gearLayer.dispose();pose.dispose();outfit.dispose()}
})

test('a crouching stage-five wearer retains the rear skirt lining at the second reduced level',async()=>{
  const {scene,skeleton,animations}=await motionReference()
  const mixer=new AnimationMixer(scene),{clips}=motionClips(animations,skeleton,'hiker',true)
  const wardrobe=infect(gear('tee','skirt','stockings','heels'),5)
  const person=generateAppearance(48)
  person.style=humanStyle(person.style,wardrobe)
  person.state.infection=5
  const positions=createMorph(core).set(shapeFor(person,person.state))
  const pose=new AdaptiveSkeleton(rig,skeleton).fit(positions)
  const fit=fitOutfit(pack,{...rig,positions},person,null,{lod:2})
  try{
    const clip=clips.Crouch_Idle_Loop
    mixer.clipAction(clip).play()
    mixer.setTime(.29*clip.duration)
    pose.follow({ground:true,grip:true})
    pose.root.updateMatrixWorld(true);pose.skeleton.update()
    const result=inspectCoverage({...core,index:core.lods[2]},rig,pose,fit,{width:400,height:588,angle:2.6})
    assert.equal(result.leaks,0)
    assert.ok(result.gaps/result.area<.01)
    for(const lod of [0,1,3]){
      fitOutfit(pack,{...rig,positions},person,fit,{lod})
      assert.equal(fit.hidden[4402]+fit.hidden[11020],0)
    }
    // The standalone base layer covers the front fold as well.
    assert.equal(fit.hidden[4415]+fit.hidden[11033],0)
    person.style.bottom='none'
    fitOutfit(pack,{...rig,positions},person,fit,{lod:2})
    assert.equal(fit.hidden[4415]+fit.hidden[11033],2)
    person.style.bottom='skirt'
    fitOutfit(pack,{...rig,positions},person,fit,{lod:2})
    assert.equal(fit.hidden[4415]+fit.hidden[11033],0)
    assert.equal(fit.hidden[4402]+fit.hidden[11020],2)
  }finally{mixer.stopAllAction();pose.dispose();fit.dispose()}
})

test('the fit probe locates each visible sample on the selected source triangles',()=>{
  const pose=poseFor({height:.8})
  const fit=outfitFor(pose.positions,{lod:3})
  try{
    pose.follow({ground:true})
    pose.root.updateMatrixWorld(true)
    pose.skeleton.update()
    const index=core.lods[3],surface={...core,index},settings={width:160,height:208,angle:.9,protectedAt:()=>true}
    const traced=inspectCoverage(surface,rig,pose,fit,{...settings,trace:true})
    const standard=inspectCoverage(surface,rig,pose,fit,settings)
    assert.ok(traced.leaks>0)
    assert.deepEqual(traced.pixels,standard.pixels)
    assert.equal(standard.contacts,undefined)
    assert.equal(traced.contacts.reduce((n,c)=>n+c.samples,0),traced.leaks)
    let last=Infinity
    for(const {triangle,vertices,samples} of traced.contacts){
      assert.deepEqual(vertices,[0,1,2].map(i=>core.vertex[index[triangle*3+i]]))
      assert.ok(samples>0&&samples<=last)
      assert.ok(vertices.some(v=>!fit.hidden[v]))
      last=samples
    }
  }finally{pose.dispose();fit.dispose()}
})

test('the distant shorts hem clears the bent thigh without masking the lower leg',async()=>{
  const {scene,skeleton,animations}=await motionReference()
  const mixer=new AnimationMixer(scene),{clips}=motionClips(animations,skeleton,'hiker',true)
  const p=generateAppearance(2230721493)
  p.style=humanStyle(p.style,infect(dress(109,p.seed,-1),5))
  p.state.infection=5
  const positions=createMorph(core).set(shapeFor(p,p.state)),body={...rig,positions}
  const pose=new AdaptiveSkeleton(rig,skeleton).fit(positions)
  const fit=fitOutfit(pack,body,p,null,{lod:3})
  try{
    const clip=clips.Crouch_Idle_Loop
    mixer.clipAction(clip).play()
    mixer.setTime(.29*clip.duration)
    pose.follow({ground:true,grip:true})
    pose.root.updateMatrixWorld(true);pose.skeleton.update()
    for(const angle of [0,2.6,-2.6]){
      const row=inspectCoverage({...core,index:core.lods[3]},rig,pose,fit,{width:400,height:588,angle})
      assert.equal(row.leaks,0)
      assert.ok(row.gaps/row.area<.01)
    }
    assert.equal(fit.hidden[4262]+fit.hidden[10893],2)
    assert.equal(fit.hidden[4431]+fit.hidden[11049],0)
    // These two points are still above the hem at level 2. Both
    // short cuts cover them late in a stride. The next row stays free.
    for(const bottom of ['none','shorts'])for(const lod of [0,1,2,3]){
      p.style.bottom=bottom
      fitOutfit(pack,body,p,fit,{lod})
      assert.equal(fit.hidden[4262]+fit.hidden[10893],2)
      assert.equal(fit.hidden[4431]+fit.hidden[11049],0)
      assert.equal(fit.hidden[4415]+fit.hidden[11033],lod>=2?2:0)
    }
  }finally{mixer.stopAllAction();pose.dispose();fit.dispose()}
})

test('a safety vest retains the shirt and projects both reflective bands onto the fitted fabric',()=>{
  wearing({gender:.2,weight:.65},(pose,wear)=>{
    const state=gear('tee','highVis','cargos')
    for(let lod=0;lod<4;lod++){
      const {outfit,geometry}=wear(state,lod)
      assert.equal(outfit.style.topColor,state.items[0].color)
      assert.equal(outfit.style.outer,'none')
      const {color,position,skinWeight}=geometry.attributes
      const surface=new ClothSurface(pose,outfit)
      const bands=new Set()
      let close=0
      for(let i=0;i<position.count;i++){
        let sum=0
        for(let k=0;k<4;k++)sum+=skinWeight.getComponent(i,k)
        assert.ok(Math.abs(sum-1)<1e-6)
        if(color.getZ(i)<.44)continue
        const x=position.getX(i)*1000,y=position.getY(i)*1000
        const hit=surface.hit(x,y)
        if(hit&&Math.abs(hit.depth-position.getZ(i)*1000)<21){
          close++
          bands.add(y>1000*(pose.at.pelvis.bind.y*.7+pose.at.neck_01.bind.y*.3))
        }
      }
      assert.ok(close>6)
      assert.equal(bands.size,2)
    }
    const field=gear('fieldJacket','cargos')
    assert.ok(wear(field).geometry.index.count>300)
    assert.equal(wear(field,2).geometry,undefined)
    assert.equal(wear(gear('tee','jeans')).geometry,undefined)
  })
})

test('closed helmet lids have consistent shading while open headwear retains the hair above its rim',()=>{
  wearing({gender:.37,height:.76},(pose,wear)=>{
    const {cy,upper}=skull(pose.positions)
    for(const id of ['hardHat','flightHelmet'])for(let lod=0;lod<4;lod++){
      const {position,normal}=wear(gear(id),lod).geometry.attributes
      const y=cy+upper*(id==='hardHat'?161:171)
      let lid=0
      for(let i=0;i<position.count;i++){
        if(Math.abs(position.getY(i)*1000-y)>.05)continue
        // The native rings face inward. Three reverses them as a unit on
        // the double-sided shell. A single opposite normal cuts a dark slot.
        assert.ok(normal.getY(i)<-.8,id)
        lid++
      }
      assert.ok(lid>=7)
    }
    const body={...rig,positions:pose.positions},p={style:{...styleDefaults,hat:'cap'},state:stateDefaults}
    let fit
    const height=id=>{
      fit=fitOutfit(pack,body,p,fit,gearCover(gear(id)))
      const {position,hmFibre}=fit.group.getObjectByName('HM08 hair').geometry.attributes
      let top=-Infinity
      for(let i=0;i<position.count;i++)if(hmFibre.getX(i)<=0)top=Math.max(top,position.getY(i))
      return top
    }
    try{
      for(const hair of ['long01','afro01','short02']){
        p.style.hair=hair
        const scalp=pose.positions[3*881+1]
        assert.ok(height('snapback')<scalp)
        assert.ok(height('visorCap')>scalp+.003)
        assert.ok(height('headphones')>scalp+.003)
      }
    }finally{fit?.dispose()}
  })
})

test('football pads hug the jersey on both sides and keep separate shoulder shells at distance',()=>{
  for(const weight of [.14,.94])wearing({gender:weight,weight},(pose,wear)=>{
    const base=pose.at.pelvis.bind.y,span=pose.at.neck_01.bind.y-base
    const arm=pose.at.upperarm_l.bind
    for(let lod=0;lod<4;lod++){
      const {geometry,outfit}=wear(gear('jersey','footballPads'),lod)
      const {position:p}=geometry.attributes,surface=new ClothSurface(pose,outfit)
      const x=arm.x*460,y=1000*(base+span*.67)
      for(const side of [-1,1]){
        const shirt=surface.hit(side*x,y,side)
        const pad=surface.ray(geometry.index.array,side*x,y,side,0,1,2,p.array)
        const clearance=side*(pad.depth-shirt.depth)
        assert.ok(clearance>9&&clearance<49)
        let width=0
        for(let i=0;i<p.count;i++)width=Math.max(width,side*p.getX(i))
        assert.ok(width>arm.x+.025&&width<arm.x+.137)
      }
      assert.ok(geometry.index.count/3<(lod>1?510:1800))
    }
  })
})

test('spare pouches move aside for sewn-on armour pockets and the title belt clears the hip crease',()=>{
  wearing({weight:.82,gender:.6},(pose,wear)=>{
    const base=pose.at.pelvis.bind.y,span=pose.at.neck_01.bind.y-base
    for(let lod=0;lod<4;lod++){
      const single=wear(gear('pouches'),lod).geometry.attributes.position
      assert.ok(single.array.some((x,k)=>k%3===0&&Math.abs(x)<.067))
      for(const plate of ['plateCarrier','heavyPlate']){
        const start=wear(gear(plate),lod).geometry.attributes.position.count
        const p=wear(gear(plate,'pouches'),lod).geometry.attributes.position
        const sides=new Set()
        for(let i=start;i<p.count;i++){
          assert.ok(Math.abs(p.getX(i))>.085)
          sides.add(Math.sign(p.getX(i)))
        }
        assert.equal(sides.size,2)
      }
      const {outfit,geometry}=wear(gear('stringer','trunks','championship'),lod)
      const {position:p}=geometry.attributes,surface=new ClothSurface(pose,outfit)
      for(let i=0;i<p.count;i++){
        const height=(p.getY(i)-base)/span
        assert.ok(height>.032&&height<.211)
      }
      const y=1000*(base+.123*span)
      for(const side of [-1,1]){
        const shirt=surface.hit(0,y,side)
        const belt=surface.ray(geometry.index.array,0,y,side,0,1,2,p.array)
        assert.ok(side*(belt.depth-shirt.depth)>3)
      }
    }
  })
})

test('a loaded pack gathers long hair above the harness and removal restores the loose cut and weights',()=>{
  for(const seed of [364,405]){
    const person=generateAppearance(seed),morph=createMorph(core)
    const body={...rig,morph,positions:morph.set(person.morphs)}
    const top=body.positions[881*3+1],height=top-body.positions[791*3+1]
    for(const hair of ['long01','ponytail01','braid01'])for(const lod of [0,3]){
      Object.assign(person.style,{hair,hairLength:1,hairVolume:.95,hat:'none',brows:'none',lashes:'none',beard:'none',stubble:0})
      const before=JSON.stringify(person)
      let fit
      const wear=state=>{
        fit=fitOutfit(pack,body,person,fit,{lod,...gearCover(state)})
        return fit.group.getObjectByName('HM08 hair').geometry.attributes
      }
      try{
        const loose=wear(blank),original=loose.position.array.slice()
        const packed=wear(gear('daypack'))
        assert.equal(packed.position.count,loose.position.count)
        assert.notDeepEqual(packed.position.array,original)
        let behind=0
        for(let i=0;i<packed.position.count;i++){
          const h=(top-packed.position.getY(i))/height
          assert.ok(h<1.13,[seed,hair,lod,h].join('/'))
          if(h>.62&&packed.position.getZ(i)<body.positions[5320*3+2])behind++
          assert.equal(packed.skinIndex.getX(i),rig.indices[881*4])
          assert.equal(packed.skinWeight.getX(i),1)
        }
        assert.ok(behind>15)
        const restored=wear(blank)
        for(const a of ['position','skinIndex','skinWeight'])assert.deepEqual(restored[a].array,loose[a].array)
        assert.deepEqual(restored.position.array,original)
        assert.equal(JSON.stringify(person),before)
      }finally{fit?.dispose()}
    }
  }
})

test('a pack rests against the upper back on unarmoured builds without leaning through the hip',()=>{
  for(const seed of [364,405,112,2666])wearing(generateAppearance(seed).morphs,(pose,wear)=>{
    const base=pose.at.pelvis.bind.y*1000,span=pose.at.neck_01.bind.y*1000-base
    for(const name of ['daypack','fieldPack','rucksack','expeditionPack','medicPack']){
      const {geometry,outfit}=wear(gear('graphicTee','jeans',name))
      const surface=new ClothSurface(pose,outfit)
      const {position,skinWeight,skinIndex}=geometry.attributes,ids=geometry.index.array,frame=[]
      const lumbar=pose.nodes.indexOf(pose.at.spine_01)
      for(let i=0;i<skinWeight.count;i++)if(skinIndex.getX(i)===lumbar)
        assert.ok(Math.abs(skinWeight.getY(i)-.78)>1e-6,'unseated trim on '+name)
      const rigid=i=>Math.abs(skinWeight.getY(i)-.1)<1e-5
      for(let i=0;i<ids.length;i+=3){
        if(rigid(ids[i])&&rigid(ids[i+1])&&rigid(ids[i+2]))frame.push(ids[i],ids[i+1],ids[i+2])
      }
      let nearest=Infinity
      for(const t of [.12,.20,.32,.48,.56,.64,.72,.8])for(const x of [0,span*.115,-span*.115]){
        const y=base+t*span
        const cloth=surface.hit(x,y,-1)
        const bag=surface.ray(frame,x,y,1,0,1,2,position.array)
        if(!cloth||!bag)continue
        const gap=cloth.depth-bag.depth
        assert.ok(gap>=-3,[seed,name,t,x,gap].join('/'))
        if(t>=.48)nearest=Math.min(nearest,gap)
      }
      assert.ok(nearest<=18,[seed,name,nearest].join('/'))
    }
  })
})

test('both plate carriers sit on the worn garment and leave each arm socket free at every mesh level',()=>{
  for(const seed of [364,405,112])wearing(generateAppearance(seed).morphs,(pose,wear)=>{
    const base=pose.at.pelvis.bind.y*1000,span=pose.at.neck_01.bind.y*1000-base
    const arm=pose.at.upperarm_l.bind.x*1000
    for(let lod=0;lod<4;lod++)for(const shirt of ['tee','fieldJacket'])for(const id of ['plateCarrier','heavyPlate']){
      const {outfit,geometry:g}=wear(gear(shirt,id),lod)
      const cloth=new ClothSurface(pose,outfit),p=g.attributes.position
      for(const s of [-1,1])for(const t of [.58,.69,.765]){
        const y=base+t*span
        // A coat can open down the centre. Measure the two lapels as well.
        const support=Math.max(...[-.26,-.18,0,.18,.26].map(u=>s*cloth.hit(u*arm,y,s)?.depth))
        const gap=s*cloth.ray(g.index.array,0,y,s,0,1,2,p.array)?.depth-support
        assert.ok(gap>7&&gap<54,[id,seed,shirt,lod,s,t,gap].join('/'))
      }
      for(let i=0;i<p.count;i++)if(p.getY(i)*1000>base+.62*span)assert.ok(Math.abs(p.getX(i)*1000)<arm)
      assert.ok(g.index.count/3<(lod>1?365:1230))
    }
  })
})

test('the shoulder webbing of a pack bridges both sides of a shirt, coat or loaded plate',()=>{
  for(const seed of [364,405,112])wearing(generateAppearance(seed).morphs,(pose,wear)=>{
    const base=pose.at.pelvis.bind.y*1000,span=pose.at.neck_01.bind.y*1000-base
    for(const upper of [['tee'],['fieldJacket'],['tee','heavyPlate']])for(const lod of [0,1]){
      const {outfit,geometry:g}=wear(gear(...upper,'daypack'),lod)
      const cloth=new ClothSurface(pose,outfit)
      for(const s of [-1,1]){
        const x=s*pose.at.upperarm_l.bind.x*600,y=base+.88*span
        const z=(cloth.hit(x,y).depth+cloth.hit(x,y,-1).depth)/2
        for(const depth of [z-21,z,z+21]){
          const strap=cloth.ray(g.index.array,x,depth,1,0,2,1,g.attributes.position.array)
          const gap=strap?.depth-cloth.crest(x,depth)?.depth
          assert.ok(gap>(upper.length===2?14:3)&&gap<44,[seed,upper,lod,s,depth,gap].join('/'))
        }
      }
    }
  })
})

test('the rigid pack bears on each carrier with a small gap, independent of the equip order',()=>{
  for(const weight of [.08,.97])wearing({weight,gender:weight},(pose,wear)=>{
    const base=pose.at.pelvis.bind.y,span=pose.at.neck_01.bind.y-base
    for(const id of ['vest','plateCarrier','heavyPlate']){
      const n=wear(gear(id)).geometry.attributes.position.count
      const {geometry}=wear(gear('daypack',id))
      const {position:p,skinWeight:w}=geometry.attributes
      let front=-Infinity,rear=Infinity
      for(let i=0;i<p.count;i++){
        const y=(p.getY(i)-base)/span
        if(y<.24||y>.84||Math.abs(p.getX(i))>span*.255)continue
        if(i<n)rear=Math.min(rear,p.getZ(i))
        else if(Math.abs(w.getY(i)-.1)<1e-5)front=Math.max(front,p.getZ(i))
      }
      assert.ok(rear-front>.001&&rear-front<.009,id)
      assert.deepEqual(wear(gear(id,'daypack')).geometry.attributes.position.array,p.array)
    }
  })
})

test('the ridged camera back contacts a shirt and rides above an armoured chest',()=>{
  wearing({muscle:.76},(pose,wear)=>{
    const {outfit,geometry}=wear(gear('tee','bodyCam'))
    const p=geometry.attributes.position
    const centroid=(points,start)=>[0,1,2].map(axis=>{
      let value=0
      for(let k=start;k<start+4;k++)value+=points.getComponent(k,axis)*250
      return value
    })
    const [x,y,z]=centroid(p,0)
    const hit=new ClothSurface(pose,outfit).hit(x,y)
    assert.ok(z-hit.depth>0&&z-hit.depth<5)
    const q=wear(gear('tee','bodyCam','plateCarrier')).geometry.attributes.position
    assert.ok(centroid(q,q.count-p.count)[2]>z+15)
  })
})

test('all shield components share the left forearm, with the grip close to the limb',()=>{
  wearing({height:.91,muscle:.55},(pose,wear)=>{
    const arm=pose.at.lowerarm_l,axis=pose.at.hand_l.bind.clone().sub(arm.bind).normalize()
    const q=arm.bind.clone()
    for(const id of ['riotShield','roundShield','heaterShield']){
      const {position:p,skinIndex,skinWeight}=wear(gear(id)).geometry.attributes
      let gap=Infinity
      for(let i=0;i<p.count;i++){
        assert.equal(skinIndex.getX(i),pose.nodes.indexOf(arm))
        assert.equal(skinWeight.getX(i),1)
        q.fromBufferAttribute(p,i).sub(arm.bind)
        gap=Math.min(gap,q.addScaledVector(axis,-q.dot(axis)).length())
      }
      assert.ok(gap<.035)
    }
  })
})

test('the surgical mask clears the nose while optical frames stay close to the bridge',()=>{
  wearing({gender:.2,height:.36},(pose,wear)=>{
    const {cy,cz,depth}=skull(pose.positions)
    for(const id of ['surgicalMask','spectacles']){
      const {position:p}=wear(gear(id)).geometry.attributes
      let reach=-Infinity
      for(let i=0;i<p.count;i++){
        if(Math.abs(p.getX(i))>.015||Math.abs(p.getY(i)*1000-cy)>52)continue
        reach=Math.max(reach,(p.getZ(i)*1000-cz)/depth)
      }
      const gap=reach-111.5
      assert.ok(id==='spectacles'?gap>-13&&gap<4:gap>4&&gap<22)
    }
  })
})

test('every non-fabric accessory in the wearable catalogue reaches an equipment pattern',()=>{
  const separate=new Set(['undershirt','shirt','midlayer','jacket','coat','underwear','trousers',
    'shorts','skirt','dress','socks','footwear','suit','costume'])
  for(const [id,{slot}] of Object.entries(garments)){
    assert.equal(gearItems({items:[{id}]}).length,separate.has(slot)?0:1,id)
  }
})

test('all accessory patterns produce a single finite draw on the adapted skin',()=>{
  const pose=poseFor({weight:.71}),outfit=outfitFor(pose.positions)
  let layer,count=0
  try{
    for(const [id] of Object.entries(garments)){
      if(!gearItems({items:[{id}]}).length)continue
      const state=gear(id)
      layer=fitGear(pose,state,layer,{core,rig,outfit})
      assert.equal(layer.group.children.length,1,id)
      const mesh=layer.group.children[0],g=mesh.geometry,a=g.attributes
      assert.equal(mesh.skeleton,pose.skeleton)
      assert.ok(g.index.count>0&&g.index.array.every(i=>i<a.position.count),id)
      assert.ok(a.position.array.every(v=>Number.isFinite(v)&&Math.abs(v)<2.5),id)
      assert.ok(a.normal.array.every(Number.isFinite),id)
      const w=a.skinWeight.array,b=a.skinIndex.array
      for(let i=0;i<w.length;i+=4){
        assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<1e-6,id)
        for(let j=i;j<i+4;j++)assert.ok(w[j]>=0&&w[j]<=1&&(!w[j]||b[j]>0&&b[j]<rig.joints.length),id)
      }
      count++
    }
    assert.ok(count>=217)
  }finally{layer?.dispose();outfit.dispose();pose.dispose()}
})

test('the wardrobe and borrowed helmet resolve headgear without mutating a save or adding a second helmet',()=>{
  const state=gear('snapback','spectacles','surgicalMask','daypack','tee')
  const before=JSON.stringify(state)
  assert.deepEqual(gearItems(state,'open').map(g=>g.id),['spectacles','surgicalMask','daypack'])
  assert.deepEqual(gearItems(state,'closed').map(g=>g.id),['daypack'])
  assert.deepEqual(gearCover(state),{headwear:true,helmet:false,backpack:true,faceCover:true,fullFace:false})
  const face=gearCover(state,'closed')
  assert.ok(face.fullFace&&face.helmet)
  const pose=poseFor({gender:.1,height:.3})
  const outfit=outfitFor(pose.positions,face)
  assert.deepEqual(outfit.group.children.map(m=>m.name),['HM08 cloth'])
  assert.equal(JSON.stringify(state),before)
  assert.equal(gearItems(dress(1,321,-1)).length,0)
  outfit.dispose();pose.dispose()
})

test('right glove follows deformed fingers and the bare hand returns when it is removed',()=>{
  const pose=poseFor({gender:.1,height:.9}),outfit=outfitFor(pose.positions)
  const state=equip(blank,'medicalGloves',{side:'right'})
  const kit=fitGear(pose,state,null,{core,rig,outfit})
  const mesh=kit.group.children[0],a=mesh.geometry.attributes
  assert.ok(kit.hidden.some(i=>i))
  for(const [i,flag] of kit.hidden.entries())if(flag)assert.ok(pose.positions[3*i]<0)
  const indexFinger=pose.nodes.indexOf(pose.at.index_02_r)
  assert.ok(a.skinIndex.array.includes(indexFinger))
  const bind=pose.skeleton.boneInverses.map(m=>m.clone())
  let drops=0
  mesh.geometry.addEventListener('dispose',()=>drops++)
  fitGear(pose,blank,kit,{core,rig,outfit})
  assert.equal(drops,1);assert.ok(!kit.hidden.some(i=>i))
  assert.deepEqual(pose.skeleton.boneInverses,bind)
  assert.equal(kit.group.children.length,0)
  kit.dispose();outfit.dispose();pose.dispose()
})

test('glove shells decimate with the hands and retain the fingertips and covered triangles',()=>{
  const pose=poseFor({height:.62,weight:.72}),outfit=outfitFor(pose.positions)
  const state=gear('workGloves')
  let layer,previous=Infinity
  try{
    for(let lod=0;lod<4;lod++){
      layer=fitGear(pose,state,layer,{core,rig,outfit,lod})
      const garment=layer.group.children[0].geometry
      const fingers=new Set(),{skinIndex,position}=garment.attributes
      for(let i=0;i<position.count;i++){
        const name=pose.nodes[skinIndex.getX(i)].name
        if(/^(index|ring|middle|thumb|pinky)_/.test(name))fingers.add(name)
      }
      assert.ok(fingers.size>=(lod===3?20:30))
      let hidden=0
      const surface=core.lods[lod]
      for(let k=0;k<surface.length;k+=3){
        if(layer.hidden[core.vertex[surface[k]]]&&layer.hidden[core.vertex[surface[k+1]]]&&
          layer.hidden[core.vertex[surface[k+2]]])hidden++
      }
      const count=garment.index.count/3
      assert.ok(hidden>0&&count>=hidden)
      assert.ok(count<previous*.58)
      previous=count
    }
  }finally{layer?.dispose();outfit.dispose();pose.dispose()}
})

test('changing skull width and chest measurements moves equipment and preserves explicit blood preferences',()=>{
  const state=equip(blank,'plateCarrier',{condition:{blood:.8}})
  const suit=equip(state,'hardHat'),morph=createMorph(core)
  const pose=poseFor({weight:0,gender:.08,height:.07}),outfit=outfitFor(pose.positions)
  const kit=fitGear(pose,suit,null,{core,rig,outfit})
  const mesh=kit.group.children[0]
  const a=mesh.geometry.attributes
  pose.fit(morph.set({gender:.96,height:.88,weight:.9,muscle:.97}))
  fitGear(pose,suit,kit,{core,rig,blood:false,outfit})
  const b=mesh.geometry.attributes
  assert.notDeepEqual(a.position.array,b.position.array)
  assert.notDeepEqual(a.color.array,b.color.array)
  kit.dispose();outfit.dispose();pose.dispose()
})

test('coverage rejects missing camera angles and invalid pose inputs before fitting',async()=>{
  for(const options of [{angles:[0]},{angles:[0,1,2,NaN]},{phase:1.1},{width:0},{height:1.2},{people:[]},{people:[-1]}]){
    await assert.rejects(auditOutfits(options),/Invalid coverage/)
  }
})

test('reduced hems retain overlap late in the stride and leave both lower legs clear',async()=>{
  const {people}=coverageCases[1]
  for(const bottom of ['shorts','none'])for(const lod of [2,3]){
    const rows=await auditOutfits({...coverageCases[1],bottom,lod,trace:true})
    assert.equal(rows.length,people.length*4)
    assert.equal(rows[0].seed,people[0])
    assert.equal(rows[3].angle,2.7)
    for(const row of rows){
      assert.equal(row.leaks,0,JSON.stringify(row))
      assert.ok(row.gaps/row.area<.012)
    }
  }
})

test('simplified trousers, vest and short hems cover their panels without cutting holes at the cuffs',async()=>{
  for(const [lod,bottom,seeds] of [[3,'pants',7],[2,'pants',7],[3,'none',5],[3,'shorts',9],[0,'shorts',3]]){
    const rows=await auditOutfits({seeds,lod,bottom,trace:true})
    assert.equal(rows.length,seeds*4)
    for(const row of rows){
      const why=JSON.stringify({lod,bottom,...row})
      assert.equal(row.leaks,0,why)
      assert.ok(row.gaps/row.area<.012,why)
    }
  }
})

test('clothed projections cover torso and thighs through standing, running and crouching',async()=>{
  const rows=await auditOutfits({seeds:5,gear:true})
  assert.equal(rows.length,20)
  for(const {gaps,leaks,area} of rows){
    assert.ok(area>8000)
    assert.equal(leaks,0)
    // A posed heel can differ from the covered ankle inside the shoe.
    assert.ok(gaps/area<.012)
  }
})
