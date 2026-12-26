import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,input} from './fixture.mjs'
import {infected,infectedState,infectedSnapshot} from '../src/horde.js'
import {dist,heading,sub,turn} from '../src/geo.js'
import {contact} from '../src/infected-motion.js'
import {validateSurvivor} from '../src/survivor-save.js'

const rates=[20,30,60,120,165]
function street(hz,solids=[]){
  const g=world({mode:'survival'},flat(0,0,solids))
  Object.assign(g,{p:[0,-.97],y:0,clock:720,ready:true,rain:0,volume:0,torch:false})
  g.horde.cooldown=30
  const hits=[]
  g.bite=z=>hits.push({at:g.time,id:z.id})
  const actor=(id,p,yaw)=>Object.assign(infected(id,p,g.seedInt),
    {sight:0,wait:0,yaw,scale:1,pursuit:3.35,pace:2.4,dormant:true})
  const z=actor('judge',[0,0],0)
  g.enemies=[z]
  const step=()=>{g.time+=1/hz;g.horde.update(1/hz)}
  return {g,z,hits,actor,step}
}

test('a chase reversal plants before translating. Physical recoil and foot phase stay independent',()=>{
  for(const hz of rates){
    const {g,z,step}=street(hz)
    g.p=[0,48]
    Object.assign(z,{memory:[0,16],memoryY:0,alert:7,sight:1,yaw:0,speed:z.pursuit})
    const phase=z.phase
    let start
    for(let i=0;i<hz*.7;i++){
      const p=z.p,yaw=z.yaw
      step()
      const d=dist(z.p,p)
      assert.ok(d<=z.pursuit/hz+1e-6)
      assert.ok(Math.abs(turn(yaw,z.yaw))<=5.8/hz+1e-6)
      if(d>1e-6){
        start??=g.time
        assert.ok(Math.abs(turn(z.yaw,heading(sub(z.p,p))))<Math.PI/2)
      }else if(!start)assert.equal(z.phase,phase)
    }
    assert.ok(start>.26&&start<.42&&z.p[1]>.66)
  }
})

test('a rear contact has to turn before it can begin a real swing',()=>{
  for(const hz of rates){
    const {g,z,hits,step}=street(hz)
    z.yaw=Math.PI
    step()
    assert.equal(z.attack,0)
    for(let i=0;i<hz&&!z.attack;i++)step()
    assert.ok(g.time>.29&&g.time<.46&&Math.abs(z.yaw)<1.13)
    for(let i=0;i<hz*.53;i++)step()
    assert.equal(hits.length,1)
    assert.ok(hits[0].at>.68)
  }
})

test('a swipe commits before contact. A lateral escape wins, staying in reach still hurts after a checkpoint',()=>{
  for(const hz of rates)for(const dodge of [false,true])for(const restore of [false,true]){
    const {g,z,hits,step}=street(hz)
    let a=z,locked
    for(let i=0;i<hz*.62;i++){
      if(dodge&&g.time>=.1){
        const angle=(g.time-.1)*5.8
        g.p=[.97*Math.sin(angle),-.97*Math.cos(angle)]
      }
      if(restore&&a===z&&a.attack>0&&a.attack<=.73){
        a=infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))
        g.enemies=[a]
      }
      step()
      if(a.attack>.35&&a.attack<.76){
        locked??=a.yaw
        assert.equal(a.yaw,locked)
      }
    }
    assert.equal(hits.length,dodge?0:1)
    if(restore)assert.notEqual(a,z)
    if(!dodge)assert.ok(Math.abs(hits[0].at-contact/1.37-1/hz)<1/hz+.001)
  }
})

test('a faster pursuer can catch a departing walker in stride. A slower one cannot borrow speed',()=>{
  for(const hz of [20,30,60,120])for(const model of [1,2,3,4])for(const pace of ['crouch','walk','run']){
    const {g,z,hits}=street(hz)
    z.model=model;z.scale=model===2?.91:1
    z.pursuit=pace==='walk'?5:3.2
    g.p=[0,-4.3];g.crouch=pace==='crouch'
    let launch,angle,previous=z.p
    for(let i=0;i<4*hz&&!hits.length;i++){
      const speed=z.speed
      g.update(1/hz,{...input,w:true,run:pace==='run'})
      assert.ok(dist(previous,z.p)<=z.pursuit/hz+1e-6)
      previous=z.p
      if(z.attack===1){
        assert.ok(z.swingSpeed>0&&z.swingSpeed<=speed)
        launch=g.time
      }
      if(z.attack>.4&&z.attack<.76){
        angle??=z.yaw
        assert.equal(z.yaw,angle)
      }
    }
    if(pace==='run')assert.ok(!launch&&!hits.length)
    else{
      assert.equal(hits.length,1)
      assert.ok(hits[0].at>=launch+contact/1.37-1e-7)
    }
  }
})

test('a normal sidestep clears the extended palm in either direction. Starting late leaves too little time',()=>{
  for(const hz of [20,30,60,120])for(const side of ['a','d'])for(const delay of [.1,.27]){
    const {g,z,hits}=street(hz)
    z.model=1
    for(let i=0;i<hz*.6;i++)g.update(1/hz,{...input,[side]:i/hz>=delay})
    assert.equal(hits.length,delay===.1?0:1)
  }
})

test('a saved running swing retains one speed and loses it on interruption',()=>{
  const {g,z}=street(60)
  g.p=[0,-4.3];z.pursuit=5
  for(let i=0;i<180&&z.attack<=0;i++)g.update(1/60,{...input,w:true})
  assert.ok(z.swingSpeed>2.5)
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const restored=infectedState(save.enemies[0])
  assert.equal(restored.swingSpeed,z.swingSpeed)
  for(const bad of [{swingSpeed:NaN},{swingSpeed:8},{swingSpeed:-1},{attack:0}]){
    assert.throws(()=>validateSurvivor({...save,enemies:[{...save.enemies[0],...bad}]}),/infected|saved values/)
  }
  g.horde.hurt(z,4)
  assert.equal(z.attack,0)
  assert.ok(!Object.hasOwn(infectedSnapshot(z),'swingSpeed'))
})

test('neighbours make room for a reaching arm and keep the existing minimum damage interval',()=>{
  for(const hz of rates){
    const {g,actor,step,hits}=street(hz)
    g.p=[0,0]
    g.enemies=Array.from({length:6},(_,i)=>{
      const a=i*Math.PI/3
      return Object.assign(actor('crowd-'+i,[Math.sin(a)*1.12,Math.cos(a)*1.12],-a),
        {alert:11,see:true,model:1,memory:g.p.slice(),memoryY:0})
    })
    const starts=new Map()
    for(let i=0;i<hz*3;i++){
      step()
      for(const z of g.enemies)if(z.attack===1&&!starts.has(z))starts.set(z,g.time)
      assert.ok(g.enemies.filter(z=>z.attack>1-contact).length<=3)
    }
    assert.equal(starts.size,6)
    const times=[...starts.values()]
    assert.ok(times[5]-times[0]>.78&&times[5]<1.44)
    assert.ok(hits.length>=2)
    for(let i=1;i<hits.length;i++)assert.ok(hits[i].at-hits[i-1].at>=.421-1e-6)
  }
})

test('a newly closed door between eye samples prevents the start of a blow',()=>{
  const {z,g,step,hits}=street(60,[{a:[-2,-.49],b:[2,-.49],door:'front',r:.08,y:0,h:3}])
  g.space.open.add('front')
  z.wait=.022
  step()
  assert.ok(z.see&&!z.attack)
  g.space.open.delete('front');g.navVersion++
  step()
  assert.equal(z.attack,0)
  for(let i=0;i<45;i++)step()
  assert.deepEqual(hits,[])
})

test('the same attacker at rest gets the same recovery sequence at every tick rate and through a save',()=>{
  const sequences=[]
  for(const hz of rates){
    const {z,g,step}=street(hz)
    const waits=[]
    for(let i=0;i<9*hz&&waits.length<4;i++){
      step()
      if(g.enemies[0].attack===1)waits.push(g.enemies[0].wait)
      if(i===hz)g.enemies=[infectedState(JSON.parse(JSON.stringify(infectedSnapshot(z))))]
    }
    assert.equal(new Set(waits).size,4)
    sequences.push(waits)
  }
  for(const waits of sequences)assert.deepEqual(waits,sequences[0])
})

test('darkness cannot accelerate a physical about-face when a noise arrives from behind',()=>{
  for(const hz of rates)for(const clock of [720,1200]){
    const {g,z,step}=street(hz)
    g.clock=clock;g.p=[0,-49]
    g.horde.hear([0,6],24,1)
    for(let i=0;i<hz;i++){
      const yaw=z.yaw
      step()
      assert.ok(Math.abs(turn(yaw,z.yaw))<=5.8/hz+.00001)
    }
    assert.ok(z.p[1]>.04&&Math.abs(z.yaw)>3)
  }
})
