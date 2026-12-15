import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {airfields,fieldHeight} from '../src/airfield-grade.js'
import {airportPlan,findAirfield} from '../src/airfield-plan.js'
import {airframes,liveries} from '../src/airframes.js'
import {airframeMesh,gearMeshes} from '../src/airframes-mesh.js'
import {aircraftKey,aircraftStep,parkedPlanes} from '../src/aircraft.js'
import {add,centerBox,dist,lerp,normal,sub,tile,unit,width} from '../src/geo.js'

test('terrain remains flat across every sector of the Foz do Monte dirt runway and feathers outside',()=>{
  const w=new World('Sable-KBECPX'),land=new Land(w)
  const site=w.airportsIn(centerBox([-16287446.8,-11107917.4],1200))[0]
  const plan=airportPlan(site),run=plan.runways[0],a=run.p[0],b=run.p.at(-1)
  assert.equal(run.tags.ref,'30/12')
  assert.equal(width(run.tags),27)
  assert.equal(plan.planes.length,3)
  const space=new Space(),side=normal(unit(sub(b,a)))
  for(let i=0;i<=90;i++)for(const z of [-13,0,13]){
    const p=add(lerp(a,b,i/90),side,z)
    if(!space.get(p))space.add(land.generate(...p.map(tile),64))
    assert.ok(Math.abs(space.height(p)-plan.y)<.01)
  }
  assert.ok(space.sectors.size>6)
  const zone={...site.zone,p:[[0,0],[100,0],[100,100],[0,100]],box:[0,0,100,100]}
  const fields=airfields([zone])
  assert.equal(fieldHeight(fields,[50,50],12),plan.y)
  assert.equal(fieldHeight(fields,[-202,50],12),12)
  const y=fieldHeight(fields,[-82,50],12)
  assert.ok(y>12&&y<plan.y)
})

test('multi-terminal airport shares a departure graph and streams gate and check-in rooms separately',()=>{
  const w=new World('Aviation-c1cfcef3ed'),land=new Land(w)
  const site=w.startingFacilities().find(s=>s.terminal)
  const plan=airportPlan(site)
  assert.equal(airportPlan(site),plan)
  assert.equal(plan.runways.length,3)
  assert.equal(plan.terminals.length,2)
  assert.equal(plan.gates.length,28)
  assert.equal(plan.planes.length,plan.gates.length+plan.hangars.length)
  assert.equal(new Set(plan.planes.map(v=>v.id)).size,plan.planes.length)
  assert.ok(plan.planes.some(v=>v.type==='solstice'))
  for(const v of plan.planes){
    assert.ok(v.route.points.length>0)
    const runway=plan.runways.find(f=>f.tags.ref.split('/').includes(v.route.ref))
    assert.ok(runway.p.some(p=>dist(p,v.route.points.at(-1))<.05))
    assert.ok(dist(v.route.points.at(-1),v.route.end)>1000)
    for(const u of plan.planes){
      if(v===u)continue
      assert.ok(dist(u.p,v.p)>(airframes[u.type].span+airframes[v.type].span)*.5)
    }
  }
  const {plane,gate}=plan.bays[0]
  const field=land.generate(...plane.p.map(tile),64)
  assert.ok(field.planes.some(v=>v.id===plane.id))
  assert.ok(field.doors.some(d=>d.id===gate.id))
  assert.ok(field.containers.some(c=>c.name==='Abandoned luggage'))
  const main=plan.byId.get(gate.terminalId+'/door')
  const publicSide=land.generate(...main.p[0].map(tile),64)
  assert.notEqual(publicSide.key,field.key)
  assert.ok(publicSide.doors.some(d=>d.id===gate.terminalId))
  assert.ok(publicSide.containers.some(c=>c.name==='Check-in desk'))
  const location=findAirfield(w,plane.p,true)
  assert.equal(location.id,plane.id)
  assert.equal(location.terminal,true)
  assert.ok(plane.route.pushback)
  const pilot={...plane,v:0,bank:0,pitch:0,climb:0,throttle:0}
  const g={pilot,p:pilot.p,space:new Space(),time:0,message(){},sound(){},planes:new Map()}
  for(const v of plan.planes)g.planes.set(v.id,v===plane?pilot:v)
  g.space.add(field)
  aircraftKey(g,'KeyT')
  let reversed=false,stopped=false
  while(g.time<25){
    if(!g.space.get(pilot.p)||pilot.waiting){
      const p=pilot.taxi[0]
      g.space.add(land.generate(...p.map(tile),64))
    }
    const list=[]
    parkedPlanes(g,list)
    g.space.setDynamic(list)
    g.time+=.05;aircraftStep(g,{},.05)
    if(pilot.v<-.5)reversed=true
    if(reversed&&!pilot.reverseSteps&&pilot.v===0)stopped=true
    if(stopped&&pilot.v>3)break
  }
  assert.ok(reversed&&stopped&&pilot.v>3,'pushes back, stops and turns onto the taxiway')
})

test('procedural airframes have a bounded mesh and share the same dimensions as their flight models',()=>{
  for(const [type,d] of Object.entries(airframes)){
    const {body,props,hullCount}=airframeMesh(type,0)
    assert.ok(hullCount<body.indices.length)
    if(type!=='lark')assert.equal(gearMeshes(type).length,3)
    const count=body.data.length/10
    assert.equal(count%1,0)
    assert.ok(body.data.every(Number.isFinite))
    assert.ok(body.indices.every(i=>i<count))
    assert.ok(body.indices.length<3*5000)
    const spans=[]
    for(let i=2;i<body.data.length;i+=10)spans.push(body.data[i])
    const span=Math.max(...spans)-Math.min(...spans)
    assert.ok(span>d.span*.998&&span<d.span*1.05)
    assert.equal(props.length,type==='lark'?1:type==='tern'?2:0)
    assert.equal(airframeMesh(type,liveries.length-1).body.indices.length,body.indices.length)
  }
})
