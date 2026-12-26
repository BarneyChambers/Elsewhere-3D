import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {switchGun} from '../src/field-kit.js'
import {regionHit} from '../src/infected-hit.js'
import {shotPower} from '../src/fire-control.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {leftArm,rightArm,leftLeg,rightLeg,head,trunk,arms,legs,limbs,mobility} from '../src/injury.js'
import {injuryClip} from '../src/injured-motion.js'
import {deckFloor} from '../src/mantle.js'

function scene(x,y,id='Digit7',distance=4,mask=0){
  const g=world()
  const z=infected('target',[0,-distance],11,true)
  Object.assign(z,{scale:1,model:1,yaw:Math.PI,missing:mask})
  g.enemies=[z]
  switchGun(g,id)
  g.aim={p:[x,0],y,axis:[0,0,-1]}
  return {g,z}
}
function run(g,duration,hz=60){
  for(let i=0;i<Math.round(duration*hz);i++){
    g.time+=1/hz
    g.horde.update(1/hz)
  }
}
function impact(g,z,part){
  g.horde.hurt(z,148,1,null,false,false,{id:'warden',part,contact:{p:z.p,y:1}})
}
const regions=[
  [.33,.902,leftArm,'armL'],[-.33,.902,rightArm,'armR'],
  [.14,.32,leftLeg,'hopL'],[-.14,.32,rightLeg,'hopR']
]
test('both arms and both legs can each be lost, with a matching recovery and pursuit gait',()=>{
  for(const [x,y,part,name] of regions){
    const {g,z}=scene(x,y)
    const hp=z.hp
    assert.equal(regionHit(z,g.aim,0).part,part)
    g.horde.shoot()
    assert.equal(g.effects.impacts[0].loss,part)
    assert.equal(z.missing,part)
    assert(z.ragdoll&&z.hp>0&&z.hp<hp)
    assert.equal(g.stats.kills,0)
    run(g,3.1)
    assert(!z.ragdoll&&z.speed>0)
    assert.equal(injuryClip(z,2,g.time)[0],name)
    assert(mobility(z)<1)
  }
})
test('a gap in a silhouette remains open and can reveal the actor behind it',()=>{
  for(const [x,y,part] of regions){
    const {g,z}=scene(x,y,'Digit7',4,part)
    g.horde.shoot()
    assert(!g.shotFX.hit)
    const other=infected('other',[x,-7],9,true)
    g.enemies.push(other)
    g.cooldown=0
    g.horde.shoot()
    assert(g.shotFX.hit)
    assert(!z.ragdoll&&other.ragdoll)
  }
  const {g}=scene(.51,.92)
  g.horde.shoot()
  assert(!g.shotFX.hit)
})
test('direct hits take priority over distant aim assistance',()=>{
  const {g,z}=scene(0,1.2,'Digit7',25)
  const side=infected('off-axis',[.55,-14],11,true)
  Object.assign(side,{yaw:Math.PI,model:1,scale:1})
  g.enemies.unshift(side)
  g.horde.shoot()
  assert(z.hp<=0&&side.hp>0)
  assert.equal(g.effects.impacts[0].id,z.id)
})
test('close body hits tumble, head losses are fatal, light and distant hits retain the head',()=>{
  for(const [id,y,d,loss,knock] of [['Digit8',1.13,5,0,true],['Digit8',1.51,4,head,true],
    ['Digit7',1.51,21,head,false],['Digit0',1.51,3,head,true],
    ['Digit8',1.51,20,0,false],['Digit6',1.51,4,0,false]]){
    const {g,z}=scene(0,y,id,d)
    g.horde.shoot()
    assert.equal(z.missing,loss)
    assert.equal(!!z.ragdoll,knock)
    assert.equal(g.stats.kills,1)
    if(knock){
      run(g,.37)
      assert(z.p[1]<-d-.37)
    }
    impact(g,z,head)
    assert.equal(g.stats.kills,1)
    assert.equal(g.effects.impacts.length,1)
  }
})
test('only heavy plate, bomb suits and full engineer armour take five times the damage to kill',()=>{
  for(const preset of [48,49,60])for(const hp of [69,98]){
    const {g,z}=scene(0,1)
    z.attire=attireCode(g.seedInt,z.id,{preset,environment:'military',infected:true,weather:'Snow'})
    z.hp=hp
    for(let i=1;i<=10;i++){
      g.horde.hurt(z,hp/2,1,null,i%2===0)
      assert(Math.abs(z.hp-hp*(1-i/10))<1e-9)
      assert.equal(g.stats.kills,Number(i===10))
    }
    assert.equal(z.hp,0)
    assert(!g.injuredInfected[z.id])
  }
  for(const preset of [0,32,33,41,45,46,47,50,57,59]){
    const {g,z}=scene(0,1)
    z.gear='vest'
    if(preset)z.attire=attireCode(g.seedInt,z.id,{preset})
    g.horde.hurt(z,z.hp)
    assert.equal(g.stats.kills,1)
  }
})
test('a heavy helmet takes the headshot bonus and only breaks on a lethal hit',()=>{
  const {g,z}=scene(0,1.51,'Digit7')
  z.attire=attireCode(g.seedInt,z.id,{preset:48})
  const hp=z.hp
  g.horde.shoot()
  assert.equal(z.hp,hp-shotPower('warden',4,head)/5)
  assert(z.hp>0&&z.ragdoll)
  assert.equal(g.effects.impacts[0].loss,0)
  assert.equal(g.shotFX.down,0)
  impact(g,z,head)
  assert(z.hp<=0)
  assert.equal(z.missing,head)
  assert.equal(g.stats.kills,1)
})
test('heavy suits scale limb wounds and blasts, preserving nonlethal blast victims intact',()=>{
  const {g,z}=scene(0,1)
  z.attire=attireCode(g.seedInt,z.id,{preset:49})
  const hp=z.hp
  impact(g,z,leftArm)
  impact(g,z,rightLeg)
  assert.equal(z.hp,hp-(11+14)/5)
  const mask=leftArm|rightLeg
  assert.equal(z.missing,mask)
  g.horde.hurt(z,200,1,null,false,true)
  assert.equal(z.hp,hp-45)
  assert.equal(z.missing,mask)
  assert.equal(g.effects.impacts.at(-1).loss,0)
  g.horde.hurt(z,z.hp*5,1,null,false,true)
  assert.equal(g.stats.kills,1)
})
test('an injured actor can lose all four limbs in succession, including during a fall',()=>{
  const {g,z}=scene(0,.78)
  for(const part of limbs){
    impact(g,z,part)
    run(g,.08)
    assert(z.ragdoll&&z.hp>0)
    assert.equal(z.ragdoll.missing,z.missing)
    assert(z.ragdoll.joints.every(p=>p.toArray().every(Number.isFinite)))
  }
  assert.equal(z.missing,arms|legs)
  const save=JSON.parse(JSON.stringify(g.snapshot()))
  assert(!save.enemies[0].ragdoll)
  const loaded=world({saved:save})
  assert.equal(loaded.enemies[0].missing,arms|legs)
  assert.equal(loaded.enemies[0].hp,z.hp)
  assert(!loaded.effects.impacts.length)
  run(g,3.08)
  assert(!z.ragdoll&&z.speed>0&&z.speed<.38)
  assert.equal(injuryClip(z,0,g.time)[0],'crawl')
  assert.equal(g.stats.kills,0)
})
test('loss of both legs lowers hit, attack and idle height and prevents climbing',()=>{
  const {g,z}=scene(0,1.2,'Digit8',4,legs)
  assert.equal(injuryClip(z,0,0)[0],'rest')
  assert(!g.horde.climbs.try(g,z,[0,1],g.p))
  g.horde.shoot()
  assert(!g.shotFX.hit&&z.hp>0)
  g.cooldown=0;g.aim.y=.44
  g.horde.shoot()
  assert(g.shotFX.hit&&z.hp<=0)
  assert.equal(z.missing,legs|head)
  assert.equal(injuryClip(z,0,0)[0],'expire')
  const attacks=new Set()
  for(const mask of [legs,arms,leftArm,rightArm]){
    const {g,z}=scene(0,1.2,'Digit7',.76,mask)
    let hit=0
    g.bite=()=>hit++
    z.attack=.61;z.wait=1;z.see=true
    attacks.add(injuryClip(z,4,0)[0])
    run(g,.23)
    assert.equal(hit,1)
  }
  assert.deepEqual(attacks,new Set(['snap','bite','swingL','swingR']))
})
test('the smallest remaining torso settles and yields one loot drop at different rates',()=>{
  for(const hz of [24,60,144]){
    const {g,z}=scene(0,1.18,'Digit7',4,15)
    impact(g,z,head)
    run(g,5,hz)
    assert.equal(z.missing,31)
    assert(z.ragdoll.sleeping)
    assert(z.dropped&&z.fall===1)
    assert.equal(g.drops.length,1)
    assert.equal(g.stats.kills,1)
    const h=world({saved:JSON.parse(JSON.stringify(g.snapshot()))})
    run(h,.3)
    assert.equal(h.enemies[0].missing,31)
    assert.equal(h.drops.length,1)
  }
})
test('a roof hit releases the climbing reservation and clears the parked vehicle',()=>{
  const t=flat(),z=infected('rider',[0,-3],21,true)
  t.vehicles.push({id:'vehicle',p:z.p.slice(),u:[1,0],model:2,y:0,yaw:Math.PI/2})
  const g=world({mode:'horde'},t)
  z.support='vehicle';z.floorY=deckFloor(g.space,z)
  g.enemies=[z]
  impact(g,z,trunk)
  assert(z.ragdoll)
  run(g,.35)
  assert(!z.support&&!z.vault)
  assert(z.ragdoll.joints[0].y>1.44)
  run(g,4.65)
  assert(z.ragdoll.sleeping)
})
test('impact history is bounded and expires without spending more inventory',()=>{
  const {g}=scene(0,1)
  for(let i=0;i<85;i++)impact(g,infected('z'+i,[0,-12],11,true),trunk)
  assert.equal(g.effects.impacts.length,64)
  assert.equal(g.effects.impacts.at(-1).id,'z84')
  g.time+=34;g.effects.update(g,.016)
  assert.equal(g.effects.impacts.length,0)
})
