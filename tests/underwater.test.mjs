import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene,Vector3,Vector4} from 'three'
import {GRID,HALF,SIZE} from '../src/geo.js'
import {floorGeometry,lensDepth,Underwater} from '../src/underwater.js'
import {sampleWaves} from '../src/waves.js'

const count=(GRID+1)**2
const layer=value=>new Float32Array(count).fill(value)
const sea=(x=0,z=0)=>({origin:[x,z],heights:layer(0),seafloor:layer(-13)})
const game=tile=>({seedInt:207,time:105,localWeather:{wind:[11,-9],storm:1},space:{get:()=>tile}})
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)

test('lens immersion follows both water triangles, including their shared diagonal',()=>{
  const tile=sea(),g=game(tile),x=SIZE/GRID
  const a=sampleWaves(g,[0,0],13).height,b=sampleWaves(g,[x,0],13).height
  const c=sampleWaves(g,[0,x],13).height,d=sampleWaves(g,[x,x],13).height
  close(lensDepth(g,[x*.25,x*.25],-2),2+.5*a+.25*b+.25*c)
  close(lensDepth(g,[x*.5,x*.5],-2),2+.5*b+.5*c)
  close(lensDepth(g,[x*.75,x*.75],-2),2+.25*b+.25*c+.5*d)
  assert.equal(lensDepth(g,[0,0],a+.01),0)
  close(lensDepth(g,[0,0],a-.01),.01)
  assert.equal(lensDepth(g,[0,0],-20),0)
  assert.equal(lensDepth(game(null),[0,0],-1),0)
  assert.equal(lensDepth(game({heights:layer(0)}),[0,0],-1),0)
})

test('inland beds stay at their surveyed elevation, including raised basins and signed dry banks',()=>{
  const tile={heights:layer(32),origin:[0,0],riverDepth:layer(1.6)}
  const g=game(tile),probe={}
  close(lensDepth(g,[0,0],33,probe),.6+sampleWaves(g,[0,0],1.6,'lake').height)
  assert.ok(probe.inland)
  tile.riverFlow=new Uint8Array(count)
  close(lensDepth(g,[0,0],33,probe),.6+sampleWaves(g,[0,0],1.6,'river').height)
  const bed=floorGeometry(tile)
  assert.equal(bed.index.count,GRID*GRID*6)
  assert.equal(bed.attributes.position.getY(0),32)
  close(bed.attributes.column.getX(0),1.6)
  assert.equal(bed.attributes.normal.getY(0),1)
  bed.dispose()
  tile.riverDepth.fill(-1)
  assert.equal(lensDepth(g,[0,0],32.04),0)
  assert.equal(floorGeometry(tile),null)
})

test('a shoreline reuses exact seafloor vertices and elevation, leaving dry triangles out',()=>{
  const tile=sea()
  tile.seafloor.fill(0)
  tile.seafloor[0]=-1.625
  const bed=floorGeometry(tile)
  assert.deepEqual(Array.from(bed.index.array),[0,GRID+1,1])
  const positions=bed.attributes.position
  close(positions.getX(0),-HALF)
  close(positions.getZ(0),-HALF)
  close(positions.getY(0),-1.625)
  assert.equal(bed.attributes.column.getX(0),1.625)
  bed.dispose()
  assert.equal(floorGeometry({}),null)
})

test('underwater draws are bounded, follow the floating origin and dispose on eviction, surfacing or reset',()=>{
  const view={cam:{position:new Vector3(HALF,-3,HALF)},origin:[0,0],scene:new Scene(),tiles:new Map(),
    uniforms:{day:{value:.7},immersion:{value:new Vector4()}},particles:{visible:true}}
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)view.tiles.set(i+' '+j,{d:sea(SIZE*i,SIZE*j)})
  const tile=view.tiles.get('0 0').d,g=game(tile),camera=new Underwater()
  camera.update(view,g)
  assert.equal(camera.surfaces.size,4)
  assert.equal(view.scene.children.length,4)
  assert.equal(view.particles.visible,false)
  assert.equal(view.uniforms.immersion.value.x,1)
  assert.equal(view.uniforms.immersion.value.z,0)
  const original=camera.surfaces.get(tile)
  const releases={geometry:0,material:0}
  camera.material.addEventListener('dispose',()=>releases.material++)
  for(const mesh of camera.surfaces.values())mesh.geometry.addEventListener('dispose',()=>releases.geometry++)
  view.origin=[SIZE,SIZE]
  view.cam.position.set(-HALF,-3,-HALF)
  camera.update(view,g)
  assert.equal(camera.surfaces.get(tile),original)
  assert.deepEqual(original.position.toArray(),[-SIZE,0,-SIZE])
  camera.drop(tile)
  assert.equal(releases.geometry,1)
  assert.equal(original.parent,null)
  view.cam.position.y=4
  camera.update(view,g)
  assert.ok(view.scene.children.every(mesh=>!mesh.visible))
  assert.equal(view.uniforms.immersion.value.x,0)
  for(let i=0;i<100;i++)camera.update(view,g)
  assert.equal(camera.surfaces.size,0)
  assert.equal(view.scene.children.length,0)
  assert.deepEqual(releases,{geometry:4,material:1})
  camera.clear()
  assert.deepEqual(releases,{geometry:4,material:1})
  view.cam.position.y=-2
  camera.update(view,g)
  assert.equal(camera.surfaces.size,4)
  camera.clear()
  assert.equal(view.scene.children.length,0)
})
