import {test} from 'node:test'
import assert from 'node:assert/strict'
import {world,input,flat} from './fixture.mjs'
import {roadSpeed,cars} from '../src/chassis.js'
import {roadContact,roadSamples} from '../src/road-grip.js'
import {range} from '../src/range.js'
import {vehicleFit} from '../src/vehicle-surface.js'
import {bodyContact,resetCar} from '../src/car-impact.js'
import {facing,dist} from '../src/geo.js'

function drive(model=0,speed=0,solids=[],straight=false){
  const g=world({mode:'explore'},flat(0,0,solids))
  for(let i=straight?0:-1;i<=(straight?0:1);i++)
    for(let j=straight?-16:-1;j<=1;j++)if(i||j)g.integrate(flat(i,j))
  const v={id:'car',p:[0,0],u:facing(0),y:0,yaw:0,model,v:speed,hp:100,fuel:95,modified:true}
  g.vehicles.car=v;g.driving=v.id;g.camYaw=g.yaw=0;g.reindex()
  const sounds=[]
  g.sound=name=>sounds.push(name)
  const go=(seconds,controls={},hz=60,report)=>{
    const dt=1/hz,keys={...input,...controls}
    for(let i=0;i<Math.round(seconds*hz);i++){
      g.time+=dt;g.tick++;g.motor(keys,dt);report?.(v)
    }
  }
  return {v,g,go,sounds}
}

test('four drivetrains shift up the box and converge on distinct road speeds without runaway',()=>{
  const limits=[191,185,143,163]
  for(let i=0;i<4;i++){
    const {v,go,g,sounds}=drive(i,0,[],true)
    go(32,{w:true})
    assert.ok(Math.abs(roadSpeed(v)*3.6-limits[i])<3,cars[i].name)
    assert.equal(v.gear,6);assert.equal(sounds.filter(name=>name==='shift').length,5)
    assert.ok(v.rpm>4500&&v.rpm<=6710&&v.fuel<95&&v.fuel>80)
    assert.ok(Math.abs(g.stats.driven-dist([0,0],v.p))<.06)
    assert.ok(dist(g.p,v.p)<.001)
  }
})

function wornRoad(variant,kmh){
  const run=drive(range[variant].model,kmh/3.6)
  run.v.variant=variant
  run.v.trail=range[variant].trail
  for(const d of run.g.space.sectors.values())d.roads.push({
    tags:{highway:'motorway',width:'60'},p:[[0,64],[0,-192]],roadSurface:'worn_asphalt'
  })
  return run
}

test('a held turn on worn asphalt keeps road grip and settles after the key is released',()=>{
  for(const [variant,speed] of [[59,107],[69,107],[89,144],[99,175],[1,115],[4,165],[5,210],[8,115]]){
    const {name}=range[variant]
    for(const side of [-1,1])for(const hz of [30,97,144]){
      const {v,go}=wornRoad(variant,speed)
      const label=name+' at '+speed+' km/h and '+hz+' Hz'
      let slip=0,angle=0
      const observe=()=>{
        slip=Math.max(slip,v.skid)
        angle=Math.max(angle,Math.abs(Math.atan2(v.lateral,v.v)))
      }
      go(1.2,{w:true,d:side>0,a:side<0},hz,observe)
      const yaw=v.yaw*side
      go(1,{w:true},hz,observe)
      assert.equal(v.roadLabel,'Worn asphalt')
      assert.ok(yaw>.08&&yaw<.42,label+' yaw '+yaw)
      assert.ok(angle<.08&&slip<.4,label+' sideslip '+angle+' skid '+slip)
      assert.ok(Math.abs(v.lateral)<.4&&Math.abs(v.spin)<.05,label+' residual slide '+v.lateral)
      assert.ok(Math.abs(v.yaw*side-yaw)<.061,label+' carried on turning')
      assert.ok(v.v*3.6>speed*.9&&v.hp===100,label+' lost speed')
    }
  }
})

test('lifting or braking in a bend settles the tail and rain still widens the turn',()=>{
  for(const variant of [59,69,159])for(const brake of [false,true]){
    const [dry,wet]=[0,1].map(rain=>{
      const {g,v,go}=wornRoad(variant,107)
      g.wet=rain
      let peak=0
      go(1.2,{d:true,s:brake},60,()=>{peak=Math.max(peak,Math.abs(Math.atan2(v.lateral,v.v)))})
      const yaw=v.yaw
      go(1)
      assert.ok(peak<.075&&yaw>.15&&yaw<.45)
      assert.ok(Math.abs(v.lateral)<.12&&Math.abs(v.spin)<.03&&Math.abs(v.yaw-yaw)<.15)
      return yaw
    })
    assert.ok(wet<dry*.95)
  }
})

test('a short rear wheel lock lets the rear step out, recover, and steer both ways',()=>{
  for(const side of [-1,1]){
    const {v,go}=drive(0,22)
    const control=side===1?{d:true}:{a:true}
    go(.58,{jump:true,...control})
    assert.equal(v.rearTurn,0)
    assert.ok(v.yaw*side>.4&&v.spin*side>1.4&&v.lateral*side<-4.7)
    assert.ok(v.v>16&&v.slip>.91&&v.skid>.96&&v.handbrake)
    assert.ok(v.bank*side<-.02&&(v.sideLoad-.5)*side<-.1)
    go(1.55)
    assert.ok(roadSpeed(v)>9&&Math.abs(v.lateral)<.23&&Math.abs(v.spin)<.09)
    assert.ok(v.slip<.065&&v.rearTurn!==0&&!v.handbrake)
  }
})

test('braking, slide and recovery are consistent across frame rates',()=>{
  const run=hz=>{
    const {v,go}=drive(0,17)
    go(.75,{w:true},hz);go(.5,{w:true,d:true},hz)
    go(.5,{d:true,jump:true},hz);go(1.25,{},hz)
    return v
  }
  const reference=run(120)
  for(const hz of [20,24,32,60,90,100,144]){
    const v=run(hz)
    assert.ok(dist(reference.p,v.p)<.53,hz+' Hz position')
    assert.ok(Math.abs(reference.v-v.v)<.52&&Math.abs(reference.yaw-v.yaw)<.035,hz+' Hz momentum')
  }
})

test('mass and weight transfer change acceleration, ride height, roll and front compression',()=>{
  const loaded=drive(2),base=drive(2)
  loaded.g.cache['boot/car']={wood:60}
  loaded.g.partner={ride:true}
  for(const {go,v} of [base,loaded]){
    go(.64,{w:true})
    assert.ok(v.frontLoad<cars[2].front-.12&&v.pitch>.037)
    assert.ok(v.flex[0]>0&&v.flex[2]<0)
  }
  assert.ok(loaded.v.v<base.v.v-.14&&loaded.v.ride<base.v.ride-.003)
  const {v,go}=drive(0,22)
  go(.63,{s:true})
  assert.ok(v.frontLoad>cars[0].front+.16&&v.pitch<-.044)
  assert.ok(v.flex[0]<-.048&&v.flex[2]>.048)
  go(1.8,{jump:true})
  assert.equal(v.v,0);assert.ok(Math.abs(v.pitch)<.005)
})

test('each tyre sees the road, the verge or the wet bank and snowy roads take longer to stop',()=>{
  const {g,v}=drive()
  const d=g.space.get(v.p)
  d.env={biome:'forest'}
  d.roads.push({tags:{highway:'track'},p:[[0,-21],[0,21]]})
  assert.equal(roadContact(g.space,[0,0],false,false).name,'gravel')
  assert.equal(roadContact(g.space,[0,0],false,true).name,'mud')
  assert.equal(roadContact(g.space,[15,0],false,false).name,'grass')
  assert.equal(roadContact(g.space,[15,0],true,false).name,'snow')
  v.u=facing(Math.PI/2)
  v.p=[1.71,0]
  const axle=roadSamples(g,v,vehicleFit[0])
  assert.ok(axle.frontGrip<axle.rearGrip)
  const braking=[{}, {wet:1}, {packSnow:1}].map(weather=>{
    const {g,go,v}=drive(0,22)
    Object.assign(g,weather);go(.9,{s:true})
    return v.v
  })
  assert.ok(braking[0]+1<braking[1]&&braking[1]+1<braking[2])
})

test('a crest unloads the tyres, then a single landing decays on level ground',()=>{
  const {g,v,go,sounds}=drive(0,18)
  g.space.height=([,z])=>Math.max(-1.05,Math.min(0,z+4))
  let lift=0
  go(1.6,{},60,w=>{
    if(w.airborne)lift=Math.max(lift,w.ride)
    assert.ok(w.flex.every(j=>Math.abs(j)<.18))
  })
  assert.ok(lift>.58&&!v.airborne&&Math.abs(v.heaveSpeed)<.08&&Math.abs(v.ride)<.025)
  assert.deepEqual(sounds.filter(n=>n==='suspension'),['suspension'])
})

test('brake continues into reverse, parking stops all axes, a disabled engine can only coast',()=>{
  const {v,go,g}=drive(1,17)
  go(.4,{s:true});assert.ok(v.v>0&&v.brake)
  go(2,{s:true});assert.ok(v.v<-5&&v.gear===-1)
  go(.4,{s:true,d:true});assert.ok(v.yaw<0)
  go(1.5,{jump:true});assert.equal(roadSpeed(v),0)
  assert.ok(g.bootSource())
  v.lateral=4;v.v=0
  g.drive(v);assert.ok(!g.bootSource()&&g.driving)
  resetCar(v);assert.equal(roadSpeed(v),0);assert.ok(!v.airborne&&!v.spin&&!v.rollRate)
  g.damageCar(110);go(2,{w:true})
  assert.ok(!roadSpeed(v)&&!v.rpm&&!v.gear)
  v.hp=99;v.fuel=0;v.v=10;go(.25,{w:true})
  assert.ok(v.v<10&&v.v>8)
})

test('road crown is held by the tyres but a steep bank still pulls the car downhill',()=>{
  for(const grade of [.033,.26]){
    const {v,go,g}=drive(0,18,[],true)
    g.space.height=([x])=>-grade*x
    go(4,{w:true})
    if(grade<.05)assert.ok(Math.abs(v.p[0])<.01&&Math.abs(v.bank)>.02)
    else assert.ok(v.p[0]>.28)
  }
})

const barrier=(angle=Math.PI/2)=>{
  const x=16*Math.sin(angle),z=16*Math.cos(angle)
  return {a:[x,z-14],b:[-x,-14-z],r:.04,h:3,y:0}
}
test('at high speed a thin wall rebounds the car while a glancing scrape preserves motion',()=>{
  for(const hz of [15,60,144]){
    const wall=barrier(),head=drive(0,41,[wall])
    head.go(.56,{},hz)
    assert.ok(head.v.p[1]>-11.9&&head.v.v<-2&&head.v.hp<39)
    assert.equal(head.sounds.filter(name=>name==='crash').length,1)
    assert.ok(!bodyContact(head.v.p,head.v.u,wall)&&head.v.dents[0]>.63)
    const side=drive(0,31,[barrier(.15)])
    side.go(.65,{},hz)
    assert.ok(side.v.hp>96&&side.v.v>22&&Math.abs(side.v.spin)>.1)
    assert.ok(side.v.dents[1]&&!side.v.dents[0])
  }
})

test('top gear still checks the car footprint at least every half metre at low frame rates',()=>{
  for(const hz of [15,30,60,144]){
    const wall=barrier(),{g,v,go,sounds}=drive(5,75,[wall])
    const each=g.space.each.bind(g.space)
    let last=v.p
    g.space.each=(p,...args)=>{
      if(p===v.p&&!g.carImpact){
        assert.ok(dist(last,p)<.5,hz+' Hz gap '+dist(last,p))
        last=p
      }
      return each(p,...args)
    }
    go(.33,{},hz)
    assert.ok(last[1]<-10&&v.p[1]>-14&&!bodyContact(v.p,v.u,wall))
    assert.equal(sounds.filter(name=>name==='crash').length,1)
  }
})

test('a parked car takes a corresponding dent and a kit repairs only the selected vehicle',()=>{
  const {g,v,go}=drive(0,22)
  const other=g.vehicles.park={id:'park',p:[0,-10],yaw:0,u:facing(0),model:1,hp:100,y:0,v:0,fuel:85}
  g.reindex();go(.55)
  assert.ok(v.dents[0]>.32&&other.dents[2]>.25&&other.modified&&other.hp<95)
  assert.ok(other.p[1]<-12&&other.v>6&&other.rolling&&g.rolling.has(other.id))
  g.bag.service=1
  assert.ok(!g.serviceVehicle('service')&&g.bag.service)
  go(1.8,{jump:true})
  const save=JSON.parse(JSON.stringify(g.snapshot())),restored=world({saved:save})
  assert.deepEqual(restored.vehicles.park.dents,other.dents)
  assert.deepEqual(restored.vehicles.park.p,other.p)
  assert.equal(restored.rolling.size,0)
  assert.ok(restored.serviceVehicle('service'))
  assert.equal(restored.vehicles.car.hp,100)
  assert.ok(restored.vehicles.car.dents.every(d=>!d)&&restored.vehicles.park.dents[2]>.25)
})

test('restoring a moving save preserves pitch, bank, tyre slip and the next simulated step',()=>{
  const {g,v,go}=drive(1,22)
  go(.45,{jump:true,d:true})
  const copy=world({saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert.equal(copy.vehicles.car.pitch,v.pitch)
  assert.equal(copy.vehicles.car.bank,v.bank)
  copy.motor(input,1/60);go(1/60)
  assert.ok(dist(copy.vehicles.car.p,v.p)<1e-6)
  assert.equal(copy.vehicles.car.lateral,v.lateral)
  assert.equal(copy.vehicles.car.bank,v.bank)
})

test('an unloaded sector and water are boundaries, never invisible damaging barriers',()=>{
  for(const type of ['water','streaming']){
    const {g,v,go,sounds}=drive(1,31)
    if(type==='water')g.space.water=p=>p[1]<-11
    else {
      const get=g.space.get.bind(g.space)
      g.space.get=p=>p[1]<-11?null:get(p)
    }
    go(1,{w:true})
    assert.ok(v.p[1]>-11&&v.p[1]<-7&&v.hp===100&&!v.dents)
    assert.ok(!sounds.includes('crash'))
  }
})
