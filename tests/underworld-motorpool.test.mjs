import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {add,dist,normal,turn} from '../src/geo.js'
import {exitPoint} from '../src/boarding.js'
import {roadContact} from '../src/road-grip.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {advance,aimAt,world} from './fixture.mjs'

let hall
function motorPool(){
  return hall??=new Land(new World('Halcyon')).generate(-12,35,0,'survival')
}

test('M-01 carriers leave clear bays and keep the driver and cargo below ground through a moving save',()=>{
  const raw=motorPool()
  const carriers=raw.vehicles.filter(v=>v.military==='carrier')
  assert.equal(carriers.length,2)
  for(const {id,y,yaw} of carriers){
    const g=world({mode:'explore'},structuredClone(raw)),v=g.vehicles[id],home=v.p.slice()
    g.p=exitPoint(v);g.landing=y
    g.readyAtSpawn(false,true,false)
    const floor=g.space.metro(home,y),surface=g.space.height(home)
    assert.equal(floor.y,y)
    assert(surface>y+floor.clearance)
    assert.equal(roadContact(g.space,home,true,true,surface).name,'snow')
    assert(roadContact(g.space,home,true,true,y).covered)
    assert(g.space.solid(home,y,.4,1.8))
    assert(!g.space.solid(home,y,.4,1.8,id))
    g.addDrop(home,'dropped','roof',{water:1},y,id)
    const gear=g.drops.at(-1)
    assert.equal(gear.support,id)
    aimAt(g,home,y+1)
    assert.equal(g.prompt.action,'car')
    g.interact()
    assert.equal(g.board?.id,id)
    assert(!gear.support)
    assert.equal(gear.y,y+.12)
    assert(!g.space.solid(gear.p,y,.28,1.8))
    advance(g,1.8)
    g.cache['boot/'+id].water=3
    advance(g,1.4,{w:true})
    advance(g,.3,{w:true,a:true})
    assert(dist(v.p,home)>6&&Math.abs(turn(yaw,v.yaw))>.035)
    assert.equal(v.roadLabel,'Concrete')
    assert(!g.space.solid(home,y,.4,1.8))
    assert.equal(g.y,y)
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(saved)
    const copy=world({saved},structuredClone(raw)),moved=copy.vehicles[id]
    copy.readyAtSpawn(true)
    assert.equal(copy.driving,id)
    assert.equal(copy.y,y)
    assert.deepEqual(moved.p,v.p)
    assert.equal(Object.values(copy.vehicles).filter(c=>c.military==='carrier').length,2)
    assert.equal(copy.drops.find(d=>d.id===gear.id).y,y+.12)
    assert.equal(copy.cache['boot/'+id].water,3)
    advance(copy,1.6,{jump:true})
    assert.equal(moved.hp,100)
    copy.drive(moved)
    assert(copy.board?.exit)
    advance(copy,2)
    assert(!copy.driving)
    assert.equal(copy.y,y)
    assert.equal(copy.space.metro(copy.p,copy.y)?.id,floor.id)
    assert(!copy.space.solid(copy.p,y,.34,1.8))
    assert.equal(copy.bootSource()?.vehicle,id)
  }
})

test('a companion walks to the carrier door and steps off on the same underground deck',()=>{
  const raw=motorPool()
  for(const {id,y} of raw.vehicles.filter(v=>v.military==='carrier')){
    const g=world({mode:'explore'},structuredClone(raw)),v=g.vehicles[id]
    g.p=exitPoint(v);g.landing=y
    g.readyAtSpawn(false,true,false)
    const p=add(v.p,normal(v.u),-3.1),floor=g.space.metro(p,y)
    const a=g.partner={id:'crew/test',name:'Mai',outfit:'hiker',post:{p,y},home:{p,y},
      joined:true,follow:true,p,y,yaw:0,health:82,trail:[],velocity:[0,0],speed:0,
      immersion:0,damp:0,stagger:0,attack:0,wait:0}
    advance(g,.02)
    aimAt(g,v.p,y+1)
    g.drive(v)
    advance(g,.12)
    assert(a.approach?.length)
    assert.equal(a.y,y)
    advance(g,2)
    assert.equal(a.ride,id)
    advance(g,1.4,{w:true})
    advance(g,1.6,{jump:true})
    g.drive(v)
    advance(g,.15)
    assert(a.board?.exit)
    assert.equal(a.y,y)
    advance(g,2)
    assert(!a.ride&&!a.board)
    assert.equal(g.space.metro(a.p,a.y)?.id,floor.id)
    assert(!g.space.solid(a.p,a.y,.34,1.8))
  }
})
