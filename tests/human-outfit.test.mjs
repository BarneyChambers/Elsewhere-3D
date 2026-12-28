import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import sharp from 'sharp'
import {DataTexture,ShaderLib} from 'three'
import {decodeCore,createMorph} from '../src/human/core.js'
import {ClothSurface} from '../src/human/gear-surface.js'
import {decodeRig} from '../src/human/rig.js'
import {decodeOutfit,fitOutfit} from '../src/human/outfit.js'
import {parseOutfit,bodyCount} from '../src/human/outfit-pack.js'
import {transferWeights,outfitLayers,writeFit} from '../src/human/outfit-fit.js'
import {outfitDetail} from '../src/human/outfit-lod.js'
import {generateAppearance,styleOptions,styleDefaults,stateDefaults} from '../Elsewhere/characters/appearance.js'
import {parseBinding} from '../tools/human/outfit-geometry.mjs'
import {patterns} from '../src/wardrobe/catalogue.js'

const file=id=>readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url))
const read=id=>new Uint8Array(gunzipSync(file(id)))
const provenance=JSON.parse(readFileSync(new URL('../tools/human/outfit-sources.json',import.meta.url)))
const outfit=read('outfit'),core=decodeCore(read('core')),rig=decodeRig(read('rig'))
const person=()=>({morphs:{},style:{...styleDefaults},state:{...stateDefaults}})
const pack=await decodeOutfit(outfit,async(bytes,name)=>{
  const {data,info}=await sharp(bytes).ensureAlpha().raw().toBuffer({resolveWithObject:true})
  assert.equal(info.channels,4)
  const map=new DataTexture(new Uint8Array(data),info.width,info.height)
  map.name=name
  return map
})

test('fitted inventory has traceable CC0 assets, bounded WebP sheets and matching schema choices',()=>{
  assert.equal(provenance.packed.sha256,createHash('sha256').update(file('outfit')).digest('hex'))
  assert.ok(provenance.packed.size<3*1024**2)
  assert.equal(provenance.base.sha256.length,64)
  assert.ok(Object.keys(provenance.files).length>120)
  for(const item of Object.values(pack.items)){
    const record=provenance.pieces[item.id]
    assert.equal(record.indices,item.index.length)
    if(record.asset!=='HM08')assert.equal(provenance.assets[record.asset].license,'CC0')
    assert.ok(item.index.length>0&&item.vertices>0)
    assert.ok(pack.maps[item.map].image.width<=2048)
  }
  for(const [slot,choices] of Object.entries(styleOptions)){
    if(slot==='beard')continue
    for(const id of choices)if(id!=='none')assert.equal(pack.items[id]?.slot,slot,id)
  }
  assert.notEqual(pack.skinFor({morphs:{age:65,gender:1}}),pack.skin)
})

test('malformed archives, bindings and skeletons fail before the scene is mutated',async()=>{
  for(const input of [outfit.slice(0,15),outfit.slice(0,-2),new Uint8Array(20),new Uint8Array([...outfit.slice(0,7),255])])
    assert.throws(()=>parseOutfit(input))
  const damaged=Buffer.from(outfit)
  const key=damaged.indexOf('"oldFemale"')
  assert.ok(key>8)
  damaged.write('"badFemale"',key)
  assert.throws(()=>parseOutfit(damaged),/skin map/)
  const odd=new Uint8Array(outfit.length+1);odd.set(outfit,1)
  assert.equal(parseOutfit(odd.subarray(1)).items.eyes.map,'eyes')
  assert.throws(()=>parseBinding('basemesh other\nverts 0\n0',1))
  const source='basemesh hm08\nx_scale 0 1 1\ny_scale 0 1 1\nz_scale 0 1 1\nverts 0\n'
  assert.throws(()=>parseBinding(source+'0 1 2 1 1 1 0 0 0',1))
  assert.deepEqual(parseBinding(source+'0\ndelete_verts\n1 - 3 5',1).hide,[1,2,3,5])
  assert.throws(()=>fitOutfit(pack,{positions:core.base,indices:rig.indices},person()))
  assert.throws(()=>fitOutfit(pack,{positions:new Float32Array(3)},person()))
  let releases=0
  await assert.rejects(decodeOutfit(outfit,async(_,name)=>{
    if(name==='cloth')throw Error('decode failed')
    return {dispose(){releases++}}
  }),/decode failed/)
  assert.equal(releases,Object.keys(pack.maps).length-1)
})

test('per-level lining metadata is ordered, bounded and separate from the common mask',()=>{
  const {shorts,briefs,skirt}=pack.items
  for(const item of [shorts,briefs,skirt]){
    assert.equal(item.lodMasks.length,4)
    for(const mask of item.lodMasks){
      for(const id of mask)assert.ok(id<bodyCount&&!item.mask.includes(id))
    }
  }
  assert.ok(shorts.lodMasks[3].includes(4415))
  assert.ok(!shorts.lodMasks[0].includes(4415))
  const bad=outfit.slice()
  const old=new TextEncoder().encode('"lodMasks":[[4262,')
  const start=Buffer.from(bad).indexOf(old)
  assert.ok(start>0)
  // A duplicate point must fail the ordered-mask check before fitting.
  bad.set(new TextEncoder().encode('4402'),start+old.length-5)
  assert.throws(()=>parseOutfit(bad),/LOD mask/)
})

test('trousers conceal the shin through the calf and leave the ankle outside the mask',()=>{
  const mask=new Set(pack.items.pants.mask)
  for(let i=0;i<bodyCount;i++){
    const y=core.base[3*i+1]
    if(y<-.50&&y>-.64)assert.ok(mask.has(i),'missed shin vertex '+i)
    if(y<-.72)assert.ok(!mask.has(i),'masked the foot at '+i)
  }
  for(const id of ['shorts','briefs','skirt'])for(const i of pack.items[id].mask)assert.ok(core.base[3*i+1]>-.35)
})

test('every helper binding retains a normalized four-joint skin on both full and surface-only rigs',()=>{
  for(const item of Object.values(pack.items)){
    const skin=pack.binding(item,rig)
    assert.equal(skin,pack.binding(item,rig))
    for(let i=0;i<skin.weights.length;i+=4){
      const {weights:w}=skin
      assert.ok(Math.abs(w[i]+w[i+1]+w[i+2]+w[i+3]-1)<1e-6)
    }
    assert.ok(skin.weights.every(w=>w>=0&&w<=1))
    assert.ok(skin.indices.every(i=>i<rig.joints.length))
  }
  const reduced={indices:rig.indices.subarray(0,4*bodyCount),weights:rig.weights.subarray(0,4*bodyCount)}
  assert.ok(transferWeights(pack.anchors,pack.items.jacket,reduced).weights.every(Number.isFinite))
})

test('outfit refits share textures and reuse geometry, with mandatory opaque layers and complete disposal',()=>{
  const morph=createMorph(core),body={...rig,positions:morph.positions},p=person()
  const fit=fitOutfit(pack,body,p),cloth=fit.group.getObjectByName('HM08 cloth')
  assert.equal(fit.group.children.length,4)
  assert.ok(fit.group.children.every(m=>m.isSkinnedMesh))
  assert.equal(cloth.material.map,pack.maps.cloth)
  const original=cloth.geometry.attributes.position.array.slice(),sole=fit.soleY
  body.positions=morph.set({height:1,weight:.93,gender:.97})
  fitOutfit(pack,body,p,fit)
  assert.equal(fit.group.getObjectByName('HM08 cloth'),cloth)
  assert.notEqual(fit.soleY,sole)
  assert.notDeepEqual(cloth.geometry.attributes.position.array,original)
  let drops=0
  cloth.geometry.addEventListener('dispose',()=>drops++)
  p.style.top=p.style.bottom=p.style.feet='none'
  fitOutfit(pack,body,p,fit)
  const underwear=fit.group.getObjectByName('HM08 cloth')
  assert.equal(drops,1)
  assert.equal(fit.soleY,Infinity)
  assert.equal(underwear.material.transparent,false)
  assert.equal(underwear.geometry.index.count,pack.items.undershirt.index.length+pack.items.briefs.index.length)
  for(const v of pack.items.briefs.mask)assert.equal(fit.hidden[v],1)
  for(const v of pack.items.undershirt.mask)assert.equal(fit.hidden[v],1)
  const odd=outfitLayers(pack,{top:'hair',bottom:'eyes'},{})
  assert.deepEqual(odd.layers.cloth.map(p=>p.id),['undershirt','briefs'])
  fit.dispose()
  assert.equal(fit.group.children.length,0)
})

test('all fabric prints follow their own panels and preserve the shared material',()=>{
  const p=person(),body={positions:core.base}
  Object.assign(p.style,{outer:'jacket',bottom:'shorts',feet:'boots',hat:'cap',
    topPattern:'check',bottomPattern:'digital',feetPattern:'desert',hatPattern:'tartan'})
  const fit=fitOutfit(pack,body,p)
  const mesh=fit.group.getObjectByName('HM08 cloth')
  const {hmMotif}=mesh.geometry.attributes
  const {jacket,shorts,boots}=pack.items
  for(const [index,pattern] of patterns.entries()){
    p.style.outerPattern=pattern
    fitOutfit(pack,body,p,fit)
    assert.equal(mesh.geometry.attributes.hmMotif,hmMotif)
    for(let i=0;i<jacket.vertices;i++)assert.equal(hmMotif.getX(i),jacket.zone[i]?patterns.indexOf('check'):index)
    assert.equal(hmMotif.getX(jacket.vertices),patterns.indexOf('digital'))
    assert.equal(hmMotif.getX(jacket.vertices+shorts.vertices),patterns.indexOf('desert'))
    assert.equal(hmMotif.getX(jacket.vertices+shorts.vertices+boots.vertices),patterns.indexOf('tartan'))
  }
  fit.dispose()
})

test('gaze, blinking, speech, damage and hair controls layer over permanent identity',()=>{
  const p=person(),body={positions:core.base},fit=fitOutfit(pack,body,p)
  const mesh=n=>fit.group.getObjectByName('HM08 '+n)
  const data=n=>mesh(n).geometry.attributes.position.array
  const hair=data('hair').slice(),mouth=data('mouth').slice(),bodyCopy=body.positions.slice()
  const indirect=mesh('mouth').material.color.r
  fit.gaze(.75,-.1,.98,.63)
  assert.ok(mesh('mouth').material.color.r>indirect+.35)
  assert.notDeepEqual(hair,data('hair'))
  assert.notDeepEqual(mouth,data('mouth'))
  assert.ok(mesh('eyes').material.userData.focus.x>0)
  assert.equal(mesh('eyes').material.userData.exposure.y,.98)
  fit.gaze()
  assert.equal(mesh('eyes').material.userData.exposure.y,0)
  assert.equal(mesh('mouth').material.color.r,indirect)
  assert.deepEqual(hair,data('hair'));assert.deepEqual(mouth,data('mouth'))
  fit.weather({...stateDefaults,infection:5,blood:.5,wetness:1})
  assert.equal(mesh('eyes').material.userData.exposure.x,1)
  assert.equal(mesh('cloth').material.userData.exposure.z,.5)
  assert.ok(mesh('cloth').material.roughness<.5)
  p.style.hairVolume=.89
  fitOutfit(pack,body,p,fit)
  assert.notDeepEqual(hair,data('hair'))
  assert.deepEqual(body.positions,bodyCopy)
  for(const mesh of fit.group.children){
    const shader={...ShaderLib.standard,uniforms:{}}
    mesh.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.focus.value,mesh.material.userData.focus)
    assert.match(shader.fragmentShader,/uniform vec4 focus/)
  }
  fit.dispose()
})

test('distinct morphs, outfit choices, hats and distant simplifications maintain finite, indexed geometry',()=>{
  const morph=createMorph(core),body={positions:morph.positions},fitted=fitOutfit(pack,body,person())
  for(let i=0;i<28;i++){
    const who=generateAppearance(i+310)
    for(const [slot,opts] of Object.entries(styleOptions))who.style[slot]=opts[i%opts.length]
    body.positions=morph.set({...who.morphs,height:i%3/2,muscle:(i%7)/6,weight:1-i%4/3})
    fitOutfit(pack,body,who,fitted,{lod:i<14?0:i%4,helmet:i===15})
    for(const m of fitted.group.children){
      const {attributes:a,index}=m.geometry
      assert.ok(a.position.array.every(x=>Number.isFinite(x)&&Math.abs(x)<2),m.name)
      assert.ok(a.normal.array.every(Number.isFinite),m.name)
      assert.ok(index.array.every(v=>v<a.position.count))
    }
  }
  fitOutfit(pack,body,person(),fitted,{lod:3,helmet:true,fullFace:true,faceCover:true})
  assert.equal(fitted.group.children.length,1)
  fitted.dispose()
})

test('four detail levels retain both eyes and brows, reuse refits and compact skin bindings',()=>{
  for(const item of Object.values(pack.items)){
    if(['beard','lashes','mouth'].includes(item.slot))continue
    assert.equal(item.lods.length,4,item.id)
    let last=item.vertices
    for(let lod=1;lod<=3;lod++){
      const cut=outfitDetail(item,lod)
      assert.equal(cut,outfitDetail(item,lod))
      assert.ok(cut.vertices<=last,item.id)
      assert.equal(new Set(cut.index).size,cut.vertices)
      assert.equal(cut.mask,item.mask)
      assert.equal(cut.index.length,item.lods[lod].length)
      assert.equal(cut.uv.length,cut.vertices*2)
      assert.equal(cut.delta.length,cut.vertices*3)
      assert.equal(pack.binding(cut,rig).weights.length,cut.vertices*4)
      if(item.id==='eyes')assert.equal(new Set(cut.zone).size,2)
      last=cut.vertices
    }
  }
  const body={...rig,positions:core.base},p=person(),fit=fitOutfit(pack,body,p)
  const count=()=>fit.group.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
  const start=count(),sole=fit.soleY
  let previous=start
  for(let lod=1;lod<=3;lod++){
    fitOutfit(pack,body,p,fit,{lod})
    const total=count(),hair=fit.group.getObjectByName('HM08 hair').geometry.attributes
    assert.ok(total<previous)
    assert.ok(fit.group.getObjectByName('HM08 eyes'))
    assert.ok(hair.hmFibre.array.some((v,i)=>i%2===0&&v===1))
    assert.ok(Math.abs(sole-fit.soleY)<.005)
    previous=total
  }
  assert.ok(previous<start*.08)
  fitOutfit(pack,body,p,fit,{lod:0})
  assert.equal(count(),start)
  fit.dispose()
})

test('stale growth cannot add beard geometry to a clean shave at any detail level',()=>{
  const p=person()
  p.state.beardGrowth=1
  for(let lod=0;lod<4;lod++){
    const cut=()=>outfitLayers(pack,p.style,p.state,{lod})
    Object.assign(p.style,{beard:'none',stubble:0})
    assert.equal(cut().beard,'none')
    assert.ok(!cut().layers.hair.some(item=>item.slot==='beard'))
    p.style.stubble=.12
    assert.equal(cut().beard,'stubble')
    assert.ok(cut().layers.hair.some(item=>item.slot==='beard'))
    Object.assign(p.style,{beard:'goatee',stubble:0})
    assert.equal(cut().beard,'goatee')
  }
})

test('beard shapes select complete cards and the skirt always carries a fitted opaque lining',()=>{
  const master=pack.items.beard
  const small=outfitDetail(master,0,'moustache')
  assert.ok(small.vertices<master.vertices/2&&small.vertices>16)
  assert.ok(small.zone.every(v=>v===2))
  for(let lod=0;lod<4;lod++){
    const {layers}=outfitLayers(pack,{...styleDefaults,beard:'goatee',bottom:'skirt'},{},{lod})
    const beard=layers.hair.find(p=>p.slot==='beard')
    assert.ok(beard.zone.every(v=>v===2||v===3))
    assert.equal(beard.index.length/6,beard.vertices/4)
    const under=layers.cloth.findIndex(p=>p.id==='briefs')
    assert.ok(under>0&&layers.cloth[under+1].id==='skirt')
  }
})

test('beard layers share animated roots, soften the centre part and precede the temple fringe',()=>{
  const p=person(),body={positions:core.base}
  Object.assign(p.style,{hair:'short02',beard:'full'})
  for(let lod=0;lod<4;lod++){
    const {layers}=outfitLayers(pack,p.style,p.state,{lod})
    assert.equal(layers.hair[0].slot,'beard')
    assert.equal(layers.hair.at(-1).slot,'hair')
    const {ref,blend,zone,vertices}=layers.hair[0]
    assert.equal(new Set(zone).size,4)
    for(let i=0;i<vertices;i+=4)for(let k=1;k<4;k++){
      for(let j=0;j<3;j++)assert.equal(ref[3*i+j],ref[3*(i+k)+j])
      for(let j=0;j<2;j++)assert.equal(blend[2*i+j],blend[2*(i+k)+j])
    }
  }
  const fit=fitOutfit(pack,body,p)
  try{
    const batch=fit.group.getObjectByName('HM08 hair').geometry
    const {position}=batch.attributes
    let roots=0,lean=0
    const {zone}=pack.items.beard
    for(let i=0;i<zone.length;i+=4){
      if(zone[i]!==2)continue
      const x=position.getX(i)+position.getX(i+1)
      if(Math.abs(x)>.012)continue
      const dx=position.getX(i+2)+position.getX(i+3)-x
      const dy=position.getY(i+2)-position.getY(i)
      lean+=Math.abs(dx/(2*dy))
      roots++
    }
    assert.ok(roots>12&&lean/roots<.4)
    const width=()=>Math.hypot(...[0,1,2].map(d=>position.getComponent(1,d)-position.getComponent(0,d)))
    const long=width()
    p.style.beard='stubble'
    fitOutfit(pack,body,p,fit)
    const cropped=fit.group.getObjectByName('HM08 hair').geometry.attributes.position
    const short=Math.hypot(...[0,1,2].map(d=>cropped.getComponent(1,d)-cropped.getComponent(0,d)))
    assert.ok(short<long*.58)
  }finally{fit.dispose()}
})

test('curl foundations reach the temples at every detail level while outer wisps stay light',()=>{
  const p=person(),base=core.base
  const top=base[881*3+1],height=top-base[791*3+1],depth=(base[962*3+2]+base[5320*3+2])*.5
  p.style.hair='afro01'
  for(let lod=0;lod<4;lod++)for(const hairVolume of [0,1]){
    p.style.hairVolume=hairVolume
    const item=outfitLayers(pack,p.style,p.state,{lod}).layers.hair.at(-1)
    const fit=fitOutfit(pack,{positions:base},p,null,{lod})
    try{
      const {position,hmFibre}=fit.group.getObjectByName('HM08 hair').geometry.attributes
      const start=hmFibre.count-item.vertices
      let roots=0,wisps=0
      for(let i=start;i<hmFibre.count;i++){
        const layer=item.zone[i-start]>>6
        if(layer!==1&&layer!==2)continue
        const z=position.getZ(i)-depth,h=(top-position.getY(i))/height
        const x=Math.abs(position.getX(i))
        if(h<=.2||h>=.41||x<=.025||z<=.25*height)continue
        const radius=Math.hypot(x,z)/height
        assert.ok(radius>.32&&radius<.38)
        assert.ok(hmFibre.getX(i)<-1.5)
        if(layer===1){
          assert.ok(hmFibre.getY(i)>1.3)
          roots|=position.getX(i)>0?1:2
        }else{
          assert.ok(hmFibre.getY(i)<.2)
          wisps|=position.getX(i)>0?1:2
        }
      }
      assert.equal(roots,3,'inner cap on both temples at level '+lod+' volume '+hairVolume)
      assert.equal(wisps,3,'outer locks on both temples at level '+lod+' volume '+hairVolume)
    }finally{fit.dispose()}
  }
})

test('short side locks taper in at the ears throughout the volume control',()=>{
  const hair=pack.items.short02,points=new Float32Array(hair.vertices*3),p=core.base
  const top=p[881*3+1],height=top-p[791*3+1],depth=(p[962*3+2]+p[5320*3+2])*.5
  let previous=0
  for(const hairVolume of [0,.67,1]){
    writeFit(points,0,hair,p,{...styleDefaults,hairVolume},stateDefaults,{hat:false,lod:0})
    let temple=0,tip=0
    for(let i=0;i<points.length;i+=3){
      const h=(top-points[i+1])/height,x=Math.abs(points[i])/height
      if(h<=.356||h>.55||points[i+2]<depth-.02*height)continue
      if(h<.465)temple=Math.max(x,temple)
      else tip=Math.max(x,tip)
    }
    assert.ok(temple>previous&&temple<.39)
    assert.ok(tip>.3&&tip<temple-.02)
    previous=temple
  }
})

// Intersect the triangles with a plane parallel to the hat band. A cut
// can fit at its vertices and still poke through on an edge between them.
function outline(item,p,y){
  const bounds=new Float64Array(8).fill(-Infinity)
  const ix=item.index
  for(let i=0;i<ix.length;i++){
    const a=ix[i]*3,b=ix[i%3===2?i-2:i+1]*3
    if((p[a+1]<y)===(p[b+1]<y))continue
    const t=(y-p[a+1])/(p[b+1]-p[a+1])
    const x=p[a]+(p[b]-p[a])*t,z=p[a+2]+(p[b+2]-p[a+2])*t
    for(let k=0;k<8;k++){
      const yaw=k*Math.PI/4
      bounds[k]=Math.max(bounds[k],x*Math.cos(yaw)+z*Math.sin(yaw))
    }
  }
  return bounds
}

test('cropped and tied hair cover the back of the skull at minimum volume on each mesh',()=>{
  const morph=createMorph(core),ray=new ClothSurface()
  for(const lod of [0,1,2,3]){
    const body=core.lods[lod].map(i=>core.vertex[i])
    for(const seed of [364,405,712,7704,6205,125]){
      const p=morph.set(generateAppearance(seed).morphs),top=p[881*3+1],height=top-p[791*3+1]
      const mid=(p[5399*3]+p[11998*3])*.5
      for(const hair of styleOptions.hair)if(hair!=='none'){
        const style={...styleDefaults,hair,hat:'none',hairLength:0,hairVolume:0}
        const cut=outfitLayers(pack,style,stateDefaults,{lod,backpack:true})
        const part=cut.layers.hair.at(-1),locks=new Float32Array(part.vertices*3)
        writeFit(locks,0,part,p,style,stateDefaults,cut)
        for(const h of [.14,.26,.375,.48])for(const side of [-.24,-.18,-.115,0,.115,.18,.24]){
          const x=(mid+side*height)*1000,y=(top-h*height)*1000
          const scalp=ray.ray(body,x,y,-1,0,1,2,p)
          if(!scalp)continue
          const outer=ray.ray(part.index,x,y,-1,0,1,2,locks)
          assert.ok(outer&&outer.depth<scalp.depth,[lod,seed,hair,h,side,outer?.depth,scalp.depth].join('/'))
        }
      }
    }
  }
})

test('hair clears the actual hat crown from eight angles and leaves the hanging ends free',()=>{
  const morph=createMorph(core)
  for(const [seed,profile] of [[4108770126,'Medic'],[1090324395,'Civilian'],[3209052962,'Athlete'],[3824906576,'Soldier']]){
    const {morphs,style}=generateAppearance(seed,profile),p=morph.set(morphs)
    const top=p[881*3+1],height=top-p[791*3+1]
    for(let lod=0;lod<4;lod++)for(const hairVolume of [0,1]){
      style.hairVolume=hairVolume
      const cut=outfitLayers(pack,style,stateDefaults,{lod})
      const hair=cut.layers.hair.at(-1),hat=cut.layers.cloth.at(-1)
      assert.equal(hat.slot,'hat')
      const fit=(item,c=cut)=>{
        const points=new Float32Array(item.vertices*3)
        writeFit(points,0,item,p,style,stateDefaults,c)
        return points
      }
      const locks=fit(hair),cover=fit(hat)
      for(const h of [.12,.16,.20,.225]){
        const y=top-height*h
        const outside=outline(hat,cover,y),inside=outline(hair,locks,y)
        assert.ok(outside.every(Number.isFinite))
        for(let i=0;i<8;i++)assert.ok(inside[i]<outside[i],
          [seed,hat.id,hair.id,'LOD',lod,'volume',hairVolume,'at',h,i*45,'degrees',
            Math.round((inside[i]-outside[i])*1000),'mm exposed'].join(' '))
      }
      if(lod===0){
        const free=fit(hair,{...cut,hat:false})
        for(let j=0;j<free.length;j+=3){
          if(free[j+1]>top-height*.76)continue
          for(let i=j;i<j+3;i++)assert.equal(locks[i],free[i])
        }
      }
    }
  }
})

test('baseball peak projects beyond the fedora, the shirt reaches the elbows and distant hair keeps its crown',()=>{
  const style={...styleDefaults,hair:'ponytail01',outer:'none',feet:'none',bottom:'pants'}
  const extent=(changes,slot,axis)=>{
    const p={style:{...style,...changes},state:stateDefaults}
    const part=outfitLayers(pack,p.style,p.state).layers.cloth.find(item=>item.slot===slot)
    const fit=fitOutfit(pack,{positions:core.base},p)
    const a=fit.group.children[0].geometry.attributes.position
    const start=slot==='top'?0:a.count-part.vertices
    let max=0
    for(let i=start;i<start+part.vertices;i++)max=Math.max(max,Math.abs(a.array[i*3+axis]))
    fit.dispose()
    return max
  }
  assert.ok(extent({hat:'cap'},'hat',2)>extent({hat:'fedora'},'hat',2)+.018)
  assert.ok(extent({top:'shirt'},'top',0)>extent({top:'vest'},'top',0)+.06)
  const p={style,state:stateDefaults}
  const fit=fitOutfit(pack,{positions:core.base},p,null,{lod:3})
  const hair=fit.group.getObjectByName('HM08 hair').geometry.attributes
  let front=0
  for(let i=0;i<hair.position.count;i++)if(hair.hmFibre.getX(i)<=0&&
    hair.position.getY(i)>.76&&hair.position.getZ(i)>.102)front++
  assert.ok(front>20)
  fit.dispose()
})

test('the baseball brim is sewn to both edges of the headband, forming one continuous shell',()=>{
  const {index,vertices}=pack.items.cap
  const graph=Array.from({length:vertices},()=>new Set()),edges=new Map()
  for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
    const a=index[i+k],b=index[i+(k+1)%3]
    graph[a].add(b)
    graph[b].add(a)
    const key=Math.min(a,b)*vertices+Math.max(a,b)
    edges.set(key,(edges.get(key)||0)+1)
  }
  const reached=new Set([0])
  for(const i of reached)for(const v of graph[i])reached.add(v)
  assert.equal(reached.size,vertices)
  assert.equal([...edges.values()].filter(n=>n===1).length,48)
  assert.ok([...edges.values()].every(n=>n<=2))
})
