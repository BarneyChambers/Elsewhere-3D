import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {dist,width} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {startingSectors} from '../src/travel-load.js'
import {advance} from './fixture.mjs'
import {summary,runId} from '../src/saves.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {visitRun,positionVisit} from '../src/benchmark-camera.js'
import {districtVisits} from '../src/district-visits.js'
import {districtKey} from '../src/district-cards.js'
import {districtCards} from '../tools/district-cards.mjs'
import {savedTrip} from '../src/postcards.js'
import {renderTest,combine} from './render-ranges.mjs'

const cards=districtCards()

function enterStreet(g,key,point,street,night){
  positionVisit(g,key)
  assert.deepEqual(g.p,point,key)
  assert.notEqual(g.p,districtVisits.get(key).point)
  assert.notEqual(g.p,visitRun(key).point)
  assert.equal(g.street,street,key)
  assert.equal(g.rain,0,key)
  assert.equal(g.clock,night?0:720,key)
  assert.equal(g.climateControl.sky,'Clear',key)
  assert.equal(g.room,null,key)
  assert(g.walkView&&!g.flight,key)
  assert(!g.space.solid(point,g.y,.46)&&!g.space.water(point),key)
  if(key.startsWith('district-')||key.startsWith('skyline-'))assert(g.street&&!g.space.solid(point,g.y,.51),key)
  if(key.startsWith('skyline-')){
    const road=g.space.road(point)
    assert(road.d>width(road.feature.tags)*.5+.6,key)
  }
}

function skylineWalk(g,point,centre,key,elapsed=0){
  // Include any walking already done, rounding to frames as advance() does.
  advance(g,(45-Math.round(elapsed*30))/30,{w:true},30)
  assert(dist(point,g.p)>3.6&&dist(g.p,centre)<dist(point,centre),key)
  assert.equal(g.room,null,key)
  assert(!g.space.solid(g.p,g.y,.51),key)
  assert.equal(g.climateControl.sky,'Clear',key)
}

renderTest(import.meta.url,fn=>test('district walks begin outdoors on foot, with a clear frozen clock and a separate save',fn),
  cards.length,(start,end)=>{
  const seen=new Set()
  for(const card of cards.slice(start,end)){
    const {id}=card,{seed,point}=districtVisits.get(id),world=new World(seed)
    const land=new Land(world),spawn=chooseSpawn(world,51,point)
    const skyline=id.startsWith('skyline-'),approach=skyline||id.startsWith('district-')
    assert.equal(spawn.town,card.town,id)
    const tiles=startingSectors(point).map(([x,z])=>land.generate(x,z,0,'explore'))
    for(const night of [false,true]){
      const key=districtKey(card,night),options=visitRun(key)
      assert.equal(options.mode,'explore')
      assert.equal(options.benchmark,undefined)
      assert.equal(options.seed,seed)
      assert.deepEqual(options.point,point)
      assert(Number.isInteger(options.nonce))
      const g=new Game({seed,...spawn,p:point.slice()},{...options,nonce:51+start*2+seen.size})
      for(const tile of tiles)g.integrate(tile)
      g.readyAtSpawn()
      g.rain=1
      enterStreet(g,key,point,card.street,night)
      assert.notEqual(g.p,point)
      assert.notEqual(g.p,options.point)
      const state=validateSurvivor(g.snapshot(),seed)
      assert.equal(state.postcard,key)
      assert(!seen.has(runId(state)))
      seen.add(runId(state))
      const resumed=new Game(state,{mode:state.mode,nonce:state.nonce,saved:state})
      assert.equal(savedTrip(summary(resumed.snapshot()),[],cards).id,id)
      const duration=1.25
      advance(g,duration,{w:true},30)
      assert.equal(g.clock,night?0:720,key)
      assert(!g.room&&!g.space.solid(g.p,g.y,.35)&&!g.space.water(g.p),key)
      assert(dist(point,g.p)>3.25,key+' travelled '+dist(point,g.p))
      if(skyline)skylineWalk(g,point,spawn.centre,key,duration)
      if(approach&&!night){
        // Also switch the running daytime scene to midnight, without loading a save.
        const midnight=districtKey(card,true)
        enterStreet(g,midnight,point,card.street,true)
        if(skyline)skylineWalk(g,point,spawn.centre,midnight)
        g.mode='survival'
        assert.throws(()=>positionVisit(g,id),/Explore/)
      }
    }
  }
  return {seen}
},(t,parts)=>{
  const {seen}=combine(parts,{sets:['seen']})
  assert.equal(visitRun('district-ru?x=1'),undefined)
  assert.equal(visitRun('skyline-zh-night-extra'),undefined)
  assert.equal(seen.size,cards.length*2,'every daytime and nighttime walk needs a separate save')
})
