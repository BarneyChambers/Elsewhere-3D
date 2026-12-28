import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ShaderLib,Texture} from 'three'
import {generateAppearance} from '../Elsewhere/characters/appearance.js'
import {skinMaterial,skinAppearance,exposeSkin} from '../src/human/skin.js'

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
