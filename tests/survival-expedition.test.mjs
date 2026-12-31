import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {tripState} from '../src/postcards.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {add,centerBox,dist,heading,sub,tile,tileKey} from '../src/geo.js'
import {speak,together} from '../src/company.js'
import {takeNearby} from '../src/vicinity.js'
import {arrival,canTravel,departures,finishTrip} from '../src/transit.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {importOptions} from '../src/run-session.js'
import {runId} from '../src/saves.js'
import {advance,aimAt,input} from './fixture.mjs'

const start=JSON.parse(readFileSync(new URL('../assets/postcards/broadcast.json',import.meta.url)))
const at=(east,south)=>add(start.p,[east,south],1)

// Keep the initial ring in the same nearest-first order as the client.
// Strip only visual buffers, then hand each session its own sector objects.
function journey(){
  const w=new World(start.seed),land=new Land(w),tiles=new Map()
  function populate(g,radius){
    const [i,j]=g.p.map(tile),ring=[]
    for(let x=i-radius;x<=i+radius;x++)for(let z=j-radius;z<=j+radius;z++){
      const k=tileKey(x,z)
      if(!tiles.has(k)){
        const d=land.generate(x,z,0,'survival')
        for(const field of ['base','glass','near','mask','bands','cover'])delete d[field]
        tiles.set(k,d)
      }
      ring.push(tiles.get(k))
    }
    ring.sort((a,b)=>dist(a.origin,g.p)-dist(b.origin,g.p))
    for(const d of ring)g.integrate(structuredClone(d))
  }
  function launch(saved,radius=1){
    const {seed,mode,nonce}=validateSurvivor(saved)
    const g=new Game({...chooseSpawn(w,nonce,saved.p),seed},{mode,nonce,saved,testKit:false})
    populate(g,radius)
    g.readyAtSpawn(true)
    assert(g.ready&&!g.dead&&!g.testKit)
    return g
  }
  async function reopen(g,radius){
    const progress=validateSurvivor(structuredClone(g.snapshot()))
    const file=await saveWorld(w,{progress,camera:{x:g.p[0],y:g.p[1],z:17}})
    const {saved,problem}=importOptions(await readWorldSave(file))
    assert(saved,problem)
    assert.equal(runId(saved),runId(progress))
    const next=launch(saved,radius)
    assert(dist(next.p,g.p)<.05)
    assert.equal(next.clock,g.clock)
    assert.equal(next.partner.id,g.partner.id)
    assert.equal(next.mission.phase,4)
    return next
  }
  // As with N → Visit or the selected rail ticket, travel unloads the old
  // neighbourhood. Only the arrival sector is needed at the two stations.
  function visit(g,p){
    assert(together(g))
    g.relocate(chooseSpawn(w,g.nonce,p))
    populate(g,0)
    g.readyAtSpawn(false,true)
    assert(together(g))
    assert(dist(g.p,p)<3)
  }
  return {w,launch,reopen,visit}
}

function walk(g,p,radius,seconds=9){
  for(let i=0;i<seconds*30&&!g.dead;i++){
    const d=dist(p,g.p)
    if(d<=radius)return
    g.camYaw=heading(sub(p,g.p))
    g.update(1/30,{...input,w:true,run:d>2.4})
  }
  assert.fail('Could not walk to '+p.join(', ')+' from '+g.p.join(', ')+' at '+g.time.toFixed(1)+' s')
}

function interact(g,action,p,y){
  aimAt(g,p,y)
  assert.equal(g.prompt?.action,action)
  g.interact()
}

function restoreRelay(g){
  const m=g.mission
  assert.equal(g.mode,'survival')
  assert.equal(g.street,'Prince Road')
  assert.equal(m.phase,0)
  assert.equal(m.cacheName,'Letterbox')
  assert.equal(m.shipment,false)
  walk(g,m.cachePos,1.53)
  advance(g,.25)
  aimAt(g,m.cachePos,g.y+1)
  g.interact()
  advance(g,1.5)
  for(const id of ['fuse','cell'])assert.equal(takeNearby(g,m.cache,id),1)
  assert.ok(!g.cache[m.cache].warden&&!g.cache[m.cache].ammo)
  assert.equal(m.phase,1)
  for(const [x,z] of [[7,-13],[23,-40],[38,-66],[49,-85],[48,-93],[20,-101],[0,-110]])
    walk(g,at(x,z),.85)
  walk(g,m.tower,2.22)
  advance(g,.2)
  const began=g.time,residents=g.enemies.length
  interact(g,'relay',m.tower,m.y+1)
  assert.equal(m.phase,2)
  assert(!g.bag.cell&&!g.bag.fuse)
  const first=g.enemies.length
  assert(first>residents)
  const shelter=Object.values(g.vehicles).find(v=>dist(v.p,at(-23,-109))<2)
  assert(shelter,'no parked car on Hill Lane')
  walk(g,shelter.p,2.4)
  advance(g,.15)
  interact(g,'car',shelter.p,shelter.y+1)
  advance(g,1.5)
  assert.equal(g.driving,shelter.id)
  for(let i=0;i<60&&m.phase===2&&!g.dead;i++)advance(g,1,{},30)
  assert(m.half&&g.enemies.length>first)
  assert(g.time-began>=60&&g.time-began<61.1)
  assert.equal(m.phase,3)
  assert.equal(g.partner,undefined)
  // Break away, park, draw the crowd down the road and double back on foot.
  // Follow Hill Lane even when a clear junction changes the traffic
  // around the shelter car and the time it takes to pull away.
  drive(g,shelter,-7,-101,35)
  drive(g,shelter,32,-92,46,3)
  advance(g,1.3,{jump:true},30)
  g.signal()
  advance(g,2,{},30)
  drive(g,shelter,0,-105,-32,3.2)
  advance(g,1.7,{jump:true},30)
  g.interact()
  advance(g,.92)
  assert(!g.driving)
  // Draw the crowd east along Hill Lane, clear of the rendezvous and car.
  g.camYaw=1.85
  assert(g.use('lure'))
  walk(g,m.tower,2.1,12)
  advance(g,.2)
  interact(g,'relay',m.tower,m.y+1)
  assert.equal(m.phase,4)
  assert.equal(g.partner.post.name,'19 Hill Lane')
  assert(!g.partner.joined)
}

function recruit(g,kerbId){
  const friend=g.partner
  const reward=g.drops.at(-1).id
  for(const id of ['kit','water','serum'])assert.equal(takeNearby(g,reward,id),1)
  walk(g,at(-7.5,-99),.79)
  // Treat a critical hit on Hill Lane before sprinting across the street.
  if(g.health<45)assert(g.use('kit'))
  walk(g,at(2.5,-92),.85)
  walk(g,friend.p,2)
  advance(g,.16)
  const bottles=g.bag.water
  interact(g,'partner',friend.p,friend.y+1.15)
  assert(speak(g,'join'))
  assert.equal(g.bag.water,bottles-1)
  assert(friend.joined&&friend.follow)
  assert.equal(friend.home.name,'17 Ashmouth Way')
  // Follow the same car after the rescue. Traffic and our own escape
  // can move it out of its original parking space before the save.
  const car=g.vehicles[kerbId]
  assert(car&&car.hp>0&&dist(car.p,friend.p)<18,'no usable car near the rendezvous')
  // Clear pavements also give the crowd a shorter approach. In a
  // critical state use the first aid kit we earned at the relay.
  // The companion's own kit is still waiting at Ashmouth Way.
  if(g.health<35&&g.bag.kit)assert(g.use('kit'))
  else if(g.bleed||g.health<50)assert(g.use('bandage'))
  walk(g,car.p,2.94)
  advance(g,.09)
  assert(g.health>0&&!g.dead,'survived the walk to the car')
  interact(g,'car',car.p,car.y+.85)
  advance(g,1.33,{},30)
  assert.equal(g.driving,car.id)
  assert.equal(friend.ride,car.id)
  // Close the new wound after boarding. A fresh hit on the walk from
  // the rendezvous can otherwise bleed out during the drive home.
  if(g.bleed>0){
    assert(g.use('bandage'))
    assert.equal(g.bleed,0)
  }
  assert(!g.dead)
  return car
}

// Inputs are bounded like a gamepad. Use the car's measured yaw and speed
// to follow Hill Lane onto Bridge Way and take the bend into Ashmouth Way.
function drive(g,car,x,z,kph,radius=3.3){
  const p=at(x,z),reverse=kph<0
  for(let i=0;i<300;i++){
    if(dist(car.p,p)<=radius)return
    const error=heading(reverse?sub(car.p,p):sub(p,car.p))-car.yaw-.22*(car.spin||0)
    const steer=(reverse?-1:1)*Math.max(-1,Math.min(1,Math.atan2(Math.sin(error),Math.cos(error))*2.5))
    const gas=Math.max(-1,Math.min(1,.64*(kph/3.6-car.v)+.08))
    g.update(1/30,{...input,pad:{steer,gas}})
  }
  assert.fail('Car stopped short of '+[x,z].join(', ')+' near '+g.street)
}

function escort(g,car){
  const fuel=car.fuel,from=car.p.slice()
  // Reverse into the lane and brake before changing direction. A single
  // fast arc can circle the parked shelter car as residents move outside.
  // The parking gap varies along the road. Measure the reverse lead
  // from this car's actual starting position, then follow the same lane.
  drive(g,car,sub(from,start.p)[0]-2.68,-101,-14,1.56)
  advance(g,.91,{jump:true},30)
  // Pull up at the pack. Stopping short and doubling back on foot
  // leaves the companion fighting the street crowd behind the car.
  for(const leg of [[-14,-101,24],[-28,-109,32],[-38,-113,22,3.8],[-42,-109,15,3.7],
    [-50,-87,32],[-61,-53,48],[-68,-37,26],[-61,-34,20],[-41,-23,25]])drive(g,car,...leg)
  advance(g,1.5,{jump:true},30)
  assert(!g.dead,'survived the trip to Ashmouth Way')
  assert(car.hp>0&&Math.abs(car.v)<.1&&car.fuel<fuel)
  assert(dist(car.p,from)>75)
  assert.equal(g.partner.ride,car.id)
  g.interact()
  advance(g,1.2,{},30)
  assert(!g.driving&&!g.partner.ride&&car.parked)
  const boot=g.boot()
  assert.equal(g.transfer(boot,'beans',1,true),1)
  walk(g,g.partner.home.p,1.7)
  advance(g,2)
  assert(g.partner.settled&&together(g))
  assert.equal(g.cache[g.partner.id].kit,1)
  assert(g.health>0&&g.partner.health>0)
  return boot.id
}

test('First broadcast · walk, hold the relay, recruit, drive, recover the pack, take the train and return after reload',async()=>{
  const {w,launch,reopen,visit}=journey()
  const saved=tripState({broadcast:{start}},'broadcast',true,1)
  let g=launch(saved)
  assert.equal(g.bag.lantern,1)
  const kerb=Object.values(g.vehicles).find(v=>dist(v.p,at(6,-95))<3)
  assert(kerb?.generated,'missing original kerbside car')
  restoreRelay(g)
  const before={p:kerb.p.slice(),yaw:kerb.yaw,hp:kerb.hp}
  g=await reopen(g)
  const seen=g.vehicles[kerb.id]
  assert(seen&&dist(seen.p,before.p)<.01)
  assert.equal(seen.yaw,before.yaw)
  assert.equal(seen.hp,before.hp)
  const car=recruit(g,kerb.id)
  const boot=escort(g,car)
  // Keep the delivered kit with the companion. If both dressings were
  // spent on the rescue, turn the survivor's own spare cloth into wraps.
  if(g.bleed>0&&g.bag.bandage)assert(g.use('bandage'))
  while(g.bleed>0&&g.bag.cloth){
    const before=g.bleed
    assert(g.craft('wrap')&&g.use('wrap'))
    assert(g.bleed<before)
  }
  assert.equal(g.bleed,0)
  const parked=car.p.slice(),door=g.p.slice(),cargo=structuredClone(g.cache[boot])
  const pack=structuredClone(g.cache[g.partner.id])
  assert.equal(cargo.beans,1)
  g=await reopen(g)
  assert(g.partner.settled)
  assert.deepEqual(g.cache[g.partner.id],pack)

  // Use a real platform and a departure returned by this exact world.
  const platform=w.query(centerBox([-3731786,8774952],38),19).find(f=>f.id==='p0/-70/164/station/platform')
  assert(platform)
  visit(g,platform.p[0])
  const fixture=g.space.get(g.p).fixtures.find(f=>f.type==='transit'&&f.id===platform.id)
  assert(fixture)
  let panel
  g.onPanel=name=>{panel=name}
  interact(g,'transit',fixture.p,fixture.y)
  assert.equal(panel,'departures')
  const ticket=departures(w,fixture).trips.find(t=>t.name==='Fairhead')
  assert(ticket&&ticket.metres>30000)
  assert.equal(canTravel(g,ticket),'')
  const clock=g.clock
  assert(finishTrip(g,ticket))
  visit(g,arrival(w,ticket))
  assert.equal(g.town,ticket.name)
  assert.equal(g.clock,clock+ticket.minutes)
  assert.equal(g.stats.journeys,1)
  assert.equal(g.stats.transit,ticket.metres)

  g=await reopen(g,0)
  visit(g,door)
  assert.equal(g.town,'Wrenwall')
  assert.equal(g.bag.lantern,1)
  assert(g.partner.settled&&together(g))
  assert.deepEqual(g.cache[g.partner.id],pack)
  const back=g.vehicles[car.id]
  assert(back.parked&&dist(back.p,parked)<.01)
  assert.equal(back.hp,car.hp)
  assert.equal(back.fuel,car.fuel)
  assert.deepEqual(g.cache[boot],cargo)
  assert(!g.traffic.cars.has(back.id))
  assert(!g.dead)
})
