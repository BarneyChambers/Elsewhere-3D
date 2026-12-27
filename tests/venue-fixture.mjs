import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {dot,rect,sub} from '../src/geo.js'
import {buildVenue,rectangle,venueSkyline} from '../src/venues/structure.js'

export const centre=[13669911.1231,1506032.496],axis=[.8,.6]

export function geometry(model,w,d,rise){
  const site={...rectangle({p:rect(centre,axis,w,d)}),model,rise}
  const tile={base:new Batch(centre),near:new Batch(centre)},feet=[]
  buildVenue(tile,site,12,(...row)=>feet.push(row))
  assert.ok(feet.length,model.id)
  for(const [p,,width,depth] of feet){
    assert.ok(Math.abs(dot(sub(p,centre),axis))+width/2<w/2+.01,model.id+' width')
    assert.ok(Math.abs(dot(sub(p,centre),site.v))+depth/2<d/2+.01,model.id+' depth')
  }
  const layout={base:new BatchLayout(centre),near:new BatchLayout(centre)}
  buildVenue(layout,site,12,()=>{})
  let localTop=12
  for(const name of ['base','near']){
    const b=tile[name]
    assert.equal(layout[name].n,b.n)
    assert.equal(layout[name].indices.length,b.indices.length)
    const {data,indices}=b.bake()
    assert.ok(data.every(Number.isFinite),model.id)
    assert.ok(indices.every(i=>i>=0&&i<data.length/STRIDE))
    assert.equal(indices.length%3,0)
    for(let j=1;j<data.length;j+=STRIDE)localTop=Math.max(localTop,data[j])
  }
  assert.ok(tile.base.n+tile.near.n<12000,model.id+' geometry budget')
  const points=[],indices=[]
  venueSkyline(site,12,centre,(...p)=>points.push(p)-1,indices)
  assert.ok(points.length>0&&points.length<1000,model.id)
  assert.ok(indices.every(i=>i>=0&&i<points.length),model.id)
  assert.ok(points.every(p=>p.every(Number.isFinite)),model.id)
  const max=Math.max(...points.map(p=>p[1]))
  assert.ok(Math.abs(localTop-max)<3.3,model.id+' distant height')
  return JSON.stringify(points.map(p=>p.slice(0,3).map(x=>Math.round(x*100))))
}

export function furnitureSet(sizes,draw){
  for(const [type,[w,d,h]] of Object.entries(sizes)){
    const b=new Batch([0,0]),layout=new BatchLayout([0,0]),f={type,p:[0,0],u:[1,0],w,d,h}
    draw(b,f,0);draw(layout,f,0)
    assert.ok(b.n>12&&b.n<8000,type+' geometry budget')
    assert.equal(layout.n,b.n)
    assert.equal(layout.indices.length,b.indices.length)
    const {data}=b.bake()
    assert.ok(data.every(Number.isFinite),type)
    for(let i=0;i<data.length;i+=STRIDE){
      assert.ok(Math.abs(data[i])<=w*.5+.067,type+' width')
      assert.ok(Math.abs(data[i+2])<=d*.5+.067,type+' depth')
      assert.ok(data[i+1]>=-.068&&data[i+1]<=h+.067,type+' height')
    }
  }
}
