import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {add,centroid,centerBox,lerp,point,tile,tileAt} from '../src/geo.js'
import {streetFeatures} from '../src/street-lots.js'
import {venueSite,overviewVenue} from '../src/venues/sites.js'
import {roomBatch} from '../src/interior.js'

const examples=[
  ['Elsewhere',[21819.468,-13099.587],'p1/1/-1~p1/2/0/farm40','weather-station','Instrument store','器材库'],
  ['barney',[16748.331,18405.923],'p0/0/0/river/0/1/bank1/farm47','sawmill','Timber store','Timber store']
]

test('a clipped farm survey resolves the same primary operation across sectors and zooms',()=>{
  for(const [seed,p,farm,id] of examples){
    const w=new World(seed),parcel=farm+'/store'
    const primary=streetFeatures(w,centerBox(p,110)).find(f=>f.id===farm+'/shed')
    if(seed==='Elsewhere')assert.notEqual(tileAt(centroid(primary.p)),tileAt(p))
    assert.equal(venueSite(primary,{}).model.id,id)
    for(const zoom of [14,16,19])for(const radius of [.12,110]){
      const box=centerBox(p,radius),raw=w.query(box,zoom)
      if(radius<1)assert(!raw.some(f=>f.id===primary.id))
      const before=structuredClone(raw)
      const store=streetFeatures(w,box,zoom,raw).find(f=>f.id===parcel)
      assert.deepEqual(raw,before)
      const near=venueSite(store,{}),far=overviewVenue(store,{},undefined,undefined,w.s,zoom)
      for(const site of [near,far]){
        assert.equal(site.model.storageFor,id)
        assert.equal(site.model.id,undefined)
      }
    }
  }
})

test('a storage bay replaces only the duplicate equipment and preserves saved inventory and routes',()=>{
  for(const [seed,p,farm,id,title,inscription] of examples){
    const w=new World(seed),parcel=farm+'/store'
    const current=new Land(w).generate(...p.map(tile),0)
    const room=current.rooms.find(r=>r.id===parcel)
    assert.equal(room.venue,undefined)
    assert.equal(room.storageFor,id)
    assert.equal(room.name,title)
    assert.ok(current.labels.some(l=>l.text===inscription))
    if(inscription!==title)assert.ok(!current.labels.some(l=>l.text===title))
    const stock=room.fittings.find(f=>f.stored)
    assert.equal(stock.machine,id)
    assert.ok(roomBatch(room).data.every(Number.isFinite))
    // A named sibling is ineligible. This reproduces the previous plan
    // and standalone equipment for the very same secondary building.
    const query=w.query.bind(w)
    w.query=(...args)=>query(...args).map(f=>f.id===farm+'/shed'?{...f,tags:{...f.tags,name:'Estate workshop'}}:f)
    const previous=new Land(w).generate(...p.map(tile),0),old=previous.rooms.find(r=>r.id===parcel)
    assert.equal(old.venue,id)
    assert.deepEqual(room.fittings.map(({stored,...f})=>f),old.fittings)
    assert.deepEqual(old.roof,room.roof)
    assert.ok(old.roofObstacles.length&&!room.roofObstacles)
    const inventory=tile=>tile.containers.filter(c=>c.id.startsWith(parcel+'/'))
    assert.ok(inventory(current).length>1)
    // The shelf uses the room's catalogue name independently of the
    // local inscription. Even the old shelf and counter keys survive.
    const expected=inventory(previous).map(c=>c.id===parcel+'/shelf'?{...c,name:title}:c)
    assert.deepEqual(inventory(current),expected)
    const space=new Space(),door=current.doors.find(d=>d.id===parcel)
    space.add(current)
    space.open.add(parcel)
    const a=add(door.p,door.out,1.18),b=add(door.p,door.out,-.84)
    for(let k=0;k<=24;k++)assert.equal(space.solid(lerp(a,b,k/24),room.y,.32,1.72),false)
    assert.equal(space.room(b,room.y)?.id,parcel)
  }
})

test('a mapped business takes priority and paired power houses and greenhouses remain intact',()=>{
  const [seed,p,farm,id]=examples[0],w=new World(seed),box=centerBox(p,110)
  const raw=w.query(box,19),shed=raw.find(f=>f.id===farm+'/shed')
  const business=point(shed.id+'/business',centroid(shed.p),{shop:'hardware',name:'Corner tools'})
  const store=streetFeatures(w,box,19,[business,...raw.reverse()]).find(f=>f.id===farm+'/store')
  assert.equal(venueSite(store,{}).model.id,id)
  assert.equal(venueSite(store,{},'hardware'),undefined)
  assert.equal(venueSite(store,{},null,1),undefined)
  for(const [seed,p,farm,id] of [
    ['Salt-1XQQGTC',[-32152.966,-25065.468],'p1/-2/-1~p1/-2/-2/farm37','wind-power'],
    ['Survey-ae7c4dfd',[-24782.907,-26989.676],'p2/-6/-6~p2/-6/-7/farm2','solar-power'],
    ['Survey-13f01103',[-25078.753,-24955.524],'p2/-5/-6~p2/-6/-6/farm34','seed-bank']
  ]){
    const fs=streetFeatures(new World(seed),centerBox(p,110))
    for(const suffix of ['/shed','/store']){
      const building=fs.find(f=>f.id===farm+suffix)
      assert.equal(venueSite(building,{}).model.id,id)
    }
  }
})
