import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {View} from '../src/renderer.js'
import {add,rect} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {tenantIndex,venueSite} from '../src/venues/sites.js'
import {sports} from '../src/venues/sport.js'
import {sportSizes,sportPiece} from '../src/venues/sport-rooms.js'
import {community} from '../src/venues/community.js'
import {civicSizes,civicPiece} from '../src/venues/community-rooms.js'
import {education} from '../src/venues/education.js'
import {buildingVisits} from '../src/venues/visits.js'
import {Game} from '../src/game.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {centre,axis,geometry,furnitureSet} from './venue-fixture.mjs'

test('campus and clinic structures fit both modest and large sites',()=>{
  const shapes=new Set()
  for(const model of education){
    shapes.add(geometry(model,40,18,0))
    if(model.campus)geometry(model,26,15,0)
    else geometry(model,6.4,6.4,1.63)
  }
  assert.equal(shapes.size,education.length)
})

test('a matched business point, never an incompatible tenant, selects the clinic',()=>{
  const site={id:'lot',p:rect(centre,axis,10,15),tags:{building:'retail'}}
  const roles=tenantIndex([
    {id:'lot/business',kind:'point',tags:{amenity:'dentist'}},
    {id:'lot/public',kind:'point',tags:{shop:'florist'}}
  ])
  const role=roles.get(site.id)
  assert.equal(role,'dentist')
  assert.equal(venueSite(site,roofPlan(site),role)?.model.id,'dental')
  assert.equal(venueSite(site,roofPlan(site),role,0),undefined)
  assert.equal(venueSite(site,roofPlan(site),role,null,{chinese:'avenue'}),undefined)
  assert.equal(venueSite(site,roofPlan(site),null),undefined)
})

test('school practical tables accompany pupil desks and the pharmacy retains medical stock',()=>{
  const {room}=inspectVisit('observatory')
  const {room:chemist}=inspectVisit('chemist')
  assert.ok(room.fittings.some(f=>f.practical))
  assert.ok(room.fittings.some(f=>f.type==='pupilDesk'))
  assert.equal(chemist.business,'pharmacy')
  assert.equal(chemist.workplace.kind,'medical')
})

test('community buildings fit their lease and preserve the same profiles in the distant city',()=>{
  const forms=new Set()
  for(const model of community){
    const {w,d}=model.lease
    geometry(model,w,d,1.97)
    forms.add(geometry(model,25,15,0))
  }
  assert.equal(forms.size,community.length)
})

test('leased premises leave every named, occupied, purpose-built or multi-parcel site alone',()=>{
  const {parcel}=buildingVisits.get('building-cinema')
  const f={p:rect(centre,axis,25,16),id:parcel,tags:{building:'commercial'}}
  const select=(tags={},changes={})=>venueSite({...f,tags:{...f.tags,...tags},...changes},roofPlan(f),null,null,null,true)
  assert.ok(select()?.model.lease)
  assert.equal(venueSite(f,roofPlan(f),null,0,null,true),undefined)
  assert.equal(venueSite(f,roofPlan(f),null,null,null,false),undefined)
  for(const tags of [{name:'Florist'},{shop:'florist'},{office:'yes'},{historic:'hotel'},{amenity:'police'},{building:'apartments'},{'elsewhere:fabric':'terrace'}])
    assert.equal(select(tags),undefined)
  for(const parcel of [{split:true},{propertyId:'unit'},{wing:{}},{campus:{}},{port:{}},{isle:{}},{airportId:'gate'}])
    assert.equal(select({},parcel),undefined)
})

test('purpose-built civic fittings use their actual collision envelopes',()=>{
  furnitureSet(civicSizes,civicPiece)
})

test('the picture palace has a working entrance, screen and usable seating',()=>{
  const {room,sector}=inspectVisit('cinema')
  assert.equal(room.business,'cinema')
  assert.equal(room.hall,'community')
  assert.ok(room.fittings.some(f=>f.type==='cinemaScreen'))
  assert.ok(room.fittings.some(f=>f.type==='theatreSeat'))
  assert.ok(sector.fixtures.some(f=>f.type==='seat'&&f.room===room.id))
})

test('hospital equipment belongs to the correct department and every patient bay is counted',()=>{
  for(const id of ['emergency','children']){
    const {room}=inspectVisit(id)
    assert.ok(room.fittings.some(f=>f.careCart===id))
    assert.ok(room.fittings.some(f=>f.department===id&&f.type==='bed'))
    assert.equal(room.workplace.suites,room.fittings.filter(f=>f.type==='bed').length)
  }
  const {room}=inspectVisit('optician')
  assert.ok(room.fittings.some(f=>f.dispensary==='optician'&&f.opticalCase))
})

test('sports buildings retain different silhouettes and use collision-sized equipment',()=>{
  const forms=new Set()
  for(const model of sports){
    const {w,d}=model.lease
    geometry(model,w,d,2.286)
    forms.add(geometry(model,25,15,0))
  }
  assert.equal(forms.size,sports.length)
  furnitureSet(sportSizes,sportPiece)
})

test('the gymnasium keeps a clear practice court and solid rim supports',()=>{
  const {room,sector}=inspectVisit('gymnasium')
  assert.equal(room.business,'sports_hall')
  assert.ok(room.court)
  assert.ok(room.fittings.some(f=>f.type==='hoopStand'))
  assert.ok(room.fittings.some(f=>f.type==='ballRack'))
  assert.ok(sector.solids.some(f=>f.entity?.includes('hoopStand')))
})

test('street views simplify hall equipment and restore it at the entrance, on balconies and in photos',()=>{
  for(const id of ['gymnasium','mall','studio','cinema','planetarium','theatre','courthouse',
    'climbing','billiards','arcade','bell-gable','friday']){
    const {room,sector,door,seed,point,space}=inspectVisit(id)
    const g=new Game({seed,p:point,centre:point,yaw:0},{mode:'explore'})
    g.space=space
    const view=Object.assign(Object.create(View.prototype),{
      origin:sector.origin,quality:2,count:0,scene:new Scene(),interiors:new Map(),
      tiles:new Map([[sector.key,{d:{rooms:[room]},group:{visible:true}}]])
    })
    const draw=(p,active=null,lights=[])=>{
      g.p=p;g.room=active
      view.count++
      view.roomDetails(g,lights)
      return view.interiors.get(room)
    }
    const [x,z,,end]=room.box,outside=d=>[x-d,(z+end)/2]
    const street=draw(outside(11)),approach=[],depart=[]
    assert.ok(street.coarse,id+' street detail')
    assert.ok(street.mesh.geometry.index.count<=10500*3,id+' street budget')
    assert.equal(draw(outside(8),null,approach),street,id+' hysteresis approaching')
    const near=draw(add(door.p,door.out,1))
    assert.equal(near.coarse,false,id+' entrance')
    assert.ok(near.mesh.geometry.index.count>street.mesh.geometry.index.count,id+' close detail')
    assert.equal(draw(add(door.p,door.out,-1),room),near,id+' occupied floor')
    assert.equal(draw(outside(8),null,depart),near,id+' hysteresis leaving')
    assert.ok(approach.length,id+' indoor lights')
    assert.deepEqual(approach,depart,id+' lighting at the same distance')
    assert.ok(draw(outside(11)).coarse,id+' leaving')
    g.photo=true
    assert.equal(draw(outside(11)).coarse,false,id+' photo detail')
    g.photo=false
    if(room.gallery){
      const deck=space.level(room,1)
      assert.equal(draw(deck.door,deck).coarse,false,id+' view down from balcony')
      assert.equal(view.interiors.get(deck).coarse,false,id+' balcony')
    }
  }
})
