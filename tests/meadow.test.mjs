import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {Meadow,patchBounds} from '../src/meadow.js'
import {furrowFrequency} from '../src/ground-cover.js'
import {fragment} from '../src/shaders.js'
import {airPath} from '../src/sky.js'
import {fasciaBeam} from '../src/shop-light.js'
import {GRID,SIZE,HALF,random,surface} from '../src/geo.js'

function field(side,paint,uniforms={},scene={}){
  const d={origin:[0,0],seed:131,mask:new Uint8Array(side*side*4),heights:new Float32Array((GRID+1)**2),...scene}
  for(let i=0;i<d.mask.length;i+=4){d.mask[i]=paint;d.mask[i+1]=196}
  for(let i=0;i<d.heights.length;i++)d.heights[i]=104+Math.sin(i*.315)*2.8
  const t={group:new THREE.Group(),texture:new THREE.DataTexture(d.mask,side,side),d}
  const view={uniforms:{rain:{value:1},windVelocity:{value:new THREE.Vector2(13,-4)},...uniforms}}
  const camera=new THREE.PerspectiveCamera(59,16/9,.065,8200)
  view.cam=camera
  const grass=new Meadow(view,t)
  t.group.position.set(-128,0,256)
  t.group.updateMatrixWorld()
  const draw=(x,z,quality,yaw=0)=>{
    camera.position.set(x-128,107,z+256)
    camera.rotation.set(-.36,yaw,0,'YXZ')
    camera.updateMatrixWorld()
    const patch=patchBounds(x,z,quality)
    grass.update(patch,x,106,z,false)
    t.group.updateMatrixWorld()
    return patch
  }
  return {d,grass,camera,draw,dispose(){grass.dispose();t.texture.dispose()}}
}
test('a paved sector submits no grass and an unchanged view reuses its row list',()=>{
  const road=field(512,36)
  road.draw(0,0,2)
  assert.equal(road.grass.geometry.instanceCount,0)
  road.dispose()
  const meadow=field(1024,12)
  const patch=meadow.draw(0,0,2)
  const geo=meadow.grass.geometry,attribute=geo.attributes.rowStart
  assert(geo.instanceCount>0&&geo.instanceCount<patch.cols*patch.rows*.6)
  const prior=attribute.version
  meadow.draw(0,0,2)
  assert.equal(attribute.version,prior)
  meadow.draw(0,0,2,Math.PI)
  assert(attribute.version>prior)
  meadow.draw(0,0,0)
  assert.equal(meadow.grass.visible,false)
  meadow.dispose()
})

test('pioneer roots use a sparse instanced grid only on clean arid sand and release the shared survey',()=>{
  const soil=new Uint8Array(9*9*4).fill(127),env={biome:'desert',temperature:.68,moisture:.13}
  const counts=[]
  for(const [biome,blue,shade,paint,expected] of [
    ['desert',128,195,60,true],['dunes',128,195,60,true],
    ['desert',243,195,60,false],['desert',128,182,60,false],['desert',128,195,36,false],
    ['ice',128,195,60,false],['grass',128,195,60,false]
  ]){
    const {grass,d,draw,dispose}=field(128,paint,{},{soil,env:{...env,biome}})
    for(let k=0;k<d.mask.length;k+=4){
      d.mask[k+1]=shade;d.mask[k+2]=blue;d.mask[k+3]=255
    }
    const bounds=draw(0,0,2)
    const count=grass.geometry.instanceCount
    assert.equal(count>0,expected,biome+'/'+blue+'/'+shade+'/'+paint)
    assert.ok(count<bounds.cols*bounds.rows*.14)
    if(expected)counts.push(count)
    const survey=grass.u.sedimentMap.value
    assert.equal(survey.image.width,9)
    assert.equal(survey.image.data,soil)
    let released=0
    survey.addEventListener('dispose',()=>released++)
    dispose()
    assert.equal(released,1)
  }
  assert.equal(counts[0],counts[1])
})
test('mixed cover distinguishes rock and ice from loose sand at a grass margin',()=>{
  const size=65*65,cover=new Uint8Array(size*3)
  cover.set([255,201],size);cover.set([3,44],2*size)
  const f=field(128,156,{},{cover,soil:new Uint8Array(9*9*4),env:{biome:'desert',temperature:.68,moisture:.13}})
  const habitat=f.grass.u.habitat.value
  assert.equal(habitat.format,THREE.RGBAFormat)
  assert.deepEqual(Array.from(habitat.image.data.slice(0,8)),[0,255,3,255,0,201,44,255])
  assert.deepEqual(Array.from(cover.slice(size,size+2)),[255,201])
  f.dispose()
})

test('grass shares the moving mist layer, sky fill and shielded lamps without a fragment light loop',()=>{
  const uniform={lowMist:{value:new THREE.Vector2(101,.008)},groundFill:{value:new THREE.Vector3()},
    skyFill:{value:new THREE.Vector3()},fog:{value:.019},lampBounds:{value:[]}}
  const {grass,draw,dispose}=field(512,12,uniform)
  const {vertexShader:vertex,fragmentShader:pixel}=grass.material
  for(const code of [airPath,fasciaBeam]){
    assert(vertex.includes(code)&&fragment.includes(code))
    assert(!pixel.includes(code))
  }
  for(const key in uniform)assert.equal(grass.material.uniforms[key],uniform[key])
  draw(0,0,2)
  const rows=grass.geometry.attributes.rowStart
  const version=rows.version
  uniform.lowMist.value.set(313,.0)
  uniform.fog.value=.002
  draw(0,0,2)
  assert.equal(rows.version,version)
  dispose()
})

test('tufts taper gradually across both presets and vanish before the patch boundary',()=>{
  const {grass,draw,dispose}=field(512,12)
  for(const quality of [1,2]){
    const {reach}=draw(0,0,quality)
    const [length,first,spread]=grass.u.bladeFade.value.toArray()
    assert(length>=reach*.5&&spread>=reach*.25)
    assert(first-length>2&&first+spread<=reach)
    // Projected blade area scales with both dimensions. Sample a uniform
    // distribution of root seeds through the last part of the patch.
    const area=ratio=>{
      let sum=0
      for(let n=0;n<100;n++){
        const stop=first+spread*(n+.5)/100
        sum+=(1-THREE.MathUtils.smoothstep(ratio*reach,stop-length,stop))**2
      }
      return sum/100
    }
    assert.equal(area(.1),1)
    assert(area(.5)>.4&&area(.5)<.8)
    assert(area(.8)<.05&&area(.9)<.001)
    assert.equal(area(1),0)
    draw(63,0,quality,Math.PI)
    assert.deepEqual(grass.u.bladeFade.value.toArray(),[length,first,spread])
  }
  dispose()
})

test('cultivated stubble and soil ridges share a phase across a world offset wrap',()=>{
  const {grass,draw,dispose}=field(512,84)
  draw(0,0,1)
  assert(grass.geometry.instanceCount>0)
  for(const shader of [grass.material.vertexShader,fragment])assert(shader.includes(String(furrowFrequency)))
  for(const x of [-134.1,2.54,875.8]){
    const ridge=Math.sin(x*furrowFrequency)
    assert(Math.abs(ridge-Math.sin((x+1024)*furrowFrequency))<1e-9)
  }
  dispose()
})

// Check hundreds of thousands of possible roots, including both corners
// of jitter cells, against a point frustum independent of the block tests.
test('both presets retain visible roots in original order through sector edges and camera turns',()=>{
  const rng=random(1739)
  for(const side of [512,1024]){
    const {d,grass,camera,draw,dispose}=field(side,36)
    for(let i=0;i<d.mask.length;i+=4)if(rng()<.017){
      d.mask[i]=[8,20,84,100,140,148,156][Math.floor(rng()*7)]
      d.mask[i+1]=110
    }
    for(const quality of [2,1,2])for(const [x,z,yaw] of [[0,0,0],[63,60,0],[-64,-63,Math.PI],[-66,-2,-Math.PI/2]]){
      const {l,b,cols,rows,step,reach}=draw(x,z,quality,yaw)
      const {array:runs,meshPerAttribute:block,count}=grass.geometry.attributes.rowStart
      const n=grass.geometry.instanceCount
      assert(n<=count*block)
      const seen=new Set()
      let last=-1
      for(let i=0;i<n;i++){
        const k=Math.floor(i/block)*2,j=runs[k+1],u=runs[k]+i%block
        if(u<l||u>=l+cols)continue
        const index=(j-b)*cols+u-l
        assert(index>last&&index<cols*rows)
        last=index;seen.add(index)
      }
      const point=new THREE.Vector3()
      let checked=0
      for(let i=0;i<cols*rows;i++){
        const u=l+i%cols,v=b+Math.floor(i/cols)
        for(const [fx,fz] of [[0,0],[1,0],[0,1],[1,1],[rng(),rng()]]){
          const px=Math.fround(Math.fround(u+fx)*Math.fround(step)-HALF)
          const pz=Math.fround(Math.fround(v+fz)*Math.fround(step)-HALF)
          if((px-x)**2+(pz-z)**2>reach**2)continue
          const a=Math.min(side-1,Math.floor((px+HALF)*side/SIZE))
          const c=Math.min(side-1,Math.floor((pz+HALF)*side/SIZE))
          if(d.mask[(a+c*side)*4]===36)continue
          const h=surface(d.heights,d.origin,px,pz)
          for(const dx of [0,-.68,.68]){
            point.set(px-128+dx,h+.74,pz+256).project(camera)
            if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1)continue
            checked++
            assert(seen.has(i),'culled visible blade '+i)
            break
          }
        }
      }
      assert(checked>0)
    }
    dispose()
  }
})

test('a bare outcrop suppresses grass in the underlying meadow but preserves a soil margin',()=>{
  for(const [band,code,empty] of [[0,245,true],[0,30,false],[1,169,true],[2,7,true],[2,1,false],[255,235,false]]){
    const patch=field(128,12)
    for(let i=0;i<patch.d.mask.length;i+=4){
      patch.d.mask[i+2]=code
      patch.d.mask[i+3]=band
    }
    patch.draw(0,0,2)
    assert.equal(patch.grass.geometry.instanceCount===0,empty,[band,code].join('/'))
    patch.dispose()
  }
})
