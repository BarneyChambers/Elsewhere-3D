import {after,test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {ShaderChunk,ShaderLib,Texture} from 'three'
import {generateAppearance,stateDefaults} from '../Elsewhere/characters/appearance.js'
import {HumanAvatar,createLibrary,shapeFor} from '../src/human/avatar.js'
import {motionReference} from '../tools/human/benchmark.mjs'

const bytes=id=>gunzipSync(readFileSync(new URL('../assets/human/'+id+'.bin',import.meta.url)))
const library=await createLibrary(bytes,async()=>new Texture())
const {skeleton}=await motionReference('hiker')
after(()=>library.dispose())

test('all six infection stages retain both eye colours and the selected face, groom, marks and dyes',()=>{
  const person=generateAppearance(657551265)
  Object.assign(person.style,{hair:'braid01',grey:.83,irisLeft:0x324e28,irisRight:0x336991,hat:'none'})
  Object.assign(person.morphs,{weight:.68,'nose-scale-horiz-decr-incr':.71,'l-eye-scale-decr-incr':-.26})
  const saved=structuredClone(person)
  for(const lod of [0,3]){
    const a=new HumanAvatar(library,skeleton,lod).fit(person,{state:stateDefaults})
    try{
      const rest=a.morph.positions.slice(),skin=a.body.material
      const colour=skin.color.clone(),marks=skin.userData.hmMarks.value.clone()
      const meshes=a.outfit.group.children
      const refs=meshes.map(m=>[m,m.material,m.material.map,m.geometry.attributes.color.version])
      const exposure=name=>a.outfit.group.getObjectByName('HM08 '+name).material.userData.exposure
      for(let infection=-1;infection<=5;infection++){
        const progress=(infection+1)/6
        const state={...stateDefaults,infection,blood:progress,dirt:progress,wetness:progress}
        a.fit(person,{state,blood:false})
        const shape=shapeFor(person,state)
        const tissue=['l-cheek-volume-decr-incr','l-cheek-bones-decr-incr','l-cheek-trans-down-up',
          'l-eye-push1-in-out','mouth-angles-down-up','mouth-upperlip-volume-decr-incr',
          'mouth-lowerlip-volume-decr-incr','eyebrows-trans-down-up']
        const affected=new Set(['weight',...tissue,...tissue.filter(k=>k.startsWith('l-')).map(k=>'r'+k.slice(1))])
        const identity=m=>Object.fromEntries(Object.entries(m).filter(([key])=>!affected.has(key)))
        assert.deepEqual(identity(shape),identity(saved.morphs))
        assert.equal(shape.weight,.68-.25*progress)
        if(infection<0)assert.deepEqual(shape,saved.morphs)
        else{
          const previous=shapeFor(person,{...state,infection:infection-1})
          for(const side of ['l','r']){
            const cheek=side+'-cheek-volume-decr-incr',socket=side+'-eye-push1-in-out'
            assert.ok(shape[cheek]<(previous[cheek]??0))
            assert.ok(shape[socket]<(previous[socket]??0))
          }
        }
        assert.deepEqual(person,saved)
        assert.equal(meshes.length,refs.length)
        for(const [mesh,material,map,version] of refs){
          assert.equal(mesh.parent,a.outfit.group)
          assert.equal(mesh.material,material)
          assert.equal(mesh.material.map,map)
          // The mouth uses vertex colour for changing cavity occlusion.
          if(mesh.name!=='HM08 mouth')assert.equal(mesh.geometry.attributes.color.version,version,mesh.name)
        }
        assert.ok(skin.color.equals(colour))
        assert.ok(skin.userData.hmMarks.value.equals(marks))
        assert.equal(skin.userData.hmWeather.value.w,progress)
        assert.equal(skin.userData.hmWeather.value.z,0)
        assert.equal(exposure('cloth').z,0)
        assert.equal(exposure('eyes').x,progress)
        assert.equal(exposure('hair').w,progress)
        assert.equal(exposure('hair').y,person.style.grey)
        a.weather(state,true)
        assert.equal(skin.userData.hmWeather.value.z,progress)
        assert.equal(exposure('cloth').z,progress)
      }
      a.fit(person,{state:stateDefaults})
      assert.deepEqual(a.morph.positions,rest)
    }finally{a.dispose()}
  }
})

test('grey hair and flyaway opacity reuse the standard material sample',()=>{
  const person=generateAppearance(41)
  person.style.hair='ponytail01'
  const a=new HumanAvatar(library,skeleton).fit(person)
  try{
    const material=a.outfit.group.getObjectByName('HM08 hair').material
    const shader={...ShaderLib.standard,uniforms:{}}
    material.onBeforeCompile(shader)
    const fs=shader.fragmentShader.replace('#include <map_fragment>',ShaderChunk.map_fragment)
    assert.ok(fs.includes('vec4 sampledDiffuseColor'))
    assert.match(fs,/float loose=[^;]*sampledDiffuseColor\.a/)
    assert.equal(fs.match(/texture2D\(\s*map\s*,/g)?.length,1)
  }finally{a.dispose()}
})
