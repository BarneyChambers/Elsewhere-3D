import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land,transferList} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {GRID,SIZE,HALF,add,centerBox,dist,dot,heading,lerp,normal,sub,surface,tile,unit} from '../src/geo.js'
import {depthAt,immersion} from '../src/swim.js'
import {riverCamera} from '../src/river-bridges.js'
import {riverDatum} from '../src/riverbed.js'
import {world as simulation,input} from './fixture.mjs'
import {ground} from '../src/renderer.js'
import {T} from '../src/mesh.js'
import {suspension,vehicleFit} from '../src/vehicle-surface.js'

function reach(seed,p,id){
  const world=new World(seed),land=new Land(world),space=new Space()
  const f=world.query(centerBox(p,16),19).find(f=>f.id===id)
  const path=structuredClone(f.p)
  const load=q=>{
    if(!space.get(q))space.add(land.generate(...q.map(tile),0))
    return space.get(q)
  }
  const d=load(p)
  assert.deepEqual(f.p,path)
  assert(d.features.some(g=>g.id===id&&g.tags.bridge))
  return {world,space,load,path,d}
}
const cross=[-1163.96,-852.8],id='p0/-1/0~p0/0/0:188/bridge/933210'
test('open water reuses the terrain grid and only the shoreline needs a second face',()=>{
  const count=(GRID+1)**2,heights=new Float32Array(count).fill(9),riverDepth=new Float32Array(count).fill(2)
  const open=ground({heights,riverDepth})
  assert.equal(open.attributes.position.count,count)
  assert.equal(open.index.count,GRID*GRID*6)
  assert.equal(open.attributes.position.getY(0),11)
  assert.equal(open.attributes.surfaceData.getX(0),T.water)
  assert.equal(heights[0],9)
  open.dispose()
  riverDepth[0]=-1
  const shore=ground({heights,riverDepth})
  assert.equal(shore.attributes.position.count,count+3)
  assert.equal(shore.index.count,GRID*GRID*6+3)
  for(let i=0;i<shore.index.count;i+=3){
    const wet=[0,1,2].map(j=>shore.attributes.surfaceData.getX(shore.index.getX(i+j))===T.water)
    assert(wet.every(Boolean)||!wet.some(Boolean))
  }
  shore.dispose()
})

test('Northwick Road carries tyres and footsteps over a flowing channel with a separate riverbed',()=>{
  const {world,space,load,path,d}=reach('Halcyon',cross,id)
  const [a,b]=path,u=unit(sub(b,a)),v=normal(u),length=dist(a,b)
  const deck=space.height(cross),level=space.height(cross,deck-4)
  const bed=surface(d.heights,d.origin,...cross)
  assert(deck-level>2.8&&level-bed>3.1,'both air and water have depth')
  assert.equal(space.water(cross),false)
  assert.equal(space.water(cross,level),true)
  assert.equal(depthAt(space,cross,level-.89),1)
  assert.equal(depthAt(space,cross,deck),0)
  assert.equal(space.solid(cross,level-.89,.3,1.68),false)
  assert.equal(space.solid(cross,deck,.3,1.68),false)
  assert.equal(d.shore[(Math.round(cross[1]-d.origin[1])+HALF)*SIZE+Math.round(cross[0]-d.origin[0])+HALF],0)
  assert(transferList(d).includes(d.riverDepth.buffer))
  assert(transferList(d).includes(d.riverFlow.buffer))
  assert.equal(riverDatum(space,cross),level)
  const mesh=ground(d),pos=mesh.attributes.position,tag=mesh.attributes.surfaceData
  const stations=world.riverProfile(world.watercourseAt(...cross).id).points
  const station=stations.reduce((a,q,i)=>dist(q.p,cross)<dist(stations[a].p,cross)?i:a,0)
  const flow=unit(sub(stations[station+1].p,stations[station-1].p))
  let wet=0,road=0,stream=0
  for(let i=0;i<pos.count;i++){
    if(tag.getX(i)===T.asphalt){
      road++
      assert(pos.getY(i)>level)
    }
    if(tag.getX(i)!==T.water)continue
    wet++
    assert(pos.getY(i)<=mesh.boundingBox.max.y&&pos.getY(i)>=mesh.boundingBox.min.y)
    if(dist(cross,add(d.origin,[pos.getX(i),pos.getZ(i)]))<4){
      const c=tag.getY(i)
      assert(dot(flow,[((c>>8)&255)/127.5-1,(c&255)/127.5-1])>.98)
      stream++
    }
  }
  assert(road>4&&stream>2)
  assert(wet>100&&wet<(GRID+1)**2,'water posts only span the channel')
  assert(mesh.index.array.every(i=>i<pos.count))
  mesh.dispose()
  assert(world.watercourseAt(...cross).bankDistance<-31)
  for(const side of [-1,1]){
    let y
    for(let x=-7;x<length+7;x+=.5){
      const p=add(add(a,u,x),v,1.1*side)
      load(p)
      const h=space.height(p,y)
      if(y!=null)assert(Math.abs(h-y)<.13,'approach step at '+x)
      assert(!space.water(p,h),'wet lane at '+x)
      const car={p,y:h,u}
      suspension(space,car,vehicleFit[0])
      assert(Math.abs(car.bank)<.084&&Math.abs(car.pitch)<.16,'tyre contact at '+x)
      y=h
    }
  }
  let seams=0
  for(const d of space.sectors.values())for(const axis of [[1,0],[0,1]]){
    const e=space.get(add(d.origin,axis,SIZE))
    if(!e)continue
    for(let i=0;i<=GRID;i++){
      const j=axis[0]?i*(GRID+1):i,k=j+GRID*(axis[0]?1:GRID+1)
      assert.equal(d.heights[k],e.heights[j])
      assert.equal(d.riverDepth?.[k]||0,e.riverDepth?.[j]||0)
      if(d.riverDepth?.[k]>0)seams++
    }
  }
  assert(seams>8)
  // Walk the real displacement solver under both rails and check the
  // overhead camera limit from the surface of the water.
  const start=add(cross,flow,-12),swimmer={space,p:start,y:level-.89,swimming:true,immersion:1,damp:1}
  for(let i=0;i<150;i++){
    load(add(swimmer.p,flow,.16))
    swimmer.p=space.move(swimmer.p,add([0,0],flow,.16),swimmer.y)
    swimmer.y=immersion(swimmer,1/30)
    assert(swimmer.swimming)
    assert(Math.abs(swimmer.y-level+.89)<.15)
  }
  assert(dist(swimmer.p,start)>23.9)
  const dy=4.6,y=level+.34
  const t=riverCamera(space,cross,y,add(cross,flow,2),dy,1)
  assert(t>.3&&y+dy*t<=deck-d.crossings.find(s=>s.id===id).slab-.18)
  assert.equal(riverCamera(space,cross,deck+1.2,add(cross,flow,2),dy,1),1)
  // Exercise the real engine, road contact, suspension and collision
  // integration in both directions at unequal frame rates.
  for(const hz of [30,144]){
    const g=simulation({mode:'explore'}),dir=hz===30?u:sub([0,0],u),yaw=heading(dir)
    const start=add(add(hz===30?a:b,dir,-7),normal(dir),1.15)
    const car={id:'test',p:start.slice(),y:space.height(start),u:dir.slice(),yaw,model:0,v:13,hp:100,fuel:95,modified:true}
    g.space=space;g.p=start;g.y=car.y;g.camYaw=g.yaw=yaw
    g.vehicles.test=car;g.driving=car.id;g.reindex()
    const keys={...input,w:true}
    for(let i=0;i<hz*14&&dot(sub(car.p,start),dir)<length+11;i++){
      g.time+=1/hz;g.tick++;g.motor(keys,1/hz)
      assert(!space.water(car.p,car.y)&&car.supported.some(Boolean))
    }
    assert(dot(sub(car.p,start),dir)>length+10&&car.hp===100)
  }
})

test('a rural crossing keeps its sloping banks exposed and wading makes a continuous transition to swimming',()=>{
  const p=[36460.36,-3826.91],id='p0/0/0~p0/1/0:143/bridge/303838'
  const {world,space,load,path}=reach('Ember-Field',p,id)
  const deck=space.height(p),water=space.height(p,deck-3)
  assert(deck-water>2.1)
  const f=world.riverProfile(world.watercourseAt(...p).id)
  const i=f.points.reduce((a,q,i)=>dist(q.p,p)<dist(f.points[a].p,p)?i:a,0)
  const edge=f.points[i+2],u=unit(sub(f.points[i+3].p,f.points[i+1].p))
  const q=edge.p,v=normal(u)
  load(q)
  assert(space.water(q))
  const level=space.height(q)
  for(const sign of [-1,1]){
    const samples=[]
    for(let n=0;n<edge.width*.5+8;n+=.25){
      const x=add(q,v,n*sign)
      load(x)
      samples.push({depth:depthAt(space,x),h:space.height(x)})
    }
    assert(samples[0].depth>.8)
    assert(samples.some(a=>a.depth>.08&&a.depth<.7))
    assert(samples.at(-1).depth===0&&samples.at(-1).h>level+1.15)
    for(let j=1;j<samples.length;j++)assert(Math.abs(samples[j].h-samples[j-1].h)<.24)
  }
  for(let i=1;i<path.length;i++)for(let j=0;j<=30;j++){
    const q=lerp(path[i-1],path[i],j/30)
    load(q)
    assert(!space.water(q))
  }
})

test('a side street joining a bridge midstream has a continuous lane, an open junction and water underneath',()=>{
  const p=[14073.9,-5624.73],id='p0/0/0/ward/99~b/s/bridge/337134'
  const {space,d,load}=reach('Marigold',p,id)
  const road=d.crossings.find(s=>s.id==='p0/0/0/ward/99~babbabba/s/part/0')
  assert(road?.openEnds)
  const [a,b]=road.structure.path,u=unit(sub(b,a))
  const deck=space.height(a),water=riverDatum(space,a)
  assert(deck-water>2.5)
  assert.equal(space.water(a,water),true)
  const walker=space.move(a,add([0,0],u,12),deck)
  assert(dist(a,walker)>11.9,'no rail across the turn')
  let y=deck
  for(let i=0;i<12;i+=.3){
    const q=add(a,u,i)
    load(q)
    assert(!space.water(q,y))
    const next=space.height(q,y)
    assert(Math.abs(next-y)<.083)
    y=next
  }
})

test('adjoining dry bridge heads share the corner and ramp, including an oblique approach',()=>{
  // The two roads in each pair have different bearings and abutments.
  // One crosses the side of the other before it reaches its own slab.
  const cases=[
    ['Halcyon',[20720.11,14929.76],'ku~ab/s/bridge/404696',1],
    ['Halcyon',[-15976.65,-6302.23],'cz~bbbba/s/bridge/1626',0],
    // These junctions lie one station back from the dry bearing.
    ['Ember-Field',[8459.26,2682.5],'4p~abbba/s/bridge/470904',1],
    ['Candlewick',[7186.29,-14393.71],'ea~bab/s/bridge/107201',0],
  ]
  for(const [seed,p,suffix,end] of cases){
    const road='p0/0/0/ward/'+suffix
    const {space,d,load,path}=reach(seed,p,road)
    const a=path.at(-end),u=unit(sub(path.at(end?-2:1),a)),v=normal(u)
    const s=d.crossings.find(s=>s.id===road)
    assert(!(s.openEnds&(1<<end)))
    for(const offset of [0,-1.65,1.65]){
      let y
      for(let i=-32;i<=32;i++){
        const q=add(add(a,u,i*.25),v,offset)
        load(q)
        const h=space.height(q,y)
        assert(!space.water(q,h))
        if(y!=null)assert(Math.abs(h-y)<.093,`${road} at ${i*.25}, ${offset} rose by ${h-y}`)
        y=h
      }
    }
  }
})
