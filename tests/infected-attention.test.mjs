import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {infected,infectedState} from '../src/horde.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist,turn} from '../src/geo.js'
import {CoopWorld} from '../src/coop-world.js'

const barrier=(a,b,h=3)=>({a,b,h,r:.08,y:0})
const rates=[20,30,60,120]
function scene(distance,solids=[],hz=60){
  const g=world({mode:'survival'},flat(0,0,solids))
  const z=Object.assign(infected('judge',[0,0],g.seedInt),{yaw:0,dormant:true,sight:0})
  Object.assign(g,{p:[0,-distance],y:0,ready:true,volume:0,rain:0,clock:720,torch:false,enemies:[z]})
  g.horde.cooldown=99
  const calls=[]
  g.sound=name=>calls.push(name)
  const run=(ticks=1)=>{
    for(let i=0;i<ticks;i++){g.time+=1/hz;g.horde.update(1/hz)}
  }
  const recognise=()=>{
    for(let i=0;i<2*hz&&!z.see;i++)run()
    return z.see?g.time:Infinity
  }
  return {g,z,calls,run,recognise}
}

test('a fleeting silhouette draws a look without revealing a route or recruiting the street',()=>{
  for(const hz of rates){
    const {g,z,run,calls}=scene(13,[],hz)
    const listener=Object.assign(infected('listener',[3,0],9),{dormant:true,yaw:Math.PI,sight:5})
    g.enemies.push(listener)
    z.yaw=1.43
    run(Math.max(1,Math.floor(.08*hz)))
    assert.ok(z.notice&&z.focus&&!z.see&&!z.alert)
    assert.notEqual(z.focus.p,g.p)
    g.p[0]=40
    run(Math.round(.37*hz))
    assert.ok(Math.abs(turn(z.yaw,0))<.55)
    assert.deepEqual(z.focus.p,[0,-13])
    run(hz)
    assert.deepEqual(calls,[])
    assert.ok(!z.focus&&!z.notice&&!z.memory&&!z.seenVelocity&&!listener.memory&&!listener.alert)
    assert.deepEqual(z.p,z.home)
  }
})

test('clear central motion resolves sooner than a still shape and repeated checks on a frozen clock earn nothing',()=>{
  const times=[]
  for(const hz of rates){
    const still=scene(28,[],hz),moving=scene(28,[],hz)
    still.run()
    const start=still.z.focus.amount
    for(let i=0;i<20;i++)still.g.horde.sense(still.z,28,still.g)
    assert.equal(still.z.focus.amount,start)
    moving.g.speed=5.25;moving.g.velocity=[5.25,0]
    const a=still.recognise(),b=moving.recognise()
    assert.ok(a>.59&&a<1&&b<a-.16&&b>.18)
    times.push(a)
    const crouched=scene(12,[],hz)
    crouched.g.crouch=true
    assert.ok(crouched.recognise()>.48&&crouched.z.see)
    assert.ok(scene(12,[],hz).recognise()<=1/hz)
  }
  assert.ok(Math.max(...times)-Math.min(...times)<.08)
})

test('time behind cover cannot complete an uncertain sighting, including after a reload',()=>{
  const {g,z}=scene(28)
  const look=(at,hidden)=>{
    g.time=at;g.effects.obscured=()=>hidden;g.horde.sense(g.enemies[0],28,g)
  }
  look(.04,false);look(.15,false)
  const start=z.focus.amount
  assert.ok(start>.12&&start<.37)
  look(.21,true)
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const copy=g.enemies[0]=infectedState(save.enemies[0])
  assert.ok(copy.focus.interrupted)
  look(.28,false)
  assert.ok(!copy.see&&!copy.alert&&copy.focus.amount<start&&!copy.focus.interrupted)
  for(let i=1;i<=20;i++)look(.28+i*.05,i%2===1)
  assert.ok(!copy.see&&!copy.alert&&copy.focus.amount<=start)
  for(let i=1;i<=20;i++)look(1.28+i*.05,false)
  assert.ok(copy.see&&!copy.focus)
})

test('a partial look above cover takes time. Ducking, masonry and smoke each hide it',()=>{
  for(const hz of rates)for(const [h,crouch,smoke,seen] of [[1.37,false,false,true],[1.37,true,false,false],
    [2.3,false,false,false],[1.37,false,true,false]]){
    const {g,z,run,recognise}=scene(8,[barrier([-4,-4.7],[4,-4.7],h)],hz)
    g.crouch=crouch
    if(smoke)g.effects.obscured=()=>true
    run()
    assert.equal(!!z.focus,seen)
    assert.ok(!z.see&&!z.alert)
    const at=recognise()
    assert.equal(Number.isFinite(at),seen)
    if(seen)assert.ok(at>.49)
  }
})

test('a quiet crouch behind a coat stays hidden until close contact or an actual noise',()=>{
  for(const hz of rates)for(const noise of [false,true]){
    const {g,z,run}=scene(-1.36,[],hz)
    g.crouch=true
    run(hz)
    assert.ok(!z.see&&!z.alert&&!z.attack)
    if(noise)g.horde.hear(g.p,6,.55)
    else g.p=[0,.85]
    run(hz)
    assert.ok(z.see&&z.alert)
  }
})

test('a delayed bolt supplies a short bearing, even when its sender has moved to the other side',()=>{
  for(const hz of rates){
    const tracks=[]
    for(const side of [-1,1]){
      const {g,z,run}=scene(-49,[],hz)
      g.p[0]=side*42
      z.attire=49
      Object.assign(z,{alert:1,decoy:true,memory:[-4,0],memoryY:0,search:[-3,0],sight:5})
      const impact={source:'fw190',p:[0,.08],y:1.2,v:[0,-45],victim:z,age:.39}
      g.effects.settle(g,impact)
      assert.ok(z.hp>0&&z.stagger>0&&!z.see&&!z.decoy&&!z.search&&!z.observedAt)
      assert.ok(z.memory[1]>1&&z.memory[1]<1.5)
      const path=[]
      for(let i=0;i<hz;i++){
        run()
        assert.ok(!z.see&&!z.attack)
        path.push([z.p,z.yaw,z.memory,z.notice])
      }
      assert.ok(Math.abs(z.yaw)>2)
      tracks.push(path)
    }
    assert.deepEqual(...tracks)
  }
})

test('a lit interior or a real camp light reveals a silhouette. A partition blocks the lamp',()=>{
  for(const type of ['mains','switch','flame','dead','behind','torch','dark']){
    const {g,z,recognise}=scene(25,type==='behind'?[barrier([1,-28],[1,-22])]:[])
    g.clock=1360
    if(type==='mains'||type==='switch'){
      g.room={zones:[],id:'shop'}
      g.unlit={shop:type==='switch'}
    }
    if(type==='flame'||type==='behind'||type==='dead'){
      g.structures=[{id:'fireplace',type:'fire',p:[2,-25],y:0,until:g.clock+(type==='dead'?-1:5)}]
    }
    if(type==='torch')g.torch=true
    const at=recognise()
    assert.equal(!!z.see,['mains','flame','torch'].includes(type),type)
    if(type==='torch')assert.ok(at<.05)
  }
})

test('light from a second fire reaches around the partition regardless of placement order',()=>{
  for(const order of [[2,-2],[-2,2],[2,3]]){
    const {g,z,recognise}=scene(25,[barrier([1,-28],[1,-22])])
    g.clock=1360
    g.structures=order.map(x=>({id:'lamp'+x,type:'fire',p:[x,-25],y:0,until:g.clock+5}))
    recognise()
    assert.equal(!!z.see,order.includes(-2))
  }
})

test('a listener looking through a clear alley learns the location of the voice alone',()=>{
  for(const hz of rates){
    const {g,z,calls,run}=scene(8,[barrier([2,-10],[2,-1.2])],hz)
    const other=Object.assign(infected('other',[4,0],13),{yaw:-Math.PI/2,sight:0,dormant:true})
    g.enemies.push(other)
    run()
    assert.deepEqual(other.memory,[0,0])
    assert.notEqual(other.memory,z.p)
    assert.ok(!other.see&&!other.seenVelocity&&other.notice)
    assert.ok(g.space.cast(other.p,1.3,g.p,1.16,.069)<.999)
    assert.deepEqual(calls,['packCall'])
    g.p=[35,-11]
    run(hz)
    assert.ok(dist(other.p,other.memory)<4)
    assert.deepEqual(other.memory,[0,0])
  }
})

test('a second person cannot inherit recognition of a silhouette at the same point',()=>{
  const {g,z,run}=scene(15)
  g.crouch=true
  run(20)
  assert.ok(z.focus.amount>.26)
  const host=new CoopWorld(g,{host:true,send(){}})
  host.update(.13,{p:g.p.slice(),y:0,crouch:false})
  g.p=[0,55]
  z.sight=0
  run()
  assert.equal(z.focus.id,'guest')
  assert.ok(z.focus.amount<.1&&!host.pursued.has(z))
  run(45)
  assert.ok(host.pursued.has(z)&&!z.see)
})

test('checkpointed attention is detached, validated and resumes on the same sample',()=>{
  const {g,z,run}=scene(26)
  run(15)
  const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const [item]=save.enemies
  assert.deepEqual(item.focus,z.focus)
  const copy=infectedState(item)
  assert.notEqual(copy.focus.p,item.focus.p)
  for(const change of [{p:[0]},{amount:1},{amount:-1},{at:NaN},{y:Infinity},{id:{}},{player:'seat'},{interrupted:1}]){
    const bad={...item,focus:{...item.focus,...change}}
    assert.throws(()=>validateSurvivor({...save,enemies:[bad]}),/infected|saved values/)
  }
  const resumed=world({saved:save})
  const other=resumed.enemies[0]
  resumed.horde.cooldown=99
  for(let i=0;i<60&&!z.see;i++){
    run()
    resumed.time+=1/60;resumed.horde.update(1/60)
    assert.equal(other.see,z.see)
    assert.deepEqual(other.focus,z.focus)
  }
  assert.ok(z.see&&other.see)
})
