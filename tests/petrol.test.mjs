import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {range} from '../src/range.js'
import {averageMpg,fuelPercent,petrolSpec,rangeKm,remainingLitres,spendPetrol,tankText} from '../src/petrol.js'
import {motorPanel} from '../src/motor-panel.js'
import {validateSurvivor} from '../src/survivor-save.js'

const close=(n,want,tolerance=1e-8)=>assert(Math.abs(n-want)<tolerance,n+' vs '+want)
const car=(model=0,variant=model)=>({id:'trip',model,variant,p:[0,0],yaw:0,u:[0,-1],y:0,
  v:20,hp:100,fuel:100,modified:true})

test('35 UK miles per gallon uses one imperial gallon in 56,327.04 world metres',()=>{
  const v=car()
  assert.equal(petrolSpec(v).mpg,35)
  assert.equal(remainingLitres(v),55)
  close(rangeKm(v),55*56.32704/4.54609)
  spendPetrol(v,56327.04,56327.04/20,1,1220,0)
  close(remainingLitres(v),55-4.54609)
  close(averageMpg(v),35)
  assert.equal(fuelPercent(v),'91.7')
  assert.equal(tankText(v),'50.5 / 55 L')
})

test('all production variants have bounded, model-specific economy and capacity',()=>{
  const values=new Set()
  for(const {model,number,tune} of range){
    const v=car(model,number),{mpg,litres}=petrolSpec(v)
    assert(mpg>=14&&mpg<=60&&litres>=35&&litres<=95)
    values.add(mpg+'/'+litres)
    spendPetrol(v,100000,5000,1,tune.kg,0)
    close(averageMpg(v),mpg)
    close(remainingLitres(v),litres-282.4809363318222/mpg,.0001)
  }
  assert(values.size>200)
  assert(petrolSpec(car(9,69)).mpg>petrolSpec(car(9)).mpg)
  assert(petrolSpec(car(2)).mpg<petrolSpec(car()).mpg)
  assert.equal(petrolSpec({model:0,variant:999}),petrolSpec({model:0}))
})

test('traffic, hills, loads, surface and speed affect consumption and coasting saves petrol',()=>{
  function used(options={},drag=1,kg=1220,effort=0){
    const v={...car(),...options}
    spendPetrol(v,1000,1000/Math.abs(v.v),drag,kg,effort)
    return v.fuelLog.litres
  }
  const reference=used()
  for(const amount of [used({v:5}),used({v:43}),used({hp:30}),used({manual:2,rpm:6050}),
    used({},2.37),used({},1,1880),used({},1,1220,.8)])assert(amount>reference)
  assert(used({},1,1220,-1.7)<reference)
  close(used({v:-5}),used({v:5}))
})

test('idling, spinning tyres and exhaustion respect time and never leave a phantom tank',()=>{
  const v=car()
  v.v=0
  spendPetrol(v,0,3600,1,1220,0)
  close(55-remainingLitres(v),.72)
  assert.equal(averageMpg(v),null)
  const idle=v.fuelLog.litres
  v.burnout=1;v.load=1
  spendPetrol(v,0,60,1,1220,0)
  assert(v.fuelLog.litres>idle+.3)
  for(const stopped of [{hp:0},{tumble:{rest:true}}]){
    const disabled={...car(),...stopped}
    spendPetrol(disabled,100,5,1,1220,0)
    assert.equal(disabled.fuel,100)
    assert.equal(disabled.fuelLog,undefined)
  }
  v.fuel=.000000001
  assert.equal(fuelPercent(v),'<0.1')
  spendPetrol(v,0,.02,1,1220,0)
  assert.equal(v.fuel,0)
  const spent=v.fuelLog.litres
  spendPetrol(v,0,60,1,1220,0)
  assert.equal(v.fuelLog.litres,spent)
})

function cruise(hz,model=0){
  const g=world({mode:'explore',testKit:false})
  for(let j=1;j<=4;j++)g.integrate(flat(0,-j))
  const v=g.vehicles.trip=car(model)
  g.bag={};g.equip={};g.driving=v.id;g.reindex()
  const keys={...input,pad:{gas:0}}
  for(let step=0;step<hz*12;step++){
    keys.pad.gas=Math.max(.02,Math.min(1,.28+(20-v.v)*.8))
    g.motor(keys,1/hz)
  }
  return {g,v}
}

test('the real chassis holds the road rating at 72 km/h across different update rates',()=>{
  for(const hz of [20,60,144]){
    const {g,v}=cruise(hz)
    close(averageMpg(v),35,.12)
    close(v.fuelLog.metres,g.stats.driven)
    close(v.fuelLog.metres,240,1)
    close(remainingLitres(v)+v.fuelLog.litres,55)
  }
  close(averageMpg(cruise(60,2).v),25,.5)
  close(averageMpg(cruise(60,9).v),41,.4)
})

test('fuel logs and fractional levels survive a save, while older cars start a clean average',()=>{
  const {g,v}=cruise(60)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const copy=world({mode:'explore',saved}),restored=copy.vehicles.trip
  assert.equal(restored.fuel,v.fuel)
  assert.deepEqual(restored.fuelLog,v.fuelLog)
  const guide=motorPanel({motors:{catalog:true,model:0}},copy)
  assert.match(guide,/35 UK mpg · 55 L tank · 681 km rated range/)
  assert.match(motorPanel({},copy),/UK mpg average/)
  saved.vehicles.trip.fuelLog.litres=-1
  assert.throws(()=>validateSurvivor(saved),/vehicle fuel log/)
  delete saved.vehicles.trip.fuelLog
  const old=world({mode:'explore',saved:validateSurvivor(saved)}).vehicles.trip
  assert.equal(old.fuel,v.fuel)
  assert.equal(averageMpg(old),null)
  spendPetrol(old,250,12.5,1,1220,0)
  close(averageMpg(old),35)
  close(old.fuelLog.metres,250)
})
