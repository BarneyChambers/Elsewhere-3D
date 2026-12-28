import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {generateAppearance} from '../Elsewhere/characters/population.js'
import {createMorph,decodeCore} from '../src/human/core.js'
import {createSurface,surfaceNormals,surfacePositions} from '../src/human/core-surface.js'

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

test('the uploaded mesh is unchanged by masking garment-covered triangles',()=>{
  const morph=createMorph(core)
  const body=createSurface(core).update(morph)
  const original=body.normal.slice()
  const subset=body.index.slice(0,body.index.length/2)
  subset.fill(0)
  body.update(morph,{'eye-left-closure':.6})
  body.update(morph)
  assert.deepEqual(body.normal,original)
  assert.ok(body.index.some(i=>i!==0))
})
