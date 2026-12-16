import test from 'node:test'
import assert from 'node:assert/strict'
import {designLot,fabricFor} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {dir,normal,sub,dot,dist,centroid} from '../src/geo.js'
import {roundFrame} from '../src/aat-round.js'

const colours={c:0xbc996e,trim:0xc38334}
function generate(seed){
  const origin=[1912314,8932972],u=dir(.59*seed),v=normal(u)
  const context={heat:.19+seed%5*.17,wet:.12+seed%7*.12,rural:true,craft:seed%3*.34,wealth:.47,year:1900}
  const tags={building:'house','building:levels':'1','building:material':'stone','roof:shape':'hipped','roof:material':'slate'}
  const p=designLot(context,seed,tags,origin,u,v,6.1+seed%7*.418,10,false,[])
  const f={p,tags,id:'round/'+seed}
  return {seed,origin,u,v,f,d:fabricFor(tags)}
}

test('measured radial frames, rolled entrance and eaves clear the exact door on rotated parcels',()=>{
  const seen=new Set(),surfaces=new Set()
  let samples=0
  for(let seed=0;seed<1500;seed++){
    const {origin,u,v,f,d}=generate(seed)
    if(d?.plan!=='radial')continue
    samples++
    const tile={seed,base:new Batch(origin),near:new Batch(origin)}
    const layout={seed,base:new BatchLayout(origin),near:new BatchLayout(origin)}
    const y=25,top=y+3.42
    roundFrame(tile,f,d,y,top,colours)
    roundFrame(layout,f,d,y,top,colours)
    const textures=new Set()
    const p=sub(centroid(f.p),origin),r=Math.max(...f.p.map(a=>dist(sub(a,origin),p)))
    for(const key of ['base','near']){
      const m=tile[key],{data,indices}=m.bake()
      assert.ok(m.n>0&&data.every(Number.isFinite)&&indices.every(i=>i<m.n))
      assert.equal(layout[key].n,m.n)
      assert.equal(layout[key].indices.length,m.indices.length)
      for(let k=0;k<data.length;k+=STRIDE){
        const q=[data[k],data[k+2]],h=data[k+1]-y
        assert.ok(h>=0&&h<=3.421)
        assert.ok(dist(p,q)<r+.68)
        assert.ok(h>2.37||Math.abs(dot(q,u))>.71||Math.abs(dot(q,v))>.32)
        textures.add(data[k+8])
      }
    }
    assert.equal(textures.has(T.dark),d.type!=='ger')
    assert.equal(textures.has(T.grass),d.cover==='thatch')
    if(d.type==='ger')assert.ok(textures.has(T.cloth)&&textures.has(T.wood))
    if(d.wall==='bamboo')assert.ok(tile.near.n>1500)
    if(d.type==='beehive')assert.ok(textures.has(T.limewash)&&textures.has(T.ashlar))
    surfaces.add(d.wall)
    seen.add(d.type)
  }
  assert.ok(samples>150)
  assert.deepEqual(seen,new Set(['rondavel','ger','beehive','roundhouse']))
  assert.ok(surfaces.has('bamboo')&&surfaces.has('adobe')&&surfaces.has('cob')&&surfaces.has('felt'))
})

test('radial details leave rectangular buildings untouched',()=>{
  const tile={base:new Batch(),near:new Batch()}
  roundFrame(tile,{},null)
  roundFrame(tile,{},{plan:'hall'})
  assert.equal(tile.base.n+tile.near.n,0)
})
