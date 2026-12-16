import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedBufferAttribute,Matrix4,Scene} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {infected} from '../src/horde.js'
import {bags,garments,infectedGear,wornGear} from '../src/infected-gear.js'
import {InfectedPacks} from '../src/infected-wear.js'
import {appraise,priceContext} from '../src/appraisal.js'
import {items} from '../src/items.js'
import {world,advance,aimAt} from './fixture.mjs'

const choices=[...bags,...Object.keys(garments)]

test('a stable minority of infected carry gear, with a bias towards bags near vehicles',()=>{
  let total=0,motorists=0,residents=0
  const seen=new Set()
  for(let i=0;i<10000;i++){
    const id='spot/'+i,key=infectedGear(id,4)
    assert.equal(key,infected(id,[0,-3],4).gear)
    if(key){seen.add(key);total++}
    if(bags.includes(infectedGear(id+'/occupant',4)))motorists++
    if(bags.includes(infectedGear(id+'/resident',4)))residents++
  }
  assert.deepEqual(seen,new Set(choices))
  assert(total>1450&&total<2150)
  assert(motorists>residents*2)
})

test('each visible wearable survives a world save, adds to pockets and can be worn exactly once',async()=>{
  const g=world(),known=new Map()
  g.readyAtSpawn()
  for(let i=0;i<5000&&known.size<choices.length;i++){
    const z=infected('actor/'+i,[known.size*3,-1.19],g.seedInt)
    if(z.gear&&!known.has(z.gear))known.set(z.gear,z)
  }
  assert.equal(known.size,choices.length)
  g.enemies=[...known.values()]
  for(const z of g.enemies)g.horde.hurt(z,143)
  advance(g,1.61)
  const data=await saveWorld(new World(g.seed),{camera:{x:0,y:0,z:16},progress:g.snapshot()})
  const saved=(await readWorldSave(data)).progress
  for(const key of choices){
    const copy=world({saved:structuredClone(saved)})
    copy.readyAtSpawn(true)
    const z=copy.enemies.find(a=>a.gear===key)
    assert.equal(wornGear(copy,z),key)
    const f=copy.drops.find(d=>d.id==='drop/'+z.id)
    assert.equal(f.gear,key)
    assert.equal(copy.cache[f.id][key],1)
    const reference=world()
    reference.addDrop(z.p,'infected',z.id)
    assert.deepEqual(copy.cache[f.id],{...reference.cache[f.id],[key]:1})
    assert(items[key].slots>0&&appraise(copy,key,priceContext(copy)).unit>0)
    copy.p=[z.p[0],0]
    aimAt(copy,f.p,f.y)
    assert(copy.prompt?.label.includes(items[key].name))
    assert.equal(copy.wearFrom(f,key),1)
    assert.equal(copy.equip[items[key].slot],key)
    assert.equal(wornGear(copy,z),undefined)
    assert.equal(copy.wearFrom(f,key),0)
    assert.equal(copy.transfer(f,key),0)
    advance(copy,1.5)
    assert(!copy.cache[f.id]?.[key])
  }
})

test('leaving the area before a fall finishes keeps a single recoverable pack',()=>{
  const g=world(),z=infected('depart',[0,-2],g.seedInt)
  z.gear='ruck';g.enemies=[z]
  g.horde.hurt(z,155)
  g.p=[0,219]
  g.horde.prune()
  g.horde.prune()
  assert(!g.enemies.length)
  assert.equal(g.drops.filter(d=>d.gear==='ruck').length,1)
  assert.equal(g.cache['drop/depart'].ruck,1)
  assert.equal(g.drops.find(d=>d.gear==='ruck').kind,'dropped')
})

test('three shared pack meshes follow the blended torso and release all instances on the next frame',()=>{
  const data=new Float32Array(16*3)
  for(let i=0;i<3;i++)new Matrix4().makeTranslation(i,0,0).toArray(data,i*16)
  const live={rigs:[{joints:[{name:'Spine01'}]}],texture:{image:{data}},stride:16}
  const view={scene:new Scene()},packs=new InfectedPacks(view,live,250)
  const cross=new InstancedBufferAttribute(new Float32Array([2,.25,0]),3)
  const matrix=new Matrix4().makeTranslation(8,0,-1)
  matrix.elements[7]=.5
  const actual=new Matrix4()
  assert.equal(view.scene.children.length,bags.length)
  for(let i=0;i<250;i++)packs.add(bags[i%bags.length],0,matrix,cross,0)
  packs.flush()
  let count=0
  for(const mesh of view.scene.children){
    assert(mesh.visible)
    assert(mesh.geometry.index.count/3<1100)
    assert(mesh.geometry.attributes.position.array.every(Number.isFinite))
    mesh.getMatrixAt(0,actual)
    assert.equal(actual.elements[12],8.875)
    const a=actual.elements
    assert(Math.abs(a[14]+1.3*a[6]-.113*a[10]+1.15)<.04)
    assert.equal(actual.elements[15],2)
    count+=mesh.count
  }
  assert.equal(count,250)
  assert.equal(matrix.elements[7],.5)
  const bag=view.scene.children[0]
  bag.getMatrixAt(0,actual)
  const full=actual.clone()
  assert.equal(full.elements[3],0)
  packs.begin()
  matrix.elements[15]=.25
  packs.add(bags[0],0,matrix,cross,0)
  matrix.elements[15]=0
  packs.add(bags[0],0,matrix,cross,0)
  packs.flush()
  assert.equal(bag.count,1,'a hidden carrier leaves no floating luggage')
  bag.getMatrixAt(0,actual)
  assert.equal(actual.elements[3],.75,'carry the hidden fraction in the rigid instance row')
  actual.elements[3]=0
  assert.deepEqual(actual,full,'partial coverage keeps the pack anchored at its original scale')
  packs.begin();packs.flush()
  assert(view.scene.children.every(m=>!m.visible&&!m.count))
})
