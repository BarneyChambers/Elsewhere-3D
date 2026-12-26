import assert from 'node:assert/strict'
import test from 'node:test'
import {infected,infectedSnapshot,infectedState} from '../src/horde.js'
import {CoopWorld} from '../src/coop-world.js'
import {boardBoat,exitBoat,resumeHelm} from '../src/boats/gameplay.js'
import {boardAircraft,exitAircraft} from '../src/aircraft.js'
import {airframes} from '../src/airframes.js'
import {canTalk,speak} from '../src/company.js'
import {updatePartner,wound} from '../src/partner.js'
import {depthAt} from '../src/swim.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {add,dist,facing} from '../src/geo.js'
import {advance,aimAt,flat,world} from './fixture.mjs'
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

function escort(){
  const d=flat()
  d.doors.push({id:'house',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0})
  d.solids.push({a:[-4,.8],b:[4,.8],r:.035,h:2.8,y:0,door:'cover'})
  const g=world({mode:'explore'},d)
  g.readyAtSpawn();g.space.open.add('cover')
  g.p=[0,-6]
  assert(speak(g,'join'))
  g.mode='survival';g.p=[0,0];g.yaw=g.camYaw=0
  const a=g.partner
  a.p=[1.51,1.4];a.yaw=0
  return g
}

test('a crouching pair passes behind a quiet listener without a companion charge or impact noise',()=>{
  const g=escort(),a=g.partner,z=infected('listener',[2.44,-4],133)
  z.yaw=Math.PI/2;z.sight=z.wait=0;z.wander=999;z.pace=0
  const health=z.hp
  g.crouch=true;g.enemies=[z]
  for(let i=0;i<480;i++){
    advance(g,1/60,{w:true})
    assert(!a.foe&&!a.attack&&!z.see&&!z.alert)
    assert(!g.horde.sounds.events.some(e=>e.impact))
    assert(dist(z.p,a.p)>1.82)
  }
  assert(g.p[1]<-8&&a.p[1]<-7&&a.p[0]<0)
  assert.equal(z.hp,health)
  assert.equal(a.health,100)
  z.p=add(a.p,[0,-1],1.13);z.attack=1
  updatePartner(g,1/60)
  assert.deepEqual(a.foe,z.p)
})

test('a defensive strike stays with one reachable target until contact',()=>{
  for(const change of ['nearer','door','level','support','rear','death','resume']){
    const g=escort(),a=g.partner
    const z=infected('front',[1.51,.2],31),other=infected('behind',[1.51,2.72],12)
    z.hp=other.hp=50;g.enemies=[z,other]
    updatePartner(g,1/60)
    assert.equal(a.attack,1)
    other.p=[1.51,2.43]
    if(change==='door')g.space.open.delete('cover')
    if(change==='level')z.floorY=3.3
    if(change==='support')z.support='lorry'
    if(change==='rear')z.p=[1.51,2.36]
    if(change==='death')z.hp=0
    if(change==='resume')g.partner=structuredClone(a)
    for(let i=0;i<16;i++)updatePartner(g,1/60)
    assert.equal(z.hp,change==='nearer'?13:change==='death'?0:50,change)
    assert.equal(other.hp,50,change)
  }
})

test('a watch keeps its post, defends within reach and releases a stale attack outside the loaded district',()=>{
  const g=escort(),a=g.partner,z=infected('stray',[1.51,-1.74],31)
  g.enemies=[z]
  assert(speak(g,'wait'))
  const post=a.p.slice()
  for(let i=0;i<90;i++)updatePartner(g,1/60)
  assert.deepEqual(a.p,post)
  z.p=[1.51,.22];z.hp=50;a.yaw=0
  for(let i=0;i<16;i++)updatePartner(g,1/60)
  assert.equal(z.hp,13)
  assert.deepEqual(a.p,post)
  assert(a.attack>0&&a.foe)
  g.p=[116,0];updatePartner(g,1/60)
  assert(!a.attack&&!a.foe&&!a.speed)
  assert.deepEqual(a.velocity,[0,0])
  assert.deepEqual(a.p,post)
})

test('a downed swimmer beside the Claymoor pier can be helped after reload and swims clear',()=>{
  const g=player(),a=g.partner=escort().partner
  g.p=add(g.p,[0,-1],1.22)
  a.post.p=g.p.slice();a.home.p=add(g.p,[1,0],14)
  a.p=add(g.p,facing(8*Math.PI/9),1.6)
  a.immersion=depthAt(g.space,a.p,g.y)
  a.y=g.space.ground(a.p,g.y)-.89*a.immersion
  assert(a.immersion>.5&&!g.space.solid(a.p,a.y,.29,1.65))
  g.cache[a.id]={water:1};g.bag.bandage=1
  a.health=14;a.velocity=[1,.5];a.foe=[...a.p]
  wound(g,a);advance(g,.7)
  assert.equal(a.health,0)
  assert(!a.foe&&!a.speed&&!a.follow)
  const saved=validateSurvivor(structuredClone(g.snapshot()))
  const later=player(undefined,'host',saved),friend=later.partner
  const bank=later.p
  later.p=add(bank,[0,-1],1)
  assert(!speak(later,'aid'))
  later.p=bank
  aimAt(later,friend.p,friend.y+.81)
  assert.equal(later.prompt?.action,'partner')
  assert(speak(later,'aid'))
  assert(!later.bag.bandage&&friend.follow)
  assert.equal(friend.health,48)
  assert(!canTalk(later,friend))
  advance(later,1.2)
  assert(!friend.immersion&&!later.space.water(friend.p,friend.y))
  assert(canTalk(later,friend))
  assert.deepEqual(later.cache[a.id],{water:1})
})

test('boarding a skiff clears a foot pursuit and its wet state before the first checkpoint',()=>{
  const g=player(),b=g.boats.get(id),a=g.partner=escort().partner
  Object.assign(a,{p:g.p.slice(),y:g.y,attack:.93,foe:g.p.slice(),immersion:.39,stuck:3,
    trail:[{p:g.p.slice(),y:g.y}]})
  g.cache[a.id]={soda:1}
  let checkpoint
  g.onSave=()=>{checkpoint=structuredClone(g.snapshot())}
  assert(boardBoat(g,b)&&b.crew)
  const rider=checkpoint.partner
  assert(!rider.foe&&!rider.attack&&!rider.immersion&&!rider.stuck&&!rider.trail.length)
  assert.deepEqual(checkpoint.cache[a.id],{soda:1})
  assert(exitBoat(g))
  assert(dist(a.p,g.p)>.75&&canTalk(g,a))
  assert(!g.space.water(a.p,a.y)&&!g.space.solid(a.p,a.y,.29,1.65))
})

test('an obstructed Claymoor berth restores both occupants onto the same reachable pier',()=>{
  const g=player(),b=g.boats.get(id),a=g.partner=escort().partner
  a.p=g.p.slice();a.y=g.y
  g.cache[a.id]={soda:1}
  assert(boardBoat(g,b)&&b.crew)
  const [x,z]=b.p
  g.space.index(g.space.get(b.p),[{a:[x-3,z],b:[x+3,z],r:.62,h:3,y:b.waterY}])
  assert(g.space.solid(a.p,a.y,.29,1.65))
  resumeHelm(g)
  assert(!g.helm&&!b.crew&&!g.boats.has(id))
  assert(!g.space.solid(a.p,a.y,.29,1.65)&&!g.space.water(a.p,a.y))
  assert(dist(a.p,g.p)>.75&&canTalk(g,a))
  assert.deepEqual(validateSurvivor(structuredClone(g.snapshot())).cache[a.id],{soda:1})
})

test('a rotorcraft passenger steps out on the pilot side of a low return wall',()=>{
  const d=flat(),p=[10,-10],spec=airframes.kestrel
  d.planes=[{id:'edge',type:'kestrel',paint:0,p,u:[0,-1],yaw:0}]
  const x=p[0]-spec.body*.5-1.13,z=p[1]-spec.length*.03
  d.solids.push({a:[x-3,z+.7],b:[x+.52,z+.7],r:.08,y:0,h:2.6})
  const g=world({mode:'explore'},d),a=g.partner=escort().partner
  g.p=[x-.56,z];a.p=[x-.55,z-1.14]
  boardAircraft(g,g.planes.get('edge'))
  assert(g.pilot?.crew)
  exitAircraft(g)
  assert(!g.pilot&&g.p[1]<z+.7&&a.p[1]<z+.7)
  assert(dist(a.p,g.p)>.75&&canTalk(g,a))
  assert(!g.space.solid(a.p,a.y,.29,1.65)&&!g.space.water(a.p,a.y))
})

test('a lunge cannot switch between a companion and a newly arrived guest',()=>{
  for(const startsWithGuest of [true,false]){
    const {g,z}=scene(),a=g.partner=ally()
    const first=startsWithGuest&&visitor(g)
    run(g)
    assert.equal(z.attack,1)
    assert.equal(z.onFriend,true)
    const {host}=first||visitor(g)
    if(first)host.stale()
    else g.horde.sense(z,4,g)
    run(g,16)
    assert.equal(a.health,100)
    assert.equal(host.bitten,null)
  }
})

test('only a crew member crossing the planted arm at contact can screen the original target',()=>{
  for(const mode of ['crossing','aside','behind','upstairs','cleared']){
    const {g,z}=scene(),a=g.partner=ally()
    run(g)
    assert.equal(z.attack,1)
    const {host}=visitor(g,[.75,0])
    if(mode==='aside')host.update(.13,{p:[.75,.45],y:0})
    if(mode==='behind')host.update(.13,{p:[1.52,0],y:0})
    if(mode==='upstairs')host.update(.13,{p:[.75,0],y:3.1})
    g.horde.sense(z,4,g)
    if(mode==='cleared'){run(g,5);host.stale()}
    run(g,16)
    assert.equal(a.health,mode==='crossing'?100:86,mode)
    assert.equal(host.bitten,null,mode)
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
  g.horde.hear(z.memory,47,1.6,true)
  g.horde.sense(z,10,g)
  assert(!host.pursued.has(z))
  assert.deepEqual(z.memory,[-4,-4])
  host.update(.13,{p:[1,0],y:0})
  g.effects.obscured=()=>true
  g.horde.sense(z,10,g)
  assert(!host.pursued.has(z))
  g.effects.obscured=()=>false
  g.horde.sense(z,10,g)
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
