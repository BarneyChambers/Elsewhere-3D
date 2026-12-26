import assert from 'node:assert/strict'
import test from 'node:test'
import {add,basis,contains,dir,dot,heading,normal,rect,segDist2,sub,tile} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {militaryPlan} from '../src/military-plan.js'
import {atPump,garageVisit,serviceBay} from '../src/garage.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {aimAt,input,world} from './fixture.mjs'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {militaryConvoy} from '../src/military-convoy.js'

const origin=[-4508250.5,3745494.25],floor=137.625,u=dir(-2.392),q=basis(origin,u)
function lot(Mesh,freight){
  const tile={base:new Mesh(origin),near:new Mesh(origin),key:'-35221:29262',seed:4719,
    lights:[],labels:[],solids:[],vehicles:[],fixtures:[],
    label(...args){this.labels.push(args)},
    obstacle(p,u,w,d,y,h){this.solids.push({p:rect(p,u,w,d),y,h,r:.055})},
    solid(a,b,y,h,door,r){this.solids.push({p:[a,b],y,h,r})}}
  militaryConvoy(tile,origin,floor,u,'04',freight)
  return tile
}
for(const freight of [false,true])test((freight?'Freight':'Motor pool')+' · both case aisles stay open despite solid cover',()=>{
  const tile=lot(Batch,freight),replay=lot(BatchLayout,freight)
  const clear=(point,r)=>tile.solids.every(s=>s.y>floor+1.9||
    !contains(point,s.p)&&s.p.every((a,i)=>segDist2(point,a,s.p[(i+1)%s.p.length])>(r+s.r)**2))
  for(const x of [-9,9]){
    for(const p of rect(q(x,-4),u,1.34,.66))assert(clear(p,.08))
    for(let j=-40;j<=100;j++)assert(clear(q(x,j/10),.4))
  }
  assert(clear(q(0,10.5),.5))
  if(freight)assert(!clear(q(-9,-8.64),.31))
  assert.deepEqual(tile.vehicles.map(v=>v.military).sort(),freight?['forklift']:['power','troop'])
  for(const v of tile.vehicles)assert(clear(v.p,.5),'no static collision left under '+v.id)
  assert.equal(tile.fixtures.length,freight?0:2)
  assert(tile.solids.some(s=>s.h>.6&&s.h<=1.25))
  assert(tile.labels.some(a=>a[5].startsWith('MX 04 ')))
  for(const key of ['solids','lights','labels','vehicles','fixtures'])assert.deepEqual(tile[key],replay[key])
  const finishes=new Set()
  for(const band of ['base','near']){
    const {data,indices}=tile[band].bake()
    assert.equal(data.length,replay[band].n*STRIDE)
    assert.equal(indices.length,replay[band].indices.length)
    assert(data.every(Number.isFinite)&&indices.every(i=>i*STRIDE<data.length))
    for(let i=0;i<data.length;i+=STRIDE){
      const p=[data[i],data[i+2]],z=dot(p,normal(u))
      assert(Math.abs(dot(p,u))<15.5&&z>=-15&&z<=10)
      assert(Math.abs(Math.hypot(data[i+3],data[i+4],data[i+5])-1)<1e-5)
      finishes.add(data[i+8])
    }
  }
  assert(finishes.has(T.screen)&&finishes.has(T.seam))
  assert(finishes.has(freight?T.light:T.metal))
})

test('four fuel bays allow walk-up cans and full-size trucks, with independent saved supplies',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const zone=w.startingFacilities().find(f=>f.kind==='military').zone
  const lot=militaryPlan(zone).camps.find(c=>c.kind==='transport')
  const raw=land.generate(...lot.p.map(tile),0,'survival')
  const pumps=raw.fixtures.filter(f=>f.type==='garage')
  assert.equal(pumps.length,4)
  assert.equal(new Set(pumps.map(p=>p.station)).size,4)
  for(const {id} of pumps){
    const d=structuredClone(raw),g=world({mode:'explore'},d)
    const pump=d.fixtures.find(f=>f.id===id)
    g.p=add(pump.p,sub(pump.centre,pump.p),.541)
    g.y=g.space.ground(g.p)
    aimAt(g,pump.p,pump.y)
    assert.equal(g.prompt.item.id,id)
    assert(!garageVisit(g,pump).v)
    assert(serviceBay(g,pump,'can'))
    const stock=g.garages[pump.station]
    assert.equal(stock.fuel,pump.reserve-44)

    const v=Object.values(g.vehicles).find(v=>v.military==='troop')
    const out=normal(pump.u)
    g.driving=v.id
    g.p=v.p=add(pump.centre,out,13.1)
    v.u=out.map(x=>-x)
    g.camYaw=v.yaw=heading(v.u)
    g.y=v.y=g.space.ground(g.p)
    v.parked=false
    g.reindex()
    g.readyAtSpawn(true)
    function drive(keys){
      g.time+=1/60;g.tick++
      g.motor({...input,...keys},1/60)
    }
    for(let i=0;i<500&&dot(sub(v.p,pump.centre),out)>2.8;i++)drive({w:true,slow:true})
    for(let i=0;i<120;i++)drive({jump:true})
    assert.equal(atPump(g)?.id,id)
    assert.equal(v.hp,100)
    const fuel=v.fuel
    assert(serviceBay(g,pump,'fill'))
    assert.equal(v.fuel,100)
    assert.equal(stock.fuel,pump.reserve-44-(100-fuel))
    assert(!serviceBay(g,pump,'fill'))
    g.give('parts',1);g.give('scrap',1)
    v.hp=81
    assert(serviceBay(g,pump,'repair'))
    assert.equal(v.hp,100)
    assert.equal(stock.repairs,pump.limit-1)
    assert.equal(Object.keys(g.garages).length,1)
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(saved)
    const resumed=world({saved},structuredClone(raw))
    assert.equal(atPump(resumed)?.id,id)
    assert.equal(resumed.vehicles[v.id].fuel,100)
    assert.deepEqual(resumed.garages[pump.station],stock)
  }
})
