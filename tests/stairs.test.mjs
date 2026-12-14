import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {speak} from '../src/company.js'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {roomBatch} from '../src/interior.js'
import {Land} from '../src/tiles.js'
import {onStair,stairCamera,stairHeight,reserved,wellOpening} from '../src/stairs.js'
import {add,dist,inShape,heading,tile} from '../src/geo.js'
import {advance} from './fixture.mjs'
import {RUN_SPEED} from '../src/pace.js'
import {stairRoute} from '../src/ascent.js'

const start={seed:'Hollow-18PWFT0',town:'Wrenwall',p:[-3720890.76,8773177.25],yaw:0}
const land=new Land(new World(start.seed))
const [i,j]=start.p.map(tile)
const sectors=[land.generate(i,j,0),land.generate(i-1,j,0)]
function create(saved){
  const g=new Game(start,{mode:'explore',saved})
  for(const d of sectors)g.integrate(structuredClone(d))
  g.readyAtSpawn(!!saved)
  const base=g.space.sectors.get(sectors[0].key).rooms.find(r=>r.name==='18 Ash Street')
  return {g,base,s:base.stairs}
}
function enter(g,s,l=0,side=1){
  g.p=onStair(s,-1.04,side*s.half*.5)
  g.y=s.y+l*s.rise
  g.velocity=[0,0];g.yaw=g.camYaw=heading(s.u);g.updateContext()
}
test('a companion remembers the landing even after losing sight of the player',()=>{
  const {g,s}=create()
  enter(g,s)
  const a=g.partner
  a.p=onStair(s,-1.7,-.36);a.y=s.y;a.yaw=g.yaw
  assert(speak(g,'join'))
  for(const [l,side] of [[0,1],[1,-1]]){
    enter(g,s,l,side)
    assert.equal(g.prompt.action,'stairs')
    g.interact()
    advance(g,8)
    assert(Math.abs(g.y-a.y)<.25&&dist(g.p,a.p)<1.7)
    assert(Math.abs(a.y-(s.y+(1-l)*s.rise))<.25)
  }
})
test('stairs clear the actual parcel, entrance and fittings on both floors',()=>{
  const {g,base,s}=create()
  assert.equal(s.levels,2)
  const upper=g.space.level(base,1)
  assert(upper.containers.length>1&&upper.fixtures.length)
  assert.equal(upper.y,base.y+s.rise)
  assert.equal(g.space.level(base,2),null)
  assert(wellOpening(s).every(p=>inShape(p,base)))
  assert(g.space.solid(base.door,base.y))
  g.space.open.add(base.id)
  assert(!g.space.solid(base.door,base.y,.3,1.72))
  for(const room of [base,upper]){
    for(const f of room.fittings)assert(!reserved(s,f.p,f.u,f.w,f.d))
    const batch=roomBatch(room)
    assert(batch.indices.length&&batch.data.every(Number.isFinite))
    assert(!g.space.solid(onStair(s,-1,.68),room.y,.33))
  }
  for(let k=0;k<s.steps;k++){
    const x=(k+.5)*s.run/s.steps
    assert.equal(stairHeight(s,onStair(s,x,.6),s.y,true),s.y+s.rise*(k+1)/(2*s.steps))
    assert(Math.abs(stairHeight(s,onStair(s,x,-.6),upper.y,true)-(upper.y-s.rise*k/(2*s.steps)))<1e-6)
  }
})
test('the assisted climb clears both landings, can be cancelled and saves the correct storey',()=>{
  const {g,s}=create()
  enter(g,s)
  assert.equal(g.prompt.action,'stairs')
  g.interact();advance(g,.4)
  assert(g.climbing&&g.y>s.y+.31&&g.y<s.y+s.rise*.5)
  const mid=create(structuredClone(g.snapshot())).g
  assert(Math.abs(mid.y-g.y)<.098&&dist(mid.p,g.p)<.02)
  advance(g,.12,{s:true})
  assert(!g.climbing)
  enter(g,s)
  g.interact();advance(g,8.7,{},30)
  assert(!g.climbing)
  assert.equal(g.room.level,1)
  const bin=g.room.containers[0]
  g.openLoot(bin);g.cache[bin.id]={cloth:1};assert(g.drop('water'))
  const dropId=g.drops.at(-1).id
  const copy=create(structuredClone(g.snapshot())).g
  assert.equal(copy.room.id,g.room.id)
  assert.deepEqual(copy.cache[bin.id],{cloth:1})
  assert.equal(copy.room.containers[0].id,bin.id)
  const bottle=copy.drops.find(d=>d.id===dropId)
  assert.equal(copy.cache[dropId].water,1)
  assert.equal(bottle.story,1)
  assert(Math.abs(bottle.y-copy.y-.12)<.02)
  assert.equal(copy.prompt.action,'stairs')
  copy.interact();advance(copy,8.7,{},30)
  assert(!copy.room.level&&Math.abs(copy.y-s.y)<.004)
  assert(!copy.space.nearby(copy.p,'containers',16,copy.room).some(c=>c.id===bin.id))
})
test('stairs support ordinary manual movement and the stair camera clears the slab edge',()=>{
  const {g,s}=create()
  enter(g,s)
  advance(g,.79,{w:true})
  assert(g.y>s.y+.32&&g.y<s.y+1.64)
  const p=onStair(s,1.58,.7),q=onStair(s,-.68,.7),ref=stairHeight(s,p,s.y)
  const t=stairCamera(s,p,ref+1.27,q,1.121,ref)
  assert(t>.35&&t<.77)
})
test('running is equally fast up and down, even across turns at lower frame rates',()=>{
  const {g,s}=create()
  for(const rate of [24,60,144]){
    for(const [l,sign] of [[0,1],[1,-1]]){
      enter(g,s,l,sign)
      g.stamina=100
      const points=[g.p,...stairRoute(s,sign)]
      let length=0
      for(let i=1;i<points.length;i++)length+=dist(points[i],points[i-1])
      const steps=Math.ceil(length/RUN_SPEED*rate)
      g.interact()
      advance(g,(steps-1)/rate,{w:true,run:true},rate)
      assert(g.climbing&&Math.abs(g.speed-RUN_SPEED)<.001)
      assert(g.stamina<100)
      advance(g,1/rate,{w:true,run:true},rate)
      assert(!g.climbing)
      assert(dist(g.p,points.at(-1))<.003)
      assert(Math.abs(g.y-s.y-(l+sign)*s.rise)<.014)
    }
  }
  enter(g,s)
  advance(g,.51,{w:true,run:true})
  assert(g.y>s.y+.38&&g.speed>RUN_SPEED-.02)
})
test('a solid slab blocks attacks, sight and vertical overlap',()=>{
  const {g,s}=create()
  enter(g,s,1)
  const z=infected('below',g.p,16,true)
  let bites=0;g.bite=()=>bites++
  g.enemies=[z]
  assert(g.space.cast(z.p,s.y+1.12,g.p,g.y+1.22,.04)<.7)
  z.attack=.51
  advance(g,.55)
  assert(!z.see&&g.horde.tangle===0&&bites===0)
  g.pendingTargets=[z];const hp=z.hp;g.horde.impact()
  assert.equal(z.hp,hp)
})
test('twenty pursuers can turn a landing and return through the same open door',()=>{
  const {g,base,s}=create()
  enter(g,s,1)
  const door=g.space.nearby(base.door,'doors',.12)[0]
  g.space.open.add(door.id);g.navVersion++
  for(let k=0;k<20;k++){
    const p=add(add(door.p,door.out,1.22+Math.floor(k/4)*.91),door.u,((k%4)-1.5)*.8)
    g.enemies.push(infected(String(k),p,234,true))
  }
  let hits=0
  g.bite=z=>{assert(Math.abs(g.y-z.floorY)<1.1);hits++}
  advance(g,25,{},30)
  assert(g.enemies.every(z=>z.floorY>s.y+3))
  assert(hits>0)
  g.bite=()=>{}
  enter(g,s);g.p=add(door.p,door.out,2.81);g.y=g.space.ground(g.p);g.updateContext()
  advance(g,21,{},30)
  assert(g.enemies.every(z=>z.floorY===undefined&&!z.flight))
})

