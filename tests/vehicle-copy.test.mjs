import assert from 'node:assert/strict'
import test from 'node:test'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {World} from '../Elsewhere/src/world.js'
import {exitPoint} from '../src/boarding.js'
import {bodyContact,moveCar} from '../src/car-impact.js'
import {campSource,hitch,makeCaravan,socket} from '../src/caravan.js'
import {Game} from '../src/game.js'
import {add,bounds,centerBox,dist,facing,GRID,HALF,line,normal,polygon,rect,tile,turn} from '../src/geo.js'
import {loadProblem,startAgain} from '../src/load-control.js'
import {carSpec} from '../src/range.js'
import {checkMapCopy} from '../src/recovery.js'
import {copyStart,validateLocalRun} from '../src/run-session.js'
import {runId} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {advanceTow,towLoad} from '../src/tow.js'
import {flat,world} from './fixture.mjs'

const car='car/test',trailer='caravan/test'
const wall=(a,b)=>({a,b,y:0,r:.06,h:3})
const lane=(z=20,tags={})=>line('lane/'+z,[[-56,z],[56,z]],{highway:'residential',...tags})

function driver(p=[0,0],tow=false){
  const g=world({mode:'explore',testKit:false})
  g.readyAtSpawn()
  const v=g.vehicles[car]={id:car,type:'car',model:0,p:p.slice(),u:facing(0),yaw:0,y:0,v:0,modified:true,
    hp:71,fuel:41,paint:0x587ea1,flats:[0,.27,0,0],dents:[.31,.53,0,.14],fuelLog:{metres:325,litres:1.82}}
  g.driving=car;g.p=p.slice();g.y=g.yaw=0;g.camYaw=.38
  g.cache['boot/'+car]={water:2}
  g.drops.push({id:'drop/test',support:car,p:add(add(v.p,v.u,.32),normal(v.u),-.15),y:1.45,kind:'cache'})
  g.cache['drop/test']={wood:1}
  g.partner={id:'crew/test',name:'Mai',outfit:'hiker',post:{p:[10,11]},home:{p:[12,17]},
    joined:true,follow:true,ride:car,p:p.slice(),y:0,yaw:0,health:82,trail:[],velocity:[0,0],bag:{soda:1}}
  if(tow){
    g.caravans[trailer]=makeCaravan(v,trailer)
    v.tow=trailer
    g.cache[trailer]={wood:5}
  }
  g.reindex()
  return validateLocalRun({...structuredClone(g.snapshot()),savedGenerator:'0'.repeat(64)})
}

function house(centre=[0,0],size=14){
  const p=rect(centre,[1,0],size,size),d=flat(0,0,p.map((a,i)=>wall(a,p[(i+1)%4])))
  d.rooms.push({id:'new-home',name:'Home',p,box:bounds(p),u:[1,0],y:0,top:3,door:p[2],fittings:[]})
  return d
}

function prepare(options,tile,adjacent){
  for(const d of [tile,adjacent])if(d)d.streets=streetPatch(d.features,centerBox(d.origin,HALF))
  const g=world(options,tile)
  if(adjacent)g.integrate(adjacent)
  g.readyAtSpawn(true)
  return g
}

function recover(options,tile,adjacent){
  const g=prepare(options,tile,adjacent)
  checkMapCopy(g,options.mapCopy)
  return g
}

test('a New Road driver in Goldley resumes on the bank with a usable boot, roof load and caravan',()=>{
  // The previous survey put the middle of an elevated road here. The
  // replacement Manor Lane is across the sector boundary and 4 m above water.
  const p=[-2905.1814,-72647.0348],level=151.776
  const original=driver(p,true)
  original.seed='Halcyon';original.town='Goldley';original.street='New Road'
  original.vehicles[car].y=original.caravans[trailer].y=original.partner.y=level
  original.drops.find(d=>d.id==='drop/test').y+=level
  const before=structuredClone(original),options=copyStart(original)
  const land=new Land(new World(original.seed,{cacheScale:.1})),[i,j]=p.map(tile)
  const g=new Game(original,options)
  g.integrateRing([[i,j],[i+1,j],[i,j+1],[i+1,j+1]].map(([x,z])=>land.generate(x,z,0,'explore','coarse')))
  g.readyAtSpawn(true)
  const v=g.vehicles[car],t=g.caravans[trailer]
  assert.ok(g.space.water(p,v.y)&&level-v.y>4)
  checkMapCopy(g,options.mapCopy)
  assert.equal(g.space.road(v.p).name,'Manor Lane')
  assert.ok(dist(v.p,p)<=48&&Math.abs(v.y-level)<1)
  assert.ok(!g.swimming&&!g.damp&&!g.space.water(v.p,v.y)&&!g.space.water(t.p,t.y))
  assert.deepEqual(g.p,v.p)
  assert.deepEqual(g.partner.p,v.p)
  assert.ok(dist(hitch(v),socket(t))<1e-8)
  const boot=g.bootSource(),side=add(t.p,normal(t.u),1.7)
  assert.deepEqual(g.cache[boot.id],{water:2})
  const locker=campSource({p:side,y:t.y,space:g.space,caravans:g.caravans})
  assert.deepEqual(g.cache[locker.id],{wood:5})
  const roof=g.drops.find(d=>d.id==='drop/test')
  assert.ok(roof.support===car&&roof.y>v.y+1&&dist(roof.p,v.p)<.4)
  assert.deepEqual(g.cache[roof.id],{wood:1})
  assert.equal(moveCar(g,v,v.u,add(v.p,v.u,.3),carSpec(v)),true)
  assert.deepEqual(original,before)
})

test('a removed deck under just the trailer moves the combination to a dry lane',()=>{
  const original=driver([0,0],true),d=flat()
  // Lower only the rows under the caravan, keeping both the car and lane dry.
  const row=z=>(GRID/2+z*GRID/(2*HALF))*(GRID+1)
  d.heights.fill(-4,row(4),row(10))
  d.features.push(lane(),polygon('brook',rect([0,6],[1,0],40,4),{natural:'water'}))
  const g=recover(copyStart(original),d),v=g.vehicles[car],t=g.caravans[trailer]
  assert.ok(!g.space.water(original.p)&&g.space.water(original.caravans[trailer].p))
  assert.ok(dist(v.p,[0,20])<2&&dist(hitch(v),socket(t))<1e-8)
})

test('a shallow ford stays put and the lower river level cannot stand in for a missing road',()=>{
  const bank=()=>{
    const d=flat()
    d.features.push(lane(),polygon('river',rect([0,0],[1,0],12,10),{natural:'water'}))
    return d
  }
  const original=driver()
  original.vehicles[car].y=.35
  assert.deepEqual(recover(copyStart(original),bank()).p,original.p)
  original.vehicles[car].y=4.2
  const before=structuredClone(original)
  assert.throws(()=>recover(copyStart(original),bank()),/No safe road.*original save/)
  assert.deepEqual(original,before)
})

test('a changed map can trap a driver inside a house without a single wall contact',()=>{
  const original=driver(),before=structuredClone(original)
  const options=copyStart(original),retry=startAgain(options).options
  const scene=()=>{const d=house();d.features.push(lane());return d}
  const g=prepare(options,scene()),v=g.vehicles[car]
  assert.equal(g.room.id,'new-home')
  assert.equal(g.space.each(v.p,3,s=>s.entity!==car&&bodyContact(v.p,v.u,s)),false)
  checkMapCopy(g,options.mapCopy)
  assert.equal(g.room,null)
  assert.ok(dist(v.p,[0,20])<2)
  assert.equal(g.space.road(v.p).feature.id,'lane/20')
  assert.ok(!g.space.water(v.p,v.y))
  assert.ok(!g.space.solid(exitPoint(v),v.y,.41,1.84))
  assert.ok(Math.abs(turn(v.yaw,g.camYaw)-.38)<1e-8)
  const copy=validateSurvivor(structuredClone(g.snapshot()))
  assert.notEqual(runId(copy),runId(original))
  assert.equal(copy.driving,car)
  assert.deepEqual(copy.p,v.p)
  assert.equal(copy.partner.ride,car)
  assert.deepEqual(copy.partner.p,v.p)
  for(const k of ['id','model','hp','fuel','fuelLog','flats','dents','paint'])assert.deepEqual(copy.vehicles[car][k],before.vehicles[car][k],k)
  for(const k of ['id','health','home','bag'])assert.deepEqual(copy.partner[k],before.partner[k],k)
  assert.deepEqual(copy.cache['boot/'+car],before.cache['boot/'+car])
  const cargo=copy.drops.find(d=>d.id==='drop/test')
  assert.equal(cargo.support,car)
  assert.ok(dist(cargo.p,add(add(v.p,v.u,.32),normal(v.u),-.15))<1e-8)
  assert.deepEqual(copy.cache[cargo.id],before.cache[cargo.id])
  assert.deepEqual(recover(retry,scene()).p,copy.p)
  assert.deepEqual(prepare({saved:copy,mode:copy.mode},scene()).p,copy.p)
  assert.equal(moveCar(g,v,v.u,add(v.p,v.u,.3),carSpec(v)),true)
  assert.ok(Math.abs(dist(v.p,copy.p)-.3)<1e-8)
  assert.deepEqual(original,before)
})

test('an enclosed trailer relocates its seated driver, hitch and supplies together',()=>{
  const original=driver([0,0],true),before=structuredClone(original)
  const d=house(original.caravans[trailer].p,5)
  d.features.push(lane(18,{oneway:'yes'}))
  const options=copyStart(original),g=prepare(options,d)
  assert.equal(g.room,null)
  assert.equal(g.space.room(g.caravans[trailer].p).id,'new-home')
  checkMapCopy(g,options.mapCopy)
  const copy=validateSurvivor(structuredClone(g.snapshot()))
  const v=copy.vehicles[car],t=copy.caravans[trailer]
  assert.equal(v.tow,trailer)
  assert.equal(t.puller,car)
  assert.ok(dist(hitch(v),socket(t))<1e-8)
  assert.ok(dist(v.p,[0,18])<1e-8)
  assert.ok(Math.abs(t.p[1]-18)<1e-8)
  assert.equal(t.travel,before.caravans[trailer].travel)
  assert.deepEqual(copy.cache[trailer],before.cache[trailer])
  assert.deepEqual(copy.partner.p,v.p)
  const moving=g.vehicles[car],coach=g.caravans[trailer]
  assert.equal(moveCar(g,moving,v.u,add(v.p,v.u,.3),carSpec(moving)),true)
  advanceTow(g,moving,towLoad(g,coach),v,.1)
  assert.ok(Math.abs(dist(t.p,coach.p)-.3)<1e-8)
  assert.ok(dist(hitch(moving),socket(coach))<1e-8)
  assert.deepEqual(original,before)
})

test('deep new walls use a legal lane across the sector boundary, facing with one-way traffic',()=>{
  const a=flat(0,0,[wall([58,0],[62,0])]),b=flat(1)
  a.features.push(lane(6,{access:'private'}),lane(8,{motor_vehicle:'no'}))
  b.features.push(line('reverse',[[75,-46],[75,46]],{highway:'residential',oneway:'-1'}))
  const g=recover(copyStart(driver([60,0])),a,b),v=g.vehicles[car]
  assert.ok(dist(v.p,[75,0])<1e-8)
  assert.ok(v.u[1]<-.999)
  assert.equal(g.space.road(g.p).feature.id,'reverse')
})

test('an occupied lane is skipped with clearance for pulling ahead and opening the driver door',()=>{
  const d=house()
  d.features.push(lane(20,{oneway:'yes'}))
  d.solids.push(wall([4,18],[4,22]))
  const original=driver()
  const parked={...structuredClone(original.vehicles[car]),id:'other',p:[-5,20],yaw:Math.PI/2,u:facing(Math.PI/2)}
  original.vehicles[parked.id]=parked
  const g=recover(copyStart(original),d),v=g.vehicles[car]
  assert.ok(dist(v.p,parked.p)>4.46)
  assert.deepEqual(g.vehicles.other.p,parked.p)
  assert.ok(!g.space.solid(exitPoint(v),v.y,.41,1.84))
  assert.equal(moveCar(g,v,v.u,add(v.p,v.u,2.5),carSpec(v)),true)
})

test('the driver and tail do not block a crossing at a newly split junction',()=>{
  const d=house()
  d.features.push(lane(20,{oneway:'yes'}),line('crossing',[[0,12],[0,54]],{highway:'residential'}))
  const g=recover(copyStart(driver()),d),v=g.vehicles[car]
  assert.ok(Math.abs(v.p[0])>5.5||Math.abs(v.p[1]-20)>5.5)
})

test('a partly flooded lane and an unseated companion are clear of the new footprint',()=>{
  const d=house()
  d.features.push(lane(14,{oneway:'yes'}),lane(23,{oneway:'yes'}),
    polygon('inlet',rect([0,12.85],[1,0],116,.8),{natural:'water'}))
  const original=driver()
  original.partner.ride=null
  original.partner.p=[0,23]
  const g=recover(copyStart(original),d),v=g.vehicles[car]
  assert.ok(g.space.water([0,12.85],0))
  assert.ok(!g.space.water([0,14],0))
  assert.equal(v.p[1],23)
  assert.deepEqual(g.partner.p,[0,23])
  assert.ok(dist(v.p,g.partner.p)>3)
})

test('a clear position, shallow contact or enclosed home garage is left alone',()=>{
  const garage=house()
  garage.rooms[0].garage={p:[0,0],u:[1,0],out:[0,1],width:3.6,d:6}
  for(const d of [garage,flat(),flat(0,0,[wall([.82,-4],[.82,4])])]){
    d.features.push(lane())
    const original=driver(),before=structuredClone(original)
    const g=recover(copyStart(original),d)
    assert.deepEqual(g.p,before.p)
    assert.deepEqual(g.vehicles[car].p,before.vehicles[car].p)
    assert.deepEqual(g.partner.p,before.p)
    assert.deepEqual(original,before)
  }
})

test('matching and unversioned copies do not run the changed-map vehicle check',()=>{
  for(const version of [GENERATOR_ID,undefined]){
    const source=driver(),d=house()
    if(version)source.savedGenerator=version
    else delete source.savedGenerator
    const options=copyStart(source)
    assert.ok(!options.mapCopy)
    assert.deepEqual(recover(options,d).p,[0,0])
  }
})

test('a changed map with no safe lane fails before moving anyone or modifying the original save',()=>{
  const original=driver([0,0],true),before=structuredClone(original),options=copyStart(original)
  const d=house()
  d.features.push(lane(12,{maxspeed:'90'}),lane(16,{foot:'no'}),lane(20,{tunnel:'yes'}),
    lane(22,{bridge:'yes'}),lane(27,{access:'private'}),lane(52))
  const g=prepare(options,d)
  assert.throws(()=>checkMapCopy(g,options.mapCopy),error=>{
    assert.match(loadProblem(error),/No safe road.*original save.*matching game/)
    return true
  })
  assert.deepEqual(original,before)
  assert.deepEqual(g.vehicles[car].p,before.p)
  assert.deepEqual(g.caravans[trailer].p,before.caravans[trailer].p)
  assert.equal(g.driving,car)
  assert.deepEqual(g.partner.p,before.p)
  assert.equal(g.partner.ride,car)
})
