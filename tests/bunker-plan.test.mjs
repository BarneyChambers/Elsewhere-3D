import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,dist,inShape,tile,tileAt} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {FieldMap} from '../src/map.js'
import {bindFloor,bunkerPlan} from '../src/bunker-plan.js'
import {drawLiftGuide,liftGuides,metroLocation,metroPlan} from '../src/minimap.js'
import {mazePoint,mazeRoute} from '../src/military-maze-plan.js'
import {branchFrame} from '../src/underworld-branch.js'
import {buildingVisits} from '../src/venues/visits.js'

const {point,seed,parcel}=buildingVisits.get('building-bunker')
const w=new World(seed),land=new Land(w)
const bore=w.query(centerBox(point,128),19).find(f=>f.underworld?.branch?.id+'/shelter'===parcel)
const {q,low,mid,top,branch}=branchFrame(bore),security=branch.id+'/security'

const sectors=new Map()
function visit(){
  const space=new Space()
  for(const p of [point,q(-14,16),q(63,16),q(-14,87),q(63,87),q(41,76),q(0,1)]){
    if(space.get(p))continue
    const key=tileAt(p)
    if(!sectors.has(key))sectors.set(key,land.generate(...p.map(tile)))
    space.add(structuredClone(sectors.get(key)))
  }
  return {space,p:point.slice(),y:low,camYaw:0,street:'Rosestead Avenue',town:'Northwick'}
}
const names=view=>view.rooms.map(r=>r.name)
const gate=view=>view.rooms.find(r=>r.name==='Shelter door')
const behind=(view,id)=>view.plan.floors.concat(view.plan.walls).filter(s=>s.refuge===id)

test('B-07 uses the streamed level and reveals only one door at a time, including across sector edges',()=>{
  const g=visit(),s=g.space
  const closed=bunkerPlan(g)
  assert.equal(closed.here.bunker,'B-07')
  assert.equal(closed.here.label,'B-07 · 40 m below rail')
  assert.equal(closed.here.room,'Security hall')
  assert.equal(gate(closed).state,'Closed')
  assert.deepEqual(names(closed),['Intake','Security hall','Shelter door','Stairs up'])
  assert.ok(s.metroSectors.size>1)
  assert.equal(behind(closed,parcel).length,0)
  assert.equal(behind(closed,security).length,0)
  assert.ok(closed.plan.stairs.every(f=>f.structure.end===low))
  assert.ok(closed.plan.floors.every(f=>f.structure.start===low))
  s.open.add(parcel)
  let view=bunkerPlan(g)
  assert.equal(gate(view).state,'Open')
  assert.equal(behind(view,security).length,0)
  assert.ok(behind(view,parcel).length>5)
  assert.equal(new Set(names(view)).size,view.rooms.length)
  assert.deepEqual(names(view),['Dormitory','Intake','Mess','Radio','Security hall','Shelter door','Stairs up','Water and air'])
  for(const room of view.rooms){
    if(room.state||room.name==='Stairs up')continue
    assert.ok(view.plan.floors.some(f=>f.planName===room.name&&inShape(room.p,f)))
  }
  s.blocked.add(parcel)
  view=bunkerPlan(g)
  assert.equal(gate(view).state,'Blocked')
  assert.equal(behind(view,parcel).length,0)
  // Still show the player's room when the door closes behind them.
  g.p=q(41.5,76)
  view=bunkerPlan(g)
  assert.equal(view.here.room,'Water and air')
  assert.ok(behind(view,parcel).length>5)
  assert.equal(behind(view,security).length,0)
  const hud=metroPlan(s.metroSectors,s,metroLocation(g),Math.round(g.y*2)/2)
  assert.deepEqual(hud.floors,view.plan.floors)
  assert.deepEqual(hud.walls,view.plan.walls)
  g.p=q(53,30)
  view=bunkerPlan(g)
  assert.equal(view.here.room,'Secure store')
  assert.ok(behind(view,security).length>1)
  assert.equal(behind(view,parcel).length,0)
})

test('a stair, hall and surface above the same parcel do not share a bunker map',()=>{
  const g=visit()
  g.p=q(26,74);g.y=mid-4
  const stair=bunkerPlan(g)
  assert.ok(stair.plan.stairs.length>0)
  assert.ok(!names(stair).includes('Dormitory'))
  g.p=q(41.5,57);g.y=mid
  const service=bunkerPlan(g)
  assert.ok(!gate(service))
  assert.ok(names(service).includes('Stairs up')&&names(service).includes('Stairs down'))
  g.y=g.space.height(g.p)
  assert.ok(!bunkerPlan(g))
  g.y=low;g.flight=true
  assert.ok(!bunkerPlan(g))
  g.p=q(0,1);g.y=top;g.flight=false
  assert.ok(metroLocation(g))
  assert.ok(!bunkerPlan(g))
  assert.doesNotMatch(new FieldMap({game:g}).html(),/viewFloor/)
  const line=metroPlan(g.space.metroSectors,g.space,metroLocation(g))
  assert.ok(!line.floors.concat(line.walls).some(f=>f.branch===branch.id))
})

test('the floor plan offers keyboard and touch navigation without moving street pins or routes',()=>{
  const game=visit(),marker=game.marker=[-1090,390],route=game.route=[game.p,marker]
  game.p=q(41.5,53)
  const app={game},map=new FieldMap(app)
  assert.ok(map.onFloor)
  assert.equal(map.title,'B-07 bunker')
  const html=map.html()
  for(const text of ['Floor plan','Surface map','World atlas','Fit floor','Centre on survivor',
    'Water and air','Stairs up','aria-current="location"','aria-pressed="true"'])assert.ok(html.includes(text),text)
  assert.doesNotMatch(html,/Secure store/)
  for(const action of ['pin','clear','place'])map.controls.act(action)
  assert.equal(game.marker,marker)
  assert.equal(game.route,route)
  // Fitted floor bounds include all the real room markers at phone size.
  map.zoom=1
  const k=map.scale(310,300),origin=map.bunker.centre
  for(const r of map.bunker.rooms){
    assert.ok(Math.abs(r.p[0]-origin[0])*k<155&&Math.abs(r.p[1]-origin[1])*k<150)
    assert.ok(dist(r.p,game.p)<100)
  }
  for(const data of [{fieldMark:true},{surface:true},{shop:{name:'Bakery',p:marker}}]){
    const street=new FieldMap({game,data})
    assert.equal(street.onFloor,false)
    assert.doesNotMatch(street.html(),/viewFloor/)
    assert.match(street.html(),/Local street map, north up/)
  }
})


test('the surface and bunker remember independent camera positions and expose only relevant shortcuts',t=>{
  const game=visit(),app={game},map=app.map=new FieldMap(app)
  const nodes={mapStep:{value:'25'},floorKeys:{dataset:{keys:'ArrowUp Home'}},panelTitle:{},
    surfaceRoute:{},surfaceTools:{},floorPlaces:{},floorHere:{}}
  const attributes={'aria-label':'Street map','aria-describedby':'mapKeys','aria-keyshortcuts':'Enter Home Delete'}
  const canvas={
    closest:()=>({classList:{toggle(){}}}),focus(){},getAttribute:k=>attributes[k],
    setAttribute:(k,v)=>attributes[k]=v
  }
  for(const id of ['viewFloor','viewSurface'])nodes[id]={setAttribute(k,v){this[k]=v}}
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={getElementById:id=>nodes[id]}
  map.draw=()=>{}
  const street=map.center.slice(),zoom=map.zoom
  const binding=bindFloor(map,canvas)
  assert.ok(nodes.surfaceRoute.hidden&&nodes.surfaceTools.hidden)
  assert.equal(nodes.mapStep.value,'5')
  assert.doesNotMatch(attributes['aria-keyshortcuts'],/Enter|Delete/)
  nodes.floorPlaces.onclick({target:{closest:()=>({dataset:{room:'0'}})}})
  const selected=map.bunker.rooms[0]
  assert.deepEqual(map.center,selected.p)
  assert.equal(map.zoom,2)
  nodes.viewSurface.onclick()
  assert.equal(nodes.viewSurface['aria-pressed'],'true')
  assert.equal(nodes.panelTitle.textContent,game.street)
  assert.equal(attributes['aria-keyshortcuts'],'Enter Home Delete')
  assert.deepEqual(map.center,street)
  assert.ok(!nodes.surfaceRoute.hidden&&!nodes.surfaceTools.hidden)
  assert.equal(map.zoom,zoom)
  assert.equal(nodes.mapStep.value,'25')
  map.center=[-1132,395];map.zoom=.91;nodes.mapStep.value='100'
  nodes.viewFloor.onclick()
  assert.deepEqual(map.center,selected.p)
  assert.equal(map.zoom,2)
  assert.equal(nodes.mapStep.value,'5')
  map.controls.act('fit')
  assert.deepEqual(map.center,map.bunker.centre)
  assert.equal(map.zoom,1)
  nodes.viewSurface.onclick()
  assert.deepEqual(map.center,[-1132,395])
  assert.equal(map.zoom,.91)
  assert.equal(nodes.mapStep.value,'100')
  map.floorView=binding
  map.leave(null)
  app.data=map.returning()
  binding.dispose()
  assert.equal(nodes.viewFloor.onclick,null)
  const back=app.map=new FieldMap(app)
  back.draw=()=>{}
  const restored=bindFloor(back,canvas,app.data.mapView.floor)
  assert.equal(back.onFloor,false)
  assert.deepEqual(back.center,[-1132,395])
  assert.equal(back.zoom,.91)
  nodes.viewFloor.onclick()
  assert.deepEqual(back.center,back.bunker.centre)
  assert.equal(back.zoom,1)
  assert.equal(nodes.mapStep.value,'5')
  assert.doesNotMatch(attributes['aria-keyshortcuts'],/Enter|Delete/)
  nodes.viewSurface.onclick()
  assert.equal(nodes.mapStep.value,'100')
  assert.equal(attributes['aria-keyshortcuts'],'Enter Home Delete')
  restored.dispose()
})

test('the Command floor tracks painted grid squares and searched rooms without revealing the concealed cache',()=>{
  const d=new Land(new World('Halcyon')).generate(-170,-90,0,'survival','full',67)
  const space=new Space()
  space.add(d)
  const {maze,branch}=d.underground.find(f=>f.maze)
  const g={space,p:maze.p,y:maze.y,cache:{},camYaw:0}
  const atLift=bunkerPlan(g)
  assert.equal(atLift.here.label,'B-40 · K-02')
  assert.equal(atLift.width,maze.cols*maze.step)
  assert.equal(atLift.height,maze.rows*maze.step)
  assert.notEqual(atLift.width,atLift.height)
  assert.equal(atLift.here.depth,40)
  assert.equal(atLift.here.room,'Lift')
  assert.deepEqual(names(atLift),['Lift','Clinic','Generator','Quartermaster','Vault'])
  assert.equal(atLift.rooms.at(-1).state,'0/2')
  const map=new FieldMap({game:g})
  assert.equal(map.title,'B-40 bunker')
  assert.match(map.html(),/Show lift route/)
  assert.ok(map.html().includes(maze.layout+' · '+(maze.rooms.length+maze.suites.length)+' rooms'))
  assert.doesNotMatch(map.html(),/secret|concealed|below rail/i)
  assert.ok(atLift.plan.walls.length&&atLift.plan.walls.every(w=>w.branch===branch&&w.h>=3.9))
  for(const room of [...maze.suites,...maze.halls]){
    g.p=mazePoint(maze,room.cells.at(-1))
    assert.equal(metroLocation(g).room,room.name)
  }
  g.p=mazePoint(maze,maze.vault)
  g.cache[branch+'/vault/reserve/arsenal']={}
  g.cache[branch+'/secret/reserve/relic']={}
  const atVault=bunkerPlan(g)
  assert.equal(atVault.here.room,'Vault')
  assert.equal(atVault.rooms.at(-1).state,'1/2')
  assert.deepEqual(atVault.rooms.slice(0,-1),atLift.rooms.slice(0,-1))
  assert.equal(liftGuides.has(maze),false)
  // Plot exactly the sequence of blue arrows, including the final lift.
  const steps=[],canvas={save(){},beginPath(){},moveTo(...p){steps.push(p)},lineTo(...p){steps.push(p)},
    stroke(){},setLineDash(){},restore(){}}
  drawLiftGuide(canvas,maze,atVault.here.cell,p=>p)
  assert.deepEqual(steps,mazeRoute(maze,maze.vault,maze.entry).map(i=>mazePoint(maze,i)))
  g.p=mazePoint(maze,maze.cells.indexOf(0))
  assert.equal(bunkerPlan(g),undefined)
  g.p=maze.p
  g.y=space.height(g.p)
  assert.equal(bunkerPlan(g),undefined)
})
