import test from 'node:test'
import assert from 'node:assert/strict'
import {STRIDE} from '../src/mesh.js'
import {rationBatch,sip,gripOffset} from '../src/food-props.js'
import {drinks} from '../src/food/tearoom.js'
import {items} from '../src/items.js'

const foods=Object.values(items).filter(it=>it.group==='Provisions').map(it=>it.id)
const models=new Map(foods.map(id=>[id,rationBatch(id)]))
function vertices({data}){
  const points=[]
  for(let i=0;i<data.length;i+=STRIDE)points.push([data[i],data[i+1],data[i+2]])
  return points
}

test('each provision has a distinct palm-sized shape and a finite indexed mesh, including raw ingredients',()=>{
  assert.ok(foods.length>=196)
  assert.equal(models.size,foods.length)
  const geometry=new Map()
  for(const [id,mesh] of models){
    const {data,indices}=mesh
    assert.ok(data.every(Number.isFinite),id)
    assert.equal(data.length%STRIDE,0,id)
    assert.ok(indices instanceof Uint16Array&&indices.length&&indices.length<=900*3,id)
    assert.equal(indices.length%3,0,id)
    assert.ok(indices.every(v=>v<data.length/STRIDE),id)
    const pts=vertices(mesh)
    assert.ok(pts.every(p=>p.every(v=>Math.abs(v)<.17)),id)
    for(let j=0;j<3;j++)assert.ok(pts.some(p=>p[j]<0)&&pts.some(p=>p[j]>0),id)
    // Equal buffers also collide here. Ignore colour, ordering and submillimetre detail.
    const points=pts.map(p=>p.map(v=>Math.round(v*1000)).join(','))
    const key=[...new Set(points)].sort().join('|')
    assert.ok(!geometry.has(key),id+' shares geometry with '+geometry.get(key))
    geometry.set(key,id)
  }
})

test('the cup, can or bottle rim reaches the lips at the existing point in the drink gesture',()=>{
  const mugs='tea soup brew latte teaBrew milkTea hotCocoa honeyTea broth barleyTea berryBrew'.split(' ')
  mugs.push(...drinks.map(row=>row[1]))
  const bottles='water dirty waterjar juice milk lemonade grapeJuice guavaJuice'.split(' ')
  assert.deepEqual(foods.filter(sip).sort(),[...mugs,...bottles,'soda'].sort())
  for(const [id,model] of models){
    const offset=gripOffset(id)
    assert.equal(offset,mugs.includes(id)?.071:bottles.includes(id)?.129:id==='soda'?.069:.058,id)
    if(sip(id))assert.ok(vertices(model).some(p=>Math.abs(p[1]-offset)<.002),id)
  }
})
