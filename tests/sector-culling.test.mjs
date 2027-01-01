import test from 'node:test'
import assert from 'node:assert/strict'
import {WebGLAttributes} from 'three/src/renderers/webgl/WebGLAttributes.js'
import {WebGLGeometries} from 'three/src/renderers/webgl/WebGLGeometries.js'
import {Box3,Frustum,Group,Matrix4,Mesh,OrthographicCamera,PerspectiveCamera,Scene,Vector3} from 'three'
import {Batch,T,batchSphere,panoramaBlocks,panoramaIndices,sectorBlocks} from '../src/mesh.js'
import {geometry} from '../src/actors.js'
import {sectorGeometry,installSectorCulling} from '../src/sector-culling.js'
import {View,ground} from '../src/renderer.js'
import {GraphicsRecovery} from '../src/graphics-recovery.js'
import {GRID,SIZE} from '../src/geo.js'
import {coverSize} from '../src/ground-cover.js'

// Exercise Three's real geometry registration and attribute ownership. The
// full source can leave a sector without ever having been drawn on its own.
function trackUploads(parts){
  const live=new Set(),info={memory:{geometries:0}}
  const gl={
    createBuffer(){const b={};live.add(b);return b},
    bindBuffer(){},bufferData(){},
    deleteBuffer(b){assert(live.delete(b))}
  }
  const attributes=WebGLAttributes(gl)
  const cache=WebGLGeometries(gl,attributes,info,{releaseStatesOfGeometry(){}})
  for(const part of parts){
    cache.get(null,part)
    cache.update(part)
    attributes.update(part.index,gl.ELEMENT_ARRAY_BUFFER)
  }
  assert(live.size>parts.length)
  assert.equal(info.memory.geometries,parts.length)
  return ()=>{
    assert.equal(live.size,0)
    assert.equal(info.memory.geometries,0)
  }
}

test('shared terrain grid preserves slopes, alpine weights, indices and exact bounds',()=>{
  const heights=Float32Array.from({length:coverSize},(_,i)=>Math.sin(i/23)*16-7)
  for(const channels of [0,1,3]){
    const cover=channels?Uint8Array.from({length:coverSize*channels},(_,i)=>i%251):undefined
    const geo=ground({heights,cover}),m=new Batch(),r=GRID+1
    for(let j=0;j<=GRID;j++)for(let i=0;i<=GRID;i++){
      const k=i+j*r,x=i/GRID,z=j/GRID
      const dx=(heights[i?k-1:k]-heights[i<GRID?k+1:k])/(i&&i<GRID?2:1)
      const dz=(heights[j?k-r:k]-heights[j<GRID?k+r:k])/(j&&j<GRID?2:1)
      const tint=cover?(cover[k]<<16)|(cover[k+coverSize]<<8)|cover[k+2*coverSize]:0xffffff
      m.vertex([(x-.5)*SIZE,heights[k],(z-.5)*SIZE],[dx,SIZE/GRID,dz],x,z,T.grass,tint)
      if(i<GRID&&j<GRID)m.indices.push(k,k+r,k+1,k+1,k+r,k+r+1)
    }
    const original=sectorGeometry(m.bake())
    assert.deepEqual(geo.attributes.position.data.array,original.attributes.position.data.array)
    assert.deepEqual(geo.index.array,original.index.array)
    assert.deepEqual(geo.boundingBox,original.boundingBox)
    assert.deepEqual(geo.boundingSphere,original.boundingSphere)
    geo.dispose();original.dispose()
  }
})

function block(x,y,z,w,h,d){
  const m=new Batch()
  m.box([x,z],y,w,h,d,0xaa8877)
  return m.bake()
}
function setup(){
  const scene=new Scene(),group=new Group()
  scene.add(group)
  const mesh=(batch,mask)=>{
    const m=new Mesh(sectorGeometry(batch,mask===7))
    m.layers.mask=mask
    group.add(m)
    return m
  }
  const tile={group,d:{},
    base:mesh(block(0,0,0,1,2,128),7),near:mesh(block(0,0,0,1,2,128),7),
    floor:mesh(block(0,0,0,1,.1,128),1),glass:mesh(block(0,0,0,1,2,128),5)}
  installSectorCulling(scene,new Map([['0:0',tile]]))
  return {tile,scene}
}
function pass(scene,camera,check){
  scene.updateMatrixWorld()
  camera.updateMatrixWorld()
  scene.onBeforeRender(null,scene,camera)
  try{check()}finally{scene.onAfterRender(null,scene,camera)}
}

test('worker half-extents preserve the original sphere, local fallback and storm sway',()=>{
  for(const batch of [new Batch().bake(),block(.2,534.71,2.4,131,12.1,47)]){
    const original=geometry(batch).boundingSphere
    batch.sphere=batchSphere(batch.data,true)
    assert.deepEqual(batch.sphere.slice(0,4),batchSphere(batch.data))
    const packed=structuredClone(batch,{transfer:[batch.data.buffer,batch.indices.buffer]})
    const g=sectorGeometry(packed,true)
    assert.deepEqual(g.boundingSphere,original)
    const local=sectorGeometry({...packed,sphere:undefined},true)
    assert.deepEqual(local.boundingBox,g.boundingBox)
    const sway=.128*(1.63+(1.62+3.97+3.44+6.31)*(.92+.14+.094)*(.106+.045*1.63))
    const pos=g.attributes.position
    for(let i=0;i<pos.count;i++)for(const sign of [-1,1]){
      const v=new Vector3().fromBufferAttribute(pos,i)
      v.x+=sign*sway;v.z-=sign*sway
      assert(g.boundingBox.containsPoint(v))
    }
  }
})

test('only the current pass is narrowed, respecting LOD, rebases, glass and impact changes',()=>{
  const {tile:t,scene:s}=setup()
  const camera=new OrthographicCamera(-10,10,10,-10,.1,400)
  camera.position.set(0,0,100)
  t.group.position.x=34
  t.near.visible=false
  pass(s,camera,()=>{
    const clip=new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    assert(new Frustum().setFromProjectionMatrix(clip).intersectsObject(t.base))
    assert(!t.base.visible&&!t.near.visible&&!t.glass.visible&&!t.floor.visible)
  })
  assert(t.base.visible&&!t.near.visible&&t.glass.visible&&t.floor.visible)
  t.near.visible=true
  camera.layers.set(1)
  pass(s,camera,()=>assert(!t.base.visible&&!t.near.visible&&t.glass.visible&&t.floor.visible))
  camera.layers.set(2)
  pass(s,camera,()=>assert(!t.base.visible&&!t.near.visible&&!t.glass.visible&&t.floor.visible))
  camera.layers.set(3)
  pass(s,camera,()=>assert(t.base.visible&&t.near.visible&&t.glass.visible&&t.floor.visible))
  camera.layers.set(0)
  for(const key of ['struck','felled']){
    t.d[key]=[{}]
    pass(s,camera,()=>assert(t.base.visible&&t.near.visible&&!t.glass.visible&&!t.floor.visible))
    delete t.d[key]
  }
  t.group.position.x=0
  pass(s,camera,()=>assert(t.base.visible&&t.near.visible&&t.glass.visible&&t.floor.visible))
  t.glass=null
  t.group.position.x=-34
  pass(s,camera,()=>assert(!t.base.visible&&!t.near.visible&&!t.floor.visible))
})

// Independent interval projection reference. Include all frustum faces,
// box faces, and frustum-edge × box-edge separating axes.
function separated(camera,box){
  const p=[]
  for(const z of [-1,1])for(const y of [-1,1])for(const x of [-1,1])
    p.push(new Vector3(x,y,z).unproject(camera))
  const center=box.getCenter(new Vector3()),half=box.getSize(new Vector3()).multiplyScalar(.5)
  const axes=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)]
  const faces=[[0,1,2],[4,5,6],[0,1,4],[2,3,6],[0,2,4],[1,3,5]]
  const tests=axes.slice()
  for(const [a,b,c] of faces)
    tests.push(p[b].clone().sub(p[a]).cross(p[c].clone().sub(p[a])).normalize())
  for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit)){
    const edge=p[i|bit].clone().sub(p[i])
    for(const axis of axes)tests.push(axis.clone().cross(edge).normalize())
  }
  for(const axis of tests){
    const mid=axis.dot(center)
    const r=Math.abs(axis.x)*half.x+Math.abs(axis.y)*half.y+Math.abs(axis.z)*half.z
    const h=p.map(v=>v.dot(axis))
    if(mid-r>Math.max(...h)||mid+r<Math.min(...h))return true
  }
  return false
}

test('all rejected boxes really miss the sun, mirror, camera, room or beam frustum',()=>{
  const {tile:t,scene:s}=setup()
  const cases=[new OrthographicCamera(-40,40,40,-40,1,321),
    new PerspectiveCamera(57,16/9,.065,8200),new PerspectiveCamera(57,2.7,.065,8200),
    new PerspectiveCamera(151,1,.145,22),new PerspectiveCamera(57,2.14,.17,89)]
  let seed=137,rejected=0,kept=0
  const r=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const size=new Vector3(),center=new Vector3(),box=t.base.geometry.boundingBox
  for(const camera of cases)for(let i=0;i<450;i++){
    const target=new Vector3(100*r()-50,900*r(),100*r()-50)
    camera.position.set(2*r()-1,2*r()-1,2*r()-1).setLength(camera.isOrthographicCamera?145:3.22).add(target)
    camera.lookAt(target)
    camera.rotateZ(.1*(r()-.5))
    const offset=t.group.position.set(128*Math.round(4*r()-2),0,128*Math.round(4*r()-2))
    size.set(177*r(),147*r(),177*r())
    center.set(40*r()-20,target.y+100*r()-20,40*r()-20)
    box.setFromCenterAndSize(center,size)
    pass(s,camera,()=>{
      if(t.base.visible){kept++;return}
      rejected++
      assert(separated(camera,new Box3().copy(box).translate(offset)))
    })
  }
  assert(rejected>300&&kept>100)
})

function litCorner(){
  const scene=new Scene(),group=new Group(),m=new Batch()
  scene.add(group)
  // A stair, a whole lower floor, and the adjoining houses.
  m.box([0,0],2.95,1,.54,2,0xaa8877)
  m.box([0,0],-.3,3,2,3,0x444444)
  for(let i=0;i<400;i++)m.box([(i%20)-10,7+(i/20|0)],0,.49,4,.49,0x997733)
  const base=new Mesh(sectorGeometry(m.bake(),true))
  base.layers.enable(1)
  group.add(base)
  const light=new PerspectiveCamera(151,1,.145,22)
  light.position.set(0,5.33,0)
  light.layers.set(1);light.rotation.x=-Math.PI/2
  const extent={x:-3,y:-3,z:3,w:3}
  const tile={group,d:{},base}
  installSectorCulling(scene,new Map([['0:0',tile]]),undefined,light,extent)
  return {scene,tile,light,extent}
}

test('an upstairs lamp submits the local stair and drops geometry beyond the receivers only on its own pass',()=>{
  const {scene,tile,light,extent}=litCorner()
  const {base,group}=tile,g=base.geometry
  const clip=()=>{
    const part=base.geometry
    assert.ok(base.visible)
    assert(part.attributes.position===g.attributes.position)
    assert.equal(part.index.count,30)
    assert.deepEqual(part.index.array,g.index.array.slice(0,30))
    return part
  }
  let cut
  pass(scene,light,()=>{cut=clip()})
  assert(base.geometry===g)
  pass(scene,light,()=>assert(clip()===cut))
  pass(scene,light.clone(),()=>assert(base.geometry===g))
  group.position.set(128,0,-128)
  light.position.add(group.position)
  extent.x+=128;extent.z+=128;extent.y-=128;extent.w-=128
  pass(scene,light,()=>assert(clip()===cut))
  for(const key of ['felled','struck','breakage']){
    tile.d[key]=[{}]
    pass(scene,light,()=>assert(base.geometry===g))
    delete tile.d[key]
  }
  let released=false
  cut.addEventListener('dispose',()=>{released=true;assert.equal(Object.keys(cut.attributes).length,0)})
  light.position.y-=3
  pass(scene,light,()=>{
    assert.equal(base.geometry.index.array[0],g.index.array[30])
    assert(released)
  })
  let last
  pass(scene,light,()=>{last=base.geometry})
  const before=trackUploads([last])
  new GraphicsRecovery().suspend({scene})
  before()
  pass(scene,light,()=>assert.equal(base.geometry,last))
  released=false
  last.addEventListener('dispose',()=>{released=true})
  const check=trackUploads([last])
  g.dispose()
  check()
  assert(released)
  assert(base.geometry===g)
})

test('large sectors keep crossing triangles, storm margin and original indices while an upstairs cut is built',()=>{
  const {scene,tile,light,extent}=litCorner()
  const {base}=tile,m=new Batch()
  // These faces straddle the light without a vertex in its footprint.
  m.box([0,0],3.1,50,.18,49,0x111111)
  m.box([3.63,0],4,.21,.4,.2,0x222222,T.frond)
  for(let i=0;i<6500;i++)m.box([12+i%34,7+(i%12)],3,.5,2,.5,0x444444)
  m.box([0,-2],3,.75,.21,.61,0x111111)
  const full=base.geometry=sectorGeometry(m.bake(),true),indices=full.index.array
  assert(indices instanceof Uint32Array)
  // All four vertical faces of the oversize box are outside the beam.
  const expected=new Uint32Array([...indices.slice(24,60),...indices.slice(-30)])
  let seen=0
  for(let i=0;i<7;i++)pass(scene,light,()=>{
    assert(base.visible)
    if(base.geometry===full){assert.equal(seen,0);return}
    assert(i>0)
    const cut=base.geometry.index
    assert.equal(cut.count,expected.length)
    assert.deepEqual(cut.array,expected)
    seen++
  })
  assert(seen>0)
  assert(base.geometry===full)
  // Invalidate after a move and again while the rebuild is under way.
  extent.z=57;extent.w=37
  pass(scene,light,()=>assert(base.geometry===full))
  extent.z=12.5
  for(let i=0;i<7;i++)pass(scene,light,()=>{
    if(i===6){
      assert(base.geometry.index.count>expected.length)
      assert(base.geometry.index.count<indices.length*.3)
    }
  })
  full.attributes.position.data.needsUpdate=true
  pass(scene,light,()=>assert(base.geometry===full))
  full.dispose()
})

function denseStreet(wide=false){
  const b=new Batch()
  for(const x of [-48,0,48])for(let i=0;i<192;i++)b.box([x,1-i%4],0,1,2,1,0x777777)
  const batch=b.bake()
  if(wide)batch.indices=Uint32Array.from(batch.indices)
  batch.blocks=sectorBlocks(batch)
  const source=sectorGeometry(batch,true),base=new Mesh(source),group=new Group(),scene=new Scene()
  base.layers.mask=7
  group.add(base);scene.add(group)
  const d={}
  const cuts=installSectorCulling(scene,new Map([['0:0',{group,base,d}]]))
  return {base,source,scene,group,d,cuts}
}

test('interrupted passes release borrowed indices before recovery or another camera',()=>{
  const {base,source,scene,cuts}=denseStreet()
  const view=new PerspectiveCamera(46,1,.05,140)
  const start=x=>{
    view.position.set(x,1,16)
    view.updateMatrixWorld()
    scene.updateMatrixWorld()
    scene.onBeforeRender(null,scene,view)
  }
  start(0)
  assert.notEqual(base.geometry,source)
  new GraphicsRecovery().suspend({scene,sectorCuts:cuts})
  assert.equal(base.geometry,source)
  assert.equal(cuts.restore.length,0)
  start(500)
  assert.equal(base.visible,false)
  start(0)
  assert.equal(base.visible,true)
  assert.notEqual(base.geometry,source)
  start(500)
  assert.equal(base.geometry,source)
  scene.onAfterRender()
  assert.equal(base.visible,true)
  source.dispose()
})

test('packed street cuts retain order and use separate, reusable camera, reflection and sun indices',()=>{
  for(const wide of [false,true]){
    const {base,source,scene,group,d,cuts}=denseStreet(wide)
    const view=new PerspectiveCamera(46,1,.05,140),mirror=view.clone(),sun=new OrthographicCamera(-10,10,10,-10,1,61)
    mirror.layers.set(2);sun.layers.set(1)
    const parts=[]
    const draw=(camera,x)=>{
      camera.position.set(group.position.x+x,1,16)
      let part
      pass(scene,camera,()=>{
        assert.equal(base.visible,true)
        part=base.geometry
        assert.notEqual(part,source)
        assert.equal(part.attributes,source.attributes)
        const {index,drawRange}=part
        assert.equal(index.array.constructor,source.index.array.constructor)
        assert(drawRange.count<source.index.count*.55)
        const actual=index.array.subarray(0,drawRange.count)
        let cursor=0,expected=0
        for(const i of source.index.array){
          if(Math.abs(source.attributes.position.getX(i)-x)<1)expected++
          if(i===actual[cursor])cursor++
        }
        assert.equal(cursor,actual.length)
        assert.equal(actual.filter(i=>Math.abs(source.attributes.position.getX(i)-x)<1).length,expected)
      })
      assert.equal(base.geometry,source)
      return part
    }
    for(const [camera,x] of [[view,0],[sun,-48],[mirror,48]]){
      const part=draw(camera,x),version=part.index.version
      assert.equal(draw(camera,x+.05),part)
      assert.equal(part.index.version,version)
      parts.push(part)
    }
    assert.equal(new Set(parts).size,3)
    group.position.x=-128
    draw(view,48)
    for(const key of ['struck','felled','breakage']){
      d[key]=true
      pass(scene,view,()=>assert.equal(base.geometry,source))
      delete d[key]
    }
    source.index.needsUpdate=true
    pass(scene,view,()=>assert.equal(base.geometry,source))
    assert.equal(cuts.bytes,parts.reduce((sum,p)=>sum+p.index.array.byteLength,0))
    let disposed=0
    const check=trackUploads(wide?[source,...parts]:parts)
    for(const part of parts)part.addEventListener('dispose',()=>{disposed++})
    source.dispose()
    check()
    assert.equal(disposed,3)
    assert.equal(cuts.bytes,0)
    assert(source.attributes.position)
  }
})

test('losing WebGL releases both uploaded and cut-only bindings without retiring the source or regenerating indices',()=>{
  const {base,source,scene,cuts}=denseStreet(false)
  const camera=new PerspectiveCamera(46,1,.05,140)
  camera.position.set(0,1,16)
  let part
  pass(scene,camera,()=>{part=base.geometry})
  assert.notEqual(part,source)
  const bytes=cuts.bytes,index=part.index
  const recovery=new GraphicsRecovery()
  for(const upload of [[part],[part,source]]){
    const empty=trackUploads(upload)
    recovery.suspend({scene})
    empty()
    assert.equal(cuts.bytes,bytes)
    pass(scene,camera,()=>assert.equal(base.geometry,part))
    assert.equal(part.index,index)
    assert.equal(part.attributes,source.attributes)
  }
  const final=trackUploads([part,source])
  source.dispose()
  final()
  assert.equal(cuts.bytes,0)
})

test('moving the camera across a cached cut keeps every intersecting triangle, including wide spans',()=>{
  const b=new Batch()
  for(let i=0;i<560;i++){
    const x=i/4-70
    b.box([x,4*Math.sin(x)],0,1,6,1,0x777777)
  }
  b.tri([-110,2,-1],[90,2,-1],[0,20,1],0x777777)
  const batch=b.bake()
  batch.blocks=sectorBlocks(batch)
  const source=sectorGeometry(batch,true),base=new Mesh(source),scene=new Scene(),group=new Group()
  scene.add(group);group.add(base)
  base.layers.mask=7
  const cuts=installSectorCulling(scene,new Map([['0:0',{base,group,d:{}}]]))
  const pts=Array.from({length:source.attributes.position.count},(_,i)=>new Vector3().fromBufferAttribute(source.attributes.position,i))
  const frustum=new Frustum(),clip=new Matrix4(),box=new Box3()
  const camera=new PerspectiveCamera(42,1,.05,210),original=source.index.array.slice()
  let reduced=0
  for(let k=0;k<70;k++){
    if(k===40)group.position.x=-128
    camera.position.set(group.position.x-66+1.9*k,4,11+(k%30)*.89)
    camera.rotation.y=.018*k-.6
    pass(scene,camera,()=>{
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(base.matrixWorld)
      frustum.setFromProjectionMatrix(clip)
      const {index,drawRange}=base.geometry
      const kept=base.visible?index.array.subarray(0,drawRange.count):[]
      if(kept.length<original.length)reduced++
      let cursor=0
      for(let i=0;i<original.length;i+=3){
        if(kept[cursor]===original[i]&&kept[cursor+1]===original[i+1]&&kept[cursor+2]===original[i+2]){
          cursor+=3
          continue
        }
        box.makeEmpty()
        for(let j=0;j<3;j++)box.expandByPoint(pts[original[i+j]])
        assert(!frustum.intersectsBox(box.expandByScalar(.63)),'missing triangle '+i+' on frame '+k)
      }
      assert.equal(kept.length,cursor)
    })
  }
  assert(reduced>50)
  assert.deepEqual(source.index.array,original)
  source.dispose()
  assert.equal(cuts.bytes,0)
})

test('a sharp turn falls back to intact geometry without streaming a new index until the camera settles',()=>{
  const {scene,base,source,cuts}=denseStreet()
  const cam=new PerspectiveCamera(46,1,.05,140)
  cam.position.set(0,1,16)
  let first
  pass(scene,cam,()=>{first=base.geometry;assert(first!==source)})
  const version=first.index.version,bytes=cuts.bytes
  for(const x of [48,-48,48]){
    cam.lookAt(x,1,0)
    pass(scene,cam,()=>{
      assert(base.visible)
      assert(base.geometry===source)
    })
    assert.equal(cuts.bytes,bytes)
    assert.equal(first.index.version,version)
  }
  pass(scene,cam,()=>{
    assert(base.visible)
    assert(base.geometry!==source)
    const {index,drawRange,attributes}=base.geometry
    const shown=index.array.subarray(0,drawRange.count)
    assert(shown.some(i=>attributes.position.getX(i)>47))
    assert(!shown.some(i=>attributes.position.getX(i)<-47))
  })
  source.dispose()
  assert.equal(cuts.bytes,0)
})

test('animated packets and rotor tips stay in the draw even when their launch points are hidden',()=>{
  const b=new Batch()
  for(let i=0;i<560;i++)b.box([i<100?0:-50,0],0,1,2,1,0xffee88,i===197?T.spray:i===382?T.rotor:0)
  const batch=b.bake()
  batch.blocks=sectorBlocks(batch)
  const source=sectorGeometry(batch,true),base=new Mesh(source),scene=new Scene(),group=new Group()
  scene.add(group);group.add(base)
  installSectorCulling(scene,new Map([['0:0',{base,group,d:{}}]]))
  const view=new PerspectiveCamera(50,1,.05,85)
  view.position.set(0,2,9)
  pass(scene,view,()=>{
    const {index,drawRange,attributes}=base.geometry
    assert.notEqual(base.geometry,source)
    const kept=index.array.subarray(0,drawRange.count)
    for(const material of [T.spray,T.rotor]){
      const match=i=>attributes.surfaceData.getX(i)===material
      const expected=source.index.array.filter(match)
      assert(expected.length>0)
      assert.deepEqual(kept.filter(match),expected)
    }
  })
  source.attributes.position.data.needsUpdate=true
  pass(scene,view,()=>assert.equal(base.geometry,source))
})

function survey(wide=false){
  const scene=new Scene(),cuts=installSectorCulling(scene,new Map())
  const view={scene,sectorCuts:cuts,clearPanorama:View.prototype.clearPanorama,
    skylineMaterial:{uniforms:{surveyPhase:{value:{set(){}}},chart:{value:null},soilMap:{value:null}}}}
  const points=[],tones=[],faces=[],boxes=[]
  function add(a,b,c,kind=0,repeat=panoramaIndices/3){
    const id=points.length/3
    points.push(...a,...b,...c)
    for(let i=0;i<3;i++)tones.push(255,0,0,kind===8?kind+i:kind)
    for(let i=0;i<repeat;i++)faces.push(id,id+1,id+2)
    boxes.push(new Box3().setFromPoints([a,b,c].map(v=>new Vector3(...v)))
      .expandByScalar(kind===8?40:kind===252?45:0))
  }
  for(let i=0;i<160;i++){
    const x=Math.sin(i*.17)*900,z=Math.cos(i*.17)*900
    add([x,-4,z],[x,68,z],[x+13,13,z+9])
  }
  // Static positions would be culled even with the reuse margin. Keep
  // the complete motion bounds of billboards and spinning blades.
  add([69,0,-40],[69,0,-40],[69,0,-40],8)
  add([-69,0,-40],[-69,2,-40],[-69,1,-38],252)
  // The horizon vertex shader can change clip Z. Retain this distant face
  // even beyond the test camera's far plane. The final block is partial.
  add([-600,0,-2300],[600,0,-2300],[0,75,-2300],0,1)
  const data={origin:[0,0],soil:new Uint8Array(9*9*4),position:Float32Array.from(points),colour:Uint8Array.from(tones),
    slope:new Int8Array(tones.length),indices:wide?Uint32Array.from(faces):Uint16Array.from(faces)}
  data.blocks=panoramaBlocks(data)
  View.prototype.setPanorama.call(view,data)
  return {view,scene,cuts,data,boxes,mesh:view.skyline,source:view.skyline.geometry}
}

test('panorama cuts preserve order, share vertices and keep the mirror independent across a rebase and replacement',()=>{
  for(const wide of [false,true]){
    const {view,scene,mesh,cuts,data,source}=survey(wide)
    const camera=new PerspectiveCamera(55,1,.065,220),mirror=camera.clone()
    mirror.layers.set(2);mirror.rotation.y=Math.PI
    const draw=cam=>{
      let part
      pass(scene,cam,()=>{
        part=mesh.geometry
        assert(mesh.visible&&part!==source)
        assert.equal(part.attributes,source.attributes)
        assert.equal(part.index.array.constructor,data.indices.constructor)
        assert.equal(part.boundingSphere,source.boundingSphere)
        assert(part.drawRange.count<source.index.count*.6)
      })
      assert.equal(mesh.geometry,source)
      return part
    }
    const main=draw(camera),reflection=draw(mirror),version=main.index.version
    assert.notEqual(main,reflection)
    assert.notEqual(main.index.array[0],reflection.index.array[0])
    assert.deepEqual(main.index.array.slice(main.drawRange.count-2*panoramaIndices-3,main.drawRange.count),
      data.indices.slice(-2*panoramaIndices-3))
    mesh.position.set(-256,0,128)
    camera.position.copy(mesh.position);mirror.position.copy(mesh.position)
    camera.rotation.y=.025
    assert.equal(draw(camera),main)
    assert.equal(draw(mirror),reflection)
    assert.equal(main.index.version,version)
    const bytes=cuts.bytes
    const empty=trackUploads([main,reflection,source])
    new GraphicsRecovery().suspend(view)
    empty()
    assert.equal(cuts.bytes,bytes)
    assert.equal(draw(camera),main)
    assert.equal(draw(mirror),reflection)
    camera.rotation.y=Math.PI
    pass(scene,camera,()=>assert.equal(mesh.geometry,source))
    assert.equal(main.index.version,version)
    mesh.visible=false
    pass(scene,mirror,()=>assert(!mesh.visible&&mesh.geometry===source))
    assert(!mesh.visible)
    let released=0
    const check=trackUploads(wide?[main,reflection,source]:[main,reflection])
    for(const part of [main,reflection])part.addEventListener('dispose',()=>{released++})
    let releasedSoil=0
    const material=view.skylineMaterial
    material.uniforms.soilMap.value.addEventListener('dispose',()=>{releasedSoil++})
    View.prototype.setPanorama.call(view,{...data,blocks:undefined})
    assert.equal(releasedSoil,1)
    assert.deepEqual(material.uniforms.soilMap.value.image.data,data.soil)
    check()
    assert.equal(released,2)
    assert.equal(cuts.bytes,0)
    assert.equal(mesh.parent,null)
    const replacement=view.skyline.geometry
    pass(scene,mirror,()=>assert.equal(view.skyline.geometry,replacement))
    view.clearPanorama()
  }
})

test('cached survey cuts never reject a box meeting the side planes during flight, zoom, roll or relocation',()=>{
  const {view,scene,mesh,source,data,boxes}=survey(true)
  const camera=new PerspectiveCamera(56,1,.065,8200)
  let reduced=0
  const clip=new Matrix4(),frustum=new Frustum()
  for(let k=0;k<88;k++){
    const leg=Math.floor(k/16),step=k%16
    camera.fov=[56,120,16,148,47,73][leg]
    camera.aspect=[1,2.8,.51,1,1.8,1.25][leg]
    camera.updateProjectionMatrix()
    camera.rotation.set(leg===3?-1.2:0,leg*1.34+step*.008,step*.006)
    mesh.position.set(leg===2?256:0,0,leg===4?65537:0)
    camera.position.set(leg===5?1670:step*.95,leg===3?1820:8,step*.16)
    pass(scene,camera,()=>{
      const part=mesh.geometry
      if(leg===4)assert(part===source&&mesh.visible)
      if(part===source&&mesh.visible)return
      reduced++
      clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
      frustum.setFromProjectionMatrix(clip)
      const shown=mesh.visible?part.index.array.subarray(0,part.drawRange.count):[]
      let cursor=0
      for(let b=0;b<boxes.length;b++){
        const start=b*panoramaIndices
        if(shown[cursor]===data.indices[start]){
          const run=data.indices.subarray(start,start+panoramaIndices)
          assert.deepEqual(shown.subarray(cursor,cursor+run.length),run)
          cursor+=run.length
        }else assert(!frustum.intersectsBox(boxes[b]),'missing block '+b+' at '+k)
      }
      assert.equal(cursor,shown.length)
    })
    assert(mesh.visible&&mesh.geometry===source)
  }
  assert(reduced>=12)
  view.clearPanorama()
})

test('mirror scans beyond the source index allowance when the retained cuts are small',()=>{
  const scene=new Scene(),tiles=new Map(),camera=new PerspectiveCamera(46,1,.05,140)
  camera.layers.set(2);camera.position.set(0,1,16)
  // Ten source buffers total 207,360 indices. Each visible third fits
  // comfortably within the separate upload allowance.
  for(let i=0;i<10;i++){
    const {group,base,d}=denseStreet(i%2)
    scene.add(group);tiles.set(i,{group,base,d})
  }
  const cuts=installSectorCulling(scene,tiles)
  const sources=Array.from(tiles.values(),t=>t.base.geometry)
  pass(scene,camera,()=>{
    assert(cuts.budget>0&&cuts.budget<196608)
    for(const [i,{base}] of tiles){
      assert.notEqual(base.geometry,sources[i])
      assert(base.geometry.drawRange.count<sources[i].index.count*.55)
    }
  })
  pass(scene,camera,()=>assert.equal(cuts.budget,196608))
  for(const [i,{base}] of tiles){
    assert.equal(base.geometry,sources[i])
    base.geometry.dispose()
  }
  assert.equal(cuts.bytes,0)
})
