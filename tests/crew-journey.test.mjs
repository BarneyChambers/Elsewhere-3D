import assert from 'node:assert/strict'
import test from 'node:test'
import {World,planJourney} from '../Elsewhere/src/index.js'
import {transfers} from '../tools/passenger-journeys.mjs'
import {canTalk,speak} from '../src/company.js'
import {conversation,crewTab} from '../src/contact.js'
import {order} from '../src/crew/ticket.js'
import {lockSeconds} from '../src/first-light-story.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile,tileKey} from '../src/geo.js'
import {applyRoute,currentJourney,journeyChange,plannedTicket} from '../src/itinerary.js'
import {chooseSpawn} from '../src/spawn.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {arrival,canTravel,departures} from '../src/transit.js'
import {commitTravel} from '../src/travel-load.js'
import {walkingRoute} from '../src/walking-route.js'
import {input} from './fixture.mjs'

// Walk from an Explore spawn through the previous chapters, board at two
// real platform prompts and sign with the first stamp at the final stop.
// All positions after spawn come from movement controls and commitTravel.
test('Santa María · a harbour hand, the T5 and a real change of trains to Torón',t=>{
  const [seed,from,end]=transfers.find(row=>row[0]==='tidal-5')
  const world=new World(seed),land=new Land(world),plan=planJourney(world,from,end)
  const [,first,change,last]=plan.legs
  const start={...chooseSpawn(world,1,first.from.p),seed}
  const g=new Game(start,{mode:'explore',nonce:1,testKit:false})
  g.traffic.active=false
  function around(p){
    const [x,z]=p.map(tile)
    for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
      if(g.space.sectors.has(tileKey(i,j)))continue
      const d=land.generate(i,j,0,'explore')
      for(const field of ['base','glass','near','mask','bands','cover'])delete d[field]
      g.integrate(d)
    }
  }
  around(g.p)
  g.readyAtSpawn()
  const a=g.partner
  assert.equal(a.outfit,'fisherman')
  let metres=0,steps=0
  function step(w=false){
    const p=g.p
    g.update(1/30,{...input,w})
    assert(!g.dead&&!g.swimming&&g.space.get(g.p),seed+' · '+g.p)
    steps++
    metres+=dist(g.p,p)
  }
  function wait(seconds){for(let i=0;i<seconds*30;i++)step()}
  function walk(site,reach){
    const arrived=reach||((p,y)=>dist(p,site.p)<1.7&&Math.abs(site.y-y)<1.18&&
      g.space.cast(p,y+1.2,site.p,site.y+1.2,.05)>.99)
    const report=()=>[g.objective().title,site.name,site.p,'from',g.p,a.p].join(' · ')
    for(let retry=0;retry<4&&!arrived(g.p,g.y);retry++){
      const {points}=walkingRoute(g.space,g.p,g.y,site.p,arrived,12000)
      assert(points,'No route · '+report())
      for(const next of points.slice(1)){
        for(let k=0;k<18&&dist(g.p,next)>.35;k++){
          g.camYaw=heading(sub(next,g.p))
          step(true)
        }
        if(dist(g.p,next)>1.18)break
      }
    }
    wait(a.joined?1.9:.25)
    assert(arrived(g.p,g.y)||dist(g.p,site.p)<2.1,'Walk stopped · '+report())
  }
  function talk(option){
    assert(canTalk(g,a),option+' · companion at '+a.p+' · player at '+g.p)
    assert(conversation(g).includes('data-do="contactAction:'+option+'"'),option)
    assert(speak(g,option),option+' · '+g.messages.at(-1)?.text)
  }
  walk(a.post);talk('join')
  walk(a.home);assert(a.settled);talk('round')
  for(const site of a.round.sites)walk(site)
  talk('transmit');wait(30.2)
  for(let i=0;i<3;i++){
    talk('lightRadio'+i)
    if(i===0)talk('lightHelp0')
    g.camYaw=a.firstLight.job.bearing*Math.PI/4
    wait(lockSeconds(a)+.15)
    assert.equal(a.firstLight.stops.length,i+1,g.objective().hint)
  }
  talk('returnOpen1')
  const ticket=a.passbook.ticket
  const fixture=leg=>g.space.nearby(leg.from.p,'fixtures',8).find(d=>d.id===leg.from.fixture)
  const f=fixture(first)
  walk(f,(p,h)=>dist(p,f.p)<1.22&&Math.abs(h+1.29-f.y)<1)
  g.marker=end
  applyRoute(g,plan)
  function board(leg){
    const f=fixture(leg)
    g.camYaw=heading(sub(f.p,g.p));g.updateContext()
    assert.equal(g.prompt?.action,'transit')
    assert.equal(g.prompt.item.id,f.id)
    const route=departures(world,f)
    const to=route.trips.find(s=>plannedTicket(g,f,s))
    assert.equal(to.id,leg.to.id)
    assert.equal(to.from,route.name)
    assert.equal(canTravel(g,to),'')
    const change=journeyChange(g,f,to),before=g.clock
    const start=chooseSpawn(world,1,arrival(world,to))
    const app={game:g,view:{reset(){}}}
    assert(commitTravel(app,{to,change},{start}))
    around(start.p)
    g.readyAtSpawn(false,true)
    assert.equal(g.clock,before+to.minutes)
    assert.equal(a.passbook.rides.at(-1).from,route.name)
    assert.equal(a.passbook.rides.at(-1).to,to.name)
    assert.equal(a.passbook.rides.at(-1).minutes,to.minutes)
    assert(ticket.ride)
  }
  board(first)
  const proof=structuredClone(ticket.ride)
  assert.equal(proof.service,'T5')
  for(const p of change.p.slice(1)){
    const from=g.p.slice(),n=Math.ceil(dist(from,p)/95)
    for(let k=1;k<=n;k++){
      const q=p.map((v,i)=>from[i]+(v-from[i])*k/n)
      around(q)
      walk({name:'Transfer',p:q},p=>dist(p,q)<1.35)
    }
  }
  board(last)
  assert.equal(g.stats.journeys,2)
  assert.deepEqual(ticket.ride,proof)
  assert.equal(currentJourney(g).cursor,4)
  talk(order(ticket,'Desk'))
  walk(ticket.stop)
  talk(order(ticket,'Sign'))
  assert.deepEqual(g.marker,end)
  assert.equal(g.objective().title,'Explore the world')
  assert.match(crewTab(g),/Two tickets home/)
  assert.deepEqual(validateSurvivor(structuredClone(g.snapshot())).partner.passbook,a.passbook)
  t.diagnostic(JSON.stringify({seed,start:start.p,name:a.name,metres:Math.round(metres),steps,book:a.passbook}))
})
