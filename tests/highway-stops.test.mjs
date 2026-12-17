import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {add,centerBox,dist,lerp,line,normal,polygon,rect,segDist2,tile,width} from '../src/geo.js'
import {streetFeatures} from '../src/street-lots.js'
import {Land} from '../src/tiles.js'
import {atPump,garageVisit,serviceBay} from '../src/garage.js'
import {nearestMotor} from '../src/motor-sites.js'
import {interactionStep} from '../src/interaction.js'
import {roadContact} from '../src/road-grip.js'
import {aimAt,world} from './fixture.mjs'

const highway={highway:'motorway',maxspeed:'120',lanes:'4'}
const parking=f=>f.highwayStop&&f.tags.amenity==='parking'
function survey(tags,extra=[],groundAt=()=>12){
  const source=[line('express',[[0,0],[2200,0]],tags),...extra],copy=structuredClone(source)
  const map={s:34,query:()=>source,groundAt}
  const fs=streetFeatures(map,centerBox([1100,0],1200))
  assert.deepEqual(source,copy)
  return fs.filter(f=>f.highwayStop)
}
test('highway sites use clear, level ground and leave through traffic unobstructed',()=>{
  for(const kind of ['motorway','trunk','primary']){
    const tags={highway:kind,maxspeed:'90'},fs=survey(tags)
    assert.equal(fs.filter(parking).length,1)
    for(const f of fs.filter(f=>f.kind==='area'))for(const p of f.p)assert(Math.abs(p[1])>width(tags)/2+4)
  }
  for(const tags of [{...highway,bridge:'yes'},{...highway,tunnel:'yes'},
    {highway:'primary',maxspeed:'50'},{highway:'motorway_link'},{highway:'residential'}])assert.equal(survey(tags).length,0)
  const [x,z]=survey(highway).find(parking).highwayStop.p
  const block=polygon('house',rect([x,z],[1,0],10,9),{building:'house'})
  const opposite=survey(highway,[block]).find(parking)
  assert.equal(opposite.highwayStop.p[1],-z)
  const flood=polygon('lake',rect([x,-z],[1,0],80,31),{natural:'water'})
  assert.equal(survey(highway,[block,flood]).length,0)
  assert.equal(survey(highway,[line('rail',[[x,-500],[x,500]],{railway:'rail'})]).length,0)
  assert.equal(survey(highway,[],(a,b)=>60+.26*b).length,0)
})

test('E97 services span two sectors with a paved drive-through, shared fuel and two usable motel rooms',()=>{
  const w=new World('Survey-8d8afa50'),land=new Land(w),spot=[-11047,-18401]
  const fs=streetFeatures(w,centerBox(spot,180),14).filter(f=>f.highwayStop)
  const lot=fs.find(parking),stop=lot.highwayStop,station=nearestMotor(w,spot)
  assert.equal(stop.road,'E97')
  assert.equal(station.id,lot.id)
  assert(dist(station.p,stop.p)<.01)
  const [i,j]=spot.map(tile),parts=[land.generate(i-1,j,0),land.generate(i,j,0)]
  for(const d of parts)assert(d.features.some(f=>f.highwayStop?.id===stop.id))
  const g=world({mode:'explore'},parts[0])
  g.integrate(parts[1])
  const items=k=>parts.flatMap(d=>d[k])
  assert(items('labels').some(l=>l.text==='PETROL + MOTEL'))
  assert(items('labels').some(l=>l.text===stop.name&&l.style.glow))
  assert.deepEqual(items('features').find(f=>f.motor?.id===station.id).motor,station)
  const [a,b]=fs.filter(f=>f.tags.highway),route=[...a.p,...b.p.toReversed()]
  const through=streetFeatures(w,centerBox(spot,130)).find(f=>f.tags.ref===stop.road)
  for(const end of [route[0],route.at(-1)])assert(through.p.some((p,k)=>k&&segDist2(end,through.p[k-1],p)<(width(through.tags)/2)**2))
  for(let k=1;k<route.length;k++)for(let step=0;step<=64;step++){
    const p=lerp(route[k-1],route[k],step/64)
    assert(!g.space.solid(p,g.space.height(p),1.18,2.25))
    assert.equal(roadContact(g.space,p,false,false).name,'asphalt')
  }
  const pumps=items('fixtures').filter(f=>f.station===station.id)
  assert.equal(pumps.length,2)
  g.p=station.p;g.y=g.space.height(g.p);g.driving='car'
  const v=g.vehicles.car={id:'car',type:'car',model:0,u:normal(pumps[0].u),yaw:0,p:g.p,y:g.y,hp:100,v:0,fuel:39}
  assert(serviceBay(g,atPump(g),'fill'))
  assert.equal(v.fuel,100)
  assert.equal(garageVisit(g,pumps[1]).stock.fuel,station.reserve-61)
  g.driving=null
  const rooms=items('rooms').filter(r=>r.id.startsWith(stop.id+'/room/'))
  assert.equal(rooms.length,2)
  for(const room of rooms){
    assert.equal(room.layout,'motel')
    assert.equal(room.fittings.filter(f=>f.type==='bed').length,1)
    assert(room.zones.some(z=>z.role==='bathroom'&&z.door))
    assert(!room.counter&&!room.fittings.some(f=>f.type==='counter'))
    const door=items('doors').find(f=>f.id===room.id)
    g.p=add(door.p,door.out,1.45);g.y=g.space.height(g.p)
    aimAt(g,door.p,door.y+1.21)
    assert.equal(g.prompt.item.id,door.id)
    g.interact();interactionStep(g,{},2)
    assert(g.space.open.has(door.id))
    assert(!g.space.solid(door.p,door.y,.33,1.75))
    const bed=room.fittings.find(f=>f.type==='bed')
    const fixture=items('fixtures').find(f=>f.type==='bed'&&f.room===room.id)
    g.p=add(bed.p,normal(bed.u),bed.d*.5+.6);g.y=room.y
    assert(!g.space.solid(g.p,g.y,.33,1.75))
    aimAt(g,fixture.p,fixture.y)
    assert.equal(g.prompt.item.id,fixture.id)
    const start=g.clock
    g.interact()
    assert.equal(g.clock-start,240)
  }
})
