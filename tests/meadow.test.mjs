import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {Meadow,patchBounds} from '../src/meadow.js'
import {GRID,SIZE,HALF,random,surface} from '../src/geo.js'

function field(side,paint){
  const d={origin:[0,0],seed:131,mask:new Uint8Array(side*side*4),heights:new Float32Array((GRID+1)**2)}
  for(let i=0;i<d.mask.length;i+=4){d.mask[i]=paint;d.mask[i+1]=196}
  for(let i=0;i<d.heights.length;i++)d.heights[i]=104+Math.sin(i*.315)*2.8
  const t={group:new THREE.Group(),texture:new THREE.DataTexture(d.mask,side,side),d}
  const view={uniforms:{rain:{value:1},windVelocity:{value:new THREE.Vector2(13,-4)}}}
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
  const road=field(512,54)
  road.draw(0,0,2)
  assert.equal(road.grass.geometry.instanceCount,0)
  road.dispose()
  const meadow=field(1024,18)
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

// Check hundreds of thousands of possible roots, including both corners
// of jitter cells, against a point frustum independent of the block tests.
test('both presets retain visible roots in original order through sector edges and camera turns',()=>{
  const rng=random(1739)
  for(const side of [512,1024]){
    const {d,grass,camera,draw,dispose}=field(side,54)
    for(let i=0;i<d.mask.length;i+=4)if(rng()<.017){
      d.mask[i]=[12,30,126,150,210,222,234][Math.floor(rng()*7)]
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
          if(d.mask[(a+c*side)*4]===54)continue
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
