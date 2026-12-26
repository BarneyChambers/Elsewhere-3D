import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {speak} from '../src/company.js'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {roomBatch} from '../src/interior.js'
import {Land} from '../src/tiles.js'
import {local,onStair,stairCamera,stairHeight,reserved,wellOpening} from '../src/stairs.js'
import {add,dist,inShape,heading,sub,tile} from '../src/geo.js'
import {doorHandle} from '../src/interaction.js'
import {advance,aimAt} from './fixture.mjs'
import {RUN_SPEED} from '../src/pace.js'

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
// Walk the real switchback with movement input alone. Keep the camera fixed
// so any code taking control of the player or turning the view is visible.
function flights(g,s,side,rate=60,run=true){
  const yaw=g.camYaw
  const move=(key,until)=>{
    for(let i=0;i<3*rate;i++){
      advance(g,1/rate,{[key]:true,run},rate)
      assert.equal(g.camYaw,yaw)
      assert.notEqual(g.prompt?.action,'stairs')
      if(until(...local(s,g.p)))return
    }
    assert.fail('Stuck walking '+key+' at '+local(s,g.p))
  }
  move('w',x=>x>s.run+.36)
  if(run)assert(Math.abs(g.speed-RUN_SPEED)<.01)
  move(side===1?'a':'d',(x,z)=>z*side<-.32)
  move('s',x=>x<-.83)
  if(run)assert(Math.abs(g.speed-RUN_SPEED)<.01)
  advance(g,.34,{},rate)
}
test('a companion remembers the landing even after losing sight of the player',()=>{
  const {g,s}=create()
  enter(g,s)
  const a=g.partner
  a.p=onStair(s,-1.7,-.36);a.y=s.y;a.yaw=g.yaw
  assert(speak(g,'join'))
  for(const [l,side] of [[0,1],[1,-1]]){
    enter(g,s,l,side)
    flights(g,s,side)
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
test('stopping, reversing and saving mid-flight preserve control and the correct storey',()=>{
  const {g,s}=create()
  enter(g,s)
  advance(g,.71,{w:true})
  assert(g.y>s.y+.31&&g.y<s.y+s.rise*.5)
  const mid=create(structuredClone(g.snapshot())).g
  assert(Math.abs(mid.y-g.y)<.098&&dist(mid.p,g.p)<.02)
  advance(g,.31)
  const stopped=g.y
  advance(g,.34,{s:true})
  assert(g.y<stopped-.2)
  enter(g,s)
  flights(g,s,1,30,false)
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
  const yaw=copy.camYaw
  aimAt(copy,bottle.p,bottle.y)
  assert.equal(copy.prompt.item.id,dropId)
  copy.camYaw=yaw
  flights(copy,s,-1,30,false)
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
test('E on the bottom step shuts the door in view without steering off the flight',()=>{
  const {g,base,s}=create()
  const door=g.space.nearby(base.door,'doors',.12)[0]
  g.space.open.add(door.id)
  const p=g.p=onStair(s,.14,s.half*.5)
  const y=g.y=stairHeight(s,p,s.y)
  g.camYaw=heading(s.u)
  g.updateContext()
  assert.equal(g.prompt,null)
  g.interact()
  advance(g,.45)
  assert(dist(p,g.p)<.001&&g.space.open.has(door.id))
  const handle=doorHandle(door,1)
  aimAt(g,handle.p,handle.y)
  const yaw=g.camYaw
  g.updateContext()
  assert.equal(g.prompt?.item,door)
  assert.match(g.prompt.label,/^Close/)
  g.interact()
  advance(g,.6)
  assert(!g.space.open.has(door.id))
  assert.equal(g.camYaw,yaw)
  assert(dist(p,g.p)<.001&&Math.abs(g.y-y)<.001)
  assert(!g.interaction)
  enter(g,s,1,-1)
  g.camYaw=heading(sub(door.p,g.p))
  g.space.open.add(door.id)
  g.updateContext()
  assert.notEqual(g.prompt?.action,'door')
})
test('running is equally fast up and down, even across turns at lower frame rates',()=>{
  const {g,s}=create()
  for(const rate of [24,60,144]){
    for(const [l,sign] of [[0,1],[1,-1]]){
      enter(g,s,l,sign)
      g.stamina=100
      flights(g,s,sign,rate)
      assert(g.stamina<100)
      assert.equal(g.room.level||0,l+sign)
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


test('an upstairs report keeps its own entrance and flight when the survivor is outside',()=>{
  const {g,base,s}=create()
  enter(g,s,1)
  const source=g.p.slice(),y=g.y
  const door=g.space.nearby(base.door,'doors',.12)[0]
  g.space.open.add(door.id);g.navVersion++
  const z=Object.assign(infected('heard',add(door.p,door.out,1.45),g.seedInt),
    {dormant:true,sight:0,pace:3,pursuit:3,yaw:heading(sub(source,door.p))})
  g.enemies=[z];g.clock=720;g.volume=0;g.horde.cooldown=20
  g.p=add(door.p,door.out,48);g.y=s.y;g.room=null
  g.horde.hear(source,92,1,false,y)
  let climbing=false,reached=false
  for(let i=0;i<360;i++){
    g.time+=1/30;g.horde.update(1/30)
    assert.ok(!z.see)
    assert.deepEqual(z.memory,source)
    assert.equal(z.memoryY,y)
    if(z.flight)climbing=true
    if(!z.flight&&Math.abs(z.floorY-y)<.2&&dist(z.p,source)<1.5){reached=true;break}
  }
  assert.ok(climbing&&reached)
})
