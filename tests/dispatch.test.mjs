import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {checkApproach,geometry} from './venue-fixture.mjs'
import {companies} from '../src/companies.js'
import {transport} from '../src/venues/transport.js'
import {Batch,BatchLayout,STRIDE} from '../src/mesh.js'
import {add} from '../src/geo.js'
import {insideFloor,walkingGrid,needsApproach} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {roomBatch} from '../src/interior.js'
import {machinePiece} from '../src/venues/machines.js'
import {loadingBays,rackSize} from '../src/venues/dispatch.js'

test('large produce halls keep their original stock and approaches beside the outbound pallets',()=>{
  for(const id of ['air-cargo','cold-store','cannery']){
    const visit=inspectVisit(id),{room,door,sector}=visit
    assert.ok(room.fittings.some(f=>f.machine===id))
    assert.ok(room.fittings.some(f=>f.type==='market'&&f.produce))
    const full=roomBatch(room),street=roomBatch(room,false,undefined,0,undefined,{coarse:true})
    assert.ok(full.indices.length<3*65000,id+' inside')
    assert.ok(street.indices.length<3*10500,id+' street')
    if(id==='cannery')continue
    checkApproach(id,visit)
    if(id==='air-cargo'){
      geometry(transport[0],81,75,0)
      assert.equal(room.p.length,4)
      assert.equal(door.venueLeaf,'air-cargo')
      assert.equal(room.roof.bays.length,2)
      assert.equal(companies[room.company].name,room.name)
      assert.ok(sector.containers.some(c=>c.id===room.id+'/shelf'&&c.company===room.company))
    }
    const grid=walkingGrid(room,add(door.p,door.out,-.87))
    const racks=room.fittings.filter(f=>f.type==='dispatchRack')
    assert.ok(racks.length>=10&&racks.length<=16,id)
    assert.equal(sector.containers.filter(c=>c.room===room.id).length,29,id)
    assert.equal(new Set(room.stockKeys).size,room.stockKeys.length)
    assert.ok(!room.stockKeys.some(k=>k.includes('dispatchRack')))
    assert.ok(grid.walk(room.fittings)&&grid.approach(room.switch))
    for(const [i,f] of room.fittings.entries()){
      if(needsApproach(f))assert.ok(grid.approach(f),id+' '+f.type)
      for(let j=0;j<i;j++)assert.ok(!overlap(f,room.fittings[j],-.001))
      if(f.type==='dispatchRack')assert.ok(insideFloor(room,f.p,f.u,7.43,3.08),id+' guides')
    }
    const bins=room.fittings.filter(f=>f.wholesale)
    assert.equal(bins.length,18)
    assert.ok(bins.every(f=>f.type==='market'&&room.stockKeys[f.stock]))
    const draw=stock=>roomBatch(room,false,undefined,0,stock)
    const stock=room.stockKeys.map(()=>0)
    stock[bins[0].stock]=1
    const used=draw(stock)
    stock[bins[0].stock]=2
    const empty=draw(stock)
    assert.ok(full.indices.length>used.indices.length&&used.indices.length>empty.indices.length)
  }
})

test('the rack collider contains the stacked load with only the painted guides outside',()=>{
  const [w,d,h]=rackSize
  for(const cold of [false,true])for(const coarse of [false,true])for(let load=0;load<5;load++){
    const f={type:'dispatchRack',machine:'dispatchRack',cold,load,p:[0,0],u:[1,0],w,d,h}
    const batch=new Batch([0,0]),layout=new BatchLayout([0,0])
    for(const m of [batch,layout]){
      m.coarse=coarse
      machinePiece(m,f,0)
    }
    assert.equal(batch.n,layout.n)
    assert.equal(batch.indices.length,layout.indices.length)
    const {data,indices}=batch.bake()
    assert.ok(data.every(Number.isFinite)&&indices.every(i=>i<batch.n))
    for(let i=0;i<data.length;i+=STRIDE){
      const y=data[i+1],paint=Math.abs(y-.009)<1e-6
      assert.ok(y>=0&&y<=h)
      assert.ok(Math.abs(data[i])<=(paint?7.43:w)/2)
      assert.ok(Math.abs(data[i+2])<=(paint?3.08:d)/2)
    }
  }
})

test('compact stores and other trades retain their own layouts',()=>{
  for(const [venue,available,ceiling] of [['cold-store',1199,2.93],['air-cargo',2600,2.49],['cannery',4600,2.93]]){
    const f={type:'market',produce:true}
    const room={venue,business:'greengrocer',fittings:[f]}
    loadingBays({room,available,ceiling})
    assert.equal(room.fittings.length,1)
    assert.equal(f.wholesale,undefined)
  }
})
