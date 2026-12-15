import assert from 'node:assert/strict'
import test from 'node:test'
import {SIZE} from '../src/geo.js'
import {fellTree} from '../src/tree-impact.js'
import {breakWindow} from '../src/windows.js'
import {flat,world} from './fixture.mjs'

function post(x,z,extra={}){
  return {a:[x,z],b:[x,z],y:0,r:.1,h:2,...extra}
}
function dense(i=0){
  // Furnish the far corner with stationary furniture so every case also
  // exercises the dense sector path, leaving the central street clear.
  return flat(i,0,Array.from({length:180},(_,j)=>post(
    i*SIZE-59+j%15,43+Math.floor(j/15),{entity:'shelf/'+j})))
}
function obstacles(g,...points){
  const f=g.horde.flow
  f.raster(g)
  return points.map(p=>f.wall[f.index(p)])
}

test('navigation keeps doors, glass, trees, loose props and raised floors distinct',()=>{
  const d=dense(),door=post(8,0,{door:'gate'}),tree=post(12,0,{tree:{h:6,lx:0,lz:0}})
  const prop=post(17,0,{loose:{}}),glass=post(23,0,{glazing:{room:'shop'}})
  const upper=post(28,0,{y:3}),fence=post(34,0,{fence:true})
  d.solids.push(door,tree,prop,glass,upper,fence)
  d.doors.push({id:'gate',p:door.a,out:[0,1],u:[1,0],w:1.2,y:0})
  const g=world({},d),read=()=>obstacles(g,door.a,tree.a,prop.a,glass.a,upper.a,fence.a)
  assert.deepEqual(read(),[1,1,1,1,0,0])
  g.space.open.add('gate')
  breakWindow(g,{id:'shop@2/0/500',p:glass.a,y:1,u:[1,0],out:[0,1]})
  fellTree(g,d,tree,{id:'car',p:[12,-2],u:[0,1]},17,[0,1],.9)
  prop.snapped=true
  assert.deepEqual(read(),[0,0,0,1,0,0])
  g.space.blocked.add('gate')
  const landed=post(34,0,{entity:'bin',loose:prop.loose})
  d.solids.push(landed)
  g.space.index(d,[landed])
  assert.deepEqual(read(),[1,0,0,1,0,1])
})

test('a parked car, a vehicle roof and a recovered wreck update the field',()=>{
  const d=dense(),wreck={id:'wreck',p:[14,0],u:[1,0],y:0,model:0}
  d.wrecks.push(wreck)
  d.solids.push(post(...wreck.p,{entity:wreck.id}))
  const g=world({},d),car={id:'car',p:[5,0],u:[1,0],y:0,model:0}
  const read=()=>obstacles(g,[7,0],wreck.p,[25,0])
  g.vehicles[car.id]=car;g.reindex()
  assert.deepEqual(read(),[1,1,0])
  g.support=car.id
  assert.deepEqual(read(),[0,1,0])
  g.support=wreck.id
  assert.deepEqual(read(),[1,0,0])
  g.support=null;car.p=[23,0];g.space.reposition(car)
  assert.deepEqual(read(),[0,1,1])
  g.space.detachWreck(wreck)
  assert.deepEqual(read(),[0,0,1])
})

test('cross-sector walls use resident terrain and shallow water survives an empty shoreline',()=>{
  const d=dense(),other=dense(1)
  d.solids.push(post(65,0,{b:[61,0],y:5}))
  other.solids.push(post(68,4,{b:[61,4],y:5}),post(79,6,{y:5}))
  other.heights.fill(5)
  const g=world({},d),read=()=>obstacles(g,[62,0],[65,0],[62,4],[79,6],[77,2])
  assert.deepEqual(read(),[0,0,0,0,0])
  g.integrate(other)
  assert.deepEqual(read(),[1,1,1,1,0])
  g.unload(other.key)
  assert.deepEqual(read(),[0,0,0,0,0])
  const shore=flat(1,0)
  shore.shore=new Uint8Array(SIZE*SIZE)
  shore.shore[(SIZE/2+2)*SIZE+13]=1
  g.integrate(shore)
  assert.deepEqual(read(),[0,0,0,0,1])
  g.p=[99,-13]
  assert.deepEqual(read(),[0,0,0,0,1])
  g.unload(shore.key)
  other.heights.fill(0)
  g.integrate(other)
  assert.deepEqual(read(),[0,0,0,0,0])
})
