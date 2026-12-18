import assert from 'node:assert/strict'
import test from 'node:test'
import {infected,infectedSnapshot,infectedState} from '../src/horde.js'
import {CoopWorld} from '../src/coop-world.js'
import {boardBoat,exitBoat} from '../src/boats/gameplay.js'
import {dist} from '../src/geo.js'
import {flat,world} from './fixture.mjs'
import {player,id} from './crew-fixture.mjs'

const panel={a:[.54,-4],b:[.54,4],r:.035,h:2.8,y:0,door:'panel'}
const ally=()=>({name:'Neighbour',joined:true,p:[1.05,0],y:0,health:100,attack:0})
function scene(){
  const g=world({mode:'survival'},flat(0,0,[structuredClone(panel)]))
  g.p=[0,4];g.y=0;g.time=4;g.ready=true
  g.space.open.add('panel')
  const z=infected('yard',[0,0],37,true)
  z.sight=z.wait=0
  g.enemies=[z]
  return {g,z}
}
function run(g,n=1){
  for(let i=0;i<n;i++){g.time+=1/30;g.horde.update(1/30)}
}
function visitor(g,p=[1.04,0]){
  const packets=[]
  const host=new CoopWorld(g,{host:true,send:msg=>packets.push(structuredClone(msg))})
  host.update(.13,{p,y:0})
  return {host,packets}
}

test('a lunge cannot switch between a companion and a newly arrived guest',()=>{
  for(const startsWithGuest of [true,false]){
    const {g,z}=scene(),a=g.partner=ally()
    const first=startsWithGuest&&visitor(g)
    run(g)
    assert.equal(z.attack,1)
    assert.equal(z.onFriend,true)
    const {host}=first||visitor(g)
    if(first)host.stale()
    else host.sense(z,0,4)
    run(g,16)
    assert.equal(a.health,100)
    assert.equal(host.bitten,null)
  }
})

test('a guest pose can refresh during a swing, a replaced seat cannot inherit it',()=>{
  for(const reconnect of [false,true]){
    const {g,z}=scene(),{host}=visitor(g)
    run(g)
    assert(z.onFriend)
    if(reconnect)host.stale()
    host.update(.13,{p:[1.05,0],y:0})
    run(g,16)
    assert.equal(host.bitten,reconnect?null:z.id)
  }
})

test('the guest cannot cancel a distant decoy or draw sight through smoke',()=>{
  const {g,z}=scene()
  g.p=[0,10]
  const {host}=visitor(g,[0,6])
  z.decoy=true;z.memory=[-4,-4]
  host.sense(z,0,10)
  assert(!host.pursued.has(z))
  assert.deepEqual(z.memory,[-4,-4])
  host.update(.13,{p:[1,0],y:0})
  g.effects.obscured=()=>true
  host.sense(z,0,10)
  assert(!host.pursued.has(z))
  g.effects.obscured=()=>false
  host.sense(z,0,10)
  assert(host.pursued.has(z))
  assert.equal(z.decoy,false)
  assert.deepEqual(z.memory,[1,0])
})

test('a restored lunge never picks an arbitrary crew member for an unidentified swing',()=>{
  const {g,z}=scene()
  visitor(g);run(g)
  assert(z.onFriend)
  const saved=infectedSnapshot(z)
  assert.doesNotThrow(()=>JSON.stringify(saved))
  g.enemies=[infectedState(saved)]
  g.coopWorld.dispose()
  g.partner=ally()
  run(g,16)
  assert.equal(g.partner.health,100)
})

test('a newly closed door, raised target, downed, absent or seated partner cancels contact',()=>{
  for(const change of ['clear','door','floor','down','absent','ride','helm','pilot']){
    const {g,z}=scene(),a=g.partner=ally()
    run(g)
    assert(z.onFriend)
    if(change==='door')g.space.open.delete('panel')
    if(change==='floor')a.y+=3
    if(change==='down')a.health=0
    if(change==='absent')a.joined=false
    if(change==='ride')a.ride='taxi'
    if(change==='helm'||change==='pilot')g[change]={crew:true}
    run(g,26)
    assert.equal(a.health,change==='down'?0:change==='clear'?86:100,change)
  }
})

test('guest damage uses the received actor location, obstruction and the guest’s current floor and seat',()=>{
  for(const state of ['clear','door','floor','helm','pilot','passenger','down','swim','late']){
    const {g,z}=scene(),{host,packets}=visitor(g)
    run(g,14)
    assert.equal(host.bitten,z.id)
    if(state==='late')g.time+=1
    host.update(.13,{p:[1.05,0],y:0})
    const guest=scene().g
    guest.p=[1.05,0]
    const follow=new CoopWorld(guest,{host:false,send(){}})
    follow.update(.13,{p:g.p,y:0})
    follow.receive(packets[0])
    // Interpolation can leave the drawn actor on the wrong side of a
    // panel. Resolve the contact against the fresh authoritative row.
    guest.enemies[0].p=[1.3,0]
    if(state==='door')guest.space.open.delete('panel')
    if(state==='floor')guest.y=3
    if(['helm','pilot','passenger'].includes(state))guest[state]={}
    if(state==='down')guest.health=0
    if(state==='swim'){guest.swimming=true;guest.y=-.6}
    const contacts=[]
    guest.bite=z=>contacts.push(z.id)
    if(packets[1]){
      follow.receive(packets[1])
      guest.time+=1
      follow.receive(packets[1])
    }
    assert.deepEqual(contacts,['clear','swim'].includes(state)?[z.id]:[],state)
  }
})

test('a living reachable survivor is the only eligible pedestrian, including a swimmer near a bank',()=>{
  for(const change of ['clear','swim','floor','door','down','passenger','helm','pilot']){
    const {g,z}=scene()
    g.p=[1.05,0]
    run(g)
    assert.equal(z.attack,1)
    if(change==='floor')g.y=3
    if(change==='door')g.space.open.delete('panel')
    if(change==='swim'){g.swimming=true;g.y=-.6}
    if(change==='down')g.health=0
    if(['helm','pilot','passenger'].includes(change))g[change]={}
    let bites=0
    g.bite=()=>bites++
    run(g,20)
    assert.equal(bites,['clear','swim'].includes(change)?1:0,change)
  }
})

test('on a generated Claymoor pier protection ends as soon as the helm is released',()=>{
  const g=player(),b=g.boats.get(id)
  g.mode='survival'
  assert(boardBoat(g,b))
  assert.equal(g.helm,b)
  assert(exitBoat(g))
  assert.equal(g.helm,null)
  assert(!g.swimming)
  const p=g.space.safeSpot([g.p[0]-1,g.p[1]],.32,true,2)
  assert(p&&dist(g.p,p)<1.2)
  const z=infected('pier',p,51,true)
  z.sight=z.wait=0
  g.enemies=[z]
  const hp=g.health
  run(g,20)
  assert(g.health<hp)
})

function boardCar(g){
  const car={id:'taxi',type:'car',model:0,p:g.p.slice(),y:0,yaw:0,u:[0,-1],hp:100,fuel:100,v:0}
  g.vehicles[car.id]=car;g.driving=car.id
  g.reindex()
  return car
}

test('boarding or leaving a car cannot transfer an existing blow to its new occupant or chassis',()=>{
  for(const leaving of [true,false]){
    const {g,z}=scene()
    g.p=[1.16,0]
    let car=leaving&&boardCar(g)
    run(g)
    assert.equal(z.attack,1)
    if(leaving){g.driving=null;g.reindex()}
    else car=boardCar(g)
    const hp=g.health
    run(g,20)
    assert.equal(car.hp,100)
    assert.equal(g.health,hp)
  }
})

test('a crowd around a boarded car wears the car while both seated survivors stay unharmed',()=>{
  const {g}=scene(),a=g.partner=ally(),hp=g.health
  g.p=[0,0]
  const car=boardCar(g)
  a.ride=car.id
  g.enemies=[]
  for(const x of [-1.3,1.3])for(let i=-4;i<=4;i++){
    const z=infected('car/'+x+'/'+i,[x,i*.7],7,true)
    z.sight=z.wait=0
    g.enemies.push(z)
  }
  run(g,120)
  assert(car.hp>90&&car.hp<100)
  assert.equal(g.health,hp)
  assert.equal(a.health,100)
})

test('mixed crowd contacts are attributable, protect seated and downed crew and stop at the gate',()=>{
  const {g}=scene(),a=g.partner=ally(),events=[]
  g.p=[-6,0]
  a.p=[6,0];a.health=14
  g.space.open.delete('panel')
  g.enemies=[]
  for(const [role,target] of [['player',g],['companion',a]])for(let i=0;i<12;i++){
    const t=i*Math.PI/6,d=i%2?1.75:1.03
    const z=infected(role+'/'+i,[target.p[0]+d*Math.sin(t),d*Math.cos(t)],100,true)
    z.sight=z.wait=0
    g.enemies.push(z)
  }
  g.bite=z=>{
    assert(z.hp>0&&g.health>0&&dist(z.p,g.p)<1.25)
    assert(z.id.startsWith('player/'))
    events.push(['survivor',z.id,g.time])
  }
  g.sound=(name,p)=>{if(name==='hit'&&p===a.p)events.push(['companion',a.name,g.time])}
  run(g,100)
  assert.equal(a.health,0)
  assert.equal(events.filter(([who])=>who==='companion').length,1)
  const hits=events.filter(([who])=>who==='survivor')
  assert(hits.length>=2)
  for(let i=1;i<hits.length;i++)assert(hits[i][2]-hits[i-1][2]>.42)
})
