import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {View} from '../src/renderer.js'
import {Batch,STRIDE,T,canyonStone} from '../src/mesh.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {materialTable,pageCapacity,sectorMaterial} from '../src/world-depth/render/material-table.js'
import {flat} from './fixture.mjs'

function scene() {
  const view = Object.assign(Object.create(View.prototype),{
    scene:new Scene(),tiles:new Map(),uniforms:{signs:{value:null}},maskBytes:0,sectorBytes:0
  })
  view.mat=view.material()
  view.mat.defines.STAIR_SHADE=1
  return view
}
const bindings = [
  [T.concrete,'near-block',.78,0], [T.slotWall,'fluted-rock',.81,0],
  [T.officeGlass,'distant-tower',.13,0], [T.enamel,'motor-paint',.37,.2]
].map(([surface,role,roughness,metal]) => ({surface,role,roughness,metal,occlusion:1}))

test('one bounded page for equivalent finishes regardless of instance order', () => {
  const page=materialTable([...bindings,...structuredClone(bindings).reverse()])
  assert.deepEqual(page,materialTable(bindings.toReversed()))
  assert.equal(page.rows.length,4)
  assert.equal(page.values.byteLength,128)
  assert.equal(page.values[16],-1)
  assert.throws(() => materialTable([...bindings,{...bindings[0],role:'changed'}]),/Conflicting/)
  assert.throws(() => materialTable([{...bindings[0],surface:255}]),/Invalid/)
  assert.throws(() => materialTable([{...bindings[0],metal:NaN}]),/Invalid/)
  const full=Array.from({length:pageCapacity},(_,surface) => ({...bindings[0],surface}))
  assert.equal(materialTable(full).values[0],0)
  assert.throws(() => materialTable([...full,bindings[1]]),/full/)
  const view=scene()
  assert.equal(sectorMaterial(view,null,[]),view.mat)
  const a=sectorMaterial(view,null,bindings), b=sectorMaterial(view,null,bindings)
  a.uniforms.finishPage.value[0]=999
  assert.notEqual(b.uniforms.finishPage.value[0],999)
  assert.equal(b.uniforms.signs,view.mat.uniforms.signs)
  assert.equal(view.mat.uniforms.finishPage,undefined)
})

test('base and deferred detail preserve every interleaved byte and collision record', () => {
  const batch=new Batch()
  for (const [i,{surface}] of bindings.entries())
    batch.wall([i,0],[i+1,0],0,1,i===1?canyonStone.shale:0x3c4150,surface)
  const original=batch.bake()
  const results=[]
  for (const extended of [false,true]) {
    const view=scene()
    const d={...flat(),labels:[],doors:[],mask:new Uint8Array(4),base:batch.bake(),
      glass:new Batch().bake(),detailLayout:[batch.n,original.indices.length]}
    if (extended) d.finishes=bindings
    const solids=structuredClone(d.solids)
    view.addTile(d)
    view.addDetail(d,batch.bake(),0)
    const {mat,base,near}=view.tiles.get(d.key)
    assert.equal(mat.defines.FINISH_COUNT,extended?pageCapacity:undefined)
    for (const mesh of [base,near]) {
      assert.equal(mesh.material,mat)
      const surface=mesh.geometry.attributes.surfaceData
      assert.equal(surface.data.stride,10)
      assert.equal(surface.offset,8)
      assert.deepEqual(surface.data.array,original.data)
      assert.deepEqual(mesh.geometry.index.array,original.indices)
      for (let i=0;i<4;i++) assert.equal(surface.getX(4*i),bindings[i].surface)
      assert.equal(surface.getY(4),canyonStone.shale)
    }
    assert.deepEqual(d.solids,solids)
    results.push(view.sectorBytes)
    let drops=0
    mat.addEventListener('dispose',()=>drops++)
    assert.ok(view.dropDetail(d))
    assert.equal(drops,0)
    view.removeTile(d.key)
    assert.equal(drops,Number(extended))
    assert.equal(view.sectorBytes,0)
  }
  assert.equal(results[0],results[1])
})

test('generated slot walls select a finish without changing the rock palette', () => {
  const world=new World('Halcyon'), site=world.canyon('slot')
  const sector=new Land(world).generate(...site.p.map(tile),0)
  const page=materialTable(sector.finishes)
  assert.deepEqual(page.rows,[bindings[1]])
  const data=sector.base.data
  let count=0
  for (let i=0; i<data.length; i+=STRIDE) if (data[i+8]===T.slotWall) {
    assert.equal(data[i+9],canyonStone[site.rock])
    count++
  }
  assert.ok(count>0)
})
