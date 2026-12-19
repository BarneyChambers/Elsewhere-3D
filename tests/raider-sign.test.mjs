import test from 'node:test'
import assert from 'node:assert/strict'
import {Matrix4,Mesh,Object3D,Vector3} from 'three'
import {house} from './raid-house.mjs'
import {world} from './fixture.mjs'
import {raidDoors,signBatch,syncWarningSign} from '../src/raider-sign.js'
import {geometry} from '../src/actors.js'

test('a warning follows its hinge, faces the street on either side and disappears on clearance',()=>{
  const g=world({},house())
  g.raids.update(0)
  const f=g.space.sectors.get('0:0').doors[0]
  const records=new Set()
  const geo=geometry(signBatch())
  let count=0
  const create=()=>{count++;return new Mesh(geo)}
  for(const inward of [-1,1]){
    const mesh=new Object3D(),door={mesh,f,inward}
    const living=raidDoors(g,records)
    assert.equal(living.size,1)
    syncWarningSign(door,living,g.seedInt,create)
    const plate=mesh.children[0]
    assert.ok(plate.visible)
    assert.ok(Math.abs(plate.position.x-f.w*.5)<.06)
    assert.ok(plate.position.y>=1.41&&plate.position.y<1.95)
    assert.ok(plate.position.z*inward>.067)
    mesh.rotation.y=.61
    mesh.updateMatrixWorld(true)
    const pose=new Vector3(0,0,1).transformDirection(plate.matrixWorld)
    const out=new Vector3(0,0,inward).applyMatrix4(new Matrix4().makeRotationY(.61))
    assert.ok(pose.dot(out)>.98)
    syncWarningSign(door,living,g.seedInt,create)
    assert.equal(mesh.children.length,1)
    syncWarningSign(door,new Set(),g.seedInt,create)
    assert.equal(plate.visible,false)
  }
  assert.equal(count,2)
  const actors=[...g.raids.actors.values()]
  for(const a of actors.slice(1))g.raids.hurt(a,200)
  assert.equal(raidDoors(g,records).size,1)
  g.raids.hurt(actors[0],200)
  assert.equal(raidDoors(g,records).size,0)
  assert.equal(raidDoors({raids:g.raids,mode:'explore'},records).size,0)
  geo.dispose()
})

test('one shared solid sign is legible on both door sizes and fits above the letter plate',()=>{
  const geo=geometry(signBatch())
  geo.computeBoundingBox()
  const {min,max}=geo.boundingBox
  assert.ok(min.x>=-.61&&max.x<=.61&&max.x-min.x>=1)
  assert.ok(min.y>=-.245&&max.y<=.245&&max.y-min.y>=.31)
  assert.ok(min.z>=-.033&&max.z<=.055)
  assert.ok(geo.index.count/3<520)
  assert.ok(Number.isFinite(geo.boundingSphere.radius))
  geo.dispose()
})
