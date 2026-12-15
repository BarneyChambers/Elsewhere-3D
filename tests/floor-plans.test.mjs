import assert from 'node:assert/strict'
import test from 'node:test'
import {insideFloor,needsApproach,walkingGrid} from '../src/floor-space.js'
import {upstairsUse} from '../src/floor-plans.js'
import {planRoom,roomBatch} from '../src/interior.js'

function parcel(n,business='house',width=12,depth=14){
  const r=width/2
  const p=[[-r,0],[r,0],[r,depth],[-r,depth]]
  if(n%2)p.reverse()
  const room={id:'site/'+n,type:'home',store:business!=='house',business,y:6.22,
    p,box:[-r,0,r,depth],u:[1,0],door:[0,0]}
  const tile={seed:772,fixtures:[],containers:[],obstacle(){},loot(id){this.containers.push(id)}}
  planRoom(tile,room,room,{wall:n%2?2:0,w:width,p:room.door,out:[0,-1],u:room.u})
  assert.equal(tile.containers[0],room.id+'/shelf')
  assert.equal(new Set(tile.containers).size,tile.containers.length)
  const grid=walkingGrid(room,[0,.87])
  assert(grid.walk(room.fittings))
  for(const item of room.fittings){
    assert(insideFloor(room,item.p,item.u,item.w-.01,item.d-.01),item.type)
    if(needsApproach(item))assert(grid.approach(item),room.id+' '+item.type)
  }
  return {room,tile}
}

test('households vary room use, sleeping spaces and finishes while preserving usable routes',()=>{
  const seen=new Map(),finishes=new Set()
  for(let n=0;n<96;n++){
    const {room,tile}=parcel(n)
    assert(tile.fixtures.some(f=>f.type==='bed'))
    assert(tile.fixtures.some(f=>f.type==='water'))
    assert(room.fittings.some(f=>['bath','washbasin','cloakroom'].includes(f.type)))
    finishes.add(JSON.stringify(room.finish))
    if(!seen.has(room.layout))assert(roomBatch(room).data.every(Number.isFinite))
    seen.set(room.layout,room.id)
  }
  assert.equal(seen.size,9)
  assert(finishes.size>=9)
  assert.deepEqual(parcel(19).room,parcel(19).room)
  for(let n=0;n<10;n++)parcel(n,'house',6.4,8.1)
})

test('shop fittings, stock and upper floors follow the business at street level',()=>{
  const kinds={pharmacy:'clinic',cafe:'dining',school:'classroom',library:'library',garage:'workshop',office:'office',hairdresser:'salon'}
  for(const [business,layout] of Object.entries(kinds)){
    const {room}=parcel(6,business)
    assert.equal(room.layout,layout)
    assert(roomBatch(room).data.every(Number.isFinite))
    if(['pharmacy','school','library','office'].includes(business))assert.equal(upstairsUse(room,2),business)
  }
  assert.equal(upstairsUse(parcel(2).room,1),null)
})

test('a cabinet cannot bridge a courtyard or an inside corner even with all four corners on the floor',()=>{
  const room={box:[0,0,10,10],p:[[0,0],[10,0],[10,10],[5,10],[5,7],[4,7],[4,10],[0,10]],holes:[[[4,2],[4.3,2],[4.3,2.3],[4,2.3]]]}
  assert(!insideFloor(room,[6,7],[1,0],6,2))
  assert(!insideFloor(room,[6,2],[1,0],6,2))
  assert(insideFloor(room,[6,5],[1,0],6,2))
})

test('a furnishing touching an edge keeps the same boundary rules as the room',()=>{
  const room={box:[0,0,8,8],p:[[0,0],[8,0],[8,8],[0,8]]}
  assert(insideFloor(room,[1,1],[1,0],2,2))
  assert(!insideFloor(room,[7,7],[1,0],2,2))
  assert(insideFloor(room,[6.9999999,6.9999999],[1,0],2,2))
  room.box[2]=7.6
  assert(!insideFloor(room,[6.9,4],[1,0],2,2))
})
