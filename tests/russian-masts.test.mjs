import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {add,dist,normal,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {russianMast} from '../src/russian-masts.js'
import {Land} from '../src/tiles.js'

const origin=[18579022.06947722,8961292.001421327],v=[.8,-.6],pins=[-.72,-.4,.4,.72]
const grade=([x,z])=>82+.227*(x-origin[0])-.174*(z-origin[1])
function build(kind,C){
  const lot=polygon(kind,rect(add(origin,v,8),normal(v),13,6),{building:'yes','elsewhere:district':'ru/'+kind+'/block'})
  const tile={district:{lang:'ru',large:true},blocks:[lot],h:grade,base:new C(origin),near:new C(origin)}
  russianMast(tile,origin,v,grade(origin),pins)
  return tile
}

test('street columns meet a sloping verge and all four cable pins without widening the walking footprint',()=>{
  const shapes=new Set()
  for(const kind of ['perimeter','timber','estate','exchange','foundry']){
    const tile=build(kind,Batch),layout=build(kind,BatchLayout)
    const rings=pins.map(()=>[]),shapesHere=new Set()
    let buried=0,mark=false
    for(const key of ['base','near']){
      const batch=tile[key],{data,indices}=batch.bake()
      assert.equal(batch.n,layout[key].n)
      assert.equal(indices.length,layout[key].indices.length)
      assert(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
      for(let i=0;i<data.length;i+=STRIDE){
        const x=data[i],h=data[i+1]-82,z=data[i+2],r=Math.hypot(x,z)
        assert(r<.831&&h<8.36)
        if(h<2.04)assert(r<=.13501)
        if(h<0){
          assert(data[i+1]<grade([x+origin[0],z+origin[1]]))
          buried++
        }
        if(data[i+9]===0xf4be1a)mark=true
        if(key==='base')shapesHere.add(data[i+9])
        if(key!=='base'||data[i+8]!==T.porcelain)continue
        const pin=pins.findIndex(k=>Math.hypot(x-k*v[0],z-k*v[1])<.062)
        assert(pin>=0)
        rings[pin].push(h)
      }
    }
    assert(buried>=4)
    assert.equal(mark,['timber','estate','foundry'].includes(kind))
    assert(rings.every(a=>Math.min(...a)<7.83&&Math.max(...a)>8.01))
    assert(tile.base.n<230&&tile.near.n<235)
    shapes.add([...shapesHere].join(','))
  }
  assert.equal(shapes.size,5)
})

test('a Russian verge keeps the survey posts separate from lamp impacts and seats during late detail loading',()=>{
  const land=new Land(new World('Salt-1XQQGTC')),cell=[31002,-10540,0,'explore']
  const d=land.generate(...cell),data=d.base.data
  const posts=d.solids.filter(s=>s.r===.135&&s.h===8&&s.a===s.b)
  assert(posts.length&&d.solids.some(s=>s.lamp)&&d.fixtures.some(f=>f.type==='seat'))
  let wire=false
  for(const s of posts){
    assert(!s.lamp&&!s.tree&&!s.loose&&!s.span)
    const at=[s.a[0]-d.origin[0],s.a[1]-d.origin[1]]
    let ceramic=0
    for(let i=0;i<data.length;i+=STRIDE){
      if(Math.abs(data[i+1]-s.y-7.98)>.18||dist([data[i],data[i+2]],at)>.85)continue
      if(data[i+8]===T.porcelain)ceramic++
      if(data[i+8]===T.solid&&data[i+9]===0x272924)wire=true
    }
    assert.equal(ceramic,56)
  }
  assert(wire)
  assert.deepEqual(land.generate(...cell,'near'),d.near)
})
