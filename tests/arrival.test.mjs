import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {dist2,rect} from '../src/geo.js'
import {connectRelay,landingIssue} from '../src/arrival.js'
import {walkingRoute} from '../src/walking-route.js'
import {validateSurvivor} from '../src/survivor-save.js'

function enclosed(p){
  const points=rect(p,[1,0],12,12)
  return points.map((a,i)=>({a,b:points[(i+1)%4],r:.055,h:6,y:0}))
}

test('a dry courtyard surrounded by unbroken walls is not a viable first relay location',()=>{
  const tower=[0,-36]
  const g=world({testKit:false},flat(0,0,enclosed(tower)))
  g.readyAtSpawn()
  Object.assign(g.mission,{tower,y:0})
  g.reindex()
  assert.ok(connectRelay(g))
  const m=g.mission
  assert.notDeepEqual(m.tower,tower)
  const approach=walkingRoute(g.space,g.p,g.y,m.tower,(p,y)=>{
    g.p=p;g.y=y
    aimAt(g,m.tower,m.y+1)
    return g.prompt?.action==='relay'
  })
  assert.ok(approach.points?.length>1)
  assert.ok(dist2(approach.p,m.tower)<3.47**2)
})

test('a previously chosen or loaded objective is never silently replaced by a new first route',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const original=structuredClone(saved.mission)
  const h=world({saved},flat(0,0,enclosed(saved.mission.tower)))
  h.readyAtSpawn(true)
  assert.deepEqual(h.mission,original)
  assert.equal(h.relayConnected,undefined)
})


test('a displaced pin, an ocean start, a cliff and an isolated objective explain the choice before saving',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const start={p:g.p.slice()}
  assert.equal(landingIssue(g,start),'')
  assert.match(landingIssue(g,{p:[20,0]}),/clear ground/)
  g.swimming=true
  assert.match(landingIssue(g,start),/water/)
  g.swimming=false;g.relayConnected=false
  assert.match(landingIssue(g,start),/relay/)
  const {space:s}=g
  s.ground=([x])=>x>=2?6:0
  const end=[5,0]
  assert.equal(walkingRoute(s,g.p,0,end,p=>dist2(p,end)<1,100).p,undefined)
  s.ground=()=>0
  const ok=walkingRoute(s,g.p,0,end,p=>dist2(p,end)<1)
  assert.ok(ok.points.length>=6)
  s.water=([x])=>x>=2&&x<=3
  assert.equal(walkingRoute(s,g.p,0,end,p=>dist2(p,end)<1,100).p,undefined)
})

test('blocked supplies get a reachable relay box without transferring or erasing an existing stash',()=>{
  const p=[10,20],t=flat(0,0,enclosed(p))
  t.containers.push({id:'food',kind:'crate',p,y:.4})
  const g=world({testKit:false},t)
  g.readyAtSpawn()
  const m=g.mission
  if(m.cache==='signal/box')g.drops=g.drops.filter(d=>d.id!==m.cache)
  m.cache='food';m.cachePos=p
  g.cache.food={berries:3}
  assert.equal(connectRelay(g),false)
  assert.deepEqual(g.cache.food,{berries:3})
  delete g.cache.food
  assert.ok(connectRelay(g))
  assert.equal(m.cache,'signal/box')
  assert.equal(g.drops.filter(d=>d.id===m.cache).length,1)
  assert.ok(dist2(m.cachePos,g.p)<2.5**2)
  assert.equal(t.containers[0].id,'food')
  assert.deepEqual(t.containers[0].p,p)
})

test('a pinned first visit checks the mission while retaining the public arrival floor rules',()=>{
  const pinned=world({testKit:false})
  pinned.readyAtSpawn(false,true,true)
  assert.equal(pinned.relayConnected,true)
  const transit=world({testKit:false})
  transit.readyAtSpawn(false,true)
  assert.equal(transit.relayConnected,undefined)
})
