import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {bodies,buildOrder,collection,factoryOrder,orderCode,orderVehicle,readOrder} from '../src/coach/catalogue.js'
import {coachPlan,draft} from '../src/coach/plan.js'
import {assemble} from '../src/coach/assembly.js'
import {motorbikes,bicycles,cycles,bikeParts,bikeDims,bikeSlot,cycleKey} from '../src/cycles/catalogue.js'

function extremes(type,sign){
  const o=buildOrder('Edge · '+sign,type.key,51)
  const spec=o.spec={paint:0x16882a,accent:0xe82e91,mask:8}
  for(const [key,,values] of bikeParts(type))spec[key]=sign===1?values.length:1
  for(const k of bikeDims)spec[k]=sign*100
  return o
}

function shape(order,lod=0){
  const p=draft(order),{solid,glass}=assemble(p,lod)
  const hash=createHash('sha256')
  let count=0
  for(const geo of [solid,glass])if(geo){
    const points=geo.attributes.position
    assert.ok(Number.isFinite(geo.boundingSphere.radius),p.key)
    count+=geo.index.count/3
    hash.update(points.array)
    hash.update(geo.index.array)
    geo.dispose()
  }
  assert(count>300&&count<18000,p.key+' · '+count+' triangles')
  return hash.digest('hex')
}

test('a build survives the studio, the book, the short chassis and a new owner',()=>{
  assert.deepEqual([bodies.length,motorbikes.length,bicycles.length],[100,60,30])
  assert.equal(collection.length,new Set(collection.map(t=>t.key)).size)
  for(const type of cycles){
    for(const sign of [-1,1]){
      const original=extremes(type,sign),code=orderCode(original)
      assert(code.length<=80,code)
      assert.deepEqual(readOrder(code.toUpperCase()),original)
      const v=orderVehicle(original)
      assert.equal(v.model,bikeSlot)
      assert.equal(cycleKey(v),type.key)
      assert.deepEqual(factoryOrder(v),original)
      const copy={...v,id:'renamed',source:v.id}
      assert.equal(coachPlan(copy).key,type.key)
      assert.deepEqual(factoryOrder(copy),original)
      assert.equal(shape(original),shape(readOrder(code)))
    }
  }
})

test('older EB1 records load, bad options and partial records never select a bike rig',()=>{
  const old='EB1-citybike-0183cdcb6e606f11-38'
  const v=orderVehicle(buildOrder('Lake 104','citybike'))
  assert.equal(orderCode(readOrder(old)),old)
  const basket=old+'-00000060000000646464646464'
  assert.equal(readOrder(basket).spec.cargo,6)
  assert.equal(orderCode(readOrder(basket)),basket)
  assert.equal(cycleKey(v),'citybike')
  assert.equal(cycleKey({...v,model:0}),undefined)
  assert.equal(cycleKey({...v,variant:0}),undefined)
  assert(!coachPlan({...v,variant:0}).cycle)
  assert.equal(cycleKey({...v,variant:undefined}),'citybike')
  assert(coachPlan({...v,variant:undefined}).cycle)
  for(const bad of [old+'-',old+'-0000006000000064ff64646464',old+'-00000000010000646464646464',
    old+'-00000000000000ff646464646464',old.replace('citybike','hatch'),old.replace('38','96'),
    old.replace('EB1','EM1'),old+'-0000000000000064646464646412345']){
    v.id='bike/road~'+bad
    assert.equal(readOrder(bad),undefined,bad)
    assert.equal(cycleKey(v),undefined,bad)
    assert(!coachPlan({...v}).cycle)
  }
})

test('seed variation changes dimensions and construction with the paint held fixed',()=>{
  for(const type of cycles){
    const kit=new Set(),frames=new Set(),bases=new Set()
    for(let j=0;j<32;j++){
      const order=buildOrder('s'+j,type.key,0)
      const p=draft(order)
      kit.add([p.kit.bodywork,p.kit.fork,p.kit.wheel,p.kit.saddle,p.kit.cargo].join('/'))
      frames.add(p.kit.bodywork)
      bases.add(p.base)
      assert(p.base>p.fr+p.rr)
    }
    assert(bases.size>30&&frames.size>=3&&kit.size>=6,type.key)
    const o=buildOrder('Kestrel',type.key,8)
    const base=shape(o,1)
    assert.equal(shape({...o,scheme:21},1),base)
    assert.notEqual(shape(buildOrder('Oriole',type.key,8),1),base)
    const silhouettes=new Set()
    for(let j=1;j<=4;j++)silhouettes.add(shape({...o,spec:{bodywork:j}},1))
    assert.equal(silhouettes.size,4,type.key)
  }
})

test('short and long screens and all forks differ in the exported geometry',()=>{
  for(const key of ['salt','superbike','scooter','cargo','timetrial','mountain']){
    const o=buildOrder('Shore',key,36)
    const type=cycles.find(t=>t.key===key)
    for(const [part,,values] of bikeParts(type)){
      if(part!=='fork'&&part!=='screen')continue
      const choices=values.map((_,i)=>shape({...o,spec:{[part]:i+1}}))
      assert.equal(new Set(choices).size,values.length,key+' / '+part)
    }
  }
})
