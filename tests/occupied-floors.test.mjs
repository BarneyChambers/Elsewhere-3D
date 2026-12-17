import assert from 'node:assert/strict'
import test from 'node:test'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct} from '../tools/architecture-study.mjs'
import {add,dir,dist,dot,normal,sub} from '../src/geo.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {STRIDE,T} from '../src/mesh.js'
import {householdBrief} from '../Elsewhere/src/dwellings.js'
import {insideFloor,walkingGrid,needsApproach} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {reserved} from '../src/stair-frame.js'

export function checkAccess(r,door){
  const entry=r.level?r.door:add(r.door,door.out,-.87)
  const grid=walkingGrid(livingSpace(r,r.garage),entry)
  assert.ok(grid.walk(r.fittings),r.id+' stairs')
  for(const f of r.fittings){
    assert.ok(insideFloor(r,f.p,f.u,f.w-.002,f.d-.002),r.id+' outside '+f.type)
    assert.ok(!reserved(r.stairs,f.p,f.u,f.w,f.d,.03),r.id+' stair overlap '+f.type)
    if(needsApproach(f))assert.ok(grid.approach(f),r.id+' blocked '+f.type)
  }
  for(const zone of r.zones)if(zone.door)
    assert.ok(grid.approach({p:zone.p,u:zone.u,d:zone.d,entrance:zone.door}),r.id+' door '+zone.role)
  for(const choices of [['bed','cot'],['kitchen','kitchenette','sinkUnit'],['bath','washbasin','cloakroom']])
    assert.ok(r.fittings.some(f=>choices.includes(f.type)),r.id+' lacks '+choices.join('/'))
}

test('a ger fits the stove beneath the crown and keeps the perimeter for chests, bedding and water',()=>{
  const parcel=studyParcel(104)
  const {room,door}=construct(parcel)
  assert.equal(room.brief?.craft,'felt')
  assert.ok(!room.fittings.some(f=>['fridge','bath','divider','partition'].includes(f.type)))
  const stove=room.fittings.find(f=>f.type==='hearth')
  assert.ok(stove&&dist(stove.p,room.center)<.1)
  assert.ok(room.fittings.some(f=>f.type==='trunk'))
  assert.ok(room.fittings.some(f=>f.waterJar))
  checkAccess(room,door)
  const rotated=studyParcel(104,{u:dir(.364),origin:[3183742,-35555.3]})
  const turned=construct(rotated)
  checkAccess(turned.room,turned.door)
  assert.deepEqual(construct(parcel).room,room)
})

test('large floors derive usable private rooms, worktops and living groups from each storey',()=>{
  const activity=new Set(),layouts=new Set(),dimensions=new Set()
  let suites=0,islands=0,grouped=0,count=0
  for(let i=1;i<=52;i++){
    const s=studyParcel(i,{use:'apartments',width:15.1,depth:15.3,levels:3,context:{year:1997}})
    const {room,door}=construct(s)
    for(const level of [0,1]){
      const r=level?upperRoom(room,1):room
      assert.deepEqual(r.brief,householdBrief(s.f.tags,level))
      assert.ok(r.zones?.length>=4,'missing floor plan '+r.id)
      checkAccess(r,door)
      activity.add(r.brief.activity)
      layouts.add(r.zones.map(f=>[f.role,Math.round(f.p[0]),Math.round(f.p[1])].join('/')).sort().join(','))
      const kitchen=r.fittings.find(f=>f.type==='kitchen')
      assert.ok(kitchen&&kitchen.w>=2.36,r.id+' kitchen')
      dimensions.add(Math.round(kitchen.w*20))
      const island=r.fittings.find(f=>f.type==='island')
      if(island){
        const aisle=dot(sub(island.p,kitchen.p),normal(kitchen.u))-(island.d+kitchen.d)/2
        assert.ok(aisle>=1.04&&aisle<1.75,r.id+' work aisle')
        assert.ok(island.stools>=2)
        islands++
      }
      if(r.zones.filter(f=>f.role==='bedroom'&&f.door).length>=2)suites++
      if(r.fittings.some(f=>f.type==='coffeeTable'&&f.group==='living'))grouped++
      count++
    }
  }
  assert.ok(suites>count*.2&&islands>count*.37&&grouped>count*.38,JSON.stringify({suites,islands,grouped}))
  assert.ok(activity.size>=14&&layouts.size>count*.93&&dimensions.size>14)
})

function sample(mesh,r,f,ymin,ymax,texture,width=f.w,depth=f.d){
  let count=0
  for(let i=0;i<mesh.data.length;i+=STRIDE){
    const d=mesh.data,y=d[i+1]-r.y
    if(y<ymin||y>ymax||texture!=null&&d[i+8]!==texture)continue
    const x=d[i]+r.center[0]-f.p[0],z=d[i+2]+r.center[1]-f.p[1]
    if(Math.abs(x*f.u[0]+z*f.u[1])<=width*.5&&Math.abs(z*f.u[0]-x*f.u[1])<=depth*.5)count++
  }
  return count
}

test('the fitted hearth has a visible flue, and sleeping surfaces follow the measured fixture height',()=>{
  const room=construct(studyParcel(104)).room
  const m=roomBatch(room),bed=room.fittings.find(f=>f.type==='cot')
  assert.ok(m.data.every(Number.isFinite))
  const stove=room.fittings.find(f=>f.flue)
  assert.ok(sample(m,room,stove,1.6,2.05,T.metal,.31,.31)>=12,'missing flue collar')
  assert.ok(sample(m,room,bed,bed.h-.05,bed.h+.08,T.knit)>8,'missing bedding')
  assert.deepEqual(roomBatch(room).data,m.data)
})

test('island kitchens coordinate plumbed fixtures, a clear hob, wall storage, stools and pendant lights',()=>{
  let checked=0,hoods=0,open=0
  for(let seed=0;seed<120&&checked<12;seed++){
    const {room}=construct(studyParcel(seed,{width:14,depth:16,use:'house',context:{year:2007,wealth:.85}}))
    const island=room.fittings.find(f=>f.type==='island')
    if(!island)continue
    const run=room.fittings.find(f=>f.type==='kitchen')
    assert.ok(run.sink!=null&&run.hob!=null&&Math.abs(run.sink-run.hob)>.62,'overlapping cooker and bowl')
    assert.ok(Math.abs(run.sink)+.31<run.w*.5&&Math.abs(run.hob)+.305<run.w*.5)
    const lights=room.luminaires.filter(l=>l.kind==='pendant'&&l.group==='kitchen')
    assert.equal(lights.length,island.pendants)
    for(const light of lights)assert.ok(Math.abs(dot(sub(light.p,island.p),island.u))<island.w/2)
    for(const span of run.uppers){
      if(span.kind==='hood')hoods++
      if(span.kind==='open')open++
      for(const [min,max] of run.windows||[])
        assert.ok(span.x+span.w/2<=min||span.x-span.w/2>=max,room.id+' blocked window')
    }
    const m=roomBatch(room)
    assert.ok(m.data.every(Number.isFinite))
    assert.ok(sample(m,room,island,1.62,2.42,T.light)>=24*lights.length)
    assert.ok(sample(m,room,island,.14,.8,T.metal)>=24*island.stools)
    checked++
  }
  assert.equal(checked,12)
  assert.ok(hoods>0&&open>0)
})

test('media and production rooms group original art, instrument or display equipment, working surfaces and seating',()=>{
  const options={use:'house',width:12.6,depth:13.6,levels:1,context:{year:2008,wealth:.88,density:.22}}
  const seen=new Set()
  for(let seed=0;seed<580;seed++){
    const parcel=studyParcel(seed,options)
    const b=householdBrief(parcel.f.tags)
    if(!['music','gaming','records'].includes(b.activity)||seen.has(b.activity)||b.radial)continue
    const {room:r,door}=construct(parcel)
    const seat=r.fittings.find(f=>f.gallery?.length)
    const desk=r.fittings.find(f=>f.type==='desk'&&f.activity==='music')
    const tv=r.fittings.find(f=>f.type==='television')
    if(b.activity==='music'?!desk:!seat||!tv)continue
    const m=roomBatch(r)
    checkAccess(r,door)
    assert.ok(m.data.every(Number.isFinite))
    if(b.activity==='music'){
      assert.ok(sample(m,r,desk,.86,1.65,T.display)>16)
      assert.ok(sample(m,r,desk,.78,1.65,T.metal)>120)
    }else{
      assert.ok(seat.gallery.length>=3)
      assert.ok(!seat.windows)
      assert.ok(sample(m,r,seat,1.1,2.57,null)>150)
      assert.ok(sample(m,r,tv,.62,1.58,T.display)>=4)
      assert.ok(dot(tv.u,seat.u)<-.996)
    }
    seen.add(b.activity)
    if(seen.size===3)break
  }
  assert.deepEqual(seen,new Set(['music','gaming','records']))
})

test('office banks, screen dividers and private meeting rooms share real aisles and a suspended ceiling',()=>{
  const patterns=new Set(),era=new Set()
  let checked=0,privateOffices=0
  for(let seed=0;seed<400&&checked<18;seed++){
    const {room:r,door}=construct(studyParcel(seed,{use:'commercial',width:15,depth:19,levels:4}))
    if(r.layout!=='office')continue
    assert.ok(r.office,'workplace programme')
    const desks=r.fittings.filter(f=>f.type==='desk')
    assert.ok(desks.length>=5,r.id+' desks')
    assert.ok(desks.every(f=>f.chair&&f.d>1.25))
    const grid=walkingGrid(r,add(door.p,door.out,-.87))
    assert.ok(grid.walk(r.fittings))
    for(const f of r.fittings){
      if(needsApproach(f))assert.ok(grid.approach(f),r.id+' '+f.type)
      assert.ok(insideFloor(r,f.p,f.u,f.w-.002,f.d-.002))
    }
    patterns.add(r.office.system)
    era.add(desks[0].crt)
    if(r.zones.some(z=>z.kind==='glass'&&z.door))privateOffices++
    const lights=r.luminaires.filter(f=>f.kind==='panel')
    assert.ok(lights.length>=4)
    const model=roomBatch(r)
    assert.ok(model.data.every(Number.isFinite))
    const typing=desks[0].stationKit.machine==='typewriter'
    if(typing){
      assert.ok(sample(model,r,desks[0],.92,1.13,T.paper)>=8,'two-sided paper in carriage')
      assert.ok(sample(model,r,desks[0],.92,1.13,T.metal)>12,'typewriter carriage')
    }else assert.ok(sample(model,r,desks[0],.84,1.48,T.display)>12)
    const panel={p:lights[0].p,u:r.u,w:1.26,d:.69}
    assert.ok(sample(model,r,panel,lights[0].h-.069,lights[0].h+.069,T.light)>=12,'missing strip lamps')
    checked++
  }
  assert.equal(checked,18)
  assert.ok(patterns.size>=3&&era.size===2&&privateOffices>=14)
})

test('computer and TV pixels retain their own colours until a power cut leaves only the physical controls',async()=>{
  const {examples,replay}=await import('../tools/installed-study.mjs')
  for(const key of ['television','desk','monitor','console']){
    const {room:r}=replay(examples()[key])
    const on=roomBatch(r),unlit=roomBatch(r,false,null,0,null,{dark:true})
    const off=roomBatch(r,false,null,0,null,{outage:true})
    const colors=new Set()
    for(let i=8;i<on.data.length;i+=STRIDE){
      assert.notEqual(on.data[i],T.neon,'a device sampled the shop sign atlas')
      if(on.data[i]===T.screen)assert.equal(off.data[i],T.screen,'architectural fretwork changed in the outage')
      if(on.data[i]!==T.display)continue
      colors.add(on.data[i+1])
      assert.equal(unlit.data[i],T.display)
      assert.equal(off.data[i],T.solid)
      assert.equal(off.data[i+1],0x22272b)
    }
    assert(colors.size>=3,key+' lacks a multicolour image')
  }
})
