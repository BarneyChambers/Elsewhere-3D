import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {partnerRig,canTalk,findCompany,speak,settle} from '../src/company.js'
import {wound} from '../src/partner.js'
import {dist,add} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {advance,world,flat} from './fixture.mjs'

function start(){
  const d=flat()
  d.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  const g=world({mode:'explore'},d)
  g.readyAtSpawn()
  return g
}
function recruit(){
  const g=start()
  advance(g,1.7,{w:true});advance(g,.28)
  assert.equal(g.prompt?.action,'partner')
  assert(speak(g,'join'))
  return [g,g.partner]
}

test('recruitment and idle companion AI preserve the native Elsewhere export format',async()=>{
  const [g]=recruit()
  advance(g,.3)
  const data=await saveWorld(new World(g.seed),{progress:structuredClone(g.snapshot())})
  const result=await readWorldSave(data)
  assert(result.progress.partner.joined)
  assert.equal(result.progress.partner.foe,null)
})

test('the broadcast picks a different rig and an actual address, including in an older save',()=>{
  const g=start(),a=g.partner
  assert.equal(a.post.name,'Eleven')
  assert.equal(a.home.name,'Twelve')
  assert.equal(a.outfit,partnerRig(g.seed,g.outfit))
  assert.notEqual(a.outfit,g.outfit)
  g.mode='survival';g.partner=null
  g.mission={phase:3,tower:[5,5],y:0}
  findCompany(g)
  assert(!g.partner)
  g.activateRelay()
  assert(g.partner&&g.objective().title.includes(g.partner.name))
  const save=g.snapshot();delete save.partner
  const restored=world({mode:'survival',saved:save})
  restored.readyAtSpawn(true)
  assert.equal(restored.partner.name,g.partner.name)
  g.mode='horde';g.partner=null
  findCompany(g)
  assert(!g.partner)
})
test('water is spent once and both survivors have to reach the rendezvous',()=>{
  const [g,a]=recruit()
  assert.equal(g.bag.water,1)
  speak(g,'join')
  assert.equal(g.bag.water,1)
  assert(canTalk(g,a))
  assert(speak(g,'wait'))
  g.p=a.home.p.slice()
  advance(g,.4)
  assert(!a.settled)
  assert(!speak(g,'follow'))
  a.p=add(g.p,[1,0],1.8)
  settle(g)
  assert(a.settled)
  assert.equal(g.cache[a.id].kit,1)
  speak(g,'share')
  const after=JSON.stringify(g.cache[a.id])
  speak(g,'share');settle(g)
  assert.equal(JSON.stringify(g.cache[a.id]),after)
  const save=JSON.parse(JSON.stringify(g.snapshot()))
  const restored=world({mode:'explore',saved:save})
  restored.readyAtSpawn(true)
  assert.equal(restored.partner.shared,restored.day)
  assert.deepEqual(restored.cache[a.id],g.cache[a.id])
  assert.equal(restored.partner.follow,false)
})
test('the companion keeps pace, stays put on request and travels when close',()=>{
  const [g,a]=recruit()
  advance(g,4.6,{s:true,run:true})
  assert(dist(g.p,a.p)>1&&dist(g.p,a.p)<3.5)
  advance(g,2.61,{d:true})
  advance(g,1)
  assert(canTalk(g,a))
  speak(g,'wait')
  const at=a.p.slice()
  advance(g,1,{w:true})
  assert(dist(at,a.p)<.01)
  g.p=add(a.p,[1,0],1)
  speak(g,'follow')
  g.relocate({town:'Next',p:[128,0]})
  g.integrate(flat(1));g.readyAtSpawn(false,true)
  assert(a.follow&&dist(a.p,g.p)<3)
  assert.deepEqual(a.trail,[])
})
test('a passenger walks around the car, opens the other door and exits on the other side',()=>{
  for(let k=0;k<4;k++){
    const [g,a]=recruit()
    const car=g.vehicles.wagon={id:'wagon',u:[1,0],yaw:Math.PI/2,p:[0,0],y:0,model:k,v:0,hp:100,fuel:18}
    g.p=[0,1.88];a.p=[0,3.41];g.speed=0
    g.reindex();g.drive(car)
    assert(g.driving)
    advance(g,.15)
    assert(a.approach?.length)
    let opened=false
    for(let i=0;i<370;i++){
      advance(g,1/60)
      if(a.board?.door>.5){assert.equal(a.board.side,-1);opened=true}
    }
    assert(opened)
    assert.equal(a.ride,'wagon')
    assert(!a.board)
    assert.deepEqual(a.p,car.p)
    g.drive(car)
    advance(g,.81)
    assert.equal(a.board.side,-1);assert.equal(g.board.side,1)
    assert(a.board.door>.2&&g.board.door>.2)
    advance(g,1.73)
    assert(!a.board&&!a.ride)
    assert(dist(a.p,g.p)>1)
  }
})
test('a friend can intercept an infected, go down and accept a bandage',()=>{
  const [g,a]=recruit()
  const z=infected('test',add(a.p,[0,-1],1.12),814,true)
  z.hp=27
  a.yaw=0;g.enemies.push(z)
  advance(g,1.54)
  assert(z.hp<=0)
  assert.equal(g.stats.assists,1)
  assert.equal(g.stats.kills,0)
  g.p=add(a.p,[1,0],1.5)
  for(let n=0;n<8;n++){wound(g,a);g.time+=2}
  assert.equal(a.health,0)
  assert(!a.follow)
  const before=g.bag.bandage
  speak(g,'aid')
  assert(a.health>0)
  assert.equal(g.bag.bandage,before-1)
})

