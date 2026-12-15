import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {dist} from '../src/geo.js'
import {range} from '../src/range.js'
import {paintRoll} from '../src/paint-range.js'
import {motorPanel} from '../src/motor-panel.js'
import {arrivalHeight,spawnCar} from '../src/exploration-cars.js'

const explore={mode:'explore'}
test('Exploration places the selected finish and car under the camera sightline and saves the landed pose',()=>{
  const g=world(explore)
  g.camYaw=Math.PI/2;g.yaw=0
  const {v}=spawnCar(g,299,51)
  assert.ok(dist(v.p,[5,0])<1e-8)
  assert.equal(v.model,9)
  assert.equal(v.variant,299)
  assert.equal(v.scheme,51)
  assert.equal(g.space.solid(v.p,v.y),true)
  assert.equal(v.yaw,g.camYaw)
  assert.equal(v.hp,100)
  assert.equal(v.fuel,100)
  assert.deepEqual(g.cache['boot/'+v.id],{})
  assert.equal(g.arrival.id,v.id)
  assert.ok(arrivalHeight(0)>.5&&arrivalHeight(.18)<arrivalHeight(0))
  assert.ok(Math.abs(arrivalHeight(.36))<1e-12)
  assert.ok(arrivalHeight(.4)<0)
  assert.equal(arrivalHeight(1),0)
  const h=world({...explore,saved:structuredClone(g.snapshot())}),car=h.vehicles[v.id]
  assert.equal(h.arrival,undefined)
  for(const k of ['variant','model','scheme','yaw','p','hp','fuel','y'])assert.deepEqual(car[k],v[k])
  const next=spawnCar(h,5).v
  assert.notEqual(next.id,v.id)
  assert.equal(next.scheme,paintRoll(next.id,h.seedInt))
  assert.ok(next.p[0]>0&&dist(car.p,next.p)>2.6)
  assert.equal(car.scheme,51)
})
test('no spawns through walls, on water, on steep ground or in survival, and failure takes no serial',()=>{
  const solid={a:[-22,-3],b:[22,-3],r:.12,h:5,y:-1}
  const wall=world(explore,flat(0,0,[solid])),wet=world(explore),ridge=world(explore)
  wet.space.water=p=>p[1]<0
  ridge.space.height=p=>p[1]*1.2
  for(const g of [wall,wet,ridge,world(),...['dead','air','swimming','room','pilot'].map(k=>Object.assign(world(explore),{[k]:true})),
    Object.assign(world(explore),{driving:'steer',speed:-2})]){
    const before=g.serial
    assert.ok(spawnCar(g,7).error)
    assert.equal(g.serial,before)
    assert.equal(Object.keys(g.vehicles).length,0)
    assert.equal(g.arrival,undefined)
  }
  const g=world(explore)
  for(const n of [NaN,'1',-1,300,.5])assert.ok(spawnCar(g,n,0).error)
})
test('clearance accounts for people, animals, other cars and moving the camera in free flight',()=>{
  for(const data of [{partner:{p:[0,-5]}},{enemies:[{hp:10,p:[0,-5]}]},{wildlife:{animals:[{p:[0,-5],y:0}]}}]){
    const g=Object.assign(world(explore),data),v=spawnCar(g,24,0).v
    assert.ok(v.p[1]<0&&dist(v.p,[0,-5])>3)
  }
  const g=world(explore)
  g.flight={y:50,level:true}
  const a=spawnCar(g,27).v,b=spawnCar(g,24).v
  assert.ok(a.p[1]<0&&b.p[1]<0&&dist(a.p,b.p)>2.2)
  assert.equal(g.flight.level,false)
  assert.ok(g.pitch>1)
  assert.equal(a.y,0)
})
test('Motor Book only offers delivery in Exploration and pages to the chosen model',()=>{
  const render=(g,params={})=>motorPanel({motors:{catalog:true,model:299,scheme:51,...params}},g)
  assert.doesNotMatch(render(world()),/motors:spawn/)
  const html=render(world(explore))
  assert.match(html,/motors:spawn/)
  assert.match(html,/30 \/ 30/)
  assert.match(html,/Legendary/)
  assert.ok(html.includes(range[299].name))
  assert.equal((html.match(/motors:spec/g)||[]).length,10)
  const one=render(world(explore),{query:'Vetta sport'})
  assert.equal(one.match(/data-do="motors:spec(\d+)/)[1],'299')
  assert.match(one,/motors:spec299/)
  assert.doesNotMatch(one,/motors:spec289/)
})
