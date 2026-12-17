import assert from 'node:assert/strict'
import test from 'node:test'
import {Scene,MeshBasicMaterial} from 'three'
import {View} from '../src/renderer.js'
import {stairMesh} from '../src/stairs.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {speak} from '../src/company.js'
import {floorDestination} from '../src/floor-path.js'
import {add,dist,heading,sub,tile,tileAt,unit} from '../src/geo.js'
import {interiorRun,positionInterior,positionVisit,visitRun} from '../src/benchmark-camera.js'
import {stairVisits} from '../src/stair-visits.js'
import {local,route,flightList,onStair} from '../src/stair-frame.js'
import {advance,aimAt} from './fixture.mjs'

const sectors=new Map()
function atAddress(key,saved,benchmark=false){
  const {seed,point,id,p}=stairVisits.get(key)
  const g=new Game({seed,p:point.slice(),yaw:0},{mode:'explore',nonce:47,saved,benchmark})
  const name=seed+'/'+tileAt(point)
  let scene=sectors.get(name)
  if(!scene){
    const land=new Land(new World(seed)),d=land.generate(...point.map(tile),0)
    const {stairs:s}=d.rooms.find(r=>r.id===id)
    const tiles=new Map([[d.key,d]])
    for(const t of [p,...route(s,1),...route(s,1,1)]){
      if(!tiles.has(tileAt(t)))tiles.set(tileAt(t),land.generate(...t.map(tile),0))
    }
    scene=[...tiles.values()]
    sectors.set(name,scene)
  }
  for(const d of scene)g.integrate(structuredClone(d))
  g.readyAtSpawn(!!saved)
  if(!saved){
    if(benchmark)positionInterior(g,key)
    else positionVisit(g,key)
  }
  return g
}

test('stair visits and timings enter real building addresses with an unobstructed player capsule',()=>{
  const seen=new Set()
  for(const [key,a] of stairVisits){
    const go=visitRun(key),time=interiorRun(key)
    assert.equal(go.seed,time.seed)
    assert.deepEqual(go.point,time.point)
    assert(!go.benchmark&&time.benchmark)
    assert.equal(go.mode,'explore')
    const g=atAddress(key,undefined,!seen.has(a.stair))
    seen.add(a.stair)
    assert.equal(g.room?.stairs?.kind,a.stair,key)
    assert.equal(g.room.level||0,a.level,key)
    assert.equal(g.space.solid(g.p,g.y,.33),false,key)
    assert(dist(g.p,a.p)<.001)
  }
  assert.equal(seen.size,6)
})

function walk(g,goal,rate,why,observe){
  const s=g.room.stairs
  for(let k=0;k<rate*4;k++){
    if(dist(g.p,goal)<Math.max(.072,1.98/rate))return
    g.camYaw=heading(sub(goal,g.p))
    const last=g.y
    advance(g,1/rate,{w:true},rate)
    assert(Math.abs(g.y-last)<.18,why+' unexpected level jump at '+local(s,g.p))
    assert.notEqual(g.prompt?.action,'stairs')
    observe?.(g)
  }
  assert.fail(why+' stopped at '+local(s,g.p)+' going to '+local(s,goal))
}

function place(g,p,y){
  g.p=p.slice();g.y=y
  g.velocity=[0,0]
  g.updateContext()
  assert(!g.space.solid(g.p,g.y,.32))
}

for(const [name,rate] of [['timber',24],['well',60],['case',144],['wind',60],['elbow',30],['fork',60]]){
  test('manual climb, save, reverse and walk back down at '+rate+' Hz in '+name,()=>{
    const key='stair-'+name
    const g=atAddress(key),s=g.room.stairs
    for(const side of s.kind==='fork'?[-1,1]:[-1]){
      const path=route(s,1,side)
      place(g,path[0],s.y)
      let saved
      for(const p of path.slice(1))walk(g,p,rate,name,g=>{
        if(!saved&&g.y>s.y+.317*s.rise)saved={state:structuredClone(g.snapshot()),p:g.p.slice(),y:g.y}
      })
      advance(g,.18,{},rate)
      assert.equal(g.room?.level,1)
      assert(Math.abs(g.y-s.y-s.rise)<.01)
      assert(saved)
      const mid=atAddress(key,saved.state)
      assert(Math.abs(mid.y-saved.y)<.098&&dist(mid.p,saved.p)<.02,name+' resume')
      for(const p of route(s,-1,side))walk(g,p,rate,name+' descent')
      advance(g,.18,{},rate)
      assert(Math.abs(g.y-s.y)<.01)
      assert.equal(g.room?.level||0,0)
      if(s.bay){
        const f=flightList(s).find(j=>j.base+j.rise===s.rise)
        const home=onStair(f,f.run+.682,0)
        place(g,home,s.y)
        walk(g,onStair(f,f.run-s.bay*.54,0),rate,name+' below')
        assert(Math.abs(g.y-s.y)<.01)
        walk(g,home,rate,name+' leaving bay')
      }
    }
  })
}

test('the stair console and the clinical first-aid box are reachable containers in play',()=>{
  for(const name of ['timber','clinic']){
    const g=atAddress('stair-'+name),r=g.room
    const storage=r.stairStore
    assert(storage,name+' store')
    const target=g.space.get(r.center)?.containers.find(x=>x.id===storage.id)||r.containers?.find(x=>x.id===storage.id)
    assert(target,name+' container')
    place(g,storage.stand,r.y)
    aimAt(g,target.p,target.y)
    assert.equal(g.prompt?.item?.id,storage.id)
    let opened
    g.onPanel=(key,options)=>{opened={key,options}}
    g.interact()
    assert.equal(g.interaction?.obj?.id,storage.id)
    assert(!opened)
    advance(g,1.48)
    assert.equal(opened?.key,'loot',name)
    assert.equal(opened.options.id,storage.id)
    assert(g.cache[storage.id])
  }
})

const cases=['timber','well','case','wind','elbow','fork']
for(const name of cases){
  test('an indoor pursuer walks up and down the '+name+' route without a teleport',()=>{
    const g=atAddress('stair-'+name),r=g.room,s=r.stairs
    for(const sign of [1,-1]){
      const path=route(s,sign),top=s.y+s.rise
      const z={p:path[0],floorY:sign===1?s.y:top}
      place(g,path.at(-1),sign===1?top:s.y)
      let peak=0
      for(let i=0;i<540;i++){
        const q=floorDestination(g,z,r,r,g.p)
        assert(q,name+' lost target '+local(s,z.p))
        const delta=unit(sub(q,z.p)).map(k=>k*Math.min(.047,dist(z.p,q)))
        const p=g.space.move(z.p,delta,z.floorY,.315,1.66)
        const h=g.space.ground(p,z.floorY)
        assert(Math.abs(z.floorY-h)<.104,name+' sudden height '+h)
        z.p=p;z.floorY=h
        peak=Math.max(peak,Math.abs(h-(sign===1?s.y:top)))
        if(Math.abs(g.y-h)<.084&&dist(g.p,p)<.244)break
      }
      assert(Math.abs(g.y-z.floorY)<.084&&dist(g.p,z.p)<.244,
        [name,sign,local(s,z.p),z.flight?.i,peak].join(' '))
    }
  })

  test('a following survivor stays with the player on the '+name+' route',()=>{
    const g=atAddress('stair-'+name),s=g.room.stairs
    const a=g.partner,path=route(s,1)
    place(g,path[0],s.y)
    a.p=add(path[0],unit(sub(path[0],path[1])),.742)
    a.y=s.y;a.yaw=g.yaw=heading(sub(path[1],path[0]))
    assert(!g.space.solid(a.p,a.y,.322),name+' companion entrance')
    assert(speak(g,'join'))
    for(const sign of [1,-1]){
      for(const q of route(s,sign).slice(1))walk(g,q,30,name+' with companion')
      advance(g,8,{},30)
      assert(Math.abs(g.y-a.y)<.28&&dist(g.p,a.p)<1.77,
        [name,sign,local(s,g.p),local(s,a.p),g.y-a.y].join(' '))
    }
  })
}

test('successive returns reach the third storey, then ground again, with continuous player input',()=>{
  const g=atAddress('stair-timber'),s=g.room.stairs
  assert(s.levels>=3)
  place(g,route(s,1)[0],s.y)
  for(const [direction,landing] of [[1,1],[1,2],[-1,1],[-1,0]]){
    for(const q of route(s,direction))walk(g,q,60,'landing '+landing)
    advance(g,.24)
    assert.equal(g.room?.level||0,landing)
    assert(Math.abs(g.y-s.y-s.rise*landing)<.02)
  }
})

test('the stair panes share a transparent pass per floor, follow the room and release their buffers',()=>{
  const g=atAddress('stair-floating'),room=g.room
  const scene=new Scene(),glass=new MeshBasicMaterial({transparent:true,depthWrite:false})
  const tile=g.space.get(room.center)
  const view=Object.assign(Object.create(View.prototype),{
    origin:tile.origin,quality:2,count:1,scene,interiors:new Map(),flightFloors:new WeakMap(),stairMat:glass,
    tiles:new Map([[tile.key,{d:{rooms:[room]},group:{visible:true}}]])
  })
  assert.equal(view.roomDetails(g,[]),room)
  const entry=view.interiors.get(room)
  const sheets=entry.mesh.children.filter(m=>m.material===glass)
  assert.equal(sheets.length,1)
  const [sheet]=sheets
  assert(sheet.geometry.attributes.position.count>=12)
  const data=sheet.geometry.attributes.position.data.array
  for(let i=8;i<data.length;i+=STRIDE)assert.equal(data[i],T.stairGlass)
  const opaque=entry.mesh.geometry.attributes.position.data.array
  for(let i=8;i<opaque.length;i+=STRIDE)assert.notEqual(opaque[i],T.stairGlass)
  let freed=0
  sheet.geometry.addEventListener('dispose',()=>freed++)
  view.count++
  view.roomDetails(g,[])
  assert(view.interiors.get(room)===entry)
  assert.equal(freed,0)
  g.room=null
  g.p=add(g.p,[1,0],350)
  view.tiles.clear()
  g.time+=3.8
  view.count++
  view.roomDetails(g,[])
  assert.equal(view.interiors.has(room),false)
  assert.equal(freed,1)
  glass.dispose()
})

test('step chest carcasses sit behind the risers and never share their drawing plane',()=>{
  const g=atAddress('stair-chest'),r=g.room,s=r.stairs
  assert(s.design.chest)
  const m=new Batch(s.p)
  stairMesh(m,r)
  const {data,indices}=m.bake(),a=s.run/s.steps,b=s.rise/s.steps
  let sample=0
  for(let i=0;i<indices.length;i+=3){
    const keys=[indices[i],indices[i+1],indices[i+2]].map(v=>v*STRIDE)
    const p=keys.map(j=>data[j]*s.u[0]+data[j+2]*s.u[1])
    if(Math.max(...p)-Math.min(...p)>.0001)continue
    const iStep=Math.round(p[0]/a)
    if(iStep>=s.steps)continue
    const z=keys.map(j=>data[j]*s.v[0]+data[j+2]*s.v[1])
    const y=keys.map(j=>data[j+1]-s.y-iStep*b)
    if(Math.min(...z)<s.half-.061&&data[keys[0]+8]===T.wood&&Math.max(...y)>.008){
      assert(!(iStep*a-p[0]>=0&&iStep*a-p[0]<.012),'drawer side proud of riser '+iStep)
    }
    if(Math.abs(iStep*a-p[0])>.0004||Math.min(...z)>s.half*.51||Math.max(...z)<-s.half*.51)continue
    if(Math.max(...y)<.018||Math.min(...y)>b-.066)continue
    // Compare the number of front faces as well as the material so
    // switching the cabinet to the same oak cannot conceal a duplicate.
    assert.notEqual(data[keys[0]+8],T.wood,'cabinet flush with riser '+iStep)
    sample++
  }
  assert.equal(sample,s.steps*2)
})

test('an open steel flight stands on posts and diagonal braces without a solid wall in the rear bay',()=>{
  const g=atAddress('stair-mill'),s=g.room.stairs
  assert.equal(s.design.frame,'steel')
  const m=new Batch(s.p)
  stairMesh(m,g.room)
  const {data,indices}=m.bake()
  let braces=0
  for(let i=0;i<indices.length;i+=3){
    const k=[indices[i],indices[i+1],indices[i+2]].map(v=>v*STRIDE)
    const x=k.map(j=>data[j]*s.u[0]+data[j+2]*s.u[1]-s.run+s.bay)
    if(x.some(v=>Math.abs(v)>.155))continue
    const z=k.map(j=>data[j]*s.v[0]+data[j+2]*s.v[1])
    const h=k.map(j=>data[j+1]-s.y)
    if(Math.max(...z)-Math.min(...z)<s.half||Math.max(...h)-Math.min(...h)<.74)continue
    assert(k.some(j=>Math.abs(data[j+4])>.009),'opaque wall under a steel stair')
    braces++
  }
  assert(braces>=6)
})
