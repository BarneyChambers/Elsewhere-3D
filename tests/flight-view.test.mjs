import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {readLocation} from '../src/location.js'
import {flightURL,beginFlightView,toggleFlight} from '../src/flight.js'

test('a flight link preserves the seed, exact camera pose, lighting and time without copying a save',()=>{
  const g=world({mode:'explore'})
  g.readyAtSpawn();toggleFlight(g)
  g.p=[-2678913.225,1835396.531];g.seed='雲 & Bogotá'
  g.flight.y=2018.731;g.flight.level=true;g.camYaw=-.2;g.pitch=.615;g.clock=3997.45
  g.climateControl={sky:'Storm',rate:30}
  const url=flightURL(g,'http://localhost:4173/?benchmark=test#seed=abc')
  assert(url.startsWith('http://localhost:4173/#seed='))
  const {seed,point,view}=readLocation(url)
  assert.deepEqual(point,g.p)
  assert.equal(seed,g.seed)
  assert(!url.includes('benchmark'))
  assert(flightURL(g,'file:///test/game.html').startsWith('#seed='))
  const next=world({mode:'explore'})
  next.readyAtSpawn()
  assert(beginFlightView(next,point,view))
  assert.equal(next.flight.y,g.flight.y)
  assert.equal(next.clock,g.clock)
  assert.equal(next.weather,'Storm')
  assert(next.flight.level)
  assert(Math.abs(next.camYaw-g.camYaw-2*Math.PI)<.00001)
  assert(Math.abs(next.pitch-g.pitch)<.00001)
  const survival=world()
  survival.readyAtSpawn()
  assert(!beginFlightView(survival,point,view))
  assert(!survival.flight)
})
test('plain atlas links and invalid camera heights cannot turn flight on',()=>{
  for(const suffix of ['','&alt=','&alt=foo','&alt=Infinity','&alt=-45678']){
    assert.deepEqual(readLocation('#seed=Go&x=10&y=20&z=11'+suffix),{seed:'Go',point:[10,20]})
  }
  const {point,view}=readLocation('#seed=Go&x=11&y=14&agl=205&yaw=9999&pitch=NaN')
  const e=world({mode:'explore'})
  e.readyAtSpawn()
  beginFlightView(e,point,view)
  assert.equal(e.flight.y,205);assert.equal(e.camYaw,0);assert.equal(e.pitch,0)
})
