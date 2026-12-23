import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {basis} from '../src/geo.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {municipalNotice,postNotice} from '../src/municipal-notices.js'
import {russianNotice} from '../src/russian-notices.js'
import {Land} from '../src/tiles.js'

const words=['ЭВАКУАЦИЯ','ПО СИГНАЛУ ТРЕВОГИ','РАДИО  88,4 МГц']

test('street notices preserve the evacuation instruction and radio channel without the original English print',()=>{
  for(const flip of [-1,1]){
    const labels=[],u=[1,0],q=basis([0,0],u)
    const tile={base:new Batch(),near:new Batch(),label:(...v)=>labels.push(v),district:{lang:'ru'}}
    const print=municipalNotice(tile)
    assert.equal(print,russianNotice)
    assert.equal(municipalNotice(tile,'de'),undefined)
    const wall={len:8,holes:[{x:4,w:1.28,door:true},{x:2.5,w:1.38}]}
    postNotice(tile,print,q,u,flip,0,4,1.28,wall)
    assert.deepEqual(labels.map(v=>v[5]),words)
    for(const [[x,z],axis,y,w,h,,,side] of labels){
      assert(x-w/2>4.64&&z>.12&&z<.15)
      assert(y>.844&&y+h<1.394)
      assert.equal(axis,u)
      assert.equal(side,flip)
    }
    const {data}=tile.base.bake(),uv=[]
    for(let k=0;k<data.length;k+=STRIDE)if(data[k+8]===T.paper)uv.push(data[k+7])
    assert.equal(uv.length,4)
    // The canvas has top-aligned lettering to y=150 and the English
    // radio footer below y=444. Keep a margin for texture filtering.
    assert((1-Math.max(...uv))*512>174)
    assert((1-Math.min(...uv))*512<430)
    assert(tile.near.bake().data.every(Number.isFinite))
  }
})

test('the station and nearby household share the same three notice labels on sector replay',()=>{
  const land=new Land(new World('Salt-1XQQGTC',{cacheScale:.06}))
  const sector=[-66282,-95161,0,'explore'],tile=land.generate(...sector)
  for(const word of words)assert.equal(tile.labels.filter(l=>l.text===word).length,1)
  assert(tile.labels.some(l=>l.text==='БИЛЕТНАЯ КАССА'))
  assert.deepEqual(land.generate(...sector,'near'),tile.near)
})
