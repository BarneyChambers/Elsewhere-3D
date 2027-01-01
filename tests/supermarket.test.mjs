import test from 'node:test'
import assert from 'node:assert/strict'
import {add,dot,normal,sub} from '../src/geo.js'
import {roomBatch,roomStock} from '../src/interior.js'
import {walkingGrid,needsApproach,insideFloor} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {STRIDE} from '../src/mesh.js'
import {studyRoom} from '../tools/occupied-study.js'
import {world} from './fixture.mjs'
import {vicinity,takeNearby} from '../src/vicinity.js'
import {inspectVisit} from '../tools/venue-survey.mjs'

function store(seed,width,depth,business='supermarket'){
  return studyRoom(seed,{use:'retail',business,levels:1,width,depth,u:[1,0],origin:[0,0]})
}

function checkFloor({room:r,door,batches}){
  const grid=walkingGrid(r,add(r.door,door.out,-.87))
  assert.ok(grid.walk(r.fittings),r.id+' landing')
  assert.ok(grid.approach(r.switch),r.id+' light switch')
  for(const [i,f] of r.fittings.entries()){
    assert.ok(insideFloor(r,f.p,f.u,f.w-.01,f.d-.01),r.id+' outside '+f.type)
    if(needsApproach(f))assert.ok(grid.approach(f),r.id+' inaccessible '+f.type)
    for(let k=0;k<i;k++)assert.ok(!overlap(f,r.fittings[k],-.001),r.id+' overlaps '+f.type)
  }
  const full=batches?.[0]||roomBatch(r)
  const street=roomBatch(r,false,null,0,null,{coarse:true})
  assert.ok(full.indices.length<=65000*3&&street.indices.length<=10500*3,r.id+' triangle budget')
  assert.ok(street.indices.length<full.indices.length)
  for(const mesh of [full,street]){
    assert.ok(mesh.data.every(Number.isFinite))
    assert.ok(mesh.indices.every(i=>i<mesh.data.length/STRIDE))
  }
  return grid
}

test('the street supermarket keeps its doorway, stairs, working fridge and searchable departments',()=>{
  const visit=inspectVisit('supermarket')
  const {room:r,sector,space}=visit
  const grid=checkFloor(visit)
  const g=world({mode:'explore'})
  g.space=space
  g.y=r.y
  g.room=r
  const loot=[]
  const lanes=r.fittings.filter(f=>f.machine==='supermarket')
  assert.ok(lanes.length>=2)
  assert.ok(lanes.every(f=>dot(sub(f.p,r.door),normal(r.u))<4))
  assert.ok(r.fittings.some(f=>f.market==='baskets'))
  const containers=sector.containers.filter(c=>c.room===r.id)
  assert.ok(containers.some(c=>c.storage&&c.fitting==='fridge'))
  assert.ok(containers.some(c=>c.id===r.id+'/shelf'))
  for(const department of ['produce','aisle','chilled']){
    const displays=r.fittings.filter(f=>f.market===department)
    assert.ok(displays.length>=2,department)
    for(const f of displays){
      const c=containers.find(c=>c.id===r.stockKeys[f.stock])
      assert.equal(c?.kind,'food')
      assert.deepEqual(c.p,f.p)
      assert.ok(!space.solid(grid.approach(f),r.y,.32,1.72))
      g.p=grid.approach(f)
      const id=Object.keys(g.peekLoot(c))[0]
      if(id){
        assert(vicinity(g).some(s=>s.f.id===c.id),department+' missing '+c.id)
        loot.push({p:g.p,source:c.id,id})
      }
    }
  }
  assert.equal(g.stats.searched,0)
  assert(loot.length>=3)
  const sample=loot[0]
  g.p=sample.p
  assert.equal(takeNearby(g,sample.source,sample.id,1),1)
  assert.equal(g.stats.searched,1)
})

test('ordinary supermarkets fill both sides and the full depth without sealing off cross aisles',()=>{
  for(const [seed,width,depth,business] of [[63,36,29],[1332,43,31],[29,17,29,'grocery']]){
    const s=store(seed,width,depth,business)
    const {room:r}=s
    assert.ok(!r.venue)
    checkFloor(s)
    const shelves=r.fittings.filter(f=>f.market==='aisle')
    const signs=shelves.filter(f=>f.sign)
    assert.equal(new Set(signs.map(f=>f.aisle)).size,new Set(shelves.map(f=>f.aisle)).size)
    assert.ok(signs.length>=4)
    for(const side of [-1,1]){
      const rows=shelves.filter(f=>side*dot(sub(f.p,r.door),r.u)>width*.24)
      const ends=rows.map(f=>dot(sub(f.p,r.door),normal(r.u)))
      assert.ok(Math.min(...ends)<depth*.43&&Math.max(...ends)>depth*.65,r.id+' bare sales floor')
    }
    for(const a of shelves)for(const b of shelves)if(a!==b){
      assert.ok(!overlap(a,b,1.31),r.id+' narrow aisle')
    }
  }
})

test('compact stores still have stock and reachable controls, while specialist shops keep their own fittings',()=>{
  for(const args of [[187,8,9],[857,12,10],[216,14,14]]){
    const s=store(...args)
    checkFloor(s)
    assert.ok(s.room.fittings.some(f=>f.market==='aisle'))
  }
  for(const name of ['greengrocer','bakery']){
    const {room}=store(63,19,20,name)
    assert.ok(!room.fittings.some(f=>f.market))
  }
})

test('each supermarket display depletes with only its own saved loot bag',()=>{
  const {room:r,batches}=store(77,18,16)
  const full=roomStock(r,{})
  for(const market of ['produce','aisle','chilled']){
    const f=r.fittings.find(f=>f.market===market)
    const key=r.stockKeys[f.stock]
    const visited=roomStock(r,{[key]:{water:1}},full)
    const empty=roomStock(r,{[key]:{}},visited)
    assert.equal(full[f.stock],0)
    assert.equal(visited[f.stock],1)
    assert.equal(empty[f.stock],2)
    assert.equal(empty.filter(Boolean).length,1)
    const count=state=>roomBatch(r,false,null,0,state).indices.length
    const remaining=count(visited)
    assert.ok(batches[0].indices.length>remaining&&remaining>count(empty),market)
  }
})
