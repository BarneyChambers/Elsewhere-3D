import test from 'node:test'
import assert from 'node:assert/strict'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {planCamp} from '../src/camp-plan.js'
import {canTalk,speak} from '../src/company.js'
import {crewTab} from '../src/contact.js'
import {order} from '../src/crew/ticket.js'
import {requests,ticketRules,ticketEndings} from '../src/crew/ticket-story.js'
import {firstLightEnding,lockSeconds} from '../src/first-light-story.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile,tileKey} from '../src/geo.js'
import {action} from '../src/server-actions.js'
import {chooseSpawn} from '../src/spawn.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Land} from '../src/tiles.js'
import {takeNearby,withinReach} from '../src/vicinity.js'
import {walkingRoute} from '../src/walking-route.js'
import {standardRules} from '../src/world-rules.js'
import {aimAt,input} from './fixture.mjs'

// A continuous walk from new game to the breakfast table. Use the public
// zero-population option and leave parked cars in place. No bags, quest
// states, avatar positions or companion positions are supplied by the test.
const routes=[
  ['Hollow-18PWFT0',[-3721091.5,8773036.3],47,'deliver','lll','markerLamp'],
  ['Halcyon',[-1978491,-815105],1,'transmit','rrr','lantern'],
  ['Briar-AFCQWT',[11945503.376,6504345.685],1,'deliver','lrl','parts']
]
for(const [seed,point,nonce,choice,legs,reward] of routes){
  test(seed+' · from a new Survival signal to First light · '+reward,async t=>{
    const world=new World(seed),land=new Land(world),tiles=new Map()
    const start={...chooseSpawn(world,nonce,point),seed}
    function load(saved){
      const g=new Game(start,{mode:'survival',nonce,saved,testKit:false,rules:{...standardRules,population:0}})
      g.traffic.active=false
      const [x,z]=g.p.map(tile)
      for(let i=x-1;i<=x+1;i++)for(let j=z-1;j<=z+1;j++){
        const key=tileKey(i,j)
        if(!tiles.has(key)){
          const d=land.generate(i,j,0,'survival')
          for(const field of ['base','glass','near','mask','bands','cover'])delete d[field]
          tiles.set(key,d)
        }
        g.integrate(structuredClone(tiles.get(key)))
      }
      g.readyAtSpawn(!!saved)
      assert(g.ready)
      return g
    }
    let g=load(),steps=0,metres=0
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
      const report=()=>[g.objective().title,site.name,site.p,'from',g.p,g.partner?.p].join(' · ')
      for(let retry=0;retry<4&&!arrived(g.p,g.y);retry++){
        const {points}=walkingRoute(g.space,g.p,g.y,site.p,arrived,12000)
        assert.ok(points,'No route · '+report())
        for(const next of points.slice(1)){
          for(let k=0;k<18&&dist(g.p,next)>.35;k++){
            g.camYaw=heading(sub(next,g.p))
            step(true)
          }
          if(dist(g.p,next)>1.18)break
        }
      }
      wait(g.partner?.joined?1.9:.25)
      assert(arrived(g.p,g.y)||dist(g.p,site.p)<2.1,'Walk stopped · '+report())
    }
    function talk(option){
      assert(canTalk(g,g.partner),option+' · companion at '+g.partner.p+' · player at '+g.p)
      assert(speak(g,option),option+' · '+g.messages.at(-1)?.text)
    }
    async function reload(){
      const progress=validateSurvivor(structuredClone(g.snapshot()))
      const file=await saveWorld(world,{progress})
      const next=load(validateSurvivor((await readWorldSave(file)).progress))
      assert(dist(next.p,g.p)<.1)
      assert.deepEqual(next.partner.round,g.partner.round)
      assert.deepEqual(next.partner.firstLight,g.partner.firstLight)
      assert.deepEqual(next.partner.passbook,g.partner.passbook)
      assert.deepEqual(next.structures,g.structures)
      g=next
    }
    const m=g.mission
    assert.equal(m.phase,0)
    const cache=g.drops.find(d=>d.id===m.cache)||g.space.nearby(m.cachePos,'containers',2).find(c=>c.id===m.cache)
    assert(cache)
    walk(cache,(p,y)=>withinReach({p,y,space:g.space},cache)&&dist(p,cache.p)<2.3)
    for(const id of ['fuse','cell'])assert.equal(takeNearby(g,m.cache,id),1)
    const tower={p:m.tower,y:m.y,name:'Radio mast'}
    walk(tower,(p,y)=>dist(p,m.tower)<2.42&&g.space.cast(p,y+1.2,m.tower,m.y+1.25,.04,'relay')>.99)
    for(const phase of [1,3]){
      assert.equal(m.phase,phase)
      aimAt(g,m.tower,m.y+1.1)
      assert.equal(g.prompt?.action,'relay')
      g.interact()
      if(phase===1)wait(60.2)
    }
    assert.equal(m.phase,4)
    walk(g.partner.post);talk('join')
    walk(g.partner.home)
    assert(g.partner.settled)
    talk('round')
    for(const index of choice==='deliver'?[0,1]:[1,0]){
      if(!g.partner.round.read.includes(index))walk(g.partner.round.sites[index])
      assert(g.partner.round.read.includes(index))
    }
    talk(choice)
    if(choice==='transmit')wait(30.2)
    assert(g.partner.round.ending)
    await reload()
    for(const [index,route] of [...legs].entries()){
      talk((route==='l'?'lightLamp':'lightRadio')+index)
      const j=g.partner.firstLight.job
      if(route==='l'){
        walk(j)
        for(let k=0;k<16&&planCamp(g,'markerLamp').reason;k++)g.camYaw+=Math.PI/8
        assert(!planCamp(g,'markerLamp').reason,j.name+' · no space for a lamp')
        assert(action(g,{cmd:'key',k:'KeyC'}))
        wait(.5)
        assert(action(g,{cmd:'key',k:'KeyC'}))
        assert.equal(g.structures.at(-1)?.type,'markerLamp')
      }else{
        g.camYaw=j.bearing*Math.PI/4
        wait(2)
        await reload()
        assert(g.partner.firstLight.job.lock>1.9)
        wait(lockSeconds(g.partner)-1.8)
      }
      assert.equal(g.partner.firstLight.stops.length,index+1,g.objective().hint)
      await reload()
    }
    const final=firstLightEnding(g.partner)
    assert.equal(final.supply,reward)
    assert.equal(g.bag.markerLamp,undefined)
    assert.equal(g.structures.length,[...legs].filter(k=>k==='l').length)
    assert(crewTab(g).includes(final.words))
    t.diagnostic(JSON.stringify({seed,town:g.town,metres:Math.round(metres),steps,
      sites:g.partner.firstLight.stops.map(s=>s.name),ending:final.title}))
    // Continue on foot from the actual final cart. Each driver gets a
    // different party. Export part way through an audible answering call.
    const index=routes.findIndex(r=>r[0]===seed)
    const ticket=()=>g.partner.passbook.ticket
    talk('returnOpen'+index)
    talk(order(ticket(),'Walk'))
    walk(ticket().stop)
    assert(ticket().elapsed>0&&ticket().elapsed<ticketRules.seconds)
    await reload()
    wait(ticketRules.seconds-ticket().elapsed+.4)
    assert.equal(ticket().elapsed,ticketRules.seconds)
    talk(order(ticket(),'Sign'))
    assert.equal(g.objective().title,ticketEndings.local.title)
    await reload()
    assert(crewTab(g).includes(requests[index].reply))
    t.diagnostic(JSON.stringify({seed,metres:Math.round(metres),steps,returnTicket:ticket()}))
  })
}
