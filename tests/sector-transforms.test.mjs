import test from 'node:test'
import assert from 'node:assert/strict'
import {BoxGeometry,MeshBasicMaterial,Scene,Vector3} from 'three'
import {View} from '../src/renderer.js'
import {SIZE} from '../src/geo.js'
import {doorSwing} from '../src/interaction.js'
import {shutterHeight} from '../src/garage-space.js'
import {Batch} from '../src/mesh.js'
import {flat} from './fixture.mjs'

test('the first flight frame masks coarse ground in loaded sectors, including on low quality',()=>{
  const chart={value:{}},uniforms={flight:{},detailFade:{}}
  const view=Object.assign(Object.create(View.prototype),{
    origin:[-128,384],panoramaOrigin:[-256,256],quality:0,uniforms,
    skyline:{position:new Vector3()},skylineMaterial:{uniforms:{chart}},backdrop:{value:0}
  })
  view.syncSkyline(true,.035)
  assert.equal(uniforms.detailFade.value,1)
  assert.equal(uniforms.flight.value,2)
  assert.equal(view.skyline.visible,true)
  assert.deepEqual(view.skyline.position.toArray(),[-128,0,-128])
  view.syncSkyline(false,.035)
  assert.equal(uniforms.detailFade.value,0)
  assert.equal(view.skyline.visible,false)
  view.quality=2
  view.backdrop.value=0
  view.syncSkyline(false,.035)
  assert.equal(uniforms.detailFade.value,.035*1.23)
  chart.value=null
  view.syncSkyline(true,.035)
  assert.equal(uniforms.flight.value,1)
  assert.equal(uniforms.detailFade.value,0)
})

test('doors keep their poses between passes and across a change of sector',()=>{
  const scene=new Scene(),mat=new MeshBasicMaterial(),model=new BoxGeometry()
  scene.matrixAutoUpdate=scene.matrixWorldAutoUpdate=false
  const view=Object.assign(Object.create(View.prototype),{
    scene,mat,doorGeo:[model,model,model],shutters:[],tiles:new Map(),openLeaves:[],
    quality:0,origin:[0,0],uniforms:{drawLimit:{value:146},detailFade:{value:0},powder:{value:0}}
  })
  const door={id:'a',p:[SIZE,1],a:[SIZE,0],u:[0,1],out:[-1,0],y:5,w:1.42}
  const roller={...door,id:'b',a:[SIZE+2,0],roller:true,finish:1,w:3.8}
  const d={...flat(1),labels:[],lights:[],doors:[door,roller],mask:new Uint8Array(4),
    base:new Batch().bake(),near:new Batch().bake(),glass:new Batch().bake()}
  const g={p:[SIZE,0],time:0,space:{open:new Set()},doorTimers:{}}
  view.addTile(d)
  const {doors:[leaf,bay],floor}=view.tiles.get(d.key)
  const update=()=>{view.syncTiles(g,[]);scene.updateMatrixWorld()}
  const point=mesh=>new Vector3().setFromMatrixPosition(mesh.matrixWorld).toArray()
  update()
  assert.deepEqual(point(leaf.mesh),[SIZE,5,0])
  const closed=leaf.mesh.matrixWorld.clone()
  for(const id of ['a','b']){
    g.space.open.add(id)
    g.doorTimers[id]={from:0,to:1,length:1,until:1}
  }
  g.time=.5
  update()
  assert.equal(leaf.mesh.rotation.y,-Math.PI/2+doorSwing/2)
  assert(!leaf.mesh.matrixWorld.equals(closed))
  assert.deepEqual(point(bay.mesh),[SIZE+2,5+shutterHeight/2,0])
  assert.equal(bay.mesh.matrixWorld.elements[5],.5)
  assert.deepEqual(view.openLeaves,[leaf])
  g.time=1
  view.origin=[SIZE,0]
  update()
  assert.deepEqual(point(floor),[0,0,0])
  assert.deepEqual(point(leaf.mesh),[0,5,0])
  assert.deepEqual(point(bay.mesh),[2,5+shutterHeight,0])
  let writes=0
  for(const mesh of [leaf.mesh,bay.mesh,floor])mesh.updateMatrix=()=>writes++
  update()
  assert.equal(writes,0)
  view.removeTile(d.key)
})
