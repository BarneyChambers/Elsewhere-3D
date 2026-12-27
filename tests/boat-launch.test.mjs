import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {boatCode,boatOrder,boatTypes} from '../src/boats/catalogue.js'
import {seaTrial,startTrial,launchNearby} from '../src/boats/launch.js'
import {passage} from '../src/boats/berths.js'
import {exitBoat} from '../src/boats/gameplay.js'
import {helmHud} from '../src/boats/controls.js'
import {validFleet} from '../src/boats/records.js'
import {add,dist} from '../src/geo.js'
import {advance} from './fixture.mjs'

const code='EW1-trimaran-344efdea-0a'

const harbours=new Map()
function slip(mode='explore'){
  const run=seaTrial(code)
  const p=run.point
  const g=new Game({p,centre:p,seed:run.seed,yaw:0,town:'Claymoor'},{nonce:run.nonce,mode})
  if(!harbours.has(run.seed)){
    const land=new Land(new World(run.seed)),sectors=[]
    for(const i of [2608,2607,2609])for(const j of [260,259,261])sectors.push(land.generate(i,j,0,'coarse'))
    harbours.set(run.seed,sectors)
  }
  for(const sector of harbours.get(run.seed))g.integrate(structuredClone(sector))
  g.readyAtSpawn(true)
  return g
}

test('a shared code begins a fresh trial in exact open water for every model',()=>{
  assert.equal(seaTrial('EW1-skiff-xyz'),undefined)
  assert.equal(seaTrial('EW1-skiff-00000000-ff'),undefined)
  assert.notEqual(seaTrial(code).nonce,seaTrial(code).nonce)
  const run=seaTrial(code),g=slip()
  assert.ok(startTrial(g,run.boat))
  assert.equal(boatCode(g.helm.order),code)
  assert.equal(g.helm.plan.tier,'legendary')
  assert.ok(g.helm.depth>9)
  const n=g.boats.size
  for(const {key} of boatTypes){
    const order=boatOrder(7040,{key})
    assert.equal(launchNearby(g,order).error,undefined)
    const b=g.helm,p=b.p.slice()
    assert.deepEqual(b.order,order)
    assert.equal(g.boats.size,n)
    assert.ok(validFleet(g.snapshot()))
    for(let t=0;t<=112;t+=2)assert.ok(passage(g,b,add(p,b.u,t),b.yaw).ok,key+' blocks at '+t)
    advance(g,1.4,{w:true,d:true})
    assert.ok(b.v>0&&dist(b.p,p)>.4,key)
    assert.ok(launchNearby(g,order).error)
    advance(g,2.2,{jump:true})
    assert.equal(b.v,0)
    assert.ok(startTrial(g,order))
  }
})

test('trial code cannot spawn a boat into a survival campaign or a shared game',()=>{
  const g=slip('survival'),n=g.boats.size,order=seaTrial(code).boat
  assert.equal(startTrial(g,order),false)
  assert.ok(launchNearby(g,order).error)
  g.mode='explore';g.serverReplica=true
  assert.ok(launchNearby(g,order).error)
  assert.equal(g.boats.size,n)
})

test('a swimmer can launch from deep water without moving an existing craft',()=>{
  const g=slip(),order=boatOrder(13,{key:'skiff'})
  assert.ok(startTrial(g,order))
  const b=g.helm,from=b.p.slice(),n=g.boats.size
  exitBoat(g)
  assert.equal(g.helm,null)
  advance(g,.35)
  assert.ok(g.swimming)
  g.camYaw=Math.atan2(g.p[0]-b.p[0],b.p[1]-g.p[1])
  const next=boatOrder(35,{key:'skiff'})
  const {boat,error}=launchNearby(g,next)
  assert.ok(boat,error)
  assert.equal(boat,g.helm)
  assert.deepEqual(boat.order,next)
  assert.equal(g.boats.size,n+1)
  assert.deepEqual(b.p,from)
  assert.ok(validFleet(g.snapshot()))
})

test('Claymoor trial swaps explain only the blocking condition and preserve the current boat until clear',()=>{
  const g=slip(),solo=boatOrder(7040,{key:'record'}),wing=seaTrial(code).boat
  assert.ok(startTrial(g,solo))
  const original=g.helm
  for(let i=0;i<100&&!original.grounded;i++)advance(g,.1,{w:true})
  assert.ok(original.grounded)
  assert.ok(dist(original.p,[333870.2,33107.3])<1)
  const {error}=launchNearby(g,wing)
  assert.match(error,/clear of rocks/)
  assert.doesNotMatch(error,/seats/)
  assert.equal(g.helm,original)
  advance(g,2.5,{s:true})
  advance(g,2.2,{jump:true})
  const result=launchNearby(g,wing)
  assert.equal(result.error,undefined)
  assert.equal(g.helm,result.boat)
  assert.deepEqual(g.helm.order,wing)
  g.helm.crew=true
  assert.match(launchNearby(g,solo).error,/two seats/)
  assert.equal(g.helm,result.boat)
})

test('the contact notice and helm direct the pilot away from both ends of Claymoor harbour',()=>{
  for(const [towards,away,advice] of [['s','w','Move ahead to clear'],['w','s','Reverse to clear']]){
    const g=slip()
    assert.ok(startTrial(g,boatOrder(7040,{key:'record'})))
    const notice=()=>g.messages.filter(m=>m.group==='boat-contact')
    for(let i=0;i<100&&!g.helm.grounded;i++)advance(g,.1,{[towards]:true})
    assert.ok(g.helm.grounded)
    for(let i=0;i<36;i++){
      advance(g,.1,{[towards]:true})
      assert.equal(notice().length,1)
      assert.ok(notice()[0].text.endsWith(advice))
      assert.ok(helmHud(g).hint.endsWith(advice))
    }
    g.message('Navigation lights on')
    advance(g,.25,{[away]:true})
    assert.equal(notice().length,0)
    assert.ok(g.messages.some(m=>m.text==='Navigation lights on'))
    assert.doesNotMatch(helmHud(g).hint,/Blocked|to clear/)
  }
})
