import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {tile,add,dist,sub,heading} from '../src/geo.js'
import {Game} from '../src/game.js'
import {FieldMap} from '../src/map.js'
import {inspect} from '../src/inspection.js'
import {postcards,tripState} from '../src/postcards.js'
import {panorama,panoramaOrigin} from '../src/panorama.js'

const world=new World('Halcyon'),district=world.utilityDistrict(),land=new Land(world)
test('all ten yards start on their surveyed surface with a map, inspector and clear path',()=>{
  const stops=postcards.filter(c=>[9,10].includes(c.shelf))
  assert.deepEqual(stops.map(c=>c.id),district.plots.map(p=>p.code))
  for(const [i,{id}] of stops.entries()){
    const start=JSON.parse(readFileSync(new URL('../assets/postcards/'+id+'.json',import.meta.url)))
    const state=tripState({[id]:{start}},id,false,62)
    const g=new Game(state,{mode:state.mode,nonce:state.nonce,saved:state})
    const plot=district.plots[i],sector=land.generate(...state.p.map(tile),0)
    g.integrate(sector)
    g.readyAtSpawn(true)
    assert.deepEqual(g.p,plot.start,id)
    assert.deepEqual(g.space.safeSpot(g.p,.4,true,2),g.p,id)
    assert.equal(g.space.water(g.p,g.y),false)
    assert.ok(Math.abs(g.y-plot.h)<.12)
    assert.equal(state.yaw,heading(sub(plot.look,plot.start)))
    assert.equal(state.pitch,plot.pitch)
    const survey=inspect(world,g.p).utility
    assert.equal(survey.code,id)
    assert.deepEqual(survey.facts,plot.facts)
    assert.equal(survey.name,plot.name)
    const {utilities}=FieldMap.prototype.layers.call({},sector.features)
    assert.ok(utilities.some(f=>f.id===plot.lot.id&&f.yard.type==='lot'))
    assert.ok(utilities.some(f=>f.yard.code===id&&f.yard.type!=='lot'))
  }
})

test('a continuous walk along Utilities Way crosses sector seams and all ten driveways',()=>{
  const space=new Space()
  let prev
  for(let m=-373;m<=362;m+=.5){
    const p=add(district.c,district.u,m)
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
    const y=space.ground(p)
    assert.ok(Math.abs(y-district.h)<.12)
    assert.equal(space.solid(p,y,1.4),false,'blocked lane at '+m)
    if(prev)assert.ok(dist(space.move(prev,sub(p,prev),y),p)<.01)
    prev=p
  }
  assert.ok(space.sectors.size>=5)
})

test('the regional panorama contains both rotor materials at the shared turbine height',()=>{
  const origin=panoramaOrigin(district.c)
  const m=panorama(land,origin,192),kinds=new Set()
  for(let i=0;i<m.colour.length/4;i++){
    const kind=m.colour[4*i+3]
    if(kind!==252&&kind!==253)continue
    assert.ok(Math.abs(m.position[i*3+1]-district.h-36.5)<14.6)
    kinds.add(kind)
  }
  assert.deepEqual(kinds,new Set([252,253]))
})
