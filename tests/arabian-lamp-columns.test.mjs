import test from 'node:test'
import assert from 'node:assert/strict'
import {add,dot,polygon,rect} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {socket} from '../src/lamp-impact.js'
import {arabianColumn} from '../src/arabian-lamp-columns.js'
import {arabianLamp,arabianQuarter} from '../src/arabian-street-fittings.js'

const p=[-12170422.77,3331302.138],u=[-.8,.6],y=31.876
function fitting(kind,Type=Batch){
  const blocks=kind?[polygon('row',rect(add(p,u,9),u,4,8),{building:'yes','elsewhere:district':'ar/'+kind+'/block'})]:[]
  return {blocks,base:new Type(p),near:new Type(p)}
}

// Collapse coincident vertices at a change of metal or paint. The cast
// body must be closed at both ends when separated from the impact socket.
function closed({data,indices}){
  const edges=new Map()
  const point=i=>data.slice(i*STRIDE,i*STRIDE+3).join(',')
  for(let i=0;i<indices.length;i+=3){
    const ps=[0,1,2].map(k=>point(indices[i+k]))
    for(let k=0;k<3;k++){
      const a=ps[k],b=ps[(k+1)%3]
      assert.notEqual(a,b)
      const edge=a+' '+b
      assert(!edges.has(edge))
      edges.set(edge,b+' '+a)
    }
  }
  for(const reverse of edges.values())assert(edges.has(reverse),reverse)
}

test('the seven sleeves close around the shaft, fit the impact socket and keep the existing vertex budget',()=>{
  const shoulders=new Set()
  for(const kind of ['courts','souk','villas','depot','coastal','boulevard','hillside']){
    const tile=fitting(kind),layout=fitting(kind,BatchLayout)
    for(const t of [tile,layout])arabianColumn(t,p,u,y,5.4)
    const heights=new Set()
    for(const key of ['base','near']){
      const batch=tile[key],b=batch.bake(),a=b.data
      assert.equal(batch.n,layout[key].n)
      assert.equal(b.indices.length,layout[key].indices.length)
      assert(a.every(Number.isFinite)&&b.indices.every(i=>i<batch.n))
      if(key==='base')closed(b)
      for(let i=0;i<a.length;i+=STRIDE){
        const h=a[i+1]-y,offset=[a[i],a[i+2]]
        assert(h>=socket-.00001&&h<=5.40001)
        assert(Math.hypot(...offset)<(h<.35?.16:.12))
        assert.notEqual(a[i+8],T.light)
        if(key==='near'){
          assert(dot(offset,u)>.107)
          assert(dot([a[i+3],a[i+5]],u)>.999)
        }else heights.add(h)
      }
    }
    assert(Math.abs(Math.min(...heights)-socket)<.00001)
    assert(Math.abs(Math.max(...heights)-5.4)<.00001)
    shoulders.add([...heights].join(','))
    arabianLamp(tile,p,u,y+5.4,0x40413c,true)
    assert(tile.base.n+tile.near.n<380)
  }
  assert.equal(shoulders.size,7)
})

test('an empty approach borrows both parts of its town lamp without adding a district or changing its light',()=>{
  for(const [kind,flags] of [['courts',{}],['boulevard',{large:true}],['hillside',{mountain:true,large:true}],
    ['coastal',{port:true,mountain:true}]])for(const lit of [false,true]){
    const town={lang:'ar',...flags},road=fitting(),row=fitting(kind)
    row.district={lang:'ar',large:!flags.large}
    assert.equal(arabianQuarter(road,p,town),kind)
    for(const t of [road,row]){
      const owner=t===road?town:undefined
      arabianColumn(t,p,u,y,6.35,owner)
      assert.deepEqual(arabianLamp(t,p,u,y+6.35,0x40413c,lit,owner),add(p,u,1.21))
    }
    assert.equal(road.district,undefined)
    const base=road.base.bake()
    assert.equal(base.data.some((v,i)=>i%STRIDE===8&&v===T.light),lit)
    assert.deepEqual(base,row.base.bake())
    assert.deepEqual(road.near.bake(),row.near.bake())
  }
})
