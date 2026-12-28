import test from 'node:test'
import assert from 'node:assert/strict'
import {world,aimAt} from './fixture.mjs'
import {items} from '../src/items.js'
import {recordings} from '../src/recordings.js'
import {papers} from '../src/papers.js'
import {looseId,groundName} from '../src/stock/loose.js'
import {STRIDE,T} from '../src/mesh.js'
import {detailDrops,looseGeometry,looseMaterial,objectBatch} from '../src/drop-models.js'
import {dropRadius} from '../src/stock/placing.js'
import {inventoryGear} from '../src/wardrobe/ratings.js'
import {weaponMaterial,setMechanism} from '../src/weapon-finish.js'
import {takeNearby} from '../src/vicinity.js'

const visible=(g,f)=>g.renderObjects().find(o=>o.id===f.id)

test('a real dropped stack names the goods, survives a save and vanishes on the last pickup',()=>{
  const g=world({testKit:false})
  assert.ok(g.drop('water',2))
  const f=g.drops.at(-1)
  assert.equal(groundName(g,f),'Dropped · Spring water × 2')
  assert.equal(visible(g,f).loose,'water')
  const restored=world({testKit:false,saved:structuredClone(g.snapshot())})
  assert.equal(visible(restored,f).loose,'water')
  assert.equal(takeNearby(restored,f.id,'water'),1)
  assert.equal(groundName(restored,f),'Dropped · Spring water')
  assert.equal(takeNearby(restored,f.id,'water'),1)
  assert.equal(visible(restored,f),undefined)
  assert.equal(restored.bag.water,2)
  assert.equal(takeNearby(restored,f.id,'water'),0)
})

test('the floor, interaction and nearby bag agree when milk spoils, without rendering changing the save',()=>{
  const g=world({testKit:false}),f=g.addDrop([0,-1],'dropped',null,{milk:2})
  aimAt(g,f.p,f.y)
  g.updateContext()
  assert.equal(g.prompt.label,'Search  ·  Whole milk × 2')
  assert.equal(visible(g,f).loose,'milk')
  g.clock=g.storedExpiry[f.id].milk
  g.updateContext()
  assert.equal(g.prompt.label,'Search  ·  Spoiled food × 2')
  assert.equal(visible(g,f).loose,'spoiled')
  assert.deepEqual(g.cache[f.id],{milk:2})
  assert.equal(takeNearby(g,f.id,'spoiled',2),2)
  assert.equal(visible(g,f),undefined)
})

test('hidden, private and mixed stock stays packed until only a loose stack is left',()=>{
  const g=world(),f=g.addDrop([0,-1],'dropped',null,{water:1,wood:1})
  assert.equal(visible(g,f).loose,undefined)
  assert.equal(groundName(g,f),'Dropped supplies')
  delete g.cache[f.id].wood
  assert.equal(visible(g,f).loose,'water')
  for(const extra of [{atShelf:'place'},{kind:'infected'},{outfit:'chef'},{kind:'cache'},{kind:'raider'},{storage:true}])
    assert.equal(looseId(g,{...f,...extra}),undefined)
  delete g.cache[f.id]
  assert.equal(visible(g,f).loose,undefined)
  assert.ok(!Object.hasOwn(g.cache,f.id))
  f.id='drop/party/101'
  g.cache[f.id]={tomato:3}
  assert.equal(groundName(g,f),'Shared · Vine tomatoes × 3')
  g.cache[f.id]={toString:1}
  assert.equal(looseId(g,f),undefined)
  g.cache[f.id]={}
  assert.equal(visible(g,f),undefined)
})

test('detail follows the nearest objects with a separate budget for intricate props',()=>{
  const placed=Array.from({length:100},(_,i)=>({type:'dropped',loose:i%2?'fw001':'fish',p:[i*.21,0]})).reverse()
  placed.push({type:'dropped',loose:'fish',p:[0,35]})
  const order=placed.map(o=>o.p)
  detailDrops(placed,[0,0])
  assert.deepEqual(order,placed.map(o=>o.p))
  assert.equal(placed.filter(o=>o.loose).length,32)
  assert.equal(placed.filter(o=>o.loose==='fw001').length,8)
  assert.ok(placed.filter(o=>o.loose==='fw001').every(o=>o.p[0]<3.2))
  assert.ok(!placed.at(-1).loose)
  assert.equal(placed.at(-2).loose,'fish')
})

test('a second weapon lies still when the held copy cycles, sharing only the finish and lighting',()=>{
  const view={uniforms:{},mat:{},props:{material:weaponMaterial({})}}
  const active=view.props.material,floor=looseMaterial('courier',view)
  assert.equal(looseMaterial('falcon',view),floor)
  assert.equal(looseMaterial('sword',view),view.mat)
  assert.equal(looseMaterial('water',view),view.mat)
  setMechanism(active,{cycle:.67,open:.7,travelZ:.4})
  assert.equal(floor.uniforms.wearSheet.value,active.uniforms.wearSheet.value)
  assert.equal(floor.uniforms.movement.value.x,0)
  assert.equal(floor.uniforms.travel.value.z,0)
  active.uniforms.wearSheet.value.dispose()
  floor.dispose()
  active.dispose()
})

// Reordering vertices or changing the dye alone cannot satisfy these
// comparisons. The model has to carry its own shape or printed details.
function shape(mesh){
  const p=mesh.attributes.position
  const points=new Set()
  for(let i=0;i<p.count;i++)points.add([p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*1000)).join(','))
  return [...points].sort().join('|')
}

test('every item outside the wardrobe rests within its floor space, with distinct finds and face-up prints',()=>{
  const shown=new Map(),prints=new Set([...Object.keys(papers),...recordings.map(r=>r.id)])
  let total=0
  for(const [id,it] of Object.entries(items)){
    const collectible=it.group==='Finds'||it.group==='Salvage'
    if(Object.hasOwn(inventoryGear,id)){
      assert.ok(!collectible&&!id.endsWith('Seeds'),id)
      continue
    }
    const mesh=looseGeometry(id)
    assert.ok(mesh?.index?.count>0,id)
    try{
      const {min,max}=mesh.boundingBox
      assert.ok(Math.abs(min.y-.006)<.00001&&max.y>.006&&max.y<1,id)
      assert.ok(Math.abs(max.x+min.x)<.00001&&Math.abs(max.z+min.z)<.00001,id)
      assert.ok(Math.hypot(max.x,max.z)<=dropRadius(id),id+' overhangs its floor space')
      assert.ok(mesh.boundingSphere.radius>0&&mesh.boundingSphere.radius<2,id)
      assert.equal(!!mesh.getAttribute('partData'),!['grenade','sword'].includes(id)&&
        (!!it.slot&&['gun','blade'].includes(it.slot)||/^fw\d+$/.test(id)),id)
      if(collectible){
        const key=shape(mesh)
        assert.ok(!shown.has(key),id+' is indistinguishable from '+shown.get(key))
        shown.set(key,id)
      }
      if(prints.delete(id))assert.ok(max.y<.073&&max.x>.04&&max.z>.04,id)
      if(id.endsWith('Seeds'))assert.ok(max.y<.07&&max.z>.05,id)
      total++
    }finally{
      mesh.dispose()
    }
  }
  assert.deepEqual([...prints],[])
  assert.ok(shown.size>=236)
  assert.equal(total+Object.keys(inventoryGear).length,Object.keys(items).length)
  assert.ok(total>=744)
})

test('dropped finds, camp equipment, salvage and first aid use bounded unlit models',()=>{
  const seen=new Set()
  for(const [id,it] of Object.entries(items)){
    const gear=['Camp','Supplies','Care','Salvage'].includes(it.group)&&!/^fw\d+$/.test(id)&&id!=='grenade'
    if(!gear&&it.group!=='Finds'&&it.group!=='Salvage')continue
    const {data,indices}=objectBatch(id)
    assert.ok(indices.length<=3000&&indices.length>0&&data.every(Number.isFinite),id)
    for(let i=8;i<data.length;i+=STRIDE)assert.notEqual(data[i],T.light,id)
    if(gear){
      const signature=Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')
      assert.ok(!seen.has(signature),id)
      seen.add(signature)
    }
  }
})
