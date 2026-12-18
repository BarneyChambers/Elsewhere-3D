import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {readLocation} from '../src/location.js'
import {shareViewLink} from '../Elsewhere/app/view-link.js'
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

test('map links reproduce the rendered camera instead of the actor feet in ordinary play',()=>{
  const g=world()
  g.readyAtSpawn()
  g.seed='Ash-3RZBLT'
  g.aim={p:[-1.372,3.214],y:2.135,axis:[-.6,-.8,0],fov:46.25}
  g.bag.privateTestItem=88
  const url=flightURL(g,'http://localhost:4173/?benchmark=abc')
  const {seed,point,view}=readLocation(url)
  assert.equal(seed,g.seed)
  assert.deepEqual(point,g.aim.p)
  assert.equal(view.alt,g.aim.y)
  assert.equal(view.yaw,270)
  assert(Math.abs(view.pitch+53.13)<.001)
  assert.equal(view.fov,46.25)
  assert(!url.includes('privateTestItem')&&!url.includes('benchmark'))
  const next=world({mode:'explore'})
  next.readyAtSpawn()
  assert(beginFlightView(next,point,view))
  assert.equal(next.flight.fov,46.25)
  assert.equal(readLocation(url+'&other=0').view.fov,46.25)
  assert.equal(readLocation('#seed=Map&x=0&y=0&alt=10&fov=177').view.fov,undefined)
})

test('the standalone and embedded maps share exactly the selected world and view with 3D',()=>{
  const camera={seed:'Café & 湖',x:-185.25,y:1056,z:15,notes:'private',extra:'unrelated'}
  const expected={seed:camera.seed,point:[-185.25,1056]}
  for(const base of ['file:///C:/Users/Person/atlas.html?other=1','https://maps.example/atlas?other=2#whatever','about:srcdoc']){
    const url=shareViewLink(base,camera,true,{tour:'walk',feature:'church',gate:'east'})
    assert.doesNotMatch(url,/private|Person|Users|other|whatever|unrelated/)
    assert.deepEqual(readLocation(url),expected)
    assert.match(url,/&traffic=1&tour=walk&feature=church&gate=east$/)
  }
})
