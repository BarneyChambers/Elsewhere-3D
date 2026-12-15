import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {add,tile} from '../src/geo.js'
import {walkingGrid,needsApproach} from '../src/floor-space.js'
import {livingSpace} from '../src/garage-space.js'
import {roomBatch} from '../src/interior.js'
import {aimAt} from './fixture.mjs'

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
