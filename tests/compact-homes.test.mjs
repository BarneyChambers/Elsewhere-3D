import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {add,basis,dir,polygon,roll,tile} from '../src/geo.js'
import {insideFloor,walkingGrid,needsApproach} from '../src/floor-space.js'
import {overlap} from '../src/interior-space.js'
import {studyParcel} from '../Elsewhere/tools/fabric-lab.mjs'
import {construct} from '../tools/architecture-study.mjs'
import {drawFitting} from '../src/interior-fixtures.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {livingSpace} from '../src/garage-space.js'
import {roomBatch} from '../src/interior.js'
import {aimAt} from './fixture.mjs'

// Re-cut some short street frontages at the back or around a light well.
// Keep the original survey tags and the same facade, lighting and opening
// code used by the world worker, including large coordinates and rotation.
function alteredFloor(seed,well=false){
  const r=i=>roll(seed,1198+i)
  const depth=3+7.5*r(1),width=3.1+6*r(2),u=dir(r(3)*Math.PI*2)
  const origin=[-5464359.443657584,836366.0530256118]
  const parcel=studyParcel(seed,{use:'house',width,depth,u,origin,levels:well?3:1})
  const point=basis(origin,u),q=(x,z)=>point(width*(x-.5),depth*z)
  const ring=well?[q(0,0),q(1,0),q(1,1),q(0,1)]:
    [q(0,0),q(1,0),q(1,.58),q(.65,.58),q(.65,1),q(0,1)]
  const holes=well?[[q(.37,.45),q(.37,.71),q(.63,.71),q(.63,.45)]]:undefined
  const {id,tags}=parcel.f
  parcel.f=polygon(id,ring,tags,{holes})
  return construct(parcel)
}

test('a floor too shallow for a sleeper cannot publish part of a failed plan',()=>{
  const {room:r}=construct(studyParcel(3188,{width:6.91,depth:1.32,use:'house',levels:1}))
  assert.equal(r.layout,'unfurnished')
  assert.match(r.unsuitable,/accessible/)
  assert.deepEqual(r.zones,[])
  assert.deepEqual(r.fittings,[])
  assert(r.satchel)
})

test('a basin under glazing drops the mirrored cabinet and stays within its low envelope',()=>{
  const {room}=alteredFloor(14211,true)
  const basin=room.fittings.find(f=>f.compact&&f.type==='washbasin')
  assert(basin&&basin.h<=1.06)
  for(const h of [basin.h,1.78]){
    const mesh=new Batch(),style={ink:0x657381,spot:0x954315,trim:0xa38f81}
    assert(drawFitting(mesh,{...basin,p:[0,0],u:[1,0],h},0,style,style.trim))
    const {data}=mesh.bake()
    let mirror=false
    for(let i=0;i<data.length;i+=STRIDE){
      assert(data[i+1]<=h+.001,'basin reaches '+data[i+1]+' above '+h)
      assert(Math.abs(data[i])<=basin.w/2+.001)
      if(data[i+8]===T.glass)mirror=true
    }
    assert.equal(mirror,h>1.5)
  }
})

test('glazed courts with furniture on both jambs retain a reachable light control',()=>{
  for(const id of [14211,17523]){
    const {room:r,door}=alteredFloor(id,true)
    const grid=walkingGrid(r,add(door.p,door.out,-.87))
    assert(grid.walk(r.fittings))
    assert(r.switch&&grid.approach(r.switch),r.id+' no usable switch')
    assert(roomBatch(r).data.every(Number.isFinite))
  }
})

test('re-cut homes keep a complete fitted core with clear fronts, even with a small light well',()=>{
  for(const seed of [1970,3188,7496,7851,7941,8462,9308,10659,16676,19569,22160,254,290,1316,2588]){
    const well=seed%6===3
    const {room:r,door}=alteredFloor(seed,well)
    const grid=walkingGrid(r,add(door.p,door.out,-.87))
    assert(grid.walk(r.fittings),r.id)
    const bed=r.fittings.find(f=>f.type==='bed'||f.type==='cot')
    const wash=r.fittings.find(f=>f.basin||f.type==='bath')
    const kitchen=r.fittings.find(f=>f.hob!=null||f.waterJar)
    assert(bed&&wash&&kitchen,r.id+' incomplete '+r.fittings.map(f=>f.type))
    assert(bed.w>=1.82||bed.d>=1.82,r.id)
    if(kitchen.waterJar)assert(r.fittings.some(f=>f.type==='hearth'))
    else for(const tap of [kitchen.sink,kitchen.hob])assert(grid.approach(kitchen,tap),r.id)
    for(const [i,f] of r.fittings.entries()){
      if(needsApproach(f))assert(grid.approach(f),r.id+' '+f.type)
      assert(insideFloor(r,f.p,f.u,f.w,f.d),r.id+' '+f.type)
      for(const other of r.fittings.slice(0,i))assert(!overlap(f,other,-.001),r.id)
    }
    assert.deepEqual(alteredFloor(seed,well).room.fittings,r.fittings)
    assert(roomBatch(r).data.every(Number.isFinite))
  }
})

// Small flats at these starts have a stair lobby occupying much of one wall.
// Include upper floors, where the stair landing doubles as the entry point.
test('tight residential plans retain bed and kitchen access alongside a usable washstand',()=>{
  const lands=new Map()
  let ground=0,upper=0
  for(const id of ['dial','porcelain','greenway','spice']){
    const s=JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
    if(!lands.has(s.seed))lands.set(s.seed,new Land(new World(s.seed)))
    const t=lands.get(s.seed).generate(...s.p.map(tile),0),g=new Game(s,{mode:'explore'})
    g.integrate(t)
    for(const base of t.rooms){
      if(!base.fittings)continue
      const door=t.doors.find(d=>d.id===base.id)
      for(let level=0;level<(base.stairs?.levels||1);level++){
        const r=g.space.level(base,level)
        if(r.type!=='home'||r.store||r.hall)continue
        const fixtures=(level?r:t).fixtures.filter(o=>o.room===r.id)
        assert(fixtures.some(f=>f.type==='bed'),r.id)
        assert(fixtures.some(f=>f.type==='water'),r.id)
        const loot=(level?r:t).containers.find(o=>o.room===r.id&&o.kind==='wash')
        assert(loot,r.id)
        const basin=r.fittings.find(f=>f.compact&&f.type==='washbasin')
        if(!basin)continue
        if(level)upper++
        else ground++
        const entry=level?r.door:add(r.door,door.out,-.87)
        const grid=walkingGrid(livingSpace(r,r.garage),entry)
        assert(grid.walk(r.fittings),r.id)
        for(const f of r.fittings)if(needsApproach(f))assert(grid.approach(f),r.id+' '+f.type)
        g.p=grid.approach(basin);g.y=r.y;g.room=g.space.room(g.p,g.y)
        assert(!g.space.solid(g.p,r.y,.32),r.id)
        aimAt(g,loot.p,loot.y)
        assert.equal(g.prompt?.item?.id,loot.id,r.id)
        const model=roomBatch(r)
        assert(model.indices.length&&model.data.every(Number.isFinite))
      }
    }
  }
  assert(ground>0&&upper>0)
})
