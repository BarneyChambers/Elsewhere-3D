import test from 'node:test'
import assert from 'node:assert/strict'
import {house} from './raid-house.mjs'
import {advance,world} from './fixture.mjs'
import {CoopWorld} from '../src/coop-world.js'
import {checkpoint} from '../src/coop-save.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {leftArm,rightArm,leftLeg,rightLeg,arms,legs,head,trunk} from '../src/injury.js'
import {pose} from '../src/peer-motion.js'
import {switchGun} from '../src/field-kit.js'
import {shotPower} from '../src/fire-control.js'
import {facing,heading,sub} from '../src/geo.js'
import {getawayDriver} from '../src/getaway.js'

const wire=data=>JSON.parse(JSON.stringify(data))
function home(wall){
  const tile=house()
  if(wall)tile.solids.push(wire(wall))
  const g=world({seed:'Unit',nonce:9,mode:'survival'},tile)
  g.readyAtSpawn()
  g.raids.update(0)
  return g
}

function party(wall){
  const a=home(wall),b=home(wall),snapshots=[],intents=[]
  const guest=new CoopWorld(b,{host:false,send:p=>{
    intents.push(wire(p))
    host.receive(wire(p))
  }})
  const host=new CoopWorld(a,{host:true,send:p=>{
    snapshots.push(wire(p))
    guest.receive(wire(p))
  }})
  function send(count=1){
    for(let i=0;i<count;i++){
      guest.update(.13,pose(a,false))
      host.update(.13,pose(b,false))
    }
  }
  const [chief]=a.raids.actors.values(),id=chief.id,local=b.raids.actors.get(id)
  a.p=[132,-17];b.p=[0,-18]
  chief.p=local.p=[0,-19]
  send()
  const together=()=>{a.p=[0,0];send(6);assert(b.raids.remote)}
  return {a,b,chief,local,id,host,guest,intents,snapshots,send,together}
}
function sever(g,a,part){
  assert(g.raids.hurt(a,148,{weapon:'warden',from:[0,-18],part,distance:1}))
  assert(a.missing&part)
}

test('split injuries combine at equal health even when the first report is not sent',()=>{
  const {a,b,chief,local,id,guest,together,send}=party()
  sever(a,chief,leftArm)
  sever(b,local,rightArm)
  const hp=chief.hp
  assert.equal(local.hp,hp)
  const deliver=guest.send
  guest.send=()=>false
  together()
  assert.equal(chief.missing,leftArm)
  assert.equal(b.raids.actors.get(id).missing,arms)
  assert.equal(local.missing,arms)
  assert.equal(checkpoint(b,false).personal.raids.groups[0].members.find(m=>m.id===id).missing,arms)
  guest.send=deliver
  send(8)
  assert.equal(chief.missing,arms)
  assert.equal(chief.hp,hp)
  assert(!guest.conditions.size)
  guest.dispose()
  assert.equal(b.raids.actors.get(id),local)
  assert.equal(local.missing,arms)
  assert(!a.stats.raiders&&!b.stats.raiders)
})

test('a visitor joining from a prior save still contributes a missing limb at higher health',()=>{
  const {a,b,chief,local,id,guest,together,send}=party()
  sever(a,chief,rightLeg)
  sever(b,local,leftArm)
  assert(local.hp>chief.hp)
  guest.conditions.clear()
  together()
  assert.equal(chief.missing,leftArm|rightLeg)
  assert.equal(b.raids.actors.get(id).missing,chief.missing)
  assert.equal(local.hp,chief.hp)
  assert(!guest.conditions.size)
  a.p=[132,-17]
  send()
  assert.equal(local.missing,leftArm|rightLeg)
})

test('a confirmed offscreen injury survives congestion, departure, saving and a fresh spawn on both seats',()=>{
  const {a,b,chief,local,id,host,guest,together,send,snapshots}=party()
  sever(a,chief,leftLeg)
  sever(b,local,rightArm)
  a.raids.forget(a.raids.groups.get(chief.group))
  b.raids.forget(b.raids.groups.get(local.group))
  const deliver=host.send
  host.send=()=>false
  a.p=[0,0]
  send(4)
  assert.equal(a.raids.shared.lost.get(id),leftLeg|rightArm)
  assert.equal(b.raids.shared.lost.get(id),rightArm)
  host.send=deliver
  together()
  assert(snapshots.some(p=>p.raidScars?.length))
  assert(!guest.conditions.size&&!b.raids.actors.has(id))
  const scar=[id,chief.hp,leftLeg|rightArm]
  assert.deepEqual(checkpoint(b,false).personal.raids.scars,[scar])
  guest.dispose()
  host.dispose()
  for(const g of [a,b]){
    assert.deepEqual(validateSurvivor(wire(g.snapshot())).raids.scars,[scar])
    g.p=[0,0]
    g.raids.scan()
    const live=g.raids.actors.get(id)
    assert.deepEqual([id,live.hp,live.missing],scar)
    assert(!g.raids.shared.lost.has(id))
  }
})

for(const dormant of [false,true])test('two living injuries never manufacture a death · '+(dormant?'offscreen':'visible'),()=>{
  const {a,b,chief,local,id,guest,together}=party()
  for(const side of [leftArm,rightArm])sever(a,chief,side)
  for(const side of [leftLeg,rightLeg])sever(b,local,side)
  assert.equal(chief.missing,arms)
  assert.equal(local.missing,legs)
  if(dormant){
    a.raids.forget(a.raids.groups.get(chief.group))
    b.raids.forget(b.raids.groups.get(local.group))
  }
  together()
  guest.dispose()
  for(const g of [a,b]){
    const state=g.raids.shared
    assert.equal(state.actors.get(id)?.missing??state.lost.get(id),arms)
    assert.equal(state.actors.get(id)?.hp??state.scars.get(id),local.hp)
    assert(!Object.hasOwn(g.killed,id)&&!g.stats.raiders&&!g.cache['drop/'+id])
    assert(validateSurvivor(wire(g.snapshot())))
  }
})

test('only a real terminal wound retires a scar and the one local loot roll',()=>{
  const {a,b,chief,local,id,guest,together}=party()
  sever(a,chief,rightArm)
  a.raids.forget(a.raids.groups.get(chief.group))
  for(const bit of [leftLeg,rightLeg,leftArm,rightArm])sever(b,local,bit)
  assert.equal(local.hp,0)
  assert.equal(local.missing,15)
  together()
  guest.dispose()
  assert(Object.hasOwn(a.killed,id)&&!a.raids.shared.lost.has(id))
  assert(!a.raids.shared.scars.has(id)&&!a.cache['drop/'+id])
  assert.equal(b.drops.filter(d=>d.id==='drop/'+id).length,1)
  assert(!a.stats.raiders)
  assert.equal(b.stats.raiders,1)
})

test('legacy health, invalid masks and reused report tickets do not create extra injuries',()=>{
  const {chief,id,together,host,guest}=party()
  together()
  const report=(n,...args)=>host.receive({kind:'intent',seq:host.seen+1,
    commands:[['resident',id,...args]],reports:[n]})
  for(const bad of [-1,null,1.5,'8',15,16,[],{}])report(2,50,bad)
  assert.equal(chief.hp,124)
  report(2,100,leftArm)
  report(2,10,rightArm)
  report(2,0,15)
  assert.equal(chief.hp,100)
  assert.equal(chief.missing,leftArm)
  report(3,80)
  assert.equal(chief.hp,80)
  assert.equal(chief.missing,leftArm)
  const seq=guest.seen+1
  guest.receive({kind:'snapshot',seq,raidScars:[[1,80,15]]})
  assert.equal(guest.seen,seq-1)
  guest.receive({kind:'snapshot',seq,raidScars:[[1,0,15]],confirmed:[[1,'applied']]})
  assert(!Object.hasOwn(guest.g.killed,id))
})

test('an ordinary confirmation cannot be replayed with a new terminal correction',()=>{
  const {b,local,id,together,guest,snapshots}=party()
  sever(b,local,leftArm)
  together()
  const saved=snapshots.find(s=>s.confirmed)
  assert(saved&&!saved.raidScars&&!guest.conditions.size)
  guest.receive({kind:'snapshot',seq:guest.seen+1,confirmed:saved.confirmed,
    raidScars:[[saved.confirmed[0][0],0,15]]})
  guest.dispose()
  assert(!Object.hasOwn(b.killed,id))
  assert.equal(local.hp,104)
  assert.equal(local.missing,leftArm)
})

test('the final observed limb loss and fall time survive leaving the projection before a split',()=>{
  const {a,b,chief,local,id,guest,together,send}=party()
  a.time=60;b.time=11
  together()
  for(const bit of [leftArm,rightArm,leftLeg,rightLeg]){
    sever(a,chief,bit)
    send()
  }
  const body=b.raids.actors.get(id)
  assert.equal(body.missing,15)
  assert.equal(body.hp,0)
  assert(local.hp>0&&local.missing!==15)
  a.p=[88,0];b.p=[89,0]
  a.time+=6;b.time+=6
  send()
  assert(!b.raids.actors.has(id))
  guest.dispose()
  assert.equal(local.hp,0)
  assert.equal(local.missing,15)
  assert.equal(local.deathAt,body.deathAt)
  assert(!b.stats.raiders&&!b.cache['drop/'+id])
})

function aim(g,p,y){
  if(g.equip.gun!=='warden')switchGun(g,'Digit7')
  const [x,z]=sub(p,g.p),h=g.y+1.37,d=Math.hypot(x,y-h,z)
  g.aim={p:g.p,y:h,axis:[x/d,(y-h)/d,z/d]}
  g.camYaw=heading([x,z])
  g.cooldown=0
  g.horde.shoot()
  assert(g.shotFX.hit)
}
function street(distance=6,wall){
  const room=party(wall),{a,b,chief,send}=room
  a.p=[12,0];b.p=[0,0]
  chief.p=[0,-distance];chief.yaw=Math.PI
  send()
  return room
}

test('an aimed guest rifle shot reaches the correct arm even if the draw arrives after the shot',()=>{
  const {a,b,chief,id,local,host,guest,send,intents}=street()
  aim(b,[.266,-6],1.13)
  guest.update(.13,pose(a,false))
  assert.equal(chief.hp,124)
  assert.deepEqual(intents.at(-1).commands[0][4][1],[leftArm,'warden'])
  host.update(.13,pose(b,false))
  assert.equal(chief.missing,leftArm)
  assert.equal(chief.hitPart,leftArm)
  assert.equal(chief.hp,104)
  assert.equal(b.raids.actors.get(id).missing,leftArm)
  assert.equal(local.missing,leftArm)
  assert(!b.stats.raiders&&!a.stats.raiders)
  switchGun(b,'Digit6')
  send()
  const copy=b.raids.actors.get(id)
  assert(b.raids.hurt(copy,148,{part:rightLeg,weapon:'warden'}))
  send()
  assert.equal(chief.missing,leftArm|rightLeg)
  assert.equal(chief.hitPart,rightLeg)
  assert.equal(chief.hp,79)
})

test('a real low sword sweep and a delayed ground burst preserve contact side and height',()=>{
  const sword=street(1)
  sword.b.crouch=true
  sword.b.equip.blade='sword'
  sword.b.melee.start(sword.b)
  advance(sword.b,.29)
  sword.send()
  assert(sword.chief.missing&legs)
  assert.equal(sword.chief.missing,sword.b.raids.actors.get(sword.id).missing)

  const {b,chief,id,send}=street(7)
  switchGun(b,'Digit6')
  b.effects.detonate(b,{p:[2.21,-7],y:.22})
  switchGun(b,'Digit7')
  send()
  assert.equal(chief.missing,leftLeg)
  assert.equal(chief.hitPart,leftLeg)
  assert(Math.abs(chief.hitYaw+Math.PI/2)<.001)
  assert(chief.hp>0&&chief.hp<124)
  assert.equal(b.raids.actors.get(id).hp,chief.hp)
})

function throwOverCover(height,rate=60,source='grenade',react=false){
  const session=street(12.1,{a:[-4,-4],b:[4,-4],y:0,r:.05,h:height})
  const {a,b,host,guest,chief}=session
  b.camYaw=b.pitch=0
  b.bag[source]=1
  assert(b.effects.throw(b,source))
  const dt=1/rate
  let predicted=false,dodged=false
  chief.post=chief.p.slice()
  for(let i=0;i<rate*2.15;i++){
    a.time+=dt;b.time+=dt
    b.effects.update(b,dt)
    guest.update(dt,pose(a,false));host.update(dt,pose(b,false))
    if(host.throws?.some(t=>t.e.bounced&&t.e.p[1]<-8&&!t.done))predicted=true
    if(react){
      a.raids.update(dt)
      if(chief.escape&&chief.speed>3&&chief.state==='retreat'&&!b.effects.blasts.length)dodged=true
    }
    if(!b.effects.blasts.length)assert.equal(chief.hp,124)
  }
  assert(!b.bag[source])
  assert(b.effects.blasts.length)
  return {...session,predicted,dodged}
}

test('host guards dodge a guest’s timed throw before detonation, leaving the host inventory and world effects alone',()=>{
  const {a,host,predicted,dodged}=throwOverCover(1.64,30,'grenade',true)
  assert(predicted&&dodged)
  assert.equal(a.bag.grenade,5)
  assert(!a.effects.flying.length&&!a.effects.blasts.length)
  assert.equal(host.throws.length,1)
  assert(host.throws[0].done)
})

test('the leader can follow a real guest grenade over a barrier without awarding a second blast',()=>{
  for(const rate of [24,60,120]){
    const {b,host,chief,id,intents,predicted}=throwOverCover(1.64,rate,rate===24?'fw151':'grenade')
    const {p,y}=b.effects.blasts[0]
    assert(b.space.cast(b.p,1.37,p,y,.019)<.99)
    assert(b.space.cast(b.p,1.37,chief.p,1.1,.025)<.99)
    assert(p[1]<-11)
    const command=intents.flatMap(i=>i.commands).find(c=>c[1]===id&&c[3]==='blast')
    assert(command)
    assert(chief.hp<124)
    assert(predicted)
    assert.equal(b.raids.actors.get(id).hp,chief.hp)
    const hp=chief.hp
    command[4][0]+=100
    host.receive({kind:'intent',seq:host.seen+1,commands:[command]})
    assert.equal(chief.hp,hp)
    host.stale()
    assert(!host.throws?.length)
  }
})

test('a tall barrier still blocks a guest grenade and an invented landing behind it',()=>{
  const {b,host,chief,id,predicted}=throwOverCover(3.1)
  assert(!predicted)
  assert(b.effects.blasts[0].p[1]>-4)
  host.receive({kind:'intent',seq:host.seen+1,commands:[
    ['raid',id,99,'blast',[123,[trunk,'grenade',[0,.1,-14]]]]
  ]})
  assert.equal(chief.hp,124)
})

test('the private relay cannot infer an unseen landing from a visible target above low cover',()=>{
  const {b,chief,id,send,intents}=street(7,{a:[-4,-4],b:[4,-4],y:0,r:.05,h:.68})
  const p=[0,-5.4],y=.12
  assert(b.space.cast(b.p,1.37,chief.p,1.1,.025)>.99)
  assert(b.space.cast(p,y,chief.p,.91,.022)>.99)
  assert(b.space.cast(b.p,1.37,p,y,.019)<.99)
  b.effects.detonate(b,{p,y})
  send()
  assert(intents.at(-1).commands.some(c=>c[1]===id&&c[3]==='blast'))
  assert.equal(chief.hp,124)
  b.p=[4,-6]
  send()
  b.effects.detonate(b,{p,y})
  send()
  assert(chief.hp<124)
})

test('a descending head is exposed until the guard drops below the sill',()=>{
  const {a,b,chief,id,send}=street(6,{a:[-4,-5],b:[4,-5],y:0,r:.06,h:1.1})
  switchGun(b,'Digit6')
  chief.missing=legs
  chief.groundedAt=chief.hitAt=a.time
  send()
  const fire=()=>{
    assert(b.raids.hurt(b.raids.actors.get(id),shotPower('courier',6,head,false),{part:head,weapon:'courier'}))
    send()
  }
  fire()
  assert(chief.hp>0&&chief.hp<124)
  const hp=chief.hp
  a.time+=.5;b.time+=.5
  fire()
  assert.equal(chief.hp,hp)
})

test('emerging from a weapon switch cannot validate an expired hit or a hit behind a closed door',()=>{
  const {a,b,chief,id,host,send}=street()
  const copy=b.raids.actors.get(id)
  switchGun(b,'Digit6')
  send()
  assert(b.raids.hurt(copy,148,{part:leftArm,weapon:'warden'}))
  send(6)
  switchGun(b,'Digit7')
  send()
  assert.equal(chief.hp,124)
  b.p=[0,-12];chief.p=[0,-19]
  send(2)
  assert(b.raids.hurt(copy,148,{part:leftArm,weapon:'warden'}))
  send()
  const replay=host.seen
  assert.equal(chief.hp,124)
  a.space.open.add('willow/5')
  assert(b.raids.hurt(copy,148,{part:rightArm,weapon:'warden'}))
  send()
  assert(host.seen>replay)
  assert.equal(chief.missing,rightArm)
})

test('the leader rejects malformed regions, mismatched weapons and excessive or out-of-range damage',()=>{
  const {b,host,id,chief,send}=street(11)
  switchGun(b,'Digit6')
  send()
  let ticket=0
  const attempt=(n,detail,type='shot')=>host.receive({kind:'intent',seq:host.seen+1,
    commands:[['raid',id,n,type,[++ticket,detail]]]})
  for(const part of [null,0,3,15,31,64,'head',{},-1])attempt(78,[part,'courier'])
  for(const weapon of [null,'sword','constructor','__proto__','comet','fw300',{}])attempt(78,[leftArm,weapon])
  attempt(120,[trunk,'courier'])
  attempt(125,'body')
  attempt(400,'head')
  attempt(148,[leftArm,'warden'])
  attempt(148,[rightArm,'warden'],'melee')
  attempt(145,[rightArm,'sword'],'melee')
  attempt(256,[trunk,'grenade',[0,.9,-11]],'blast')
  attempt(161,[trunk,'grenade',[0,.9,-5]],'blast')
  attempt(161,[trunk,'grenade',[0,.9,null]],'blast')
  attempt(78,[trunk,'courier',[0,.9,-11]],'blast')
  send(5)
  assert.equal(chief.hp,124)
  assert(!chief.missing)
  attempt(78,[leftArm,'courier'])
  assert.equal(chief.hitPart,leftArm)
  assert(!chief.missing&&chief.hp<124)
})

test('one attack ticket cannot inflict extra damage or be reused as a fatal split report',()=>{
  const {a,b,host,guest,id,chief,intents,send}=street()
  switchGun(b,'Digit6')
  send()
  assert(b.raids.hurt(b.raids.actors.get(id),78,{part:trunk,weapon:'courier'}))
  send()
  assert.equal(chief.hp,46)
  const packet=intents.at(-1),n=packet.commands[0][4][0]
  guest.receive({kind:'snapshot',seq:guest.seen+1,raidDefeats:[[n,true]]})
  assert(!b.stats.raiders&&!b.stats.holdouts&&!Object.hasOwn(b.killed,id))
  host.receive({...packet,seq:host.seen+1})
  host.receive({kind:'intent',seq:host.seen+1,commands:[['resident',id,0,15]],reports:[n]})
  assert.equal(chief.hp,46)
  host.stale()
  host.update(.13,pose(b,false))
  host.receive({...packet,seq:host.seen+1})
  assert.equal(chief.hp,46)
  assert(!Object.hasOwn(a.killed,id))
})

test('several shots in one delivery award exactly one confirmed defeat and one bag',()=>{
  const {a,b,guest,id,chief,send,snapshots,intents}=street()
  switchGun(b,'Digit6')
  send()
  for(let n=0;n<3;n++)assert(b.raids.hurt(b.raids.actors.get(id),78,{part:trunk,weapon:'courier'}))
  send()
  assert.equal(chief.hp,0)
  assert.equal(a.drops.filter(f=>f.id==='drop/'+id).length,1)
  assert.equal(b.stats.raiders,1)
  const falseClaims=intents.at(-1).commands.map(c=>[c[4][0],true])
  guest.receive({...snapshots.at(-1),seq:guest.seen+1,raidDefeats:falseClaims})
  assert.equal(b.stats.raiders,1)
  assert(!b.stats.holdouts&&!a.stats.raiders)
})

test('the driver receives the same held-weapon and ticket checks as a guard on foot',()=>{
  const {a,b,host,send,intents}=party()
  const v={id:'street/9',model:0,variant:10,p:[0,-9],y:0,yaw:0,u:facing(0),v:1.2,travel:11,
    gear:1,wheelAngle:.04,fuel:33,hp:100,type:'car',traffic:true,getaway:true,driverHP:100}
  a.p=[12,0];b.p=[0,0]
  a.traffic.cars.set(v.id,v)
  a.traffic.sim.serial=9
  a.reindex(false)
  send()
  const seat=getawayDriver(b.traffic.cars.get(v.id))
  aim(b,seat.p,seat.y)
  send()
  const shot=intents.at(-1).commands[0]
  assert.equal(shot[0],'driver')
  assert.deepEqual(shot[4],[head,'warden'])
  assert.equal(a.vehicles[v.id],v)
  assert.equal(b.stats.drivers,1)
  assert(!a.stats.drivers)
  host.receive({kind:'intent',seq:host.seen+1,commands:[shot]})
  assert.equal(a.drops.filter(f=>f.id==='drop/driver/'+v.id).length,1)
})
