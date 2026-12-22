import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {STRIDE,T} from '../src/mesh.js'
import {shadeUV} from '../src/window-dressing.js'
import {approachName,posterSpace,shopFront,tradePane} from '../src/shopfronts.js'

test('Wildlake keeps the surveyed addresses and dresses each trade on the same block independently',()=>{
  const land=new Land(new World('Harbor-49'))
  const block=land.generate(44884,44487,0,'coarse')
  const full=land.generate(44884,44487,0,'explore')
  const {data}=block.glass
  const corners=new Set()
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.marketGlass&&data[i+7]===-2)corners.add(data[i+6])
  for(const [name,front,caption] of [
    ['Rosedale Market','salon','HAIR SALON'],
    ['Copper Creek Stores','jeweller','FINE JEWELLERY'],
    ['River Junction Trattoria','dining']
  ]){
    const door=block.doors.find(d=>d.name===name)
    assert.equal(door.shopfront,front)
    assert.equal(shopFront(door.tags),front)
    const loaded=full.doors.find(d=>d.id===door.id)
    assert.equal(loaded.shopfront,front)
    assert.deepEqual(door.p,loaded.p)
    assert.equal(!!door.awning,front==='dining')
    assert(corners.has(shadeUV(tradePane[front])[0]))
    if(caption)assert(block.labels.some(l=>l.text===name&&l.style?.subtitle===caption))
  }
  assert.equal(shopFront({name:'Salon',shop:'supermarket'}),undefined)
  const photo=block.doors.find(d=>d.name==='39 Wildlake Boulevard')
  assert(photo.awning.depth>1)
  assert(!photo.shopfront)
  assert(block.labels.filter(l=>l.text==='Starling Photo').length>=2)
})

test('a plate hangs below the canopy beside the entrance or stays off a narrow pier',()=>{
  for(const sign of [-1,1]){
    const labels=[],base={box(){},pole(){}}
    const tile={base,label:(p,u,y,w,h,title)=>labels.push({p,y,w,h,title})}
    const plate=span=>approachName(tile,(x,z)=>[x,z],[1,0],sign,0,0,1.83,sign*span*.18,span,'Starling Photo',1,2)
    plate(3)
    assert.equal(labels.length,0)
    plate(7)
    assert.equal(labels.length,1)
    const {p,y,w,h,title}=labels[0]
    assert.equal(title,'Starling Photo')
    assert(p[0]*sign-w*.5>1.1&&p[1]>.3)
    assert(y+h<2.36)
  }
})

test('a poster must clear the entire window jamb, door surround and post',()=>{
  const openings=[{x:1,w:1.2},{x:4,w:1.83,door:true}]
  const open=posterSpace(openings,5.4)
  assert(open.centre-open.w/2>1.824)
  assert(open.centre+open.w/2<4-1.83/2-.349)
  assert.equal(posterSpace(openings,5.4,[[2.2,2.44]]),undefined)
  assert.equal(posterSpace(openings,5.4,[[2.1,3],[.1,2.5]]),undefined)
})
