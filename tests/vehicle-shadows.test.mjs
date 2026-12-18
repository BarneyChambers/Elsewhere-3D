import assert from 'node:assert/strict'
import test from 'node:test'
import {VehicleShadows} from '../src/vehicle-shadows.js'
import {vehicleFit} from '../src/vehicle-surface.js'

const car={u:[1,0],pitch:.1,bank:.035}
function lookup(field,x,z){
  const {anchor,texture:{image:{data,width}}}=field
  if(!anchor.z)return []
  const i=Math.floor((x-anchor.x)/8)+16,j=Math.floor((z-anchor.y)/8)+16
  if(i<0||j<0||i>=width||j>=width)return []
  const k=(j*width+i)*4
  return [...data.subarray(k,k+4)].filter(Boolean).map(n=>data.slice(4*n,4*n+12))
}

test('wheel contacts survive a full street, a grid boundary and a world origin shift',()=>{
  const field=new VehicleShadows()
  const draw=shift=>{
    field.begin([8888888+shift,-7000000],[8888888,-7000000])
    for(let j=0;j<18;j++)field.add(j*6-8-shift,118+j*.5,7.9,car,vehicleFit[0])
    field.finish()
  }
  for(const shift of [0,128]){
    draw(shift)
    for(let j=0;j<18;j++)for(const x of [-1.26,1.25])for(const z of [-.82,.82]){
      const centre=j*6-8-shift
      const entry=lookup(field,centre+x,7.9+z).find(a=>a[0]===centre)
      assert.ok(entry)
      assert.equal(entry[4],118+j*.5)
      assert.deepEqual([...entry.slice(8,10)],vehicleFit[0].axle.map(Math.fround))
    }
  }
  assert.ok(field.texture.image.data.byteLength<=24*1024)
})

test('parked rows need no repeated upload and moving contacts leave no stale cells',()=>{
  const field=new VehicleShadows()
  function draw(z){
    field.begin([0,0],[0,0])
    if(z!=null)field.add(1,22,z,car,vehicleFit[1])
    field.finish()
    return field.texture.version
  }
  const parked=draw(18)
  assert.equal(draw(18),parked)
  assert.ok(draw(-18)>parked)
  assert.equal(lookup(field,1,18).length,0)
  assert.equal(lookup(field,1,-18).length,1)
  draw(null)
  assert.equal(lookup(field,1,-18).length,0)
  draw(92)
  assert.equal(lookup(field,1,92).length,1)
})

test('contacts at different elevations keep separate heights and the trailer has one axle',()=>{
  const field=new VehicleShadows()
  field.begin([0,0],[0,0])
  field.add(3.55,50,2,car,vehicleFit[0])
  field.add(3.55,56,2,car)
  field.finish()
  const a=lookup(field,3.55,2)
  assert.equal(a.length,2)
  assert.deepEqual(a.map(x=>x[4]),[50,56])
  assert.deepEqual([...a[1].slice(8,10)],[0,0])
})

test('very crowded squares stay bounded and cannot overwrite other cells or the pose table',()=>{
  const field=new VehicleShadows()
  field.begin([0,0],[0,0])
  for(let i=0;i<200;i++)field.add(4,i,4,car,vehicleFit[0])
  field.finish()
  assert.deepEqual(lookup(field,4,4).map(x=>x[4]),[0,1,2,3])
  assert.deepEqual(lookup(field,12,4),[])
  assert.equal(field.count,128)
  assert.equal(field.omitted,72)
  assert.ok(field.cellOmissions>=124)
  const cells=field.cellOmissions
  field.begin([0,0],[0,0])
  for(let i=0;i<200;i++)field.add(4,i,4,car,vehicleFit[0])
  field.finish()
  assert.equal(field.cellOmissions,cells)
  assert.equal(field.omitted,72)
  field.begin([0,0],[0,0])
  field.add(-122.9,4,0,car,vehicleFit[1])
  field.add(0,7,122.9,car,vehicleFit[0])
  field.add(0,8,-128,car,vehicleFit[1])
  field.finish()
  assert.equal(field.count,2)
  assert.equal(lookup(field,-124,0)[0][4],4)
  assert.equal(field.omitted,0)
  assert.equal(field.cellOmissions,0)
  assert.equal(lookup(field,0,124)[0][4],7)
  assert.deepEqual(lookup(field,0,-126),[])
})
