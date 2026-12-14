import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {tile,centerBox,dist} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {arrival,departures,finishTrip,canTravel} from '../src/transit.js'
import {Game} from '../src/game.js'

const w=new World('Ember-Field'),land=new Land(w)
function visit(p){
  const g=new Game(chooseSpawn(w,1,p),{mode:'explore'})
  const d=land.generate(...p.map(tile),0)
  assert(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite))
  g.integrate(d)
  g.readyAtSpawn(false,true)
  g.updateContext()
  assert(!g.swimming)
  assert.equal(g.prompt?.action,'transit')
  const fixture=g.prompt.item
  return {g,fixture,board:departures(w,fixture)}
}
const cases=[
 ['Metro',[3062.308744167458,16571.820612147407],18,1543,4],
 ['Ferry',[212480.5938463928,-146302.48350773987],1,47853,105],
 ['Rail',[-61810.75290034369,-120320.84000350763],2,62453,47],
 ['Rail',[212142.31931571677,-145497.23947221748],2,3971,5]
]
for(const [kind,p,n,metres,minutes] of cases)test(kind+' boarding at '+p[0].toFixed(0)+' uses the source line and is reversible',()=>{
  const {g,fixture,board}=visit(p)
  assert.equal(board.kind,kind)
  assert.equal(board.trips.length,n)
  assert.equal(new Set(board.trips.map(t=>t.id)).size,n)
  const t=board.trips[0]
  assert(t.metres>=dist(p,t.p)-205)
  assert.equal(t.metres,metres)
  assert.equal(t.minutes,minutes)
  if(kind==='Metro'){
    assert.equal(w.home.name,g.town)
    assert(fixture.id.endsWith('/entrance'))
    assert(board.trips.every(t=>t.ref==='M2'&&t.id.startsWith(t.line+'/stop')))
  }
  const q=arrival(w,t)
  const fs=w.query(centerBox(q,1),19)
  assert(fs.some(f=>f.id===t.id||f.stationId===t.id||f.id===t.id+'/platform'))
  const back=visit(q).board.trips.find(f=>f.id===board.id)
  assert(back)
  assert.equal(back.metres,t.metres)
  assert.equal(back.line,t.line)
  const now=g.clock
  assert(!canTravel(g,t))
  finishTrip(g,t)
  assert.equal(g.clock,now+minutes)
  assert.equal(g.stats.transit,t.metres)
  g.mode='horde';assert(canTravel(g,t))
  g.mode='survival';g.water=0;assert(canTravel(g,t))
})

