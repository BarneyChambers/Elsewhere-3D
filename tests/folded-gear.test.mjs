import test from 'node:test'
import assert from 'node:assert/strict'
import {NodeIO} from '@gltf-transform/core'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {library} from '../src/crowd.js'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {looseGeometry,looseMaterial} from '../src/drop-models.js'
import {dropRadius} from '../src/stock/placing.js'
import {looseFabric} from '../src/item-models/folded.js'
import {dress,garmentFabric} from '../src/wardrobe/wardrobe.js'
import {items} from '../src/items.js'
import {world} from './fixture.mjs'
import {takeNearby} from '../src/vicinity.js'
import {packStamp} from '../src/inventory-art.js'
import {costumes} from '../src/wardrobe/costume-loot.js'
import {embroidery} from '../src/item-art/stagewear.js'

const io=new NodeIO()
const doc=await io.read('assets/characters/'+library[0]+'.glb')
for(const image of doc.getRoot().listTextures())image.dispose()
const {scene}=await new GLTFLoader().parseAsync(new Uint8Array(await io.writeBinary(doc)).buffer,'')
const skeleton=scene.getObjectByProperty('isSkinnedMesh',true).skeleton

test('all loose wearable cuts are finite, fit the ground and keep their trims without a body or animation',()=>{
  const distinct=new Set()
  for(const [id,cut] of Object.entries(inventoryGear)){
    const m=looseGeometry(id,skeleton)
    const {position,unfolded,finish,dye,uv,skinIndex,rigJoints}=m.attributes
    assert.equal(unfolded.count,position.count)
    assert.notEqual(unfolded.array,position.array)
    if(id==='found_chefJacket'){
      const axis=d=>Math.max(...d)-Math.min(...d)
      const span=a=>axis(Array.from({length:a.count},(_,i)=>a.getY(i)))
      assert.ok(span(unfolded)>span(position)*2,'checks need the original length of the body')
    }
    assert.ok(m.index.count>0&&m.index.count<=24000,id)
    assert.equal(m.index.count%3,0,id)
    assert.ok(m.index.array.every(i=>i<position.count),id)
    assert.ok(m.boundingSphere.radius>0&&m.boundingSphere.radius<1.25,id)
    assert.ok(Math.abs(m.boundingBox.min.y-.006)<1e-5&&m.boundingBox.max.y<.8,id)
    const {max}=m.boundingBox
    assert.ok(Math.hypot(max.x,max.z)<=dropRadius(id),id+' overhangs its floor space')
    assert.ok(!skinIndex&&!rigJoints,id)
    for(const attribute of Object.values(m.attributes)){
      assert.equal(attribute.count,position.count,id)
      assert.ok(attribute.array.every(Number.isFinite),id)
    }
    for(let i=0;i<position.count;i++){
      assert.ok(finish.getX(i)>=-1,cut+' is carrying an unrelated skin panel')
      assert.equal(uv.getX(i),0,id+' moves with a walking pose')
    }
    const signature=Buffer.from(position.array.buffer).toString('base64')+Buffer.from(dye.array.buffer).toString('base64')
    assert.ok(!distinct.has(signature),id+' is missing distinguishing details')
    distinct.add(signature)
    m.dispose()
  }
  assert.equal(distinct.size,Object.keys(inventoryGear).length)
  assert.ok(distinct.size>=308)
})

test('a blue checked chef jacket survives a drop, reload and transfer beside the same plain white cut',()=>{
  const g=world({testKit:false}),id='found_chefJacket'
  const blue={color:0x195388,pattern:'check'},ivory={color:0xf3e9c8,pattern:'plain'}
  const a=g.addDrop([.3,-1],'dropped',null,{[id]:1}),b=g.addDrop([-.3,-1],'dropped',null,{[id]:1})
  g.storedFabrics[a.id]={[id]:blue}
  g.storedFabrics[b.id]={[id]:ivory}
  const h=world({testKit:false,saved:structuredClone(g.snapshot())})
  const dye=f=>looseFabric(h,h.renderObjects().find(o=>o.id===f.id))
  assert.deepEqual(dye(a),blue)
  assert.deepEqual(dye(b),ivory)
  const one=looseGeometry(id,skeleton,dye(a)),two=looseGeometry(id,skeleton,dye(b))
  assert.deepEqual(one.attributes.position.array,two.attributes.position.array)
  assert.notDeepEqual(one.attributes.dye.array,two.attributes.dye.array)
  assert.notDeepEqual(one.attributes.finish.array,two.attributes.finish.array)
  one.dispose()
  two.dispose()
  const stamp=packStamp(h,id,null,a)
  assert.notEqual(stamp,packStamp(h,id,null,b))
  assert.ok(takeNearby(h,a.id,id))
  assert.equal(packStamp(h,id),stamp)
  assert.ok(h.drop(id))
  assert.deepEqual(dye(h.drops.at(-1)),blue)
  assert.deepEqual(dye(b),ivory)
})

test('floor materials share one static fabric program and old undyed drops use the player palette',()=>{
  const g=world(),view={material:extra=>({extra,defines:{}})}
  g.wardrobe=dress(1,334)
  const a=looseMaterial('pack',view)
  assert.equal(a,looseMaterial('found_toque',view))
  assert.equal(a.defines.TAILORED,1)
  assert.equal(a.defines.STATIC_PORTRAIT,1)
  assert.deepEqual(looseFabric(g,{id:'drop/old',loose:'jacket'}),garmentFabric(g.wardrobe,'fieldJacket'))
  assert.equal(looseFabric(g,{id:'drop/old',loose:'eggs'}),undefined)
})

test('the wardrobe sets all have their matching case colour and separate embroidered badges',()=>{
  const seen=new Set()
  for(const {id,preset} of costumes){
    const m=looseGeometry(id)
    assert.equal(items[id].costume,preset)
    const c=Number.parseInt(embroidery[preset][0].slice(1),16)
    const pts=m.attributes.position,ink=m.attributes.surfaceData
    assert.ok(Array.from({length:pts.count},(_,i)=>ink.getY(i)).includes(c))
    assert.ok(m.index.count>0&&m.index.count<1800)
    assert.ok(pts.data.array.every(Number.isFinite))
    const mark=Array.from({length:pts.count},(_,i)=>[pts.getX(i),pts.getY(i),pts.getZ(i)]).join()
    assert.ok(!seen.has(mark),id)
    seen.add(mark)
    m.dispose()
  }
  assert.equal(seen.size,20)
})
