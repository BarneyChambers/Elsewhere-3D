import test from 'node:test'
import assert from 'node:assert/strict'
import {T} from '../src/mesh.js'
import {Space} from '../src/space.js'
import {sit} from '../src/seating.js'
import {add,basis,dot,facing,middle,rect,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {rectangle} from '../src/venues/structure.js'
import {venueSite,venues} from '../src/venues/sites.js'
import {worship} from '../src/venues/worship.js'
import {buildingVisits,enterBuildingVisit} from '../src/venues/visits.js'
import {Game} from '../src/game.js'
import {choiceIntent,offeredChoice} from '../src/interaction-choice.js'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {centre,axis,geometry} from './venue-fixture.mjs'

test('each building has a distinct model, identifier, and street visit',()=>{
  assert.equal(new Set(venues.map(v=>v.id)).size,venues.length)
  assert.equal(new Set(venues.map(v=>v.title)).size,venues.length)
  assert.equal(venues.length,buildingVisits.size)
  assert.equal(new Set([...buildingVisits.values()].map(v=>v.seed+'/'+v.parcel)).size,venues.length)
  for(const model of venues)assert.ok(buildingVisits.has('building-'+model.id),model.id)
})

test('angled postcards face a clear walk to the advertised door past parked vehicles',()=>{
  const stop={w:false,a:false,s:false,d:false},walk={...stop,w:true}
  for(const id of [
    'stave','basilica','folded','carved-temple','observatory','ateliers','botanical',
    'children','chemist','boxing','cold-store','air-cargo','dairy','oast'
  ]){
    const {seed,point,space,door}=inspectVisit(id)
    const key='building-'+id
    // Integrating the surveyed sectors in a fresh game adds parked vehicles
    // and starts with the entrance shut, as it does on a new visit.
    const g=new Game({seed,p:point,centre:point,town:door.name,yaw:0},{mode:'explore',nonce:47})
    g.firstVisit=key
    for(const sector of space.sectors.values())g.integrate(sector)
    g.readyAtSpawn()
    enterBuildingVisit(g,key)
    g.firstVisit=null
    assert.ok(!g.space.open.has(door.id),id)
    assert.equal(g.space.cast(g.p,g.y+1.56,add(door.p,door.out,.54),door.y+1.17,.08),1,id)
    const [x,z]=facing(g.camYaw),c=Math.cos(g.pitch)
    // A small yaw error can put the door out of reach on a long diagonal.
    // Check the prompt as the player reaches the facade.
    for(let i=0;i<600&&dot(sub(g.p,door.p),door.out)>1.83;i++)g.update(.05,walk)
    g.aim={p:g.p,y:g.y+1.56,axis:[x*c,-Math.sin(g.pitch),z*c]}
    g.updateContext()
    assert.equal(offeredChoice(g)?.item.id,door.id,id)
    g.interact(false,choiceIntent(g))
    for(let i=0;i<80&&g.interaction;i++)g.update(.05,stop)
    assert.ok(g.space.open.has(door.id),id)
    for(let i=0;i<50&&!g.room;i++)g.update(.05,walk)
    assert.equal(g.room?.venue,id,id)
  }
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

test('a real small chapel and a large mosque share the atlas door and can be entered from their street visits',()=>{
  const small=inspectVisit('bell-gable'),large=inspectVisit('friday')
  assert.ok(small.area<100&&large.area>350)
  assert.equal(small.room.hall,'nave')
  assert.equal(small.room.finish.tex,T.fir)
  assert.ok(small.room.fittings.some(f=>f.type==='lectern'))
  const bench=small.sector.fixtures.find(f=>f.room===small.room.id&&f.type==='seat')
  assert.ok(bench)
  const space=new Space(),{door}=small,q=basis(door.p,door.u)
  space.add(small.sector)
  space.open.add(door.id)
  const spot=add(bench.p,bench.front,bench.depth*.5+.438)
  let p=q(0,.53)
  for(const end of [q(dot(sub(spot,door.p),door.u),.53),spot]){
    p=space.move(p,sub(end,p),door.y,.334)
    assert.ok(Math.hypot(...sub(p,end))<.01,'the aisle must lead to the front of the pew')
  }
  const g={space,p,y:door.y,room:small.room,yaw:0,walkView:true,message:assert.fail}
  assert.ok(sit(g,bench))
  assert.equal(g.seat.seat,bench)
  assert.ok(large.room.mats.length>=4)
  assert.ok(large.room.fittings.some(f=>f.type==='prayerNiche'))
})
