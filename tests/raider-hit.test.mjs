import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,advance} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {items} from '../src/items.js'
import {switchGun} from '../src/field-kit.js'
import {getawayDriver} from '../src/getaway.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {facing,normal,add,sub,heading,dist2} from '../src/geo.js'
import {driverMount} from '../src/coach/plan.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {leftArm,rightArm,leftLeg,rightLeg,arms,legs,head,trunk} from '../src/injury.js'
import {recordShots,queueShot} from '../src/shot-network.js'
import {raiderRay} from '../src/raider-hit.js'
import {changeCrouch,raiderDuck,raiderHeight} from '../src/raider-injury.js'
import {raidRows,receiveRaids} from '../src/raid-channel.js'

function shot(g,p,y,weapon='Digit7',from=g.p){
  if(g.equip.gun!==(weapon==='Digit7'?'warden':'courier'))switchGun(g,weapon)
  g.cooldown=0
  const h=g.y+1.37,dx=p[0]-from[0],dz=p[1]-from[1],dy=y-h,len=Math.hypot(dx,dy,dz)
  g.camYaw=heading(sub(p,from))
  g.aim={p:from,y:h,axis:[dx/len,dy/len,dz/len]}
  g.horde.shoot()
  return g.shotFX
}
function group(){
  const g=world({},house())
  g.raids.update(0)
  const a=g.raids.groups.values().next().value.members[0]
  return {g,a}
}

test('rewound follow-up fire samples the displayed recoil, even after a different impact',()=>{
  for(const struck of [true,false]){
    const {g,a}=group()
    switchGun(g,'Digit7')
    g.cooldown=0;g.time=3
    Object.assign(a,{p:[0,-6],seed:0,yaw:Math.PI,state:'aim',pitch:0,gun:'warden'})
    const context={},ray=[-.25,1.465,0,0,0,-1]
    const impact={hitAt:g.time-.075,hitYaw:-Math.PI/2,hitForce:.65,hitPart:trunk}
    if(struck)Object.assign(a,impact)
    recordShots(g,{seq:1},context)
    g.time+=.03
    recordShots(g,{seq:2},context)
    g.time+=.2
    // The live pose would give the opposite result in each case.
    Object.assign(a,struck?{hitAt:g.time-.08,hitYaw:Math.PI/2,hitPart:leftLeg,hitForce:1}:impact)
    assert.equal(raiderRay(g,a,{p:[ray[0],0],y:ray[1],axis:ray.slice(3)})?.part,struck?undefined:head)
    assert.ok(queueShot(g,{id:'warden',serial:1,view:1.5,camYaw:0,pitch:0,focus:true,eye:false,ray}))
    const {event}=g.shots.results.at(-1)
    assert.equal(event.rewindMs,215)
    assert.equal(event.hit,struck)
    assert.equal(a.hp,struck?0:124)
    if(struck)assert.equal(a.hitPart,head)
  }
})

test('the server rewinds a partially ducked head after a change of orders',()=>{
  const {g,a}=group()
  switchGun(g,'Digit7')
  g.cooldown=0;g.time=3
  Object.assign(a,{p:[0,-6],yaw:Math.PI,seed:0,state:'guard',crouched:true})
  changeCrouch(a,false,g.time)
  const context={}
  recordShots(g,{seq:1},context)
  g.time+=.04
  recordShots(g,{seq:2},context)
  a.crouched=false
  changeCrouch(a,true,g.time)
  g.time+=.19
  const ray=[0,1.37,0,0,0,-1]
  assert.notEqual(raiderRay(g,a,{p:g.p,y:ray[1],axis:ray.slice(3)})?.part,head)
  assert.ok(queueShot(g,{id:'warden',serial:1,view:1.75,camYaw:0,pitch:0,focus:true,eye:false,ray}))
  assert.equal(g.shots.results.at(-1).event.rewindMs,200)
  assert.equal(a.hitPart,head)
})

test('replicas start settled and repeated packets preserve a reversing crouch',()=>{
  const {g,a}=group(),guest=world()
  const receive=()=>{
    guest.time=g.time+7
    receiveRaids(guest,[raidRows(g,g.p),null],g.time,7)
    const peer=guest.raids.actors.get(a.id)
    assert.ok(Math.abs(raiderHeight(peer,guest.time)-raiderHeight(a,g.time))<1e-6)
    return peer
  }
  g.time=2
  a.crouched=true
  const peer=receive()
  assert.equal(raiderDuck(peer,guest.time),1)
  a.crouched=false
  changeCrouch(a,true,g.time)
  receive()
  g.time+=.027
  receive()
  const bend=raiderDuck(peer,guest.time)
  assert.ok(bend>.4&&bend<.6)
  a.crouched=true
  changeCrouch(a,false,g.time)
  receive()
  assert.equal(raiderDuck(peer,guest.time),bend)
  g.time+=.017
  receive()
  assert.ok(raiderDuck(peer,guest.time)>bend)
  g.time+=.5
  receive()
  assert.equal(raiderDuck(peer,guest.time),1)
  a.missing=leftLeg
  receive()
  assert.equal(raiderDuck(peer,guest.time),0)
})

test('aimed rifle shots remove only the exposed limb and leave a clear lane to the next target',()=>{
  const {g,a}=group()
  a.p=[0,-6];a.yaw=Math.PI
  const other=g.raids.groups.get(a.group).members[1]
  other.p=[.399,-9];other.yaw=Math.PI
  const aim=()=>shot(g,[.266,-6],1.13)
  const first=aim()
  assert(first.hit&&!first.down)
  assert.equal(a.missing,leftArm)
  assert.equal(a.hitPart,leftArm)
  const hp=a.hp
  assert.equal(other.hp,90)
  g.time+=.7
  assert(aim().hit)
  assert.equal(a.hp,hp)
  assert.equal(other.hitPart,trunk)
  assert.equal(other.hp,0)
  assert.equal(g.drops.length,1)
})

test('a four-limb loss is final and leaves one set of belongings',()=>{
  const {g,a}=group()
  a.p=[0,-6];a.yaw=Math.PI
  const hit=(x,h)=>{
    g.time+=.7
    return shot(g,[x,-6],h)
  }
  assert.equal(hit(-.14,.37).down,0)
  assert.equal(a.missing,rightLeg)
  assert.equal(hit(.107,.37).down,0)
  assert.equal(a.missing,legs)
  assert(!hit(0,1.48).hit)
  assert.equal(hit(-.30,.21).down,0)
  assert.equal(a.missing,legs|rightArm)
  assert.equal(hit(.30,.21).down,1)
  assert.equal(a.missing,legs|arms)
  assert.equal(a.hp,0)
  assert.equal(g.stats.raiders,1)
  assert.equal(g.drops.length,1)
  assert(!g.raids.hurt(a,160))
  assert.equal(g.drops.length,1)
})

test('a standing sword sweep cuts the exposed arm, a low swing the leg, and a shove neither',()=>{
  for(const [crouch,shove] of [[false,false],[true,false],[false,true]]){
    const {g,a}=group()
    a.yaw=Math.PI;a.p=[0,-1]
    g.crouch=crouch;g.equip.blade='sword'
    g.melee.start(g,shove)
    advance(g,.29)
    assert(a.hp<124&&a.hp>0)
    if(shove)assert(!a.missing)
    else{
      assert(a.missing&(crouch?legs:arms))
      assert.equal(a.hitPart,a.missing)
    }
  }
})

test('a moving bolt passes through a missing limb or empty standing height above a disabled guard',()=>{
  const {g,a}=group()
  a.p=[0,-4];a.yaw=Math.PI
  const bolt=(x,y)=>{
    const e={source:'fw190',age:0,p:[x,-3.6],y,rise:0,v:[0,-43],fast:true}
    if(g.effects.step(g,e,.02))g.effects.settle(g,e)
    return e.victim
  }
  a.missing=leftLeg
  assert(!bolt(.14,.37))
  assert.equal(a.hp,124)
  a.missing=legs
  assert(!bolt(0,1.2))
  assert.equal(bolt(0,.78),a)
  assert.equal(a.hitPart,head)
  assert.equal(a.hp,0)
})

test('a ground burst can disable the near leg without killing a healthy guard',()=>{
  const {g,a}=group()
  a.p=[0,-7];a.yaw=Math.PI
  g.effects.detonate(g,{p:[2.21,-7],y:.22})
  assert(a.hp>0&&a.hp<124)
  assert.equal(a.hitPart,leftLeg)
  assert.equal(a.missing,leftLeg)
  assert(a.hitForce>.5)
})

test('closed walls stop actual player shots, an open door exposes guards, a hit provokes the crew',()=>{
  const {g,a}=group()
  g.p=[0,-12];a.p=[0,-19]
  assert.equal(shot(g,a.p,1.24).surface,'wall')
  assert.equal(a.hp,124)
  g.space.open.add('willow/5')
  const wound=shot(g,a.p,1.23,'Digit6')
  assert.ok(wound.hit&&!wound.down)
  assert.ok(a.hp>0&&a.hp<124)
  assert.equal(g.raids.groups.get(a.group).phase,'hostile')
  assert.ok(shot(g,a.p,1.22).down)
  assert.equal(a.hp,0)
  assert.equal(g.drops.length,1)
})

test('melee hits people on foot and does not reach through solid cover',()=>{
  const {g,a}=group()
  a.p=[0,-16.55];g.p=[0,-15.45];g.yaw=g.camYaw=0
  g.equip.blade='sword'
  g.horde.strike()
  advance(g,.38)
  assert.equal(a.hp,124)
  advance(g,.32)
  g.space.open.add('willow/5')
  g.horde.strike()
  advance(g,.42)
  assert.ok(a.hp<124)
})

test('explosives affect raiders only on the exposed side of a wall',()=>{
  const {g,a}=group()
  a.p=[0,-17.23]
  g.effects.detonate(g,{p:[0,-15.26],y:1})
  assert.equal(a.hp,124)
  g.effects.detonate(g,{p:a.p.slice(),y:.9})
  assert.equal(a.hp,0)
  assert.equal(g.stats.raiders,[...g.raids.actors.values()].filter(a=>!a.hp).length)
  assert.equal(g.stats.raiders,g.drops.length)
})

function driver(tile=flat()){
  const g=world({},tile),yaw=0
  const v={id:'street/1',type:'car',getaway:true,traffic:true,driverHP:100,p:[0,-9],
    u:facing(yaw),yaw,model:0,v:2,fuel:56,hp:94,y:0,travel:4}
  g.traffic.sim.serial=1
  g.traffic.cars.set(v.id,v)
  g.reindex()
  return {g,v,head:getawayDriver(v)}
}

test('the driver is targetable through the glass, not the engine, a wall or a displaced camera',()=>{
  const shield=driver(flat(0,0,[{a:[-5,-4],b:[5,-4],r:.1,h:3,y:0}]))
  const h=shield.head
  assert.ok(!shot(shield.g,h.p,h.y).hit)
  assert.ok(!shot(shield.g,h.p,h.y,'Digit7',[0,-5]).hit)
  assert.equal(shield.v.driverHP,100)
  const {g,v,head}=driver()
  assert.ok(!shot(g,v.p,.28).hit)
  assert.equal(v.driverHP,100)
  const fx=shot(g,head.p,head.y)
  assert.equal(fx.surface,'actor')
  assert.equal(fx.down,1)
  assert.ok(!g.traffic.cars.has(v.id))
  assert.equal(g.vehicles[v.id],v)
  assert.ok(g.rolling.has(v.id))
  assert.equal(g.stats.drivers,1)
  assert.equal(g.drops.length,1)
  assert.ok(g.drops[0].name.includes('driver'))
  assert.ok(dist2(g.drops[0].p,v.p)<16)
  assert.ok(!g.space.solid(g.drops[0].p,0,.31))
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('a wound interrupts a catching step without resetting its clock or disabling another hit',()=>{
  const g=world()
  g.raids.driverOut({id:'street/5',p:[0,-4],u:[1,0]},{p:[0,-5.6],y:0},'carjack',70)
  const [a]=g.raids.actors.values()
  advance(g,.43)
  assert(a.pitch>0&&a.pitch<.47)
  const before=a.pitch,p=a.p.slice()
  assert(g.raids.hurt(a,10))
  advance(g,.17)
  assert.deepEqual(a.p,p)
  assert(a.pitch<before-.15)
  assert.equal(a.hp,60)
  advance(g,.33)
  assert.equal(a.pitch,0)
  assert(g.raids.hurt(a,10))
  advance(g,.05)
  assert.equal(a.pitch,0)
  assert(g.raids.hurt(a,55))
  assert.equal(a.hp,0)
  assert.equal(g.drops.length,1)
})

test('a moving carjack revalidates the prompt, preserves wounds and allows the former driver to be killed',()=>{
  const {g,v}=driver(),[x,,z]=driverMount(v)
  g.p=add(add(v.p,v.u,x),normal(v.u),Math.sign(z)*1.61)
  g.camYaw=heading(sub(v.p,g.p))
  v.driverHP=41
  g.updateContext()
  assert.equal(g.prompt?.action,'carjack')
  const intent=choiceIntent(g)
  v.v=12
  assert.equal(g.interact(false,intent),false)
  assert.ok(!g.driving&&g.traffic.cars.has(v.id))
  v.v=2
  g.interact(false,intent)
  assert.equal(g.driving,v.id)
  assert.equal(g.stats.carjacks,1)
  const a=g.raids.actors.get('driver/'+v.id)
  assert.equal(a.hp,41)
  assert.equal(a.state,'flee')
  assert.equal(g.drops.length,0)
  assert.ok(g.raids.hurt(a,50))
  assert.equal(g.stats.drivers,1)
  assert.equal(g.drops.length,1)
  assert.equal(g.vehicles[v.id].fuel,56)
  assert.equal(g.vehicles[v.id].hp,94)
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('the nearest fallen guard has a usable search prompt and a single, transferable weapon',()=>{
  const {g,a}=group()
  for(const guard of g.raids.actors.values())guard.stun=5
  g.p=[0,-18.7];g.camYaw=0;g.pitch=.02
  a.p=[.26,-19.83]
  g.raids.hurt(a,999)
  const bag=g.drops[0]
  g.updateContext()
  assert.equal(g.prompt?.item,bag)
  assert.ok(g.prompt.label.includes(items[a.gun].name))
  let opened
  g.onPanel=(name,f)=>{if(name==='loot')opened=f}
  g.interact()
  advance(g,1.7)
  assert.equal(opened,bag)
  const n=g.bag[a.gun]||0
  assert.equal(g.transfer(bag,a.gun),1)
  assert.equal(g.transfer(bag,a.gun),0)
  assert.equal(g.bag[a.gun],n+1)
  g.updateContext()
  assert.ok(!g.prompt?.label.includes(items[a.gun].name))
  const state=JSON.parse(JSON.stringify(g.snapshot()))
  validateSurvivor(state)
  const copy=world({saved:state},house())
  copy.raids.update(0)
  assert.equal(copy.bag[a.gun],n+1)
  assert.equal(copy.cache[bag.id][a.gun],undefined)
  assert.ok(!copy.raids.actors.has(a.id))
})
test('a search prompt for a raider cannot reach through a wall or override the aimed door',()=>{
  const {g,a}=group()
  g.p=[0,-15.3];g.camYaw=0;g.pitch=.02
  a.p=[0,-16.6]
  g.raids.hurt(a,999);g.updateContext()
  assert.equal(g.prompt?.action,'door')
  assert.ok(!g.interactionChoices.some(f=>f.item===g.drops[0]))
  g.drops[0].p=[.7,-15.3]
  g.updateContext()
  assert.equal(g.prompt?.action,'door')
  assert.ok(g.interactionChoices.some(f=>f.item===g.drops[0]))
})
