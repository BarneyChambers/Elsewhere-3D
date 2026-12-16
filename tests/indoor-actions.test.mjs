import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist,tile} from '../src/geo.js'
import {walkingGrid} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {aimAt} from './fixture.mjs'
import {roomBatch} from '../src/interior.js'
import {STRIDE,T} from '../src/mesh.js'

function* flats(){
  for(const name of ['porcelain','greenway','dial','spice']){
    const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+name+'.json',import.meta.url)))
    const g=new Game(start,{mode:'survival'})
    const t=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
    g.integrate(t)
    for(const b of t.rooms){
      if(!b.fittings)continue
      const door=t.doors.find(d=>d.id===b.id)
      for(let i=0;i<(b.stairs?.levels||1);i++){
        const r=g.space.level(b,i)
        if(!r.brief||r.store||r.type!=='home')continue
        const floor=i?r:t,entry=i?r.door:add(r.door,door.out,-.87)
        const grid=walkingGrid(livingSpace(r,r.garage),entry)
        assert(grid.walk(r.fittings),r.id)
        const here=o=>o.room===r.id
        yield {g,r,grid,fixtures:floor.fixtures.filter(here),loot:floor.containers.filter(here)}
      }
    }
  }
}

function face(g,r,p,item){
  assert(p,r.id+' missing approach')
  g.p=p;g.y=r.y;g.room=g.space.room(p,r.y)
  assert.equal(g.room?.id,r.id)
  assert(!g.space.solid(p,r.y,.32),r.id+' blocked')
  aimAt(g,item.p,item.y)
  assert.equal(g.prompt?.item?.id,item.id,r.id+' aiming at '+item.name+' got '+g.prompt?.label)
}

test('aim separately at the sink and hob, fill a bottle and cook on occupied ground and upper floors',()=>{
  let ground=0,upper=0
  for(const {g,r,grid,fixtures} of flats()){
    const unit=r.fittings.find(f=>f.hob!=null)
    if(!unit)continue
    const tap=fixtures.find(f=>f.type==='water'),stove=fixtures.find(f=>f.type==='stove')
    assert.ok(stove,r.id+' missing stove')
    assert.notEqual(stove.id,tap.id)
    assert(dist(tap.p,add(unit.p,unit.u,unit.sink))<1e-4)
    assert(dist(stove.p,add(unit.p,unit.u,unit.hob))<1e-4)
    g.bag={empty:1,water:1,herbs:3,beans:2,rice:1,dirty:1};g.reindex()
    face(g,r,grid.approach(unit,unit.sink),tap)
    g.interact()
    assert(!g.bag.empty,r.id+' dry sink')
    let panel
    g.onPanel=(name,opts)=>{panel=[name,opts.group]}
    face(g,r,grid.approach(unit,unit.hob),stove)
    g.interact()
    assert.deepEqual(panel,['craft','Cooking'])
    assert.equal(g.hob?.id,stove.id,r.id)
    g.craft('stew')
    assert.equal(g.bag.stew,2,r.id)
    const previous=g.rules
    g.rules={...g.rules,power:0}
    assert.equal(g.hob,undefined,'an outage must stop an electric hob')
    g.interact()
    assert.match(g.prompt.label,/power/i)
    g.rules=previous
    g.room=null
    assert.equal(g.hob,undefined)
    g.room=r;g.y+=3
    assert.equal(g.hob,undefined)
    if(r.level)upper++
    else ground++
    if(ground>=6&&upper>=8)break
  }
  assert(ground>0&&upper>0)
})

test('a hearth needs timber, stays lit through a save and goes cold after seven game hours',()=>{
  const room='house/level/1',hearth={id:room+'/hearth',room,p:[.8,0],y:.63,type:'stove',hearth:true,name:'Cook at the hearth'}
  const start={seed:'Home',p:[0,0],town:'House',centre:[0,0],yaw:0}
  const place=g=>{
    g.p=[0,0];g.y=0;g.rules={...g.rules,power:0}
    g.room={id:room,level:1,fixtures:[hearth],containers:[]}
    g.space.room=()=>g.room
    aimAt(g,hearth.p,hearth.y)
    return g
  }
  const g=place(new Game(start))
  g.bag={wood:1}
  assert.match(g.prompt.label,/timber/i)
  assert(!g.hob)
  g.interact()
  assert(!g.bag.wood)
  assert.equal(g.hob.id,hearth.id)
  const next=place(new Game(start,{saved:structuredClone(g.snapshot())}))
  assert.equal(next.hob.id,hearth.id)
  next.clock+=420
  assert(!next.hob)
  next.interact()
  assert(!next.hob)
})

function lit(batch){
  let count=0
  for(let i=8;i<batch.data.length;i+=STRIDE)if(batch.data[i]===T.light)count++
  return count
}
test('a real switch faces the player, changes emitted light and survives a reload independently per floor',()=>{
  let found=0
  for(const {g,r,grid,fixtures} of flats()){
    if(!r.luminaires||r.brief.radial)continue
    const control=fixtures.find(f=>f.type==='switch')
    if(!control)continue
    const p=grid.approach(r.switch)
    face(g,r,p,control)
    assert.match(g.prompt.label,/off/i)
    const data=roomBatch(r)
    assert(lit(data)>0)
    g.interact()
    assert.match(g.prompt.label,/on/i)
    const dark=roomBatch(r,false,undefined,0,undefined,{dark:true})
    assert.equal(lit(dark),0)
    const start={seed:g.seed,p:g.p,town:g.town,centre:g.centre,yaw:g.yaw}
    const next=new Game(start,{saved:structuredClone(g.snapshot())})
    assert.equal(next.unlit[r.id],true)
    assert(!next.unlit[r.id+'/level/2'])
    g.interact()
    assert(!g.unlit?.[r.id])
    if(++found>=7)break
  }
  assert(found>=6,'too few flats with accessible switches')
})
