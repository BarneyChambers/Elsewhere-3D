import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance} from '../Elsewhere/characters/population.js'
import {createMorph,decodeCore} from '../src/human/core.js'
import {createSurface,surfaceNormals,surfacePositions} from '../src/human/core-surface.js'
import {crossings,facialAccuracy} from '../tools/human/core-diagnostics.mjs'

const core=decodeCore(gunzipSync(readFileSync('assets/human/core.bin')))

test('surface LODs preserve the source body, UV seams and smooth normals',()=>{
  const m=createMorph(core)
  m.set(generateAppearance(34).morphs)
  const body=new Set(core.vertex)
  assert.ok(Math.max(...body)<13380)
  assert.ok(body.size<core.vertex.length)
  let previous=Infinity
  for(let lod=0;lod<core.lods.length;lod++){
    const {index,position,normal,uv}=createSurface(core,lod).update(m)
    assert.ok(index.length<previous)
    previous=index.length
    assert.equal(uv.length,core.vertex.length*2)
    const seen=new Map()
    let seams=0
    for(const i of new Set(index)){
      const id=core.vertex[i],partner=seen.get(id)
      assert.ok(Math.abs(Math.hypot(normal[3*i],normal[3*i+1],normal[3*i+2])-1)<1e-6)
      if(partner!=null){
        for(let c=0;c<3;c++){
          assert.equal(position[3*i+c],position[3*partner+c])
          assert.equal(normal[3*i+c],normal[3*partner+c])
        }
        if(uv[2*i]!==uv[2*partner]||uv[2*i+1]!==uv[2*partner+1])seams++
      }
      seen.set(id,i)
    }
    assert.ok(seams>0)
    for(let i=0;i<index.length;i+=3){
      const a=core.vertex[index[i]],b=core.vertex[index[i+1]],c=core.vertex[index[i+2]]
      assert.ok(a!==b&&a!==c&&b!==c)
    }
  }
  assert.throws(()=>createSurface(core,99))
})

test('near and medium levels retain eyelid and lip rings and share the original shading',()=>{
  const {base,vertex,lods}=core
  const morph=createMorph(core)
  const points=morph.set(generateAppearance(2230721493).morphs)
  const source=surfaceNormals(core,points)
  const minima=[0,1600,900,300]
  for(let lod=1;lod<lods.length;lod++){
    const kept=new Set(lods[lod])
    let face=0
    for(let i=0;i<vertex.length;i++){
      const k=3*vertex[i],x=Math.abs(base[k]),y=base[k+1],z=base[k+2]
      if(kept.has(i)&&z>.093&&y>.61&&y<.784)face++
      if(lod<3&&y>.658&&y<.665&&z>.138&&x<.030)assert.ok(kept.has(i))
      if(lod<3&&y>.723&&y<.738&&x>.016&&x<.047&&z>.134)assert.ok(kept.has(i))
      if(lod===1&&y>.68&&y<.701&&z>.147&&x<.021)assert.ok(kept.has(i))
    }
    assert.ok(face>=minima[lod])
    const quality=facialAccuracy(core,lod)
    assert.ok(quality.meanNormalDegrees<[0,1,3,5][lod])
    assert.ok(quality.meanCappedDepthMm<[0,.25,.9,1.5][lod])
    assert.equal(quality.nose,0)
    if(lod<3)assert.equal(quality.lip,0)
    assert.deepEqual(surfaceNormals(core,points,undefined,lod),source)
    assert.equal(crossings(base,lods[lod].map(i=>vertex[i])).count,0)
  }
})

test('the lip seam, inner cheeks and nostril fold stay separate on prior contact outliers',()=>{
  const morph=createMorph(core)
  for(const lod of [0,1]){
    const triangles=core.lods[lod].map(i=>core.vertex[i])
    for(const seed of [211,213,226,410,706,1105,1557]){
      const points=morph.set(generateAppearance(seed).morphs)
      assert.equal(crossings(points,triangles).count,0,'LOD '+lod+' seed '+seed)
    }
  }
})

test('reduced bodies keep the mouth, eye corners, ear folds and joints clear on contact outliers',()=>{
  const morph=createMorph(core)
  const cases=[
    [1,[61,152,589,611,869,1021]],
    [2,[3,4,5,15,23,51,67,70,88,94,107,193,194,211,353,435,465,611,1021,1107,1387]],
    [3,[1,3,4,60,419,506,620,735,1227,1512,1591,1728,1848,1855,1938]]
  ]
  for(const [lod,seeds] of cases){
    const triangles=core.lods[lod].map(i=>core.vertex[i])
    for(const seed of seeds){
      const p=morph.set(generateAppearance(seed).morphs)
      assert.equal(crossings(p,triangles).count,0,'LOD '+lod+' seed '+seed)
    }
  }
})

test('sparse uploads reproduce full positions and normals including cleared expressions',()=>{
  const morph=createMorph(core)
  for(let lod=0;lod<core.lods.length;lod++){
    const surface=createSurface(core,lod)
    const {position,normal}=surface
    const copyP=new Float32Array(position.length),copyN=new Float32Array(normal.length)
    const update=expr=>{
      assert.equal(surface.update(morph,expr),surface)
      for(const {start,count} of surface.dirty){
        assert.ok(start>=0&&count>0&&start+count<=position.length)
        copyP.set(position.subarray(start,start+count),start)
        copyN.set(normal.subarray(start,start+count),start)
      }
      const points=morph.pose(expr)
      assert.deepEqual(copyP,surfacePositions(core,points))
      assert.deepEqual(copyN,surfaceNormals(core,points,undefined,lod))
    }
    update({})
    update({'eye-left-closure':1})
    assert.ok(surface.dirty.reduce((sum,r)=>sum+r.count,0)<position.length/2)
    update({'eye-left-closure':1})
    assert.equal(surface.dirty.length,0)
    update({'eye-right-closure':.3,'mouth-open':.9})
    update({})
    morph.set({'l-eye-scale-decr-incr':.55})
    update({'mouth-open':.4})
    morph.set({height:.7})
    morph.set(generateAppearance(411).morphs)
    update({'mouth-open':.4})
    morph.set({})
    update({})
  }
})

test('contacts separate near folds without changing eye closure or accumulating over undo',()=>{
  const raw=createMorph({...core,contacts:[]}),morph=createMorph(core)
  const triangles=core.index.map(i=>core.vertex[i])
  const neutral=morph.bake()
  const eyelid=core.expressive.find(e=>e.id==='eye-left-closure').target.ids
  for(const input of [{},generateAppearance(33).morphs,generateAppearance(1230).morphs,
    {weight:1,gender:1,muscle:1},{weight:0,gender:0,muscle:0}]){
    const without=crossings(raw.set(input),triangles)
    const withContacts=crossings(morph.set(input),triangles)
    assert.ok(without.count>0)
    assert.equal(withContacts.count,0)
    const blink={'eye-left-closure':1}
    const a=morph.pose(blink),b=raw.pose(blink)
    for(const i of eyelid)for(let c=0;c<3;c++)assert.equal(a[3*i+c],b[3*i+c])
  }
  assert.deepEqual(morph.set({}),neutral)
})
