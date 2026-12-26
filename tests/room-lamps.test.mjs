import test from 'node:test'
import assert from 'node:assert/strict'
import {LinearFilter,Scene,Vector4} from 'three'
import {add,basis,bounds,tile} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {View} from '../src/renderer.js'
import {interiorRun,positionInterior} from '../src/benchmark-camera.js'
import {roomWalls} from '../src/interior.js'
import {RoomDaylight} from '../src/daylight/view.js'
import {area,side} from '../src/daylight/layout.js'
import {fixtureLights,LampPool} from '../src/local-lights.js'

function floor(angle=0){
  const origin=[6921633.413,-4789922.102]
  const u=[Math.cos(angle),Math.sin(angle)],q=basis(origin,u)
  const p=[q(0,0),q(8,0),q(8,8),q(0,8)]
  const room={id:'flat',p,u,y:13,center:q(4,4),door:q(2,0),salt:415,architecture:'brick',
    box:bounds(p),fittings:[],zones:[]}
  const door={x:2,w:1.43,h:2.36,b:0,door:true},window={x:6,w:1.71,h:1.43,b:.83}
  room.walls=roomWalls(room,[[door,window]])
  const g={room,p:q(4,2),y:room.y,time:1,clock:45,mode:'survival',rules:{power:1},
    space:{open:new Set(),blocked:new Set(),patches:new Map()},brokenPanes:{}}
  const view=new RoomDaylight(),slots=Array.from({length:6},()=>({lamp:null,alpha:0}))
  const lamp=(x,z,kind='fitting')=>({p:q(x,z),kind,bounds:room.box,floor:room.y,y:room.y+2.64})
  const wall=(x,w,kind)=>({type:'partition',p:q(x,4),w,u,h:2.89,d:.086,kind})
  const draw=(primary,base=origin)=>view.sync(room,g,base,false,slots,primary)
  const read=(x,z)=>{
    const plan=view.slots[0].plan,[a,b]=q(x,z)
    const cell=Math.floor((a-plan.x)/plan.step)+side*Math.floor((b-plan.z)/plan.step)
    const data=view.uniforms.lampMap.value.image.data
    return Array.from({length:7},(_,i)=>data[4*cell+4*area*(i>>2)+(i&3)])
  }
  return {q,u,origin,room,g,view,slots,lamp,wall,draw,read}
}

test('a pocket screens both the primary bulb and its side lamps on rotated floors',()=>{
  for(const angle of [0,.136,1.21,2.05,3.22,4.09,5.81]){
    const {room,g,u,q,slots,lamp,wall,draw,read,view}=floor(angle)
    room.fittings.push(wall(1.6,3.2),wall(6.4,3.2))
    room.pockets=[{id:'screen',p:q(4,4),u,w:1.6,travel:1.49}]
    slots[0].lamp=lamp(4,2)
    slots[1].lamp=lamp(4,6)
    slots[2].lamp=lamp(4,6,'stair')
    slots[3].lamp={...lamp(4,2),floor:room.y+3.1}
    slots[4].lamp=lamp(1,2,'accent')
    slots[5].lamp=lamp(4,6,'lantern')
    const primary=q(4,2),before=structuredClone(room)
    draw(primary)
    assert.deepEqual(read(4,2),[255,0,255,255,255,0,255])
    assert.deepEqual(read(4,6),[0,255,255,255,0,255,0])
    const map=view.uniforms.lampMap.value,stamp=map.version
    g.space.open.add('screen')
    draw(primary)
    assert.deepEqual(read(4,6),[255,255,255,255,0,255,255])
    assert.equal(read(7,6)[6],0,'no light beside the opening')
    assert.equal(map.version,stamp+1)
    g.space.blocked.add('screen')
    draw(primary)
    assert.deepEqual(read(4,6),[0,255,255,255,0,255,0])
    assert.deepEqual(room,before)
  }
})

test('a screen passes diffuse light while an inner court blocks the opposite wing',()=>{
  for(const angle of [.18,.719,1.97,3.9]){
    const {room,q,wall,read,draw}=floor(angle)
    room.fittings.push(wall(4,8,'shoji'))
    room.holes=[[q(3,.7),q(5,.7),q(5,3.36),q(3,3.36)]]
    draw(q(1,2))
    assert.equal(read(1,2)[6],255)
    assert.equal(read(1,6)[6],92)
    assert.equal(read(4,2)[6],0)
    assert.equal(read(7,2)[6],0)
    assert.equal(read(7,6)[6],0)
  }
})

test('only a changed fixture or moving divider updates the compact lamp map',()=>{
  const {g,room,view,draw,origin,lamp,slots,read,wall}=floor(.369)
  room.fittings.push(wall(4,8))
  const {lampMap,lampMask,daylightMap}=view.uniforms
  draw()
  assert.equal(lampMap.value,null)
  slots[5].lamp=lamp(3,2)
  draw()
  const map=lampMap.value,stamp=map.version,sky=daylightMap.value.version
  assert.equal(lampMask.value,1)
  assert.equal(map.image.data.byteLength,73728)
  assert.equal(map.minFilter,LinearFilter)
  assert.equal(map.magFilter,LinearFilter)
  assert.equal(map.generateMipmaps,false)
  assert.equal(read(3,6)[5],0)
  const window=view.slots[0].plan.items.find(c=>!c.door)
  g.space.patches.set(window.id,{})
  for(let i=0;i<45;i++){
    g.time+=1/60
    slots[5].alpha=i/45
    slots[5].lamp=lamp(3,2)
    draw(null,[origin[0]+128,origin[1]-128])
  }
  assert.equal(map.version,stamp)
  assert.equal(daylightMap.value.version,sky+1)
  slots[5].lamp=lamp(3,6)
  draw()
  assert.equal(map.version,stamp+1)
  assert.equal(read(3,6)[5],255)
  assert.equal(read(3,2)[5],0)
  g.space.open.add(room.id)
  draw()
  assert.equal(map.version,stamp+2)
  assert.equal(lampMap.value,map)
  slots[5].lamp=null
  draw()
  assert.equal(lampMask.value,0)
  assert.equal(read(3,2)[5],255)
  let disposals=0
  map.addEventListener('dispose',()=>disposals++)
  view.reset();view.reset()
  assert.equal(disposals,1)
  assert.equal(lampMap.value,null)
})

test('a paused switch and mains outage cut the correct lamps before time advances',()=>{
  const {room,g,origin,q}=floor()
  const pool=new LampPool(),vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
  room.primary={p:q(3,1),kind:'panel',h:2.81}
  room.luminaires=[room.primary,{p:q(4,1),h:1.17,ink:0x3366cc,kind:'accent'}]
  const draw=()=>{
    const fixtures=[]
    fixtureLights(fixtures,g,room)
    for(let i=0;i<6;i++)fixtures.push({kind:'lamp',p:q(21+i,0),y:room.y+3})
    pool.write(u,fixtures,g,origin)
    return pool.slots.filter((s,i)=>s.lamp?.fitting&&u.pools.value[i].w>0).map(s=>s.lamp.kind).sort()
  }
  assert.deepEqual(draw(),['accent','strip'])
  g.unlit={[room.id]:true}
  assert.deepEqual(draw(),['accent'])
  g.clock=1501
  assert.deepEqual(draw(),[])
  assert(pool.slots.every(s=>s.lamp?.kind==='lamp'))
  g.unlit={};g.clock=45
  assert.deepEqual(draw(),['accent','strip'])
})

test('lower shop displays cannot crowd out the six fittings in the occupied flat',()=>{
  const {room,g,lamp}=floor()
  const pool=new LampPool()
  const upper=Array.from({length:6},(_,i)=>({...lamp(i+1,7),fitting:true}))
  const lower=upper.map((_,i)=>({...lamp(i+1,2,'display'),floor:room.y-3.1,y:room.y-1.95}))
  pool.select([...lower,...upper],g.p,g.y,0,1,room)
  assert.equal(pool.chosen.length,6)
  assert(pool.chosen.every(l=>upper.includes(l)))
})

test('the open clinic shows the same six powered fittings on both sides of its threshold',()=>{
  const run=interiorRun('clinic'),p=run.point
  const g=new Game({seed:run.seed,p:p.slice(),yaw:0},run)
  const sector=new Land(new World(run.seed)).generate(...p.map(tile),0,'explore','coarse')
  g.integrate(sector);g.readyAtSpawn(false);positionInterior(g,'clinic')
  const clinic=g.room,door=sector.doors.find(f=>f.id===clinic.id)
  g.clock=0
  const daylight=new RoomDaylight(),pool=new LampPool()
  const view=Object.assign(Object.create(View.prototype),{
    daylight,origin:sector.origin,quality:0,count:0,scene:new Scene(),interiors:new Map(),flightFloors:new WeakMap(),
    tiles:new Map([[sector.key,{d:{rooms:[clinic]},group:{visible:true}}]])
  })
  const vectors=()=>({value:Array.from({length:6},()=>new Vector4())})
  const u={pools:vectors(),paintLight:vectors(),lampBounds:vectors(),day:{value:0}}
  const visit=distance=>{
    g.p=add(door.p,door.out,distance)
    g.y=clinic.y;g.updateContext()
    // Walk across the sill with the normal retention and fade, rather
    // than a half-second discontinuity that resets all lamp identities.
    for(let i=0;i<14;i++){
      const lamps=[]
      view.count++;g.time+=.04
      const active=view.roomDetails(g,lamps)
      const lit=active||daylight.entrance(g)
      pool.write(u,lamps,g,view.origin,lit)
      daylight.sync(active,g,view.origin,false,pool.slots,lit?.primary?.p)
    }
    return pool.slots.flatMap(({lamp},i)=>lamp?.fitting?[u.pools.value[i].toArray()]:[])
  }
  g.space.open.delete(door.id)
  assert.deepEqual(visit(.16),[])
  g.space.open.add(door.id)
  const street=visit(.16)
  assert(!g.room)
  assert.equal(street.length,6)
  assert.deepEqual(visit(-.16),street)
  assert.equal(g.room,clinic)
  assert.deepEqual(visit(.16),street)
  assert(visit(4.6).every(p=>p[3]<street[0][3]))
  assert.deepEqual(visit(5.3),[])
  g.unlit={[clinic.id]:true}
  assert.deepEqual(visit(.16),[])
  daylight.reset()
})
