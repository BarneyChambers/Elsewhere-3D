import {shops} from '../src/venues/high-street.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,middle,normal,rect} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {venueSite} from '../src/venues/sites.js'
import {localCounter} from '../src/trade.js'
import {roomBatch} from '../src/interior.js'
import {mall} from '../src/venues/mall.js'
import {mallSizes,mallFeature,mallKiosk} from '../src/venues/mall-shops.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {centre,axis,geometry,furnitureSet} from './venue-fixture.mjs'

test('mall shop units and water feature have collision-sized models',()=>{
  geometry(mall,18,14,0)
  geometry(mall,31,24,4.65)
  const {mallKiosk:size,...features}=mallSizes
  furnitureSet(features,mallFeature)
  for(let vendor=0;vendor<6;vendor++)
    furnitureSet({mallKiosk:size},(m,f,y)=>mallKiosk(m,{...f,vendor},y,0,false))
})

test('shop counters, two-storey atrium, guarded deck and working tap at the shopping mall',()=>{
  const {space,room,sector}=inspectVisit('mall')
  const deck=space.level(room,1),bay=deck.gallery
  assert.ok(bay?.deck)
  assert.deepEqual(room.gallery.ring,bay.ring)
  assert.equal(deck.hall,'community')
  assert.equal(deck.counter,false)
  assert.ok(deck.fittings.filter(f=>f.type==='mallKiosk').length>=6)
  assert.ok(roomBatch(deck).data.every(Number.isFinite))
  if(room.stairs.levels>2)assert.ok(!space.level(room,2).gallery)
  const {p,u,w,d,ring}=bay,q=basis(p,u)
  assert.equal(space.cast(p,room.y+1.68,p,deck.y+1.68),1)
  for(const a of [q(0,-d*.5-.69),q(w*.5+.72,0)])assert.ok(space.cast(a,room.y+1.68,a,deck.y+1.68)<1)
  assert.equal(space.ground(p,deck.y),room.y)
  for(const [i,a] of ring.entries())assert.ok(space.solid(middle(a,ring[(i+1)%4]),deck.y,.334))
  const vendors=sector.containers.filter(f=>f.counter&&f.room===room.id)
  assert.equal(new Set(vendors.map(f=>f.place)).size,6)
  const counters=room.fittings.filter(f=>f.type==='mallKiosk')
  assert.equal(counters.length,vendors.length)
  for(const [i,stall] of counters.entries()){
    const p=add(stall.p,normal(stall.u),1.717)
    assert.ok(!space.solid(p,room.y,.33,1.71),'inaccessible shop '+i)
    assert.equal(localCounter({p,y:room.y,room,space})?.id,vendors[i].id)
  }
  const tap=sector.fixtures.find(f=>f.room===room.id&&f.type==='water')
  assert.ok(tap)
  const a=add(tap.p,normal(room.u),.91)
  assert.equal(space.cast(a,room.y+1.2,tap.p,tap.y+.26,.025),1)
})

test('high street designs keep each mapped business, its stock counter, name and opening',()=>{
  const shapes=new Set()
  for(const model of shops){
    const {role,id}=model
    const large=id==='supermarket'
    geometry(model,large?20:8.5,large?17:11.312,0)
    shapes.add(geometry(model,26,18,4.21))
    const {room,door,sector}=inspectVisit(id)
    assert.equal(room.business,role)
    const t=door.tags
    assert.equal(t.shop||t.amenity||t.tourism,role)
    assert.equal(room.name,t.name)
    assert.equal(door.venueLeaf,id)
    assert.ok(sector.labels.some(l=>l.text===t.name))
    assert.ok(room.counter)
    assert.ok(room.fittings.some(f=>f.machine===id))
  }
  assert.equal(shapes.size,shops.length)
})

test('a vacant site, a chain or a traditional frontage never receives the local retailer’s model',()=>{
  const f={id:'high-street/7',p:rect(centre,axis,15,12),tags:{building:'retail','roof:shape':'gabled','building:levels':'2'}}
  assert.equal(venueSite(f,roofPlan(f)),undefined)
  assert.equal(venueSite(f,roofPlan(f),'florist',2),undefined)
  assert.equal(venueSite(f,roofPlan(f),'bakery',undefined,{medina:true}),undefined)
  assert.equal(venueSite({...f,tags:{...f.tags,'elsewhere:fabric':'manor'}},roofPlan(f),'bakery'),undefined)
  assert.equal(venueSite(f,roofPlan(f),'supermarket'),undefined)
})

test('the hotel has a sheltered entrance and usable beds on every floor of its named address',()=>{
  const {room,sector,space,door}=inspectVisit('hotel')
  assert.ok(door.awning.depth>2&&door.shopLamp)
  assert.ok(room.stairs.levels>=3)
  for(let i=0;i<room.stairs.levels;i++){
    const floor=space.level(room,i)
    assert.equal(floor.workplace.kind,'hotel')
    const rooms=floor.zones.filter(z=>z.role==='bedroom'&&z.door)
    const beds=floor.fittings.filter(f=>f.type==='bed')
    const fixtures=i?floor.fixtures:sector.fixtures.filter(f=>f.room===room.id)
    assert.equal(rooms.length,floor.workplace.suites)
    assert.ok(rooms.length>=2&&beds.length>=rooms.length)
    assert.equal(fixtures.filter(f=>f.type==='bed').length,beds.length)
    assert.ok(roomBatch(floor).data.every(Number.isFinite))
  }
})

test('large food and cargo halls keep stocked trading floors within the workplace drawing budgets',()=>{
  for(const id of ['cold-store','cannery','air-cargo']){
    const {room}=inspectVisit(id)
    assert.ok(room.fittings.some(f=>f.machine===id))
    assert.ok(room.fittings.some(f=>f.type==='market'&&f.produce))
    const full=roomBatch(room),street=roomBatch(room,false,undefined,0,undefined,{coarse:true})
    assert.ok(full.indices.length<3*65000,id+' inside')
    assert.ok(street.indices.length<3*10500,id+' street')
  }
})
