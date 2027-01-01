import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {flat,world} from './fixture.mjs'
import {add,normal,tile,dist} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {motorSite,nearestMotor} from '../src/motor-sites.js'
import {atPump,garageVisit,estimate,serviceBay,luggageLimit,paintCode} from '../src/garage.js'
import {vehicleFit,platform,roofAt,carriers} from '../src/vehicle-surface.js'
import {luggageRack} from '../src/coachwork.js'
import {roadSamples} from '../src/road-grip.js'

function bay(saved){
  const t=flat(),name='Comet'
  t.fixtures=[1,-1].map(sign=>({type:'garage',name,station:'local',id:'pump'+sign,p:[sign*2.593,0],centre:[0,0],u:[1,0],y:1.13,reserve:104,limit:1}))
  const [a,b]=t.fixtures
  const g=world({testKit:false,mode:'explore',saved},t)
  if(!saved){
    g.bag={};g.equip={};g.driving='estate'
    g.vehicles.estate={id:'estate',model:1,p:[0,0],u:[0,1],v:0,y:0,yaw:Math.PI,fuel:28,hp:56,dents:[.21,.01,0,0],type:'car',generated:true}
    g.cache['boot/estate']={}
  }
  return {g,a,b,v:g.vehicles.estate,boot:g.cache['boot/estate']}
}
test('a garage needs a real pump, a stopped car and a clear service lane',()=>{
  const {g,v,a}=bay()
  assert.equal(atPump(g),a)
  assert.equal(garageVisit(g,a).v,v)
  assert.equal(serviceBay(g,{...a},'fill'),false)
  for(const [field,value] of Object.entries({v:-.5,lateral:.651,y:6,rolling:true,p:[2.62,0]})){
    const before=v[field];v[field]=value
    assert.equal(serviceBay(g,a,'fill'),false,field)
    v[field]=before
  }
  assert.equal(v.fuel,28)
  assert.deepEqual(g.garages,{})
  g.driving=null;g.p=[4,9]
  assert.equal(serviceBay(g,a,'can'),false)
})

test('washing road dirt is free, leaves damage alone and never refills cargo or pump reserves',()=>{
  const {g,v,a,boot}=bay()
  boot.parts=1
  v.dirt=[.3,.6,.2,0]
  const damage=v.dents.slice()
  const before=garageVisit(g,a).stock
  assert.ok(serviceBay(g,a,'wash'))
  assert.equal(v.dirt,undefined)
  assert.equal(serviceBay(g,a,'wash'),false)
  assert.deepEqual(v.dents,damage)
  assert.deepEqual(boot,{parts:1})
  assert.deepEqual(garageVisit(g,a).stock,before)
  v.dirt=[0,.812,0,0]
  assert.ok(serviceBay(g,a,'paint',4,0))
  assert.equal(v.dirt,undefined)
})

test('on foot both faces draw from one persisted reserve, never spent for rejected inventory',()=>{
  const {g,a,b,v}=bay()
  g.driving=null;v.p=[13,0];g.p=[1.93,0]
  assert.equal(garageVisit(g,a).v,undefined)
  assert.equal(serviceBay(g,a,'fill'),false)
  g.bag={fuel:1,radio:119}
  assert.equal(serviceBay(g,a,'can'),false)
  assert.deepEqual(g.garages,{})
  g.bag={}
  assert.ok(serviceBay(g,a,'can'))
  assert.equal(g.bag.fuel,1)
  assert.equal(garageVisit(g,a).stock.fuel,60)
  g.p=[-1.83,0]
  assert.equal(garageVisit(g,b).stock.fuel,60)
  assert.ok(serviceBay(g,b,'can'))
  const next=bay(structuredClone(g.snapshot()))
  assert.equal(next.g.bag.fuel,2)
  assert.equal(garageVisit(next.g,next.b).stock.fuel,16)
  assert.equal(serviceBay(next.g,next.b,'can'),false)
})
test('partial top ups stop exactly at empty and idle fuel use cannot farm small fills',()=>{
  const {g,v,a,b}=bay()
  v.fuel=28-.008
  assert.equal(estimate(g,garageVisit(g,b),'fill').label,'Top up 72%')
  assert.ok(serviceBay(g,a,'fill'))
  assert.equal(v.fuel,100)
  v.fuel=99.92
  assert.equal(serviceBay(g,b,'fill'),false)
  const left=g.garages.local.fuel
  v.fuel=2
  assert.ok(serviceBay(g,b,'fill'))
  assert.equal(v.fuel,left+2)
  assert.equal(garageVisit(g,a).stock.fuel,0)
  assert.equal(serviceBay(g,a,'fill'),false)
})
test('work orders are atomic across boot and pack and a second vehicle cannot reuse the last repair',()=>{
  const {g,a,b,v,boot}=bay()
  boot.parts=1
  assert.equal(serviceBay(g,a,'repair'),false)
  assert.equal(boot.parts,1)
  assert.equal(v.hp,56)
  g.bag={parts:1,scrap:3}
  assert.ok(serviceBay(g,b,'repair'))
  assert.equal(v.hp,100);assert.deepEqual(v.dents,[0,0,0,0])
  assert.deepEqual(g.bag,{parts:1,scrap:2});assert.ok(!boot.parts)
  g.vehicles.coupe={...v,id:'coupe',hp:2,model:0}
  g.driving='coupe'
  assert.equal(serviceBay(g,a,'repair'),false)
  assert.equal(g.vehicles.coupe.hp,2)
  assert.deepEqual(g.bag,{parts:1,scrap:2})
})
test('racks add usable storage and a matching walkable roof for all four models',()=>{
  for(let k=0;k<4;k++){
    const {g,v,boot,a}=bay()
    v.model=k
    Object.assign(boot,{wood:2,wire:2,scrap:1})
    const p=add(v.p,v.u,carriers[k].x),deck=platform(v)
    const before=roofAt(g.space,deck,p).y
    assert.ok(serviceBay(g,a,'rack'))
    assert.equal(serviceBay(g,a,'rack'),false)
    assert.equal(g.bootSource().capacity,[46,71,118,98][k])
    assert.ok(roofAt(g.space,deck,p).y>=before+.2)
    assert.equal(luggageLimit(bay(structuredClone(g.snapshot())).v),g.bootSource().capacity)
  }
  const geo=luggageRack()
  assert.ok(geo.attributes.position.count>60&&geo.attributes.position.count<1400)
  assert.equal(geo.attributes.axle.count,geo.attributes.position.count)
  geo.dispose()
})
test('all-terrain tyres change four contacts on loose ground and snow, with a small asphalt cost',()=>{
  const {g,v,a,b,boot}=bay(),d=g.space.get(v.p)
  const fit=vehicleFit[v.model],read=()=>roadSamples(g,v,fit)
  const asphalt=read()
  Object.assign(boot,{parts:1,scrap:2})
  assert.ok(serviceBay(g,a,'tyres'))
  assert.ok(v.trail&&v.spareSet);assert.ok(read().grip<asphalt.grip&&read().drag>asphalt.drag)
  d.env={biome:'forest'}
  const wet=read()
  g.packSnow=1
  const winter=read()
  assert.ok(serviceBay(g,b,'tyres'))
  assert.ok(!v.trail&&v.spareSet)
  assert.ok(winter.patch.every((s,i)=>s.grip>read().patch[i].grip))
  g.packSnow=0
  assert.ok(wet.drag<read().drag&&wet.grip>read().grip)
  assert.ok(serviceBay(g,a,'tyres'))
  assert.ok(bay(structuredClone(g.snapshot())).v.trail)
})
test('resprays validate swatches and charge per site after the first coat',()=>{
  const {g,v,a,b,boot}=bay()
  for(const [colour,trim] of [[-1,0],[8,0],[1,3],['1',1],[1.2,1]]){
    assert.equal(serviceBay(g,a,'paint',colour,trim),false)
  }
  assert.ok(serviceBay(g,b,'paint',0,0))
  assert.equal(paintCode(v),16)
  assert.equal(serviceBay(g,a,'paint',1,2),false)
  boot.coins=1;g.bag.coins=1
  assert.equal(serviceBay(g,b,'paint',0,0),false)
  assert.ok(serviceBay(g,a,'paint',4,2));assert.equal(paintCode(v),18)
  assert.ok(!boot.coins&&!g.bag.coins)
  const next=bay(structuredClone(g.snapshot()))
  assert.equal(next.v.finish,4);assert.equal(next.v.livery,2)
  assert.equal(garageVisit(next.g,next.a).stock.paint,0)
})
test('Wrenwall maps a commercial forecourt to a real Elsewhere car park and leaves the through lane open',()=>{
  const w=new World('Hollow-18PWFT0'),spot=[-3721083.2611165377,8773124.576109605]
  const station=nearestMotor(w,spot)
  assert.ok(dist(spot,station.p)<.1)
  const [x,z]=station.p,d=new Land(w).generate(tile(x),tile(z),0)
  const feature=d.features.find(f=>f.id===station.id)
  assert.deepEqual(feature.motor,station)
  assert.ok(!motorSite({...feature,id:'church/yard'}))
  assert.ok(!motorSite({...feature,tags:{...feature.tags,access:'public'}}))
  const pumps=d.fixtures.filter(f=>f.station===station.id)
  assert.equal(pumps.length,2)
  assert.equal(pumps[0].reserve,pumps[1].reserve)
  assert.ok(d.containers.some(c=>c.id===station.id+'/toolbox'&&c.business==='auto'))
  const {space:s}=world({mode:'explore'},d)
  const axis=normal(pumps[0].u)
  for(let k=-7;k<=7;k++){
    const p=add(station.p,axis,k*.5)
    assert.ok(!s.solid(p,s.height(p),1.03,2.25))
  }
})

test('visits unlock fleet paint while the original operator and contents stay attached to the vehicle',()=>{
  const {g,v,a,boot}=bay()
  v.operator=0
  boot.coins=2
  assert.equal(serviceBay(g,a,'paint',3,9),false)
  assert.equal(boot.coins,2)
  assert.equal(serviceBay(g,a,'paint',1,3),true)
  g.shopVisits[6]={day:1}
  assert.equal(serviceBay(g,a,'paint',3,9),true)
  assert.equal(paintCode(v),25)
  assert.equal(v.operator,0)
  assert.deepEqual(boot,{})
  const resumed=bay(structuredClone(g.snapshot()))
  assert.equal(paintCode(resumed.v),25)
  assert.equal(resumed.v.operator,0)
  assert.ok(resumed.g.shopVisits[6])
})

test('paid garage jobs restore tyres and toggling an existing wheel set cannot clear punctures',()=>{
  const {v,g,a,boot}=bay()
  boot.parts=2;boot.scrap=3;v.flats=[0,.8,0,.1]
  assert.ok(serviceBay(g,a,'tyres'))
  assert.ok(v.trail&&v.spareSet)
  assert.equal(v.flats,undefined)
  v.flats=[1,0,1,.2]
  assert.ok(serviceBay(g,a,'tyres'))
  assert.deepEqual(v.flats,[1,0,1,.2])
  v.hp=100;v.dents=[]
  assert.ok(serviceBay(g,a,'repair'))
  assert.equal(v.flats,undefined)
  assert.equal(g.garages.local.repairs,0)
})
