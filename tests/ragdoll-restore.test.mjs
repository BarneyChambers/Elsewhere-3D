import test from 'node:test'
import assert from 'node:assert/strict'
import {add,contains,dist,rect} from '../src/geo.js'
import {infected,infectedSnapshot,infectedState,MAX_INFECTED} from '../src/horde.js'
import {encodeHorde} from '../src/horde-wire.js'
import {mountedImpact} from '../src/mount-impact.js'
import {SharedState} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {attireCode} from '../src/wardrobe/encounters.js'
import {partition} from '../tools/population-grid.mjs'
import {world,flat,input} from './fixture.mjs'

const clone=v=>JSON.parse(JSON.stringify(v))
const checkpoint=g=>validateSurvivor(clone(g.snapshot()))
const tick=(g,dt,keys)=>g.update(dt,{...input,...keys})
function resume(state){
  const g=world({mode:state.mode,saved:clone(state),benchmark:true})
  g.readyAtSpawn(true)
  return g
}
function street(speed){
  const g=world({mode:'explore',benchmark:true})
  g.readyAtSpawn()
  const v={id:'ride',type:'car',model:0,yaw:0,u:[0,-1],p:[0,0],y:0,v:speed,hp:100,fuel:95}
  g.vehicles.ride=v;g.driving=v.id;g.speed=Math.abs(speed);g.reindex()
  const z=infected('target',[speed>0?.51:0,-4*Math.sign(speed)],3)
  Object.assign(z,{hp:98,scale:1,model:1,yaw:Math.PI,wait:1,sight:100,wander:5})
  g.enemies=[z]
  return g
}

test('bumper contact, free flight and a rising actor resume at the same pose without a second hit',()=>{
  for(const hz of [30,60,120])for(const speed of [15,-5]){
    const g=street(speed),z=g.enemies[0],copies=[]
    const phases=speed>0?[0,.26,.72]:[0,.26,.72,2.18]
    for(let i=0;i<4*hz;i++){
      const keys=i/hz<.48?speed>0?{w:true}:{s:true}:{jump:true}
      tick(g,1/hz,keys)
      const b=z.ragdoll
      for(const copy of copies){
        tick(copy,1/hz,keys)
        const actor=copy.enemies[0],other=actor.ragdoll
        assert.equal(!!other,!!b)
        assert.equal(actor.hp,z.hp)
        assert.equal(copy.stats.kills,g.stats.kills)
        assert.ok(dist(actor.p,z.p)<.035)
      }
      if(!b||!phases.length||b.age<phases[0])continue
      const phase=phases.shift(),saved=checkpoint(g)
      assert.equal(!!b.gettingUp,phase===2.18)
      assert.ok(!Object.hasOwn(saved.enemies[0],'ragdoll'))
      const copy=resume(saved),actor=copy.enemies[0],other=actor.ragdoll
      assert.ok(!Object.keys(actor).includes('ragdoll')&&!Object.hasOwn(actor,'knockdown'))
      assert.ok(!Object.hasOwn(structuredClone(actor),'ragdoll'))
      for(const k of ['joints','velocity','links','origin','side','carId','age','movingFor','quiet']){
        assert.deepEqual(other[k],b[k],k)
      }
      assert.deepEqual(other.gettingUp??null,b.gettingUp??null)
      assert.notEqual(other.joints[0],b.joints[0])
      assert.deepEqual(infectedSnapshot(actor).knockdown,saved.enemies[0].knockdown)
      copies.push(copy)
    }
    assert.equal(phases.length,0)
    for(const copy of copies){
      const actor=copy.enemies[0]
      assert.equal(!!actor.ragdoll?.sleeping,speed>0)
      assert.equal(copy.drops.filter(d=>d.id==='drop/target').length,+(speed>0))
      if(speed<0)assert.ok(actor.hp>0&&!actor.ragdoll&&actor.alert>0)
    }
  }
})

test('a saved sleeper wakes on recontact and the same belongings survive cleanup',()=>{
  const g=street(15)
  for(let i=0;i<240;i++)tick(g,1/60,i<29?{w:true}:{jump:true})
  const saved=checkpoint(g),record=saved.enemies[0].knockdown
  assert.ok(record.sleep&&!record.velocity&&JSON.stringify(record).length<850)
  const copy=resume(saved),z=copy.enemies[0],from=z.p.slice(),v=copy.vehicles.ride
  assert.ok(z.ragdoll.sleeping)
  assert.deepEqual(z.ragdoll.joints,g.enemies[0].ragdoll.joints)
  assert.ok(z.ragdoll.velocity.every(v=>v.lengthSq()===0))
  const loot=()=>copy.drops.filter(d=>d.id==='drop/target')
  const [drop]=loot()
  v.p=add(z.p,v.u,-2.57);copy.p=v.p.slice();v.v=10;copy.reindex()
  for(let i=0;i<42;i++)tick(copy,1/60,{w:true})
  assert.ok(dist(from,z.p)>.18)
  assert.deepEqual(drop.p,z.p)
  assert.equal(loot().length,1)
  assert.equal(copy.stats.kills,1)
  copy.time+=46;copy.horde.prune()
  assert.equal(copy.enemies.length,0)
  assert.equal(loot()[0],drop)
  assert.equal(drop.kind,'dropped')
})

test('mounted explosives preserve missing chains, a wounded survivor and one drop per eligible actor',()=>{
  for(const kind of ['rocket','grenade']){
    const g=world({mode:'explore'})
    g.readyAtSpawn()
    g.enemies=Array.from({length:3},(_,i)=>{
      const z=infected('z'+i,[0,-8-i],9,true)
      z.attire=attireCode(g.seedInt,z.id,{preset:i===1?48:1})
      return Object.assign(z,{hp:98,scale:1,yaw:Math.PI})
    })
    const hit=mountedImpact(g,{id:'carrier'},{kind,p:[1,-9],y:18,pitch:Math.PI/2,dir:[0,-1],range:52})
    assert.equal(hit.kills,2)
    assert.ok(g.enemies.some(z=>z.missing))
    assert.ok(g.enemies.every(z=>z.ragdoll.age===0))
    const air=resume(checkpoint(g))
    for(let i=0;i<28;i++)tick(air,1/60)
    const copy=resume(checkpoint(air))
    for(const [i,z] of copy.enemies.entries()){
      assert.deepEqual(z.ragdoll.joints,air.enemies[i].ragdoll.joints)
      assert.equal(z.missing,g.enemies[i].missing)
    }
    for(let i=0;i<300;i++)tick(copy,1/60)
    assert.equal(copy.stats.kills,2)
    assert.ok(!copy.enemies[1].ragdoll&&copy.enemies[1].hp>0)
    assert.ok(copy.enemies.every(z=>z.hp>0||z.ragdoll.sleeping))
    assert.deepEqual(copy.drops.filter(d=>d.id.startsWith('drop/z')).map(d=>d.id).sort(),['drop/z0','drop/z2'])
  }
})

test('a body on a planter resumes midway through sliding off or settles with its gear if the planter breaks',()=>{
  for(const h of [.41,.92])for(const alive of [true,false]){
    const shape=rect([0,-5.85],[1,0],4,2.2)
    const tile=()=>flat(0,0,shape.map((a,i)=>({a,b:shape[(i+1)%4],r:.055,y:0,h,shape})))
    const g=world({mode:'explore'},tile())
    g.readyAtSpawn()
    const z=Object.assign(infected('prop0',[0,-4],3),{scale:1,model:1,hp:98,yaw:0})
    g.enemies=[z]
    if(!alive)g.horde.hurt(z,999)
    g.horde.contacts.scatter(g,z,[0,-1],3.3,1)
    const b=z.ragdoll
    for(let i=0;i<180;i++){
      tick(g,1/60)
      for(const [j,p] of b.joints.entries())if(contains([p.x,p.z],shape))assert.ok(p.y>=h+b.radii[j]-.002)
      if(alive?b.gettingUp?.shift&&b.gettingUp.at-b.age<.27:b.sleeping)break
    }
    assert.ok(alive?b.gettingUp?.shift:b.sleeping&&b.raised)
    const d=tile(),copy=world({mode:'explore',saved:checkpoint(g)},d)
    copy.readyAtSpawn(true)
    const actor=copy.enemies[0],body=actor.ragdoll
    assert.deepEqual(body.joints,b.joints)
    if(alive){
      assert.deepEqual(body.gettingUp,b.gettingUp)
      for(let i=0;i<140&&actor.ragdoll;i++)tick(copy,1/60)
      assert.ok(!actor.ragdoll&&!copy.space.solid(actor.p,0,.31))
      assert.equal(copy.stats.kills,0)
    }else{
      const drops=()=>copy.drops.filter(d=>d.id==='drop/prop0')
      assert.equal(drops()[0].y,h+.12)
      copy.activateSector(d);tick(copy,1/60)
      assert.equal(drops()[0].y,h+.12)
      for(const s of d.solids)s.snapped=true
      for(let i=0;i<165;i++)tick(copy,1/60)
      assert.ok(body.sleeping&&!body.raised&&body.origin.y===0)
      assert.equal(drops().length,1)
      assert.equal(copy.stats.kills,1)
      assert.deepEqual(drops()[0].p,actor.p)
      assert.equal(drops()[0].y,.12)
      checkpoint(copy)
    }
  }
})

test('legacy checkpoints, travellers and live frames stay lean while the shared checkpoint keeps one motion record',()=>{
  const a=world({mode:'explore'}),b=world({mode:'explore'})
  a.seatId='host';b.seatId='guest';b.p=[2,0]
  const room=new SharedState({mode:'explore',seed:'Unit',nonce:0})
  room.bind('host',a);room.bind('guest',b)
  const z=infected('curve',[.8,-3],42,true)
  a.enemies=[z];partition([a,b])
  const old=checkpoint(a)
  assert.ok(!old.enemies[0].knockdown&&!infectedState(old.enemies[0]).ragdoll)
  a.horde.contacts.scatter(a,z,[0,-1],6,1)
  const frame={seq:1,p:a.p,time:a.time,y:a.y}
  encodeHorde(a,frame,{})
  assert.equal(atob(frame.hordeDelta.rows).length,24)
  assert.ok(!JSON.stringify(frame).includes('knockdown'))
  const {personal}=room.checkpointGroup()
  assert.equal(personal.host.enemies[0],personal.guest.enemies[0])
  assert.deepEqual(infectedState(personal.host.enemies[0]).ragdoll.velocity,z.ragdoll.velocity)
  delete z.home
  assert.ok(!infectedSnapshot(z).knockdown)
})

test('a full wave uses bounded motion data and resumes with the active budget already counted',()=>{
  const g=world({mode:'horde',benchmark:true})
  g.readyAtSpawn()
  assert.equal(g.enemies.length,MAX_INFECTED)
  const plain=JSON.stringify(checkpoint(g)).length
  for(const z of g.enemies)g.horde.contacts.scatter(g,z,[0,-1],6,1)
  const packed=checkpoint(g)
  assert.ok(JSON.stringify(packed).length-plain<MAX_INFECTED*1600)
  const copy=resume(packed)
  assert.equal(copy.horde.contacts.active,MAX_INFECTED)
  assert.equal(copy.enemies.filter(z=>z.ragdoll).length,MAX_INFECTED)
  assert.deepEqual(copy.enemies.at(-1).ragdoll.velocity,g.enemies.at(-1).ragdoll.velocity)
})

test('impossible or oversized motion records fail validation before the actor is restored',()=>{
  const g=street(-5),z=g.enemies[0]
  g.horde.contacts.scatter(g,z,[0,-1],6,1)
  const file=checkpoint(g),actor=file.enemies[0],d=actor.knockdown
  const edited=number=>{
    const bin=Buffer.from(d.joints,'base64')
    bin.writeDoubleBE(number)
    return bin.toString('base64')
  }
  for(const patch of [
    {side:0},{age:-1},{quiet:3},{elapsed:3},{movingFor:60},{speed:-1},{floor:40000},
    {car:'__proto__'},{car:'a'.repeat(600)},{cache:{}},{indoor:'yes'},
    {raised:1},{raised:true},{shift:[0,0,.6]},{rise:0,start:d.joints,target:d.joints,shift:[0,5,.6]},
    {joints:'!'},{joints:d.joints.repeat(2)},{joints:edited(Infinity)},{joints:edited(90)},
    {velocity:'_'.repeat(d.velocity.length)},{velocity:undefined},{stance:d.velocity},
    {sleep:true,velocity:undefined},{rise:0},{rise:1,start:d.joints,target:d.joints},{start:d.joints},
    {pose:[10,40,40,0,1,0,0]},{pose:[10,40,7,-1,1,0,0]}
  ]){
    const candidate={...actor,knockdown:{...d,...patch}}
    assert.throws(()=>validateSurvivor({...file,enemies:[candidate]}),/infected/)
    assert.ok(!infectedState(candidate).ragdoll)
  }
})
