import assert from 'node:assert/strict'
import test from 'node:test'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {bounds,dist,line,polygon,rect,tile} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {withinReach} from '../src/vicinity.js'
import {infected} from '../src/horde.js'
import {loadProblem,startAgain} from '../src/load-control.js'
import {checkMapCopy} from '../src/recovery.js'
import {roofClear} from '../src/roof-height.js'
import {copyStart,validateLocalRun} from '../src/run-session.js'
import {runId} from '../src/saves.js'
import {fitStairs} from '../src/stairs.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {walkingRoute} from '../src/walking-route.js'
import {flat,world} from './fixture.mjs'

const wall=(a,b,y=0)=>({a,b,y,r:.06,h:3})
const street=()=>line('street',[[-36,24],[36,24]],{highway:'residential'})
function source(mode='explore'){
  const g=world({mode,testKit:false})
  g.readyAtSpawn()
  g.health=48;g.stamina=33
  return {...structuredClone(g.snapshot()),savedGenerator:'0'.repeat(64)}
}
function resume(options,tile){
  const g=world(options,tile)
  g.readyAtSpawn(true)
  if(options.mapCopy)checkMapCopy(g,options.mapCopy)
  return g
}
function river(road=true){
  const d=flat()
  d.features.push(polygon('brook',rect([0,0],[1,0],124,8),{natural:'water'}))
  if(road)d.features.push(street())
  return d
}
function enclosed(p){
  // These are independent walls. A test for overlapping prop footprints
  // cannot detect a survivor centred in a wall or in the enclosed yard.
  return flat(0,0,p.map((a,i)=>wall(a,p[(i+1)%p.length].slice())))
}
function shop(){
  const p=rect([0,8.9],[1,0],10,18),tile=enclosed(p)
  const room={id:'shop',name:'Shop',p,box:bounds(p),u:[1,0],y:0,top:6.6,door:[0,17.9],fittings:[]}
  const door={id:room.id,p:room.door,u:[1,0],out:[0,1],w:1.45,y:0,name:room.name}
  room.stairs=fitStairs(room,door,0,2,3.3,29)
  assert.equal(room.stairs.id,room.id)
  Object.assign(room.stairs,{windows:[[],[]],wall:2,out:door.out})
  tile.solids[2].door=door.id
  tile.rooms.push(room);tile.doors.push(door);tile.features.push(street())
  return tile
}
function clearStreet(g){
  assert.equal(g.room,null)
  assert.ok(!g.swimming&&!g.space.water(g.p,g.y))
  assert.ok(!g.space.solid(g.p,g.y,.42,1.84))
  const target=[g.p[0],24]
  assert.ok(walkingRoute(g.space,g.p,g.y,target,q=>dist(q,target)<1.5,1100).p)
}

test('the removed New Road bridge in Goldley puts a pedestrian and their camping pack on a reachable bank',()=>{
  const p=[-2905.1814,-72647.0348],id='drop/camp-kit'
  const saved={...source(),p,seed:'Halcyon',town:'Goldley',street:'New Road',
    centre:[-2717.111162339691,-72653.06834139109],drops:[{id,kind:'cache',name:'Camping supplies',
      p:[-2901.9378974202436,-72650.13297662398],y:151.91483638290418}]}
  saved.cache[id]={wall:1,bedroll:1,fire:1,collector:1,wood:2,seed:1}
  const before=structuredClone(saved),options=copyStart(validateLocalRun(saved))
  const land=new Land(new World(saved.seed,{cacheScale:.1})),[i,j]=p.map(tile)
  const g=new Game(saved,options)
  g.integrateRing([[i,j],[i+1,j],[i,j+1],[i+1,j+1]].map(([x,z])=>land.generate(x,z,0,'explore','coarse')))
  g.readyAtSpawn(true)
  assert.ok(g.swimming&&g.space.water(p,g.y))
  checkMapCopy(g,options.mapCopy)
  assert.ok(!g.swimming&&!g.immersion&&!g.damp&&!g.space.water(g.p,g.y))
  assert.ok(dist(p,g.p)<38&&!g.space.solid(g.p,g.y,.42,1.84))
  assert.equal(g.drops.length,1)
  assert.ok(!g.space.water(g.drops[0].p)&&withinReach(g,g.drops[0]))
  assert.deepEqual(g.cache[id],before.cache[id])
  assert.equal(validateSurvivor(structuredClone(g.snapshot())).swimming,undefined)
  assert.deepEqual(saved,before)
})

test('a changed river landing needs a dry public route and leaves the source usable on failure',()=>{
  const original={...source('survival'),street:'New Road'},before=structuredClone(original)
  const options=copyStart(original)
  const g=resume(options,river())
  clearStreet(g)
  assert.ok(g.p[1]>4)
  assert.deepEqual(resume(startAgain(copyStart(original)).options,river()).p,g.p)
  const isolated=river(false)
  isolated.features.push(line('private',[[-36,8],[36,8]],{highway:'residential',access:'private'}))
  assert.throws(()=>resume(copyStart(original),isolated),e=>/No safe bank.*swimming/.test(loadProblem(e)))
  assert.deepEqual(original,before)
})

test('a swimmer can stay in the river on old maps and new saves remember that choice',()=>{
  const saved={...source(),street:'New Road'}
  const wet=resume(copyStart(saved,false),river())
  assert.ok(wet.swimming)
  wet.street='Bank Lane'
  const next=validateSurvivor(structuredClone(wet.snapshot()))
  assert.equal(next.swimming,true)
  for(const entry of [{...next,savedGenerator:saved.savedGenerator},{...saved,street:''},
    {...saved,savedGenerator:GENERATOR_ID},{...saved,savedGenerator:undefined}]){
    const g=resume(copyStart(entry),river())
    assert.ok(g.swimming)
    assert.deepEqual(g.p,saved.p)
  }
  assert.throws(()=>validateSurvivor({...next,swimming:1}),/swimming/)
})

test('a map copy moves a pavement save clear of a new shop wall before directions and autosave',()=>{
  const original=source('survival'),before=structuredClone(original)
  const options=copyStart(validateLocalRun(structuredClone(original)))
  const retry=startAgain(options).options
  const blocked=world(options,shop())
  blocked.readyAtSpawn(true)
  assert.equal(blocked.room.id,'shop')
  assert.ok(blocked.space.solid(blocked.p,blocked.y,.33,1.74))
  assert.ok(!blocked.space.insideObstacle(blocked.p,blocked.y,1.74))
  checkMapCopy(blocked,options.mapCopy)
  clearStreet(blocked)
  assert.ok(dist(blocked.p,before.p)<2)
  const copy=validateSurvivor(structuredClone(blocked.snapshot()))
  assert.notEqual(runId(copy),runId(before))
  assert.ok(!('mapCopy' in copy))
  for(const key of ['health','stamina','bag','clock','mission','cache','stats'])assert.deepEqual(copy[key],before[key],key)
  assert.deepEqual(resume(retry,shop()).p,copy.p)
  assert.deepEqual(original,before)
})

test('a newly occupied floor is distinguished from an existing room and exact-map or unversioned copies',()=>{
  const saved={...source(),p:[0,16.5]}
  const moved=resume(copyStart(saved),shop())
  clearStreet(moved)
  const indoor={...saved,floor:{id:'shop',above:0}}
  const kept=resume(copyStart(indoor),shop())
  assert.deepEqual(kept.p,saved.p)
  assert.equal(kept.room.id,'shop')
  const obstructed=resume(copyStart({...indoor,p:[0,0]}),shop())
  assert.equal(obstructed.room.id,'shop')
  assert.ok(!obstructed.space.solid(obstructed.p,obstructed.y,.42,1.84))
  for(const savedGenerator of [GENERATOR_ID,undefined]){
    const same=copyStart({...saved,savedGenerator})
    assert.ok(!same.mapCopy)
    assert.deepEqual(resume(same,shop()).p,saved.p)
  }
  const lawn=resume(copyStart(source()),flat())
  assert.deepEqual(lawn.p,[0,0])
})

test('a clear but walled-in yard needs a way out, including when no nearby road is mapped',()=>{
  for(const roadside of [true,false])for(const width of [6,12,18]){
    const tile=enclosed(rect([0,0],[1,0],width,width))
    if(roadside)tile.features.push(street())
    const g=resume(copyStart(source()),tile)
    assert.ok(!g.space.solid([0,0],0,.33,1.74))
    assert.ok(g.p.some(x=>Math.abs(x)>width/2+.4))
    if(roadside)clearStreet(g)
  }
})

test('a closer private road across a wall and an occupied landing both yield to the public side',()=>{
  function stage(){
    const tile=flat(0,0,[wall([-64,0],[64,0])])
    tile.features.push(line('private',[[-36,-3],[36,-3]],{highway:'residential',access:'private'}),street())
    return tile
  }
  const first=resume(copyStart(source()),stage())
  assert.ok(first.p[1]>.4)
  const options=copyStart(source()),g=world(options,stage())
  g.readyAtSpawn(true)
  g.enemies=[infected('local',first.p,1,true)]
  checkMapCopy(g,options.mapCopy)
  clearStreet(g)
  assert.ok(g.p[1]>.4&&dist(g.p,first.p)>=.92)
  assert.deepEqual(g.enemies[0].p,first.p)
})

test('the public approach can be in a neighbouring sector behind a row of closed buildings',()=>{
  const options=copyStart({...source(),p:[0,60]})
  const tile=flat(0,0,[wall([-64,60],[64,60]),wall([-64,54],[64,54])])
  tile.features.push(line('front',[[-32,48],[32,48]],{highway:'residential'}))
  const far=flat(0,1)
  far.features.push(line('rear',[[-32,84],[32,84]],{highway:'residential'}))
  const g=world(options,tile)
  g.integrate(far)
  g.readyAtSpawn(true)
  checkMapCopy(g,options.mapCopy)
  assert.ok(dist(g.p,[0,60])<2)
  assert.ok(walkingRoute(g.space,g.p,g.y,[0,84],p=>dist(p,[0,84])<1.5,120).p)
})

test('regenerated rooftop equipment keeps the survivor on the same roof beyond its obstacle',()=>{
  const tile=shop(),room=tile.rooms[0],p=[0,9]
  room.roofObstacles=[[p,[1,0],2.3,1.6]]
  const saved={...source(),p,floor:{id:'shop/roof',y:room.top}}
  const g=resume(copyStart(saved),tile)
  assert.ok(!roofClear(room,p)&&roofClear(room,g.p,.42))
  assert.equal(g.space.publicFloor(g.p,g.y).id,saved.floor.id)
  assert.equal(g.y,room.top)
  assert.equal(g.room,null)
})

test('a blocked underground landing stays on the original deck',()=>{
  const p=rect([0,0],[1,0],12,12)
  for(const blocked of [false,true]){
    const tile=flat(0,0,blocked?[wall([-2,0],[2,0],-32)]:[])
    tile.underground=[-12,-32].map(y=>({id:'deck'+y,kind:'metro',stacked:true,p,box:bounds(p),
      structure:{start:y},clearance:3.2}))
    const saved={...source(),floor:{id:'deck-32',y:-32}}
    const g=resume(copyStart(saved),tile)
    assert.equal(g.y,-32)
    assert.equal(g.space.publicFloor(g.p,g.y).id,saved.floor.id)
    assert.equal(dist(g.p,saved.p)>0,blocked)
    assert.ok(!g.space.solid(g.p,g.y,.33,1.74))
  }
})

test('an impossible landing stops loading without replacing the original slot',()=>{
  const original=source(),id=runId(original)
  const walls=Array.from({length:101},(_,i)=>wall([-48,i*.8-40],[48,i*.8-40]))
  assert.throws(()=>resume(copyStart(original),flat(0,0,walls)),
    e=>/No safe landing.*matching game version/.test(loadProblem(e)))
  assert.equal(runId(original),id)
  assert.equal(original.savedGenerator,'0'.repeat(64))
})
