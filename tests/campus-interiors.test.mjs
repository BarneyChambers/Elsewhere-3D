import test from 'node:test'
import assert from 'node:assert/strict'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct} from '../tools/architecture-study.mjs'
import {inspectVisit} from '../tools/venue-survey.mjs'
import {checkApproach} from './venue-fixture.mjs'
import {add,normal} from '../src/geo.js'
import {walkingGrid,needsApproach,insideFloor} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {roomBatch,upperRoom} from '../src/interior.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {fittingFrame} from '../src/fitting-tools.js'
import {sit,stand,restStep} from '../src/seating.js'
import {campusFitting} from '../src/venues/academic-rooms.js'
import {schoolBench} from '../src/venues/campus.js'

function access(r,door){
  const grid=walkingGrid(r,r.level?r.door:add(r.door,door.out,-.87))
  assert(grid.walk(r.fittings),r.id+' entrance or stair landing')
  assert(grid.approach(r.switch),r.id+' switch')
  for(const z of r.zones)if(z.door)
    assert(grid.approach({p:z.door,u:z.u,w:z.opening,d:.105,entrance:z.door}),r.id+' '+z.role)
  for(const [i,f] of r.fittings.entries()){
    if(needsApproach(f))assert(grid.approach(f),r.id+' '+f.type)
    if(f.campusKit)assert(insideFloor(r,f.p,f.u,f.w,f.d))
    if(f.seat){
      const pad={p:add(f.p,normal(f.u),f.d/2+.438),u:f.u,w:.79,d:.79}
      assert(!r.fittings.some(g=>g!==f&&overlap(pad,g)),r.id+' standing room')
    }
    for(let j=0;j<i;j++)assert(!overlap(f,r.fittings[j],-.001),r.id+' '+f.type+' overlap')
  }
  return grid
}

function budget(r){
  for(const coarse of [false,true]){
    const b=roomBatch(r,false,null,0,null,{coarse})
    assert(b.data.every(Number.isFinite),r.id+' mesh')
    assert(b.indices.length/3<=(coarse?10500:65000),r.id+' triangles '+b.indices.length/3)
  }
}

function envelope(id,fixture){
  // Floor textiles are flush, unblocked and sized to the whole bay.
  const f={...fixture,p:[0,0],u:[1,0],mat:false,onMat:false}
  const name=id+' '+(f.campusKit||'practical')
  for(const coarse of [false,true]){
    const b=new Batch(f.p),layout=new BatchLayout(f.p)
    for(const mesh of [b,layout]){
      const g=fittingFrame(mesh,f,0)
      if(f.campusKit)campusFitting(g,id,coarse)
      else schoolBench(mesh,id,g.q,g.u,0,f.practical,coarse)
    }
    assert.equal(layout.n,b.n,name)
    assert.equal(layout.indices.length,b.indices.length,name)
    assert(b.n>=20&&b.n<8000,name+' vertices')
    const {data}=b.bake()
    for(let j=0;j<data.length;j+=STRIDE){
      assert.notEqual(data[j+8],T.paper,name+' notice texture')
      assert(Math.abs(data[j])<=f.w/2+.002,name+' width')
      assert(Math.abs(data[j+2])<=f.d/2+.002,name+' depth')
      assert(data[j+1]>=-.002&&data[j+1]<=f.h+.002,name+' height')
    }
  }
}

function checkSeat(space,seat,r,p){
  assert(seat)
  const g={p,y:r.y,room:r,space,yaw:0,walkView:true,horde:{nearest:Infinity},
    stamina:100,staminaLimit:100,energy:100,mood:100,message:text=>assert.fail(text)}
  assert(sit(g,seat),seat.id)
  for(let i=0;i<74;i++)restStep(g,{},1/30)
  assert.equal(g.seat.phase,'idle')
  stand(g)
  for(let i=0;i<30&&g.seat;i++)restStep(g,{},1/30)
  assert(!g.seat&&!space.solid(g.p,g.y,.33),seat.id+' stand')
}

for(const id of ['observatory','ateliers','conservatoire','botanical','emergency','children']){
  test(id+' teaching and care equipment keeps the occupied plan, real seats and supplies usable',()=>{
    const visit=inspectVisit(id),{room:r,sector,space,door}=visit
    if(['observatory','ateliers','botanical','children'].includes(id))checkApproach(id,visit)
    const grid=access(r,door)
    budget(r)
    const fixtures=sector.fixtures.filter(f=>f.room===r.id)
    const supplies=sector.containers.filter(f=>f.room===r.id)
    assert(supplies.some(f=>f.id===r.id+'/shelf'))
    assert(supplies.some(f=>f.id===r.id+'/display'))
    assert(r.fittings.some(f=>f.collection&&grid.approach(f)))
    assert(r.fittings.some(f=>f.campusKit==='wall'&&f.mat))
    assert(r.fittings.some(f=>f.campusKit==='left'))
    const seats=fixtures.filter(f=>f.type==='seat')
    assert.equal(r.business==='school',!['emergency','children'].includes(id))
    if(r.business==='school'){
      if(id==='observatory')assert(r.fittings.some(f=>f.practical))
      assert.equal(r.fittings.filter(f=>f.type==='pupilDesk').length,32)
      assert(r.fittings.some(f=>f.campusKit==='right'))
      assert(seats.some(f=>f.id.includes('/benchSeat/')))
    }else{
      assert.equal(r.workplace.suites,17)
      assert.equal(fixtures.filter(f=>f.type==='bed').length,17)
      assert(fixtures.some(f=>f.type==='water'))
      assert(r.fittings.some(f=>f.careCart===id))
      assert(r.fittings.some(f=>f.department===id&&f.type==='bed'))
      assert.equal(r.workplace.suites,r.fittings.filter(f=>f.type==='bed').length)
    }
    for(const f of r.fittings){
      if(f.campusKit||f.practical)envelope(id,f)
      if(f.seat)checkSeat(space,seats.find(s=>s.p===f.p),r,grid.approach(f))
    }
    const upper=upperRoom(r,1)
    assert(upper.stairs&&!upper.fittings.some(f=>f.campusKit))
    access(upper)
  })
}

test('narrow, rotated and high occupancy campuses retain their openings and budgets',()=>{
  const sites=[[950,20.5,18.9],[952,24.61,18.7],[963,68.4,28.451],[984,68.4,28.451],
    [976,55.3,25.36],[971,81,54.6],[985,81,54.6],[1041,81,54.6]]
  for(const [seed,width,depth] of sites){
    const a=(seed-950)*1.435
    for(const business of ['school','hospital']){
      const p=studyParcel(seed,{width,depth,use:'commercial',levels:2+(seed-950)%3,u:[Math.cos(a),Math.sin(a)]})
      p.f.tags.building=p.f.tags.amenity=business
      const {room,door}=construct(p)
      assert(room.venue)
      assert.equal(room.business,business)
      if(seed===976&&business==='hospital'){
        const panels=room.fittings.filter(f=>f.campusKit==='wall')
        assert.equal(panels.length,1)
        assert(!panels[0].mat,'offset bookcase should not run a mat through the next bed')
      }
      access(room,door)
      budget(room)
    }
  }
})
