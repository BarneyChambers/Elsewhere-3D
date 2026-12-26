import {test} from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {militaryPlan} from '../src/military-plan.js'
import {generatorStamp,militaryVehicle} from '../src/military-vehicles.js'
import {coachPlan,footprint} from '../src/coach/plan.js'
import {assemble} from '../src/coach/assembly.js'
import {heading,dist,normal,sub,dot,turn,tile} from '../src/geo.js'
import {carSpec} from '../src/range.js'
import {petrolSpec} from '../src/petrol.js'
import {luggageLimit} from '../src/garage.js'
import {runningGear} from '../src/vehicle-surface.js'
import {roadContact} from '../src/road-grip.js'
import {exitPoint} from '../src/boarding.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {world,aimAt,input,advance} from './fixture.mjs'

test('the motor pool issues four distinct, fully fitted service vehicles',()=>{
  const tile={vehicles:[]}
  for(const [i,kind] of ['carrier','troop','power','forklift'].entries()){
    const v=militaryVehicle(tile,[i*12,0],0,[1,0],kind)
    const p=coachPlan(v),fit=runningGear(v),spec=carSpec(v),bounds=footprint(v)
    assert.equal(spec.kg,petrolSpec(v).kg)
    assert.equal(spec.hold,luggageLimit(v))
    assert.equal(spec.model,v.model)
    assert.equal(p.order.stamp===generatorStamp,kind==='power')
    assert.equal(p.axles.length,kind==='power'||kind==='troop'?3:2)
    assert.equal(fit.hub,p.hub)
    assert.equal(fit.axle[1],p.axles.at(-1))
    assert(Math.abs(bounds.w-2*spec.halfLength-.132)<.02)
    assert(Math.abs(bounds.d-2*spec.halfWidth-.132)<.02)
    assert(Math.abs(bounds.h-spec.roof)<.02)
    // A civilian copy of the same coach should retain stock handling.
    assert.equal(carSpec({...v,id:'book/'+v.id}).damageScale,undefined)
    for(const band of [0,1,2]){
      const {solid,glass}=assemble(p,band)
      assert(solid.index.count>0)
      assert(solid.getAttribute('position').array.every(Number.isFinite))
      solid.dispose();glass?.dispose()
    }
  }
  assert.equal(new Set(tile.vehicles.map(v=>v.id)).size,4)
})

function drive(g,keys){
  g.time+=1/60
  g.tick++
  g.motor({...input,...keys},1/60)
}

test('Glenfield trucks, carriers and forklifts can board, pull away, resume and leave without a duplicate',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const zone=w.startingFacilities().find(f=>f.kind==='military').zone
  const camp=militaryPlan(zone).camps.find(c=>c.kind==='transport')
  const raw=land.generate(...camp.p.map(tile),0,'survival')
  const fleet=raw.vehicles.filter(v=>v.military)
  assert.deepEqual(fleet.map(v=>v.military).sort(),['carrier','carrier','forklift','power','power','troop','troop'])
  assert.equal(raw.caravans.length,0)
  for(const {id,military} of fleet){
    const g=world({mode:'explore'},structuredClone(raw)),v=g.vehicles[id],home=v.p.slice()
    g.p=exitPoint(v);g.y=g.space.ground(g.p)
    g.readyAtSpawn(false,true,true)
    g.p=exitPoint(v);g.y=g.space.ground(g.p)
    aimAt(g,v.p,v.y+1)
    assert.equal(g.prompt.action,'car')
    assert.equal(g.prompt.item.id,id)
    assert(!g.space.solid(g.p,g.y,.34,1.8))
    const contact=roadContact(g.space,v.p,false,false,v.y)
    assert.equal(contact.label,'Concrete')
    assert.equal(!!contact.covered,military==='carrier')
    assert.equal(roadContact(g.space,camp.p,false,false,v.y).name,'asphalt')
    g.interact()
    assert.equal(g.board?.id,id)
    advance(g,2)
    const fuel=v.fuel
    for(let i=0;i<65;i++)drive(g,{w:true})
    assert(dist(home,v.p)>1.7&&v.fuel<fuel&&v.hp===100)
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(saved)
    const copy=world({saved},structuredClone(raw)),moved=copy.vehicles[id]
    assert.equal(copy.driving,id)
    assert.equal(moved.military,military)
    assert.deepEqual(moved.p,v.p)
    assert.deepEqual(copy.cache['boot/'+id],g.cache['boot/'+id])
    assert.equal(Object.values(copy.vehicles).filter(v=>v.military).length,fleet.length)
    for(let i=0;i<120;i++)drive(copy,{jump:true})
    copy.damageCar(10)
    assert.equal(moved.hp,100-10*carSpec(v).damageScale)
    copy.drive(moved)
    assert(!copy.driving)
    assert(!copy.space.solid(copy.p,copy.y,.34,1.76))
  }
})

test('both sides of the command hangar can steer through the central bollards',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const zone=w.startingFacilities().find(f=>f.kind==='military').zone
  const camp=militaryPlan(zone).camps.find(c=>c.kind==='command')
  const lot=camp.lots.find(l=>l.type==='hangar'),out=normal(lot.u),bearing=heading(out)
  const raw=land.generate(...camp.p.map(tile),0,'survival')
  const cars=raw.vehicles.filter(v=>v.military==='carrier')
  assert.equal(cars.length,2)
  for(const {id} of cars){
    const g=world({mode:'explore'},structuredClone(raw)),v=g.vehicles[id]
    g.p=exitPoint(v);g.y=g.space.ground(g.p)
    g.readyAtSpawn(false,true,true)
    g.p=exitPoint(v);g.y=g.space.ground(g.p)
    aimAt(g,v.p,v.y+1)
    g.interact()
    advance(g,2)
    const home=v.p.slice()
    for(let i=0;i<320&&dot(sub(v.p,lot.p),out)<14.5;i++){
      const x=dot(sub(v.p,lot.p),lot.u)
      const err=dist(home,v.p)<2?0:turn(v.yaw,bearing+Math.atan2(x,5))
      drive(g,{w:true,slow:true,d:err>.165,a:err<-.165})
    }
    assert(dot(sub(v.p,lot.p),out)>=14.5&&v.hp===100)
  }
})
