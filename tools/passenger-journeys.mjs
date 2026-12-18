// node tools/passenger-journeys.mjs [Halcyon | Survey-5e84131d | tidal-5]
// Survival movement with stationary AI. Use the actual boarding prompts,
// doors, walking collisions and ticket times, without any browser input.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {World,planJourney} from '../Elsewhere/src/index.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {dist,lerp,segDist2,sub,tile} from '../src/geo.js'
import {arrival,canTravel,departures,finishTrip} from '../src/transit.js'
import {applyRoute,currentJourney,journeyChange,plannedTicket,resumeJourney} from '../src/itinerary.js'

export const transfers=[
 ['Halcyon',[2806.364160080034,-1359.327050594946],[-266.09164073253714,1082.7386946821298]],
 ['Survey-5e84131d',[823.1531927967671,4233.125909476077],[6775.055993499074,2741.9475612321035]],
 ['tidal-5',[26061.12806955263,331713.68803830724],[25779.07709088545,329544.9503720179]]
]

function replay([seed,start,end]){
  const world=new World(seed),land=new Land(world)
  const plan=planJourney(world,start,end)
  const g=new Game({seed,town:seed,p:start,centre:start,yaw:0},{mode:'survival',nonce:2})
  const result={seed,metres:0,checks:0,sectors:0,open:0,rides:[]}
  function load(p){
    if(g.space.get(p))return
    const d=land.generate(...p.map(tile),0,'survival')
    assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),d.key)
    g.integrate(d)
    for(const door of d.doors)if(dist(door.p,start)<.15||dist(door.p,end)<.15){
      g.space.open.add(door.id)
      result.open++
    }
    result.sectors++
  }
  function walk(leg){
    assert.equal(g.route,leg.p)
    for(const [i,b] of leg.p.entries()){
      const a=g.p.slice(),n=Math.ceil(dist(a,b)/.17)
      for(let j=1;j<=n;j++){
        const p=lerp(a,b,j/n),before=g.p
        load(p)
        g.p=g.space.move(before,sub(p,before),g.y,.33,1.74,null,g)
        g.y=g.footing(.033)
        if(dist(g.p,p)>.024||g.swimming||!Number.isFinite(g.y)){
          const obstacles=[]
          g.space.each(p,1,({a,b,r,y,h,door,entity})=>{
            if(segDist2(p,a,b)<(.5+r)**2)obstacles.push({a,b,r,y,h,door,entity})
          })
          throw Error(JSON.stringify({seed,leg:leg.role,i,target:p,reached:g.p,y:g.y,water:g.swimming,obstacles}))
        }
        result.checks++
        result.metres+=dist(before,g.p)
      }
    }
  }
  function board(leg){
    g.updateContext()
    const fixture=g.prompt?.item
    assert.equal(g.prompt?.action,'transit')
    assert.equal(fixture.id,leg.from.fixture)
    const ticket=departures(world,fixture).trips.find(t=>plannedTicket(g,fixture,t))
    assert.equal(ticket.id,leg.to.id)
    assert.equal(canTravel(g,ticket),'')
    const next=journeyChange(g,fixture,ticket)
    const p=arrival(world,ticket)
    const before=g.clock
    assert.ok(finishTrip(g,ticket))
    assert.equal(g.clock,before+ticket.minutes)
    result.rides.push([ticket.ref,ticket.platform,ticket.stops,ticket.minutes])
    g.relocate({p,town:ticket.name,centre:p})
    assert.ok(resumeJourney(g,next))
    load(p)
    g.readyAtSpawn(false,true)
    assert.ok(dist(g.p,leg.to.p)<3,'Landing offset at '+ticket.name)
  }
  load(start)
  g.y=g.space.ground(start)
  g.marker=end
  applyRoute(g,plan)
  for(const leg of plan.legs)if(leg.role==='ride')board(leg)
  else walk(leg)
  assert.equal(g.stats.journeys,2)
  assert.equal(currentJourney(g).cursor,4)
  assert.ok(dist(g.p,end)<.024)
  assert.equal(result.open,2,'both mapped doors coincide with usable entrances')
  result.metres=Math.round(result.metres*100)/100
  console.log(JSON.stringify(result))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const filter=process.argv.slice(2)
  const rows=transfers.filter(([seed])=>!filter.length||filter.includes(seed))
  assert.ok(rows.length,'Unknown journey seed')
  for(const sample of rows)replay(sample)
}
