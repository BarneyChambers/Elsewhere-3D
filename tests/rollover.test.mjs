import {test} from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,input,aimAt} from './fixture.mjs'
import {atWheel} from '../src/cockpit.js'
import {recoverVehicle,restoreRoll} from '../src/rollover.js'
import {parked,vehicleFit,suspension} from '../src/vehicle-surface.js'
import {dist} from '../src/geo.js'
import {underbody} from '../src/underbody.js'
import {looseStep} from '../src/car-impact.js'
import {drivingMix} from '../src/audio-space.js'

function setup({side=1,speed=19,model=2,h=.82,rail=false,saved}={}){
  const t=flat(0,0,[{a:[4*side,-30],b:[4*side,30],h,r:.064,y:0,...(rail?{fence:.82}:{})}])
  const g=world({mode:'explore',saved},t)
  if(!saved){
    g.vehicles.v={p:[0,0],y:0,u:[0,-1],yaw:0,v:2,lateral:speed*side,
      hp:100,fuel:84,id:'v',type:'car',model,modified:true}
    g.driving='v';g.cockpit=true;g.reindex()
    g.cache['boot/v']={soda:1,service:2}
  }
  const v=g.vehicles.v,events=[]
  g.sound=name=>events.push(name)
  const go=(seconds,hz=60,keys={})=>{
    const dt=1/hz
    for(let i=0;i<Math.round(seconds*hz);i++){
      g.time+=dt;g.tick++
      if(g.driving)g.motor({...input,...keys},dt)
      else{
        const n=Math.ceil(dt*120)
        for(let j=0;j<n;j++)looseStep(g,dt/n)
      }
    }
  }
  return {v,g,go,events}
}
test('roll risk reflects obstacle, profile and lateral speed, including hillside guardrails',()=>{
  for(const [model,speed,h,rail,roll] of [
    [2,8,.82,false,false],[5,14,.82,false,false],[2,14,.82,false,true],
    [2,14,3,false,false],[2,14,3,true,true]
  ]){
    const {go,v}=setup({model,speed,h,rail})
    go(3)
    assert.equal(!!v.tumble,roll)
    if(roll)assert.equal(v.tumble.angle,Math.PI/2)
    else assert.ok(Math.abs(v.bank)<.1)
  }
})
test('symmetric impacts settle on a side or roof at 30, 60 and 144 Hz and charge once per face',()=>{
  for(const side of [-1,1])for(const hz of [30,60,144])for(const speed of [14,19]){
    const {g,v,go,events}=setup({side,speed})
    go(3,hz)
    const roof=speed===19
    assert.ok(v.tumble.rest)
    assert.equal(v.tumble.angle,side*Math.PI/(roof?1:2))
    assert.equal(atWheel(g),false)
    assert.equal(events.filter(s=>s==='crash').length,roof?2:1)
    assert.ok(Math.abs(v.hp-(roof?67:83.5))<.5)
    assert.ok(v.p[0]*side<4-v.tumble.width&&v.ride>(roof?1.87:.7))
    assert.ok(!v.supported.some(Boolean))
    assert.equal(drivingMix(v),null)
    const p=v.p.slice(),fuel=v.fuel
    go(.5,hz,{w:true,d:true})
    assert.ok(dist(v.p,p)<.01)
    assert.equal(fuel,v.fuel)
    assert.ok(recoverVehicle(g,v))
    assert.equal(recoverVehicle(g,v),false)
    go(2.3,hz)
    assert.ok(!v.tumble&&Math.abs(v.bank)<.1&&atWheel(g))
    assert.ok(dist(v.p,p)<.11)
    assert.ok(!g.rolling.size)
  }
})

test('a moving rollover saves angular motion and locks exits until the car settles',()=>{
  const {g,v,go}=setup()
  go(.43)
  assert.ok(v.tumble&&!v.tumble.rest)
  g.drive(v);assert.equal(g.driving,v.id)
  assert.equal(recoverVehicle(g,v),false)
  const again=setup({saved:structuredClone(g.snapshot())})
  assert.equal(again.v.tumble.rate,v.tumble.rate)
  again.go(3);go(3)
  assert.equal(again.v.tumble.angle,v.tumble.angle)
  assert.ok(dist(again.v.p,v.p)<.005)
  assert.equal(again.g.serviceVehicle('service',again.g.bootSource()),false)
})

test('climbing out, saving and recovering from outside keep the load, fuel, dents and driver separate',()=>{
  const {g,v,go}=setup()
  go(3)
  const {fuel,hp}=v
  g.interact()
  assert.ok(!g.driving&&!g.board)
  assert.ok(v.tumble.rest)
  assert.ok(!parked(g.space.decks.get(v.id),g.driving))
  const a=setup({saved:structuredClone(g.snapshot())})
  suspension(a.g.space,a.v,vehicleFit[2])
  assert.ok(a.v.ride>1.8)
  aimAt(a.g,a.v.p,a.v.y+1)
  a.g.interact();a.go(.54)
  assert.equal(a.g.driving,null)
  assert.ok(a.v.tumble.recover>.44)
  const b=setup({saved:structuredClone(a.g.snapshot())})
  b.go(2.5)
  assert.equal(b.g.rolling.size,0)
  assert.ok(!b.v.tumble&&!b.v.rolling)
  assert.ok(parked(b.g.space.decks.get(v.id),b.g.driving))
  assert.equal(b.v.hp,hp)
  assert.equal(b.v.fuel,fuel)
  assert.deepEqual(b.v.dents,v.dents)
  assert.deepEqual(b.g.cache['boot/v'],{soda:1,service:2})
  aimAt(b.g,b.v.p,b.v.y+1)
  b.g.interact()
  assert.equal(b.g.driving,v.id)
})

test('all underbodies have bounded geometry and corrupted roll values cannot reach the camera',()=>{
  for(const [k] of vehicleFit.entries()){
    const {data,indices}=underbody(k)
    assert.ok(indices.length<8100)
    assert.ok(data.every(Number.isFinite))
    for(let j=0;j<data.length;j+=10){
      assert.ok(Math.abs(data[j])<2.29)
      assert.ok(data[j+1]>-.06&&data[j+1]<.89)
      assert.ok(Math.abs(data[j+2])<1)
    }
  }
  for(const tumble of ['bad',{}, {angle:100,rate:2,age:0},{angle:1,age:.51,rate:4,recover:-1,from:null}]){
    const v={tumble,model:1}
    restoreRoll(v)
    assert.ok(!v.tumble)
  }
})

test('a Briar Pass rail trips the van at the same mapped bend on a short and a long frame',async()=>{
  const {World}=await import('../Elsewhere/src/world.js')
  const {Land}=await import('../src/tiles.js')
  const {Game}=await import('../src/game.js')
  const {tile,heading}=await import('../src/geo.js')
  const seed='Briar-T5MRB6',source=new Land(new World(seed))
  const p=[1356360.5794904693,3167354.4238131247],u=[.8404326941188369,-.5419159405813355]
  const road=source.generate(tile(p[0]),tile(p[1]),0)
  assert.ok(road.solids.some(s=>s.fence===.82&&s.r===.106))
  for(const hz of [30,144]){
    const g=new Game({seed,p,centre:p,town:'Pass',yaw:heading(u)},{mode:'explore',testKit:false})
    g.integrate(structuredClone(road))
    const v={id:'test',type:'car',model:2,p:p.slice(),y:g.space.height(p),yaw:heading(u),u:u.slice(),v:3.3,lateral:-20,hp:100,fuel:84}
    g.vehicles.test=v;g.driving=v.id;g.reindex()
    for(let i=0;i<hz*3;i++){g.time+=1/hz;g.motor(input,1/hz)}
    assert.equal(v.tumble?.angle,-Math.PI)
    assert.ok(v.hp>58&&v.hp<75)
    assert.ok(recoverVehicle(g,v))
    for(let i=0;i<hz*3;i++){g.time+=1/hz;g.motor(input,1/hz)}
    assert.ok(!v.tumble&&v.hp>58&&Math.abs(v.bank)<.25)
  }
})
