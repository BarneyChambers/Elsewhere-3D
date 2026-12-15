import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flat,input,world} from './fixture.mjs'
import {classics} from '../src/classics.js'
import {roadSpeed,cars} from '../src/chassis.js'
import {assignFleet,loadCargo,manifest} from '../src/delivery.js'
import {luggageLimit,coats} from '../src/garage.js'
import {platform,carriers,roofAt,roofPoint} from '../src/vehicle-surface.js'
import {facing,dist} from '../src/geo.js'
import {items} from '../src/items.js'

function trip(model){
  const g=world({mode:'explore'})
  for(let j=-18;j<0;j++)g.integrate(flat(0,j))
  for(const i of [-1,1])for(const j of [-1,0,1])g.integrate(flat(i,j))
  const v={id:'driver',model,p:[0,0],u:facing(0),y:0,yaw:0,v:0,hp:100,fuel:100,
    modified:true,trail:!!classics[model-4]?.trail}
  g.vehicles.driver=v
  g.driving=v.id
  g.reindex()
  const step=(keys,dt)=>{
    g.time+=dt;g.tick++
    g.motor({...input,...keys},dt)
  }
  return {g,v,step}
}

test('classics reach their own cruising speed with stable steering across step sizes',()=>{
  const peaks=[190,219,141,127,139,164]
  const sprint=[]
  for(let model=4;model<cars.length;model++){
    const title=cars[model].name
    const times=[]
    for(const hz of [30,60,144,0]){
      const {g,v,step}=trip(model)
      let t=0,top=0,time,n=0
      while(t<35&&g.stats.driven<1550){
        const dt=1/(hz||[30,47,110,60,144][n++%5])
        step({w:true},dt)
        t+=dt
        top=Math.max(top,roadSpeed(v)*3.6)
        if(top>=100&&!time)time=t
      }
      assert.ok(Math.abs(top-peaks[model-4])<2,title+' reached '+top)
      assert.ok(Math.abs(v.p[0])<.01&&Math.abs(g.stats.driven-dist(v.p,[0,0]))<.1)
      assert.equal(v.hp,100);assert.ok(v.fuel<100&&v.fuel>78)
      assert.ok(time>2.9&&time<10,title+' reached 100 in '+time)
      times.push(time)
    }
    assert.ok(Math.max(...times)-Math.min(...times)<.14,title+' acceleration '+times)
    sprint.push(times[1])
  }
  assert.ok(sprint[1]<sprint[0]&&sprint[0]<sprint[5]&&sprint[5]<sprint[2]&&sprint[2]<sprint[3])
})

test('each chassis brakes into a turn and settles back on all four contact patches',()=>{
  for(let model=4;model<cars.length;model++){
    const {v,step}=trip(model)
    v.v=20
    let slip=0
    for(let n=0;n<37;n++){
      step({a:true,jump:true},1/60)
      slip=Math.max(slip,Math.abs(v.lateral))
    }
    assert.ok(slip>1.5,cars[model].name+' slip '+slip)
    assert.ok(Math.abs(v.bank)>.003||Math.abs(v.yaw)>.15)
    for(let n=0;n<240;n++)step({jump:true},1/60)
    assert.ok(roadSpeed(v)<.13,cars[model].name+' roll '+roadSpeed(v))
    assert.ok(v.supported.length===4&&v.supported.every(x=>x>.09))
    assert.ok(Math.abs(v.pitch)<.01&&Math.abs(v.bank)<.01)
  }
})

test('roof, luggage, wheels, paint and cargo survive the round trip for every model ID',()=>{
  for(let model=0;model<cars.length;model++){
    const {g,v,step}=trip(model)
    const before=luggageLimit(v)
    v.rack=true;v.finish=model%coats.length;v.livery=model%3
    assert.ok(luggageLimit(v)>before)
    loadCargo(g,v)
    const key=manifest(v).id,stock=g.cache[key]
    if(model>=4)assert.ok(Object.keys(stock).length>0&&Object.keys(stock).every(k=>items[k]))
    for(let i=0;i<95;i++)step({w:true},1/60)
    const saved=structuredClone(g.snapshot())
    const again=world({mode:'explore',saved})
    const car=again.vehicles[again.driving]
    assert.equal(car.model,model)
    assert.equal(car.trail,v.trail)
    assert.equal(car.finish,v.finish)
    assert.equal(car.livery,v.livery)
    assert.equal(car.metres,v.metres)
    assert.equal(car.v,v.v)
    assert.equal(luggageLimit(car),luggageLimit(v))
    loadCargo(again,car);assert.deepEqual(again.cache[key],stock)
    const deck=platform(car),rack=carriers[model]
    const p=roofPoint(again.space,deck,rack.x,.1)
    const at=roofAt(again.space,deck,p)
    assert.ok(Math.abs(at.y-(rack.h+.338+car.y+car.ride))<.085)
    assert.ok(Math.abs(at.x-rack.x)<.001)
    assert.equal(deck.wreck,false)
  }
})

test('seeded private cars vary by model and finish without converting commercial traffic or wrecks',()=>{
  const tile=flat()
  tile.seed=427615
  for(let i=0;i<4000;i++){
    tile.vehicles.push({id:'test/'+i,p:[0,0],model:i%4})
    tile.wrecks.push({id:'rust/'+i,p:[0,0],model:i%4})
  }
  assignFleet(tile)
  const once=structuredClone(tile.vehicles)
  assignFleet(tile)
  assert.deepEqual(tile.vehicles,once)
  assert.ok(tile.wrecks.every(v=>v.model<4))
  for(let i=4;i<10;i++){
    const group=tile.vehicles.filter(v=>v.model===i)
    assert.ok(group.length>30&&group.every(v=>v.operator==null))
    assert.ok(group.some(v=>coats[v.finish])&&group.some(v=>v.finish==null))
    assert.equal(group.every(v=>!!v.trail),!!classics[i-4].trail)
  }
  assert.ok(tile.vehicles.filter(v=>v.model===5).length<tile.vehicles.filter(v=>v.model===9).length)
})

