import test from 'node:test'
import assert from 'node:assert/strict'
import {rainCatalog as ids,rainConcepts} from '../Elsewhere/src/rain.js'
import {rainDetail,parapetOutlet} from '../src/aat-rain.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {roofPlan} from '../src/roofline.js'

const p=[[0,0],[14,0],[14,8],[0,8]]
const wall={q:(x,d=0)=>[x,-d],u:[1,0],len:14,top:6,y:0,index:0,mid:7,dw:1.35,windows:[{x:4,w:2,level:0}]}
function model(options,w=wall){
  const d={year:1894,wear:.3,type:'house',roof:'gabled',cover:'slate',...options}
  const f={id:'roof',p,tags:{building:d.type,'roof:shape':d.roof}}
  const tile={near:new Batch(),h:()=>0,solids:[],solid(...args){this.solids.push(args)}}
  rainDetail(tile,f,d,w,roofPlan(f))
  const {data,indices}=tile.near.bake()
  assert(data.every(Number.isFinite)&&indices.every(i=>i<tile.near.n))
  for(let j=0;j<data.length;j+=STRIDE)if(data[j+1]<5)
    assert(data[j]<1||data[j]>13,'clear of windows and door')
  return {data,solids:tile.solids,concepts:rainConcepts(d)}
}

test('rain routes follow covering, region, openings and restoration',()=>{
  const seen=new Set()
  for(const options of [{},{cover:'wood'},{roof:'flat',cover:'concrete'},{roof:'flat',cover:'earth'}]){
    const {data,concepts}=model(options)
    assert(data.length>0)
    for(const id of concepts)seen.add(id)
  }
  assert.deepEqual(seen,new Set(Object.values(ids).map(String)))
  assert(!model({renovated:true}).concepts.includes(String(ids.castIron)))
  assert(model({tradition:'japanese'}).data.length>model({}).data.length)
  assert.equal(model({cover:'wood'}).solids.length,1)
  assert.equal(model({cover:'wood'},{...wall,front:true}).solids.length,0)
  assert.equal(model({cover:'thatch'}).data.length,0)
  assert.equal(model({roof:'skillion'},{...wall,q:(x,d=0)=>[x,8+d]}).data.length,0)
})

test('parapet opening remains clear down to deck level',()=>{
  const m=new Batch()
  parapetOutlet(m,p[0],[1,0],14,6,0x995544)
  const {data,indices}=m.bake()
  for(let j=0;j<indices.length;j+=3){
    const abc=indices.slice(j,j+3)
    assert(abc.every(i=>data[i*STRIDE]<.3)||abc.every(i=>data[i*STRIDE]>.58)||
      abc.every(i=>data[i*STRIDE+1]>6.22))
  }
})
