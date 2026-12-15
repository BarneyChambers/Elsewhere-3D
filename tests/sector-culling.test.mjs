import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3,Frustum,Group,Matrix4,Mesh,OrthographicCamera,PerspectiveCamera,Scene,Vector3} from 'three'
import {Batch,T,batchSphere} from '../src/mesh.js'
import {geometry} from '../src/actors.js'
import {sectorGeometry,installSectorCulling} from '../src/sector-culling.js'
import {ground} from '../src/renderer.js'
import {GRID,SIZE} from '../src/geo.js'
import {coverSize} from '../src/ground-cover.js'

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
