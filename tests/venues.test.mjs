import test from 'node:test'
import assert from 'node:assert/strict'
import {middle,rect} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {rectangle} from '../src/venues/structure.js'
import {venueSite,venues} from '../src/venues/sites.js'
import {worship} from '../src/venues/worship.js'
import {buildingVisits} from '../src/venues/visits.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {centre,axis,geometry,checkApproach} from './venue-fixture.mjs'

test('each building has a distinct model, identifier, and street visit',()=>{
  assert.equal(new Set(venues.map(v=>v.id)).size,venues.length)
  assert.equal(new Set(venues.map(v=>v.title)).size,venues.length)
  assert.equal(venues.length,buildingVisits.size)
  assert.equal(new Set([...buildingVisits.values()].map(v=>v.seed+'/'+v.parcel)).size,venues.length)
  for(const model of venues)assert.ok(buildingVisits.has('building-'+model.id),model.id)
})

test('angled postcards face a clear walk to the advertised door past parked vehicles',()=>{
  for(const id of ['boxing','oast'])checkApproach(id,inspectVisit(id))
})

test('model frame drops the mapped entry vertex and declines courts and non-rectangles',()=>{
  const ring=rect(centre,axis,25,9)
  const f={p:ring}
  const frame=rectangle(f)
  assert.ok(Math.abs(frame.w-25)<.0001)
  assert.ok(Math.abs(frame.d-9)<.0001)
  const entry=[ring[0],middle(ring[0],ring[1]),...ring.slice(1)]
  assert.deepEqual(rectangle({p:entry}),frame)
  assert.equal(rectangle({...f,holes:[rect(centre,axis,5,3)]}),undefined)
  assert.equal(rectangle({p:[...ring.slice(0,2),centre,ring[3]]}),undefined)
  assert.equal(rectangle({p:ring.slice(1)}),undefined)
  const site={id:'isolated',p:ring,tags:{amenity:'place_of_worship',building:'temple',religion:'buddhist'}}
  assert.equal(venueSite({...site,abbey:{}},roofPlan(site)),undefined)
  assert.equal(venueSite({...site,wing:{}},roofPlan(site)),undefined)
})

test('worship models scale to fitted sites, with different structural silhouettes and matching streamed layouts',()=>{
  const shapes=new Set()
  for(const model of worship){
    const slope=['friday','square-minaret'].includes(model.id)?0:5.07
    shapes.add(geometry(model,31,13,slope))
    geometry(model,15.5,6.5,slope*.5)
  }
  assert.equal(shapes.size,worship.length)
})
