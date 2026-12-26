import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,tile} from '../src/geo.js'
import {arrival,canTravel,changeLevel,departures,finishTrip} from '../src/transit.js'
import {departureProblem} from '../src/reunion.js'
import {setDownCompanion} from '../src/company.js'
import {passengerPanel} from '../src/passenger/panel.js'
import {wayBack} from '../src/passenger/stubs.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {party,dawn} from './crew-party.mjs'
import {input} from './fixture.mjs'

const seed='Halcyon',world=new World(seed),land=new Land(world)
const colleague=dawn(party(1,{mode:'explore'})).partner
const start=p=>({...chooseSpawn(world,3,p),seed})
const recruit=g=>{
  const a=g.partner=structuredClone(colleague)
  a.follow=true
  setDownCompanion(g,a)
  return a
}
function load(g,restore=false){
  if(!g.space.get(g.p))g.integrate(land.generate(...g.p.map(tile),0,'explore'))
  g.readyAtSpawn(restore,true)
  g.updateContext()
  assert.equal(g.prompt?.action,'transit')
  return departures(world,g.prompt.item)
}
function beside(g){
  const a=g.partner
  assert.ok(a.follow&&Math.abs(a.y-g.y)<.5)
  assert.ok(dist(g.p,a.p)>.72&&dist(g.p,a.p)<2.35)
  assert.ok(!g.space.water(a.p,a.y)&&!g.space.solid(a.p,a.y,.31))
  assert.equal(departureProblem(g),'')
}

test('a crew member rides a public lift between arcade and platform only from the same landing',()=>{
  const origin=world.cityLevels().find(f=>f.transit.kind==='station').transit.entry
  const g=new Game(start(origin),{mode:'explore',nonce:3})
  load(g)
  const a=recruit(g)
  const go=n=>{
    assert.ok(changeLevel(g,g.prompt.item,n))
    g.updateContext()
    assert.equal(g.prompt.item.level,n)
  }
  go(-1);beside(g)
  go(1);beside(g)
  a.follow=false
  const wait=a.p.slice(),y=a.y
  go(0)
  assert.deepEqual(a.p,wait)
  assert.equal(a.y,y)
  a.follow=true
  go(-1)
  assert.deepEqual(a.p,wait)
  assert.equal(a.y,y)
})

test('after both cable car directions the companion stands on the platform, including after a save',()=>{
  const line=islandsIn(world,world.earth.isles.box).flatMap(s=>s.features)
    .find(f=>f.isle?.role==='service'&&f.isle.service==='Cable car')
  const {stops}=line.isle,from=stops[0]
  let g=new Game(start(from.p),{mode:'explore',nonce:3})
  g.relocate({...start(from.p),landing:from.y})
  let board=load(g)
  recruit(g)
  for(const end of [stops.at(-1),from]){
    const to=board.trips.find(t=>t.id===end.id)
    assert.equal(canTravel(g,to),'')
    const ticket=()=>passengerPanel(g,board.trips,to,board.name,'5 min','')
    g.partner.health=0
    assert.match(ticket(),/needs help/)
    g.partner.health=100;g.partner.follow=false
    assert.match(ticket(),/stay behind/)
    g.partner.follow=true
    assert.match(ticket(),/travel with you/)
    const landing={...start(arrival(world,to)),landing:end.y}
    assert.ok(finishTrip(g,to,landing))
    g.relocate(landing)
    board=load(g)
    beside(g)
    assert.ok(board.trips.some(t=>wayBack(g,t)))
    for(let i=0;i<30;i++)g.update(1/30,input)
    beside(g)
    const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    g=new Game(start(g.p),{saved,nonce:3,mode:'explore'})
    board=load(g,true)
    beside(g)
  }
})
