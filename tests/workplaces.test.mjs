import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {readLocation} from '../src/location.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {tile,add,area,basis,normal,dist,sub,dot,heading} from '../src/geo.js'
import {spawnCar} from '../src/exploration-cars.js'
import {readOrder,factoryOrder} from '../src/coach/catalogue.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {walkingGrid,needsApproach} from '../src/floor-space.js'
import {upstairsUse} from '../src/floor-plans.js'
import {overlap} from '../src/interior-space.js'
import {planRoom,roomBatch,roomStock} from '../src/interior.js'
import {benchmarkCamera,interiorRun,positionInterior} from '../src/benchmark-camera.js'
import {PerformanceTrace} from '../src/performance-trace.js'
import {findRoom} from '../tools/occupied-study.js'
import {sample} from '../tools/workplace-study.mjs'
import {advance,aimAt} from './fixture.mjs'
import {STRIDE,T} from '../src/mesh.js'

const cards=new Map()
function streamed(card,id,mode='explore'){
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+card+'.json',import.meta.url)))
  const g=new Game(start,{mode})
  if(!cards.has(card))cards.set(card,new Land(new World(start.seed)).generate(...start.p.map(tile),0))
  const sector=structuredClone(cards.get(card))
  g.integrate(sector)
  const room=sector.rooms.find(r=>r.id===id),door=sector.doors.find(d=>d.id===id)
  assert(room&&door,card+' '+id)
  return {g,sector,room,door}
}

function accessible(r,entry){
  const grid=walkingGrid(r,entry)
  assert(grid.walk(r.fittings),r.id+' landing')
  for(const z of r.zones)if(z.door)
    assert(grid.approach({entrance:z.door,p:z.door,u:z.u,w:z.opening,d:.1}),r.id+' '+z.role)
  for(const [i,f] of r.fittings.entries()){
    if(needsApproach(f))assert(grid.approach(f),r.id+' inaccessible '+f.type)
    for(let j=0;j<i;j++)assert(!overlap(r.fittings[j],f,-.001),r.id+' '+f.type+' hits '+r.fittings[j].type)
  }
  return grid
}

test('a glazed town hall can keep working storage behind its desk bank',()=>{
  const {room,door}=sample('townhall',74)
  const grid=accessible(room,add(room.door,door.out,-.87))
  const shelf=room.fittings.find(f=>f.type==='shelf')
  assert(shelf&&grid.approach(shelf),room.id+' needs accessible storage')
  assert.equal(room.fittings.filter(f=>f.type==='desk').length,6)
})

test('locker rooms keep their shelves and a bench with an open approach',()=>{
  for(const i of [60,71]){
    const {room,door}=sample('sports_centre',i)
    const grid=accessible(room,add(room.door,door.out,-.87))
    for(const type of ['shelf','benchSeat']){
      const f=room.fittings.find(f=>f.type===type)
      assert(f&&grid.approach(f),room.id+' lacks accessible '+type)
    }
  }
})

const doctors='p0/0/0/ward/2t~bbaaaba/lot6-2'
const clinicAddress='#seed=Salt-1XQQGTC&x=13.594418&y=132.054403'
let clinicBlock
function clinic(){
  const {seed,point}=readLocation(clinicAddress)
  const atlas=new World(seed),nonce=47,start={seed,...chooseSpawn(atlas,nonce,point)}
  clinicBlock??=new Land(atlas).generate(...point.map(tile),0)
  return {seed,point,start,nonce,data:clinicBlock}
}

test('the shared clinic start opens onto a passable door and the player can walk in and back out',()=>{
  const {point,start,nonce,data}=clinic()
  const g=new Game(start,{mode:'explore',nonce}),sector=structuredClone(data)
  const door=sector.doors.find(d=>d.id===doctors)
  g.integrate(sector)
  g.readyAtSpawn()
  assert.deepEqual(g.p,point)
  assert(!g.room&&!g.space.solid(g.p,g.y,.36))
  aimAt(g,door.p,door.y+1.2)
  assert.equal(g.prompt?.item?.id,doctors)
  g.interact()
  advance(g,1.25)
  assert(g.space.open.has(doctors))
  advance(g,1.5,{w:true})
  assert.equal(g.room?.id,doctors)
  assert.equal(g.room.workplace.kind,'medical')
  assert(!g.space.solid(g.p,g.y,.33))
  aimAt(g,door.p,door.y+1.2)
  advance(g,1.95,{w:true})
  assert(!g.room&&!g.space.solid(g.p,g.y,.33))
})

test('park a Motor Pool build outside the clinic, walk in, and recover both the car and the consulting room on reload',()=>{
  const {seed,point,start,nonce,data}=clinic()
  function load(saved){
    const g=new Game(start,{mode:'explore',nonce,saved})
    g.integrate(structuredClone(data))
    g.readyAtSpawn(!!saved)
    return g
  }
  let g=load()
  const door=data.doors.find(f=>f.id===doctors)
  function walk(p){
    for(let i=0;i<290&&dist(g.p,p)>.136;i++){
      g.camYaw=heading(sub(p,g.p))
      advance(g,1/60,{w:true})
    }
    advance(g,.35)
    assert(dist(g.p,p)<.26,'missed '+p+' at '+g.p)
  }
  function use(f,h){
    aimAt(g,f.p,f.y+h)
    assert.equal(g.prompt?.item?.id,f.id)
    g.interact()
    advance(g,1.85)
  }
  // Leave enough room to pass the nose of the car on the way back.
  walk(add(point,door.out,8.42))
  g.camYaw=heading(door.out.map(v=>-v))
  const code='EM1-supercar-799d12d92cb21955-255-20',order=readOrder(code)
  const {v,error}=spawnCar(g,order.variant,order.scheme,code)
  assert(v,error)
  assert(!g.space.room(v.p))
  const edge=normal(v.u)
  walk(add(g.p,edge,1.79))
  walk(add(add(v.p,edge,1.79),v.u,-.34))
  use(v,.935)
  assert.equal(g.driving,v.id)
  const delivered=v.p.slice()
  advance(g,.54,{s:true})
  advance(g,1.18,{jump:true})
  assert(dist(delivered,v.p)>.25&&g.speed<.15)
  g.interact()
  advance(g,2.18)
  assert(!g.driving&&!g.board)
  const side=Math.sign(dot(sub(g.p,v.p),edge))
  walk(add(point,edge,side*2.16))
  walk(point)
  use(door,1.24)
  walk(add(door.p,door.out,-2.63))
  assert.equal(g.room?.id,doctors)
  assert.equal(g.room.workplace.kind,'medical')
  const f=g.room.pockets.find(o=>o.role==='treatment')
  assert(f)
  const approach=add(f.p,f.out,.96)
  walk(approach)
  use(f,f.handle)
  assert(g.space.open.has(f.id))
  walk(approach)
  walk(add(f.p,f.out,-.83))
  const inside=spawnCar(g,order.variant,order.scheme,code)
  assert(inside.error&&!inside.v)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())),seed)
  g=load(saved)
  assert.equal(g.room?.id,doctors)
  assert(g.space.open.has(door.id))
  assert(g.room.pockets.some(o=>o.id===f.id)&&g.space.open.has(f.id))
  assert.deepEqual(factoryOrder(g.vehicles[v.id]),order)
  assert(dist(g.vehicles[v.id].p,v.p)<.001)
  assert(!g.space.solid(g.p,g.y,.33))
  walk(approach)
  walk(add(door.p,door.out,-2.63))
  walk(point)
  assert(!g.room)
  const car=g.vehicles[v.id]
  walk(add(point,edge,side*2.16))
  walk(add(car.p,edge,side*1.79))
  use(car,.935)
  assert.equal(g.driving,v.id)
})

test('named institutional floors without shop tenants keep their purpose above the entrance',()=>{
  for(const business of ['hospital','school','laboratory','hotel','library','townhall']){
    const shell={id:'institution',business,store:false,type:'home'}
    assert.equal(upstairsUse(shell,3),business)
  }
  assert.equal(upstairsUse({business:'museum',hall:'gallery'},2),null)
  assert.equal(upstairsUse({business:'house',type:'home'},1),null)
})
test('the five-storey Arcades medical practice fits reception, waiting and multiple consulting rooms inside the live shell',()=>{
  const {g,sector,room,door}=streamed('arcades',doctors)
  assert.equal(room.business,'doctors')
  assert.equal(room.stairs.levels,5)
  assert(Math.abs(area(room.p))>380)
  assert.ok(room.zones?.some(z=>z.role==='waiting'),'missing patient waiting area')
  assert.ok(room.zones.some(z=>z.role==='reception'))
  assert.ok(room.zones.filter(z=>z.role==='treatment'&&z.door).length>=2)
  assert.ok(room.fittings.some(f=>f.type==='bed'&&f.zone==='treatment'))
  assert.ok(room.fittings.some(f=>f.type==='desk'&&f.chair))
  assert.ok(room.fittings.some(f=>f.type==='washbasin'))
  assert.ok(room.fittings.some(f=>f.type==='armchair'||f.type==='couch'))
  assert.ok(room.switch&&room.luminaires.length>=8)
  assert.equal(room.display.item,'firstbox')
  assert(sector.containers.some(f=>f.id===room.id+'/shelf'&&f.counter))
  const systems=new Set()
  for(let i=0;i<room.stairs.levels;i++){
    const r=g.space.level(room,i)
    assert.equal(r.layout,'clinic')
    systems.add(r.workplace.system)
    accessible(r,i?r.door:add(r.door,door.out,-.87))
    assert(r.zones.some(z=>z.role==='treatment'))
    const before=structuredClone(r)
    const m=roomBatch(r),street=roomBatch(r,false,undefined,0,undefined,{coarse:true})
    assert(m.indices.length>2*street.indices.length)
    assert(m.data.every(Number.isFinite)&&m.indices.every(x=>x<m.data.length/STRIDE))
    assert.deepEqual(m,roomBatch(before))
    assert.deepEqual(r,before)
  }
  assert(systems.size>=2)
})
function shop(business,seed=6,width=16,depth=18,yaw=.13,campus){
  const o=[1440422.52,-1300871.75],u=[Math.cos(yaw),Math.sin(yaw)],out=normal(u).map(v=>-v)
  const q=basis(o,u),w=width/2,p=[q(-w,0),q(w,0),q(w,depth),q(-w,depth)]
  if(seed%2)p.reverse()
  const xs=p.map(a=>a[0]),zs=p.map(a=>a[1])
  const room={id:'shop/'+seed,p,y:16.22,door:o,u,type:'home',store:!campus,campus,business,
    box:[Math.min(...xs),Math.min(...zs),Math.max(...xs),Math.max(...zs)]}
  const tile={seed:772,fixtures:[],containers:[],obstacle(){},loot(id){this.containers.push(id)}}
  planRoom(tile,room,room,{u,out,p:o,w:width,wall:seed%2?2:0})
  return {room,tile,entry:q(0,.87)}
}

const trades=[
  ['post_office','service','counter'],['bank','service','counter'],
  ['doctors','treatment','bed'],['pharmacy','dispensary','shelf'],['dentist','treatment','bed'],
  ['grocery','stock','market'],['bakery','prep','displayCase'],['butcher','prep','bench'],
  ['cafe','seating','kitchen'],['restaurant','prep','table'],['pub','bar','counter'],
  ['school','teaching','pupilDesk'],['library','reading','bookcase'],
  ['laboratory','laboratory','bench','research'],['sports_centre','changing','wardrobe','pavilion'],
  ['garage','repair','bench'],['hardware','repair','industrial'],['electronics','repair','desk'],
  ['tailor','fitting','clothing'],['hairdresser','styling','barber'],['hotel','bedroom','bed'],
  ['gift','display','displayCase'],['florist','garden','plant'],['station','waiting','counter'],
  ['townhall','service','desk'],['farm','storage','rack']
]

test('street businesses and campus rooms have fitted equipment, a powered room and a separate low-detail mesh',()=>{
  for(const [business,role,type,campus] of trades){
    const {room:r,tile,entry}=shop(business,6,16,18,.213,campus)
    assert(r.zones?.some(z=>z.role===role),business+' missing '+role)
    assert(r.fittings.some(f=>f.type===type),business+' missing '+type)
    if(business==='post_office'||business==='bank')assert.equal(r.layout,business)
    assert(r.luminaires?.length&&r.switch,business+' missing power')
    assert.equal(tile.containers[0],r.id+'/shelf')
    assert.equal(tile.containers.length,new Set(tile.containers).size)
    assert(r.fittings.every(f=>!f.model),business+' still needs a separate scenery instance')
    accessible(r,entry)
    const full=roomBatch(r),coarse=roomBatch(r,false,undefined,0,undefined,{coarse:true})
    assert(full.indices.length>coarse.indices.length,business)
    assert(full.indices.length<3*65000,business+' room mesh')
    assert(coarse.indices.length<3*10500,business+' street mesh')
    assert(full.data.every(Number.isFinite)&&full.indices.every(i=>i>=0&&i<full.data.length/STRIDE),business)
  }
})

test('shopping depletes the goods on the correct rail, grocery bay or dispensary shelf',()=>{
  for(const [business,type] of [['tailor','clothing'],['grocery','market'],['pharmacy','shelf']]){
    const {room,tile}=shop(business)
    const f=room.fittings.find(f=>f.type===type)
    const id=room.stockKeys[f.stock]
    assert(tile.containers.includes(id),business)
    const cache={}
    const full=roomStock(room,cache)
    const count=state=>roomBatch(room,false,undefined,0,state).indices.length
    cache[id]={soap:2}
    const visited=roomStock(room,cache,full)
    assert.equal(visited[f.stock],1)
    cache[id]={}
    const empty=roomStock(room,cache,visited)
    assert.equal(empty[f.stock],2)
    assert(count(full)>count(empty),business+' should show fewer goods')
    assert.equal(full[f.stock],0)
    assert.equal(empty.filter(Boolean).length,1)
    assert.deepEqual(roomStock(room,JSON.parse(JSON.stringify(cache))),empty)
  }
})

function target(g,r,p,item){
  assert(item&&p,r.id+' fixture and clear approach')
  g.p=p;g.y=r.y;g.room=g.space.room(p,r.y)
  assert.equal(g.room?.id,r.id)
  assert(!g.space.solid(p,r.y,.32),r.id+' blocked')
  aimAt(g,item.p,item.y)
  assert.equal(g.prompt?.item?.id,item.id,r.id+' aiming at '+item.name+' got '+g.prompt?.label)
}

test('an upstairs bakery with no reachable exterior wall has an operable switch on the stair newel',()=>{
  const {g,room:base}=streamed('spice','p1/871/91/be9m08f~abbbb/lot2-2')
  const r=g.space.level(base,1),grid=accessible(r,r.door)
  assert.equal(r.business,'bakery')
  assert.ok(r.switch?.newel)
  target(g,r,grid.approach(r.switch),r.fixtures.find(f=>f.type==='switch'))
  g.interact()
  assert(g.unlit[r.id]&&!g.unlit[base.id])
})

test('the live clinic lets the player check in, sit and stand, fill a bottle, change lights and sleep upstairs',()=>{
  const {g,room:r,sector,door}=streamed('arcades',doctors)
  const grid=accessible(r,add(r.door,door.out,-.87))
  const fixture=type=>sector.fixtures.find(f=>f.room===r.id&&f.type===type)
  const counter=sector.containers.find(c=>c.id===r.id+'/shelf')
  target(g,r,grid.approach(r.fittings.find(f=>f.counter)),counter)
  assert(g.prompt.action==='exchange'||g.prompt.action==='search')
  const staff=sector.fixtures.find(f=>f.room===r.id&&f.type==='seat'&&f.place==='desk')
  assert(staff,r.id+' missing staff chair')
  target(g,r,staff.stand,staff)
  const chair=sector.fixtures.find(f=>f.room===r.id&&f.type==='seat'&&!f.stand)
  assert(chair,r.id+' missing waiting-room seat')
  target(g,r,grid.approach(r.fittings.find(f=>f.p===chair.p)),chair)
  g.interact()
  advance(g,2.6)
  assert.equal(g.seat?.phase,'idle')
  g.interact()
  advance(g,1.2)
  assert(!g.seat&&!g.space.solid(g.p,r.y,.33))
  g.bag={empty:1};g.reindex()
  target(g,r,grid.approach(r.fittings.find(f=>f.type==='washbasin')),fixture('water'))
  g.interact()
  assert(!g.bag.empty)
  target(g,r,grid.approach(r.switch),fixture('switch'))
  g.interact()
  assert(g.unlit[r.id])
  const dark=roomBatch(r,false,undefined,0,undefined,{dark:true})
  for(let i=8;i<dark.data.length;i+=STRIDE)assert(dark.data[i]!==T.light&&dark.data[i]!==T.tube)
  const snapshot=structuredClone(g.snapshot())
  const next=new Game({seed:g.seed,p:g.p,town:g.town,centre:g.centre,yaw:g.yaw},{saved:snapshot})
  assert(next.unlit[r.id]&&!next.unlit[r.id+'/level/1'])
  const upper=g.space.level(r,1)
  const walk=accessible(upper,upper.door)
  target(g,upper,walk.approach(upper.fittings.find(f=>f.type==='bed')),upper.fixtures.find(f=>f.type==='bed'))
  const start=g.clock
  g.interact()
  assert.equal(g.clock,start+240)
})

test('a café kitchen behind a partition has independently reachable water and cooking controls',()=>{
  const {g,room:r,door,sector}=streamed('arcades','p0/0/0/ward/2t~bbaabb/lot2-1','survival')
  assert.equal(r.business,'cafe')
  assert(r.zones.some(z=>z.role==='prep'&&z.door))
  const grid=accessible(r,add(r.door,door.out,-.87))
  const unit=r.fittings.find(f=>f.type==='kitchen')
  const fixture=type=>sector.fixtures.find(f=>f.room===r.id&&f.type===type)
  g.bag={empty:1,water:1,beans:2,rice:1,herbs:3,dirty:1};g.reindex()
  target(g,r,grid.approach(unit,unit.sink),fixture('water'))
  g.interact()
  assert(!g.bag.empty)
  let group
  g.onPanel=(name,opts)=>{group=opts.group}
  target(g,r,grid.approach(unit,unit.hob),fixture('stove'))
  g.interact()
  assert.equal(group,'Cooking')
  g.craft('stew')
  assert.equal(g.bag.stew,2)
})

test('small and tapered shops keep their principal equipment when the longest wall is glazed or behind a stair',()=>{
  const cases=[
    ['spice','p1/871/91/be9m08f~abba/lot1-2','pharmacy',1,['shelf']],
    ['centre','p1/871/91/b1uziw1j~aaabb/lot5-6','greengrocer',0,['market']],
    ['greenway','p0/65/-189/bgjuu6x~ababa/lot1-2','bicycle',1,['bench']],
    ['greenway','p0/65/-189/bgjuu6x~ababa/lot0-3','florist',0,['table','bench']],
    ['porcelain','p0/-102/16/b1x6qll8~bbababbbaa/lot1-3','cafe',0,['kitchen','kitchenette','sinkUnit']]
  ]
  for(const [card,id,business,level,essential] of cases){
    const {g,room,door}=streamed(card,id)
    const r=g.space.level(room,level)
    assert.equal(r.business,business)
    assert(r.fittings.some(f=>essential.includes(f.type)),card+' '+business+' floor '+level)
    accessible(r,level?r.door:add(r.door,door.out,-.87))
    assert(r.switch)
    assert(r.luminaires.length,card+' '+business+' unlit')
  }
})

test('a run of wide shop windows still permits separate guest rooms and full-sized classrooms',()=>{
  for(const n of [3,4,7,14]){
    const {room:r,door}=findRoom(n,'hotel')
    const rooms=r.zones.filter(z=>z.role==='bedroom'&&z.door)
    assert(rooms.length>=2,'missing suites at '+n)
    accessible(r,add(r.door,door.out,-.87))
    for(const z of rooms){
      const wall=r.walls[z.wall]
      for(const hand of [-1,1]){
        const p=add(z.p,z.u,hand*(z.w-.105)/2)
        const x=(p[0]-wall.a[0])*wall.u[0]+(p[1]-wall.a[1])*wall.u[1]
        for(const cut of wall.holes)assert(Math.abs(x-cut.x)>cut.w/2+.052,'wall through a window')
      }
    }
    const classroom=findRoom(n,'school').room
    assert(classroom.fittings.filter(f=>f.type==='pupilDesk').length>=8,'empty classroom at '+n)
  }
})

test('repeatable live scene benchmarks identify the exact occupied floor, reject a blocked camera and respect manual input',()=>{
  const {g}=streamed('arcades',doctors)
  assert(!interiorRun('unknown'))
  assert.throws(()=>positionInterior(g,'clinic'),/benchmark/i)
  g.benchmark=true
  for(const [key,business] of [['clinic','doctors'],['cafe','cafe'],['tailor','clothes']]){
    const start=interiorRun(key)
    assert.deepEqual([start.mode,start.benchmark,start.seed],['explore',true,g.seed])
    positionInterior(g,key)
    assert.equal(g.room.business,business)
    assert.equal(g.room.id,g.interiorTest.id)
    assert(!g.space.solid(g.p,g.y,.36))
    const run=new PerformanceTrace(4700,true)
    benchmarkCamera(g,run,0)
    const initial=g.camYaw
    benchmarkCamera(g,run,2.5)
    assert(Math.abs(g.camYaw-initial-1.25)<.00001)
    run.manualLook=true
    benchmarkCamera(g,run,5)
    assert(Math.abs(g.camYaw-initial-1.25)<.00001)
    run.manualLook=false
    const mock={frameMs:10,simulationMs:.5,drawMs:2.3,hudMs:.1,streamingMs:.4,
      resolution:'1920 × 1080',quality:'High',living:0,pursuing:0}
    run.frames=Array.from({length:2000},(_,i)=>({...mock,atMs:i*10}))
    const report=run.report(g,{ready:4000,first:25})
    assert.equal(report.status,'Unattended')
    assert.equal(report.interior.id,g.room.id)
    assert.equal(report.details.Fittings,g.room.fittings.length)
    assert.equal(report.details['Draw submission p95'],'2.3 ms')
    assert(!Object.hasOwn(report.details,'Minimum pursuing'))
    g.room=null
    benchmarkCamera(g,run,13)
    assert(run.flags.has('Left reference room'))
  }
  g.space.solid=()=>true
  assert.throws(()=>positionInterior(g,'clinic'),/blocked/i)
})
