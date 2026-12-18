import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {LampHalos} from '../src/weather.js'
import {Land} from '../src/tiles.js'
import {centerBox,tile} from '../src/geo.js'
import {harbourLight,harbourSkyline} from '../src/harbour-light.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'

function skyline(fs,origin=[0,0]){
  const vertices=[],triangles=[]
  const add=(...v)=>vertices.push(v)-1
  harbourSkyline(fs,742,origin,centerBox(origin,1640),()=>0,add,triangles)
  for(const k of triangles)assert.ok(k>=0&&k<vertices.length)
  return {vertices,triangles}
}

const point=[83.5,-232],light={id:'lamp',kind:'point',tags:{man_made:'lighthouse',height:'28'},p:[point]}
test('the gallery, paint breaks, taper and lantern overlap the exact playable rings',()=>{
  const origin=[0,-256],base=new Batch(origin),solids=[],lights=[]
  const tile={base,h:()=>0,solid:(...row)=>solids.push(row),lights}
  harbourLight(tile,light)
  const {vertices,triangles}=skyline([light],origin)
  assert.ok(vertices.length>90&&vertices.length<base.n)
  assert.ok(triangles.length>500)
  const packed=base.data
  for(const [i,[x,y,z,colour,kind]] of vertices.entries()){
    assert.deepEqual([x,y,z],Array.from(packed.subarray(STRIDE*i,STRIDE*i+3)))
    const lamp=packed[STRIDE*i+8]===T.harbourLamp
    assert.equal(kind,lamp?73:74)
    if(lamp)assert.equal(colour,0xfce0a1)
  }
  assert.deepEqual(lights,[{p:point,y:28*.9+.62+.05*28,kind:'lamp',marine:true}])
  assert.deepEqual(solids,[[point,point,0,28,null,3.41]])
})

test('the breakwater keeps deterministic rock spacing and no duplicate lowland beacons',()=>{
  const wall={id:'wall',kind:'line',tags:{man_made:'breakwater'},p:[[1,0],[9,0],[9,5]]}
  const fs=[wall,{...light,polder:{kind:'beacon'}},{...light,port:{}}]
  const a=skyline(fs),b=skyline(fs,[256,0])
  assert.equal(a.vertices.length,4*11)
  assert.equal(a.triangles.length,4*15*3)
  assert.deepEqual(a.triangles,b.triangles)
  for(const [i,v] of a.vertices.entries()){
    assert.ok(Math.abs(v[0]-b.vertices[i][0]-256)<1e-6)
    assert.deepEqual(v.slice(1),b.vertices[i].slice(1))
  }
  assert.equal(skyline([light],[2000,0]).vertices.length,0)
})

test('an offshore watch keeps a steady halo at night even with a full street lamp batch',()=>{
  const day={value:0},batch=new LampHalos({day})
  const lights=Array.from({length:76},(_,i)=>({kind:'lamp',p:[i,3],y:5}))
  lights.push({kind:'lamp',marine:true,p:[212,9],y:18})
  const tiles=[{d:{lights},group:{visible:true}}]
  const {position,marine}=batch.geometry.attributes
  batch.sync(tiles,[0,0],[128,0])
  assert.equal(batch.geometry.drawRange.count,64)
  assert.equal(position.getX(63),84)
  assert.equal(marine.getX(63),1)
  lights.push({kind:'lamp',marine:true,p:[-201,17],y:23})
  batch.sync(tiles,[0,0],[0,0])
  assert.equal(position.getX(63),212)
  assert.equal(position.getX(62),-201)
  assert.equal(marine.getX(62),1)
  lights.pop()
  assert.ok(batch.layers.isEnabled(2))
  assert.equal(batch.material.depthTest,true)
  const {d}=tiles[0]
  d.lights=lights.slice(-1)
  batch.sync(tiles,[0,0],[128,0])
  assert.equal(batch.geometry.drawRange.count,1)
  assert.equal(marine.getX(0),1)
  batch.sync(tiles,[-72,0],[0,0])
  assert.equal(batch.visible,false)
  d.lights=lights.slice(0,1)
  batch.sync(tiles,[0,0],[0,0])
  assert.equal(marine.getX(0),0)
  day.value=1
  batch.sync(tiles,[0,0],[0,0])
  assert.equal(batch.visible,false)
  batch.geometry.dispose()
  batch.material.dispose()
})

test('Claymoor keeps a lit distant watch in the correct place on either side of a survey change',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const p=[333838,33291],origin=panoramaOrigin(p)
  const f=w.query(centerBox(p,316),16).find(f=>f.tags.man_made==='lighthouse')
  const position=f.p[0],h=+f.tags.height
  const d=land.generate(...position.map(tile),0,'coarse')
  const pedestal=d.solids.find(s=>s.a[0]===position[0]&&s.a[1]===position[1]&&s.h===h)
  assert.ok(pedestal)
  for(const [res,offset] of [[0,0],[256,-256]]){
    const shift=[origin[0]+offset,origin[1]]
    const chart=panorama(land,shift,res)
    const lit=[]
    for(let i=0;i<chart.colour.length;i+=4)if(chart.colour[i+3]===73){
      const k=i*3/4
      const dx=chart.position[k]+shift[0]-position[0]
      const dz=chart.position[k+2]+shift[1]-position[1]
      if(Math.hypot(dx,dz)<1.6)lit.push(chart.position[k+1])
    }
    assert.equal(lit.length,30)
    assert.ok(Math.abs(Math.min(...lit)-pedestal.y-h*.9-.62)<.001)
    assert.ok(Math.abs(Math.max(...lit)-pedestal.y-h-.62)<.001)
  }
})
