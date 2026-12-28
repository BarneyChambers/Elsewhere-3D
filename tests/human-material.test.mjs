import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ShaderChunk,ShaderLib,Texture} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {skinMaterial,skinAppearance,exposeSkin} from '../src/human/skin.js'
import {equipmentMaterial,outfitMaterial} from '../src/human/outfit-materials.js'
import {inWorld} from '../src/human/lighting.js'

test('the eye filters its outer ring and shades the reflection below each animated lid',()=>{
  const material=outfitMaterial('eyes',new Texture())
  try{
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.exposure.value,material.userData.exposure)
    assert.equal(shader.uniforms.focus.value,material.userData.focus)
    const fs=shader.fragmentShader
    assert.match(fs,/rim=clamp\([^;]*fwidth\(r\)/)
    assert.match(fs,/smoothstep\(iris-rim,iris\+rim,r\)/)
    assert.match(fs,/closure=[^;]*exposure\.y:exposure\.z/)
    assert.match(fs,/catchlight\*[^;]*sqrt\(shade\)/)
    assert.match(fs,/material\.specularColor\*=shade/)
  }finally{material.dispose()}
})

test('cloth and equipment weather use the bind surface and preserve game lighting and fog',()=>{
  const world={inPack:{value:0},shadowDepth:{value:null},lightMatrix:{value:null},
    directSun:{value:1},quality:{value:2},roomLamp:{value:null}}
  for(const material of [outfitMaterial('cloth',new Texture()),equipmentMaterial()]){
    const shader={...ShaderLib.standard,uniforms:{}}
    inWorld({material},world,{value:1})
    material.onBeforeCompile(shader)
    const {uniforms,vertexShader:vs,fragmentShader:fs}=shader
    assert.equal(uniforms.exposure.value,material.userData.exposure)
    assert.equal(uniforms.hmLight,world.lightMatrix)
    assert.ok(vs.includes('vTailorBind=position'))
    assert.ok(vs.indexOf('vTailorBind=position')<vs.indexOf('#include <skinning_vertex>'))
    assert.ok(fs.includes('vec4 garmentWear='))
    assert.ok(fs.indexOf('vec4 garmentWear=')<fs.indexOf('roughnessFactor=clamp('))
    assert.ok(fs.includes('metalnessFactor='))
    assert.ok(fs.includes('#include <fog_fragment>'))
    if(uniforms.hmLocal){
      assert.equal(uniforms.hmLocal.value.length,28)
      assert.equal(uniforms.hmFabric.value.length,28)
      assert.ok(fs.includes('hmFabric[panel]'))
    }else assert.ok(vs.includes('vFinish=hmFinish'))
    material.dispose()
  }
})

test('blood preferences, ambient weather and complexion layer independently without shader rebuild',()=>{
  const person=generateAppearance(84)
  const material=skinMaterial(new Texture())
  const shader={...ShaderLib.standard,uniforms:{}}
  material.onBeforeCompile(shader)
  skinAppearance(material,person)
  const colour=material.color.clone(),key=material.customProgramCacheKey()
  const state={...person.state,infection:5,blood:.95,sweat:.2,wetness:.7,dirt:.32}
  exposeSkin(material,state,false)
  const u=shader.uniforms
  assert.equal(u.hmWeather.value.z,0)
  assert.equal(u.hmWeather.value.w,1)
  assert.equal(u.hmWeather.value.x,.7)
  exposeSkin(material,state,true)
  assert.equal(u.hmWeather.value.z,.95)
  assert.ok(material.color.equals(colour))
  assert.equal(material.customProgramCacheKey(),key)
  skinAppearance(material,{...person,style:{...person.style,tone:1-person.style.tone}})
  assert.ok(!material.color.equals(colour))
  assert.ok(shader.vertexShader.includes('hmRest'))
  assert.ok(shader.fragmentShader.includes('hmWeather'))
  material.dispose()
})

test('four shared skin maps cross both old changeovers continuously and keep a single program',()=>{
  const person=generateAppearance(364),maps={}
  for(const name of ['youngFemale','youngMale','oldFemale','oldMale'])maps[name]=new Texture()
  for(const close of [false,true]){
    const material=skinMaterial(maps.youngFemale,close),u=material.userData
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    const key=material.customProgramCacheKey()
    const fit=(age,gender)=>{
      Object.assign(person.morphs,{age,gender})
      skinAppearance(material,person,true,maps)
      const mix=u.hmBlend.value.toArray()
      const used=[material.map,u.hmYoungMale.value,u.hmOldFemale.value,u.hmOldMale.value]
      assert.equal(new Set(used).size,mix.filter(v=>v>0).length)
      assert.equal(material.customProgramCacheKey(),key)
      assert.ok(Math.abs(mix.reduce((a,b)=>a+b)-1)<1e-7)
      mix.forEach((v,i)=>{
        assert.ok(v>=0&&v<=1)
        if(v>0)assert.equal(used[i],Object.values(maps)[i])
      })
      return mix
    }
    try{
      assert.deepEqual(fit(18,0),[1,0,0,0])
      assert.deepEqual(fit(90,1),[0,0,0,1])
      assert.deepEqual(fit(18,1),[0,1,0,0])
      assert.deepEqual(fit(90,0),[0,0,1,0])
      const middle=fit(59,.5)
      for(const near of [fit(58.99,.5),fit(59.01,.5),fit(59,.49966),fit(59,.50034)])
        assert.ok(near.every((v,i)=>v>0&&Math.abs(v-middle[i])<.001))
      assert.equal(shader.uniforms.hmBlend,u.hmBlend)
      assert.match(shader.fragmentShader,/texture2D\(hmOldFemale,vMapUv\)/)
      assert.match(shader.fragmentShader,/texture2D\(hmOldMale,vMapUv\)/)
    }finally{material.dispose()}
  }
  for(const m of Object.values(maps))m.dispose()
})

test('complexion range preserves ordered brightness, undertone, age and autonomous weather controls',()=>{
  const person=generateAppearance(287),{style,morphs}=person
  const material=skinMaterial(new Texture()),u=material.userData
  style.skinTint=0xffffff
  style.undertone=.5
  style.wrinkles=0
  style.stubble=.12
  morphs.age=18
  let last=Infinity
  for(let step=0;step<=20;step++){
    style.tone=step/20
    skinAppearance(material,person)
    const {r,g,b}=material.color,light=.2126*r+.7152*g+.0722*b
    assert.ok(light>0&&light<last)
    assert.equal(u.hmComplexion.value.x,step/20)
    assert.equal(u.hmAge.value.y,0)
    last=light
  }
  assert.ok(last>.038)
  const neutral=material.color.clone()
  style.undertone=1
  morphs.age=90
  skinAppearance(material,person)
  assert.ok(material.color.r>neutral.r&&material.color.b<neutral.b)
  assert.equal(u.hmComplexion.value.y,1)
  assert.ok(u.hmAge.value.y>.74)
  exposeSkin(material,{...person.state,beardGrowth:1,wetness:.24,sweat:.86},true)
  assert.equal(u.hmComplexion.value.z,.86)
  assert.equal(u.hmComplexion.value.w,.24)
  assert.equal(u.hmDetail.value.z,1)
  exposeSkin(material,{...person.state,beardGrowth:0},true)
  assert.equal(u.hmDetail.value.z,style.stubble)
  material.dispose()
})

test('stale beard growth cannot darken a clean shave or remain under a face covering',t=>{
  const p=generateAppearance(287),mat=skinMaterial(new Texture())
  t.after(()=>mat.dispose())
  const shadow=()=>mat.userData.hmDetail.value.z
  p.state.beardGrowth=.95
  Object.assign(p.style,{beard:'full',stubble:0})
  skinAppearance(mat,p)
  assert.equal(shadow(),.95)
  p.style.beard='none'
  skinAppearance(mat,p)
  exposeSkin(mat,{...p.state,beardGrowth:1},true)
  assert.equal(shadow(),0)
  p.style.stubble=.12
  skinAppearance(mat,p)
  assert.equal(shadow(),.95)
  skinAppearance(mat,p,false)
  assert.equal(shadow(),0)
})

test('follicle tint follows the chosen beard, greying and length and clears under a face covering',()=>{
  const p=generateAppearance(91)
  Object.assign(p.style,{beard:'full',beardColor:0x281418,grey:0,beardLength:.5})
  for(const close of [true,false]){
    const material=skinMaterial(new Texture(),close),{hmBeard,hmRootTint}=material.userData
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.hmBeard,hmBeard)
    assert.equal(shader.uniforms.hmRootTint,hmRootTint)
    const mask=beard=>{
      p.style.beard=beard
      skinAppearance(material,p)
      return hmBeard.value.toArray().map(n=>Number(n>0))
    }
    assert.deepEqual(mask('none'),[0,0,0,0])
    assert.deepEqual(mask('moustache'),[0,1,0,0])
    assert.deepEqual(mask('goatee'),[0,1,1,0])
    assert.deepEqual(mask('sideburns'),[1,0,0,0])
    assert.deepEqual(mask('stubble'),[1,1,0,1])
    const cropped=hmBeard.value.w
    Object.assign(p.style,{grey:0,beardLength:0})
    assert.deepEqual(mask('full'),[1,1,0,1])
    const dark=hmRootTint.value.r,short=hmBeard.value.w
    Object.assign(p.style,{grey:1,beardLength:1})
    skinAppearance(material,p)
    assert.ok(hmRootTint.value.r>dark)
    assert.ok(hmBeard.value.w>short&&short>cropped)
    skinAppearance(material,p,false)
    assert.equal(hmBeard.value.lengthSq(),0)
    material.dispose()
  }
})

test('close skin shares and releases one mipmapped tile while distant materials omit it',()=>{
  const a=skinMaterial(new Texture()),b=skinMaterial(new Texture()),c=skinMaterial(new Texture(),false)
  const tile=a.userData.hmGrain.value
  assert.equal(tile,b.userData.hmGrain.value)
  assert.equal(tile.image.data.byteLength,65536)
  assert.ok(tile.generateMipmaps)
  assert.ok(!c.userData.hmGrain&&!c.defines.HM_CLOSE)
  assert.notEqual(a.customProgramCacheKey(),c.customProgramCacheKey())
  let drops=0
  tile.addEventListener('dispose',()=>drops++)
  a.dispose();a.dispose();c.dispose()
  assert.equal(drops,0)
  b.dispose()
  assert.equal(drops,1)
})

test('wrapped direct light composes with the existing game depth, fog and colour transform',()=>{
  assert.match(ShaderChunk.lights_physical_pars_fragment,/void RE_Direct_Physical\s*\(/)
  for(const close of [false,true]){
    const material=skinMaterial(new Texture(),close)
    const shader={...ShaderLib.standard,uniforms:{}}
    const world={inPack:{value:0},shadowDepth:{value:null},lightMatrix:{value:null},
      directSun:{value:1},quality:{value:2},roomLamp:{value:null}}
    const sight={value:.9}
    inWorld({material},world,sight)
    const key=material.customProgramCacheKey()
    inWorld({material},world,sight)
    assert.equal(material.customProgramCacheKey(),key)
    material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.hmSight,sight)
    assert.equal(shader.uniforms.hmLight,world.lightMatrix)
    assert.equal(shader.uniforms.hmComplexion,material.userData.hmComplexion)
    assert.equal(shader.uniforms.hmWorld,undefined)
    const fs=shader.fragmentShader
    // The inner lower lip faces the rim lamp in the default portrait.
    assert.match(fs,/float lipContact=/)
    assert.match(fs,/roughnessFactor=clamp\([^;]*lipContact/)
    assert.match(fs,/material\.specularColor\*=[^;]*lipContact/)
    assert.match(fs,/material\.specularF90\*=[^;]*lipContact/)
    for(const hook of ['void hmDirect(','#define RE_Direct hmDirect','#include <lights_physical_fragment>',
      'uniform highp sampler2DShadow hmShadow','sRGBTransferOETF(','#include <opaque_fragment>','#include <fog_fragment>'])
      assert.equal(fs.split(hook).length,2,hook)
    assert.ok(fs.indexOf('vec3 outgoingLight')<fs.indexOf('sRGBTransferOETF('))
    assert.ok(fs.indexOf('sRGBTransferOETF(')<fs.indexOf('#include <fog_fragment>'))
    material.dispose()
  }
})
