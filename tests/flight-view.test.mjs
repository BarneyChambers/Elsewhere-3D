import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {readLocation,unrecognisedLocation} from '../src/location.js'
import {clockText} from '../src/finds.js'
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
test('mixed scripts, negative coordinates and sub-millimetre camera values survive an exact copy',()=>{
  const seed='مرفأ + Åa & A\u030a / 風 #?'+ '界'.repeat(54)+'🚢'
  const g={seed,p:[-2.3e-7,-0],flight:{y:-3.7586182367,level:false,fov:72.125983},camYaw:1e-13,pitch:-.1152587,clock:1439.999999}
  const fragment=flightURL(g,'file:///private/a.html?debug=1')
  assert(fragment.length<2048)
  assert(!fragment.includes('private'))
  const result=readLocation(fragment)
  assert.equal(result.seed,seed)
  assert.deepEqual(result.point,g.p)
  assert.equal(result.view.alt,g.flight.y)
  assert.equal(result.view.fov,g.flight.fov)
  assert.equal(result.view.clock,g.clock)
  assert.equal(result.view.yaw,g.camYaw*180/Math.PI)
  assert.equal(result.view.pitch,-g.pitch*180/Math.PI)
  assert.deepEqual(readLocation(fragment.slice(1)),result)
})

test('a seed at the solo limit keeps a complete last character and its original spelling',()=>{
  const stem='東'.repeat(78)
  const from=seed=>readLocation('#'+new URLSearchParams({seed}))?.seed
  assert.equal(from(stem+'🌊'),stem+'🌊')
  assert.equal(from('  '+stem+'🌊tail '),undefined)
  assert.equal(from(stem+'A🌊tail'),undefined)
  assert.equal(from(stem+'  extra'),undefined)
  assert.equal(from(' α\r\nΒ '),undefined)
  assert.equal(from('  '),undefined)
  assert.notEqual(from('Å'),from('A\u030a'))
})

test('a copied view keeps the same minute and day across midnight',()=>{
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  for(const [clock,date,day] of [[0,'00:00',1],[1439.999999,'23:59',1],[1440,'00:00',2],[2880.001,'00:00',3]]){
    g.clock=clock
    const {view}=readLocation(flightURL(g,'file:///local/index.html'))
    assert.equal(view.clock,clock)
    assert.equal(clockText(view.clock),date)
    assert.equal(g.date,date)
    assert.equal(g.day,day)
  }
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

test('a broken destination needs an explicit seed choice, ordinary seeds and complete links do not',()=>{
  for(const value of ['https://example.invalid/?seed=Leaf&x=55&z=12','https://example.invalid/',
    'https://example.invalid/#seed=Leaf&x=12&y=NaN','#seed=Leaf&x=12','seed=Leaf&y=4','#seed='])
    assert.equal(unrecognisedLocation(value),true,value)
  for(const value of ['Leaf','Map #1','雪 & Rain','', '#seed=Leaf','seed=Leaf&x=-10&y=20',
    'https://example.test/#seed=Leaf&x=55&y=0&z=12'])
    assert.equal(unrecognisedLocation(value),false,value)
})

test('invalid world fields still require a deliberate literal choice after optional or escaped keys',()=>{
  for(const value of ['#%73eed=%FF','#traffic=1&seed=%FF','#tour=levels&seed=',
    '#other=z&seed=0&ew1=u1-0061','#%65w1=bad&seed=0','#other=z&seed=0&seed=00',
    '#?%73eed=%FF','#tour=levels&seed=bad%20','#traffic=1&Seed=0&seed=00']){
    assert.equal(readLocation(value),null,value)
    assert.equal(unrecognisedLocation(value),true,value)
  }
  for(const value of ['#?seed=0&%78=1','#map=1&seed=0&x=9','#traffic=1&seed=0&%79=NaN']){
    assert.equal(readLocation(value).point,null,value)
    assert.equal(unrecognisedLocation(value),true,value)
  }
  const exact='pair-'+String.fromCharCode(0xd800)+'-A'
  for(const seed of ['0','00',exact,'pair-\\ud800-A','u1-0061','a'+String.fromCharCode(0)+'b',
    'seed','ew1','ewWorld','Map #1','a+b & c=#%']){
    const camera={seed,x:-0,y:12.125,z:16}
    const value='#traffic=1&'+shareViewLink('',camera).slice(1)
    assert.equal(unrecognisedLocation(value),false)
    assert.deepEqual(readLocation(value),{seed,point:[-0,12.125]})
  }
  for(const literal of ['Map #1','seed','ew1','ewWorld','u1-0061','snow & rain'])
    assert.equal(unrecognisedLocation(literal),false,literal)
  assert.deepEqual(readLocation('#traffic=1&%73eed=u1-0061'),{seed:'u1-0061',point:null})
})
