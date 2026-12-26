import assert from 'node:assert/strict'
import test from 'node:test'
import {advance,aimAt,flat,input,world} from './fixture.mjs'
import {dist} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {listen,dueToListen} from '../src/infected-hearing.js'
import {nightWatch,NIGHT_AGGRESSION} from '../src/night-watch.js'
import {selectGun,updateField,reloadField} from '../src/field-state.js'
import {handThrow} from '../src/effects.js'
import {breakCrossed} from '../src/windows.js'
import {useDoor} from '../src/interaction.js'
import {impactNoise} from '../src/impact-noise.js'
import {mountedSight,mountedImpact} from '../src/mount-impact.js'
import {hearVisitor,privateSignals} from '../src/raid-signals.js'
import {Sound} from '../src/audio.js'
import {ringingLure} from '../src/audio-space.js'

const wall=z=>({a:[-9,z],b:[9,z],y:0,r:.055,h:3})
function lane(id,d){
  const g=world({mode:'explore'},flat(0,0,[wall(-d)]))
  assert.ok(selectGun(g,id))
  g.aim={p:[0,0],y:1.19,axis:[0,0,-1]}
  return g
}

test('breaking a barrier attracts a neighbour without distracting the infected that broke it',()=>{
  const d=flat(),p=[0,-2],id='yard'
  d.doors.push({id,p,a:[-.86,-2],b:[.86,-2],y:0,out:[0,1],u:[1,0],w:1.72,name:'Hall'})
  const g=world({},d),breaker=infected('breaker',[0,-2.6],7,true)
  for(let i=0;i<4;i++)g.bash(breaker)
  const events=g.horde.sounds.events
  assert.equal(events.length,1)
  assert.deepEqual(events[0].p,p)
  assert.equal(listen(g,breaker,0,events),undefined)
  assert.equal(listen(g,{id:'other',p:[0,-6]},0,events),events[0])
})

test('one suppressed shot can draw separate listeners to the muzzle and the distant surface',()=>{
  const g=lane('fw060',27)
  g.horde.shoot()
  assert.equal(g.shotFX.surface,'wall')
  assert.equal(g.horde.sounds.events.length,2)
  const [gun,hit]=g.horde.sounds.events
  assert.equal(gun,g.horde.noise)
  assert.deepEqual(gun.p,g.p)
  assert.ok(hit.impact&&hit.radius<gun.radius)
  assert.deepEqual(hit.p,g.shotFX.point.p)
  assert.equal(listen(g,{p:[0,-2]},0,[gun,hit]),gun)
  assert.equal(listen(g,{p:[0,-24]},0,[gun,hit]),hit)
  assert.equal(gun.decoy,false)
  assert.equal(hit.decoy,false)
  const close=lane('fw060',2)
  close.horde.shoot()
  assert.equal(close.horde.sounds.events.length,1)
})

test('a mounted sight is silent, a real round rings the obstruction, an explosive leaves one blast',()=>{
  for(const kind of ['rotary','rocket']){
    const g=world({},flat(0,0,[wall(-17)])),v={id:'hull'}
    const ray={p:[0,-1],y:1.23,dir:[0,-1],pitch:0,range:49,kind}
    const sight=mountedSight(g,v,ray)
    assert.equal(sight.surface,'wall')
    assert.equal(g.horde.sounds.events.length,0)
    mountedImpact(g,v,ray)
    const events=g.horde.sounds.events
    assert.equal(events.length,2)
    assert.equal(events[0].vehicle,v.id)
    assert.deepEqual(events[0].p,ray.p)
    assert.deepEqual(events[1].p,sight.p)
    assert.equal(!!events[1].impact,kind==='rotary')
    assert.equal(g.horde.noise,kind==='rotary'?events[0]:events[1])
  }
})

test('only confirmed drops sound at their landing, with material, load and crouch affecting carry',()=>{
  const reach=(id,n=1,crouch=false)=>{
    const g=world(),heard=[]
    g.crouch=crouch;g.bag={[id]:n}
    g.sound=(id,p,amp,y)=>heard.push({id,p,amp,y})
    g.addDrop([1,0],'dropped',null,{cloth:1})
    assert.ok(!g.drop(id,n+1))
    assert.equal(g.horde.sounds.events.length,0)
    assert.ok(g.drop(id,n))
    const f=g.drops.at(-1),[e]=g.horde.sounds.events
    assert.deepEqual(e.p,f.p)
    assert.ok(dist(g.p,e.p)>.7)
    assert.equal(e.y,f.y-.12)
    assert.equal(heard[0].id,'drop')
    assert.deepEqual(heard[0].p,e.p)
    return e.radius
  }
  const scrap=reach('scrap')
  assert.ok(reach('cloth')<scrap)
  assert.ok(reach('scrap',6)>scrap)
  assert.ok(reach('scrap',1,true)<scrap)
})

test('placing a barricade makes one construction noise at the door after the plan succeeds',()=>{
  const d=flat(),p=[0,-2],a=[-.86,-2],b=[.86,-2],id='gate'
  d.doors.push({id,p,a,b,y:0,out:[0,1],u:[1,0],w:1.72,name:'Hall'})
  d.solids.push({a,b,door:id,h:3,r:.08,y:0})
  const g=world({},d),heard=[]
  g.sound=(id,p)=>heard.push({id,p})
  g.bag={board:1}
  assert.ok(!g.build('board',{turn:0,p:[14,0]}))
  assert.equal(g.horde.sounds.events.length,0)
  aimAt(g,p,1)
  assert.ok(g.use('board'))
  assert.equal(g.horde.sounds.events.length,1)
  const [event]=g.horde.sounds.events
  assert.ok(dist(event.p,p)<.7&&dist(g.p,event.p)<dist(g.p,p))
  assert.deepEqual(heard,[{id:'build',p:event.p}])
})

test('a tap before sunset keeps its original range when a new night listener arrives',()=>{
  const g=world()
  g.clock=720
  const sunset=nightWatch(g).end
  g.clock=sunset-.08
  const day=impactNoise(g,g.p,g.y,18)
  g.clock=sunset+.06
  g.time=.1
  const outside=infected('late',[0,29],g.seedInt),near=infected('near',[0,12],g.seedInt)
  const check=()=>dueToListen(g,outside,g.horde.sounds.events,null,NIGHT_AGGRESSION,0)
  check()
  g.time=.26
  assert.equal(check(),false)
  assert.equal(listen(g,outside,0,[day],null,NIGHT_AGGRESSION),undefined)
  assert.equal(listen(g,near,0,[day],null,NIGHT_AGGRESSION),day)
  // A new strike at the same door in darkness really does carry farther.
  const night=impactNoise(g,g.p,g.y,18)
  g.time=.42
  assert.equal(check(),true)
  assert.equal(listen(g,outside,0,[day,night],null,NIGHT_AGGRESSION),night)
})

test('an intercept, a flying bolt and an expired round never report the wall behind them',()=>{
  const g=lane('fw060',27)
  g.enemies=[Object.assign(infected('first',[0,-7],7,true),{hp:1000,model:1,scale:1})]
  g.horde.shoot()
  assert.equal(g.shotFX.surface,'actor')
  assert.equal(g.horde.sounds.events.length,1)
  const bolt=lane('fw190',18)
  bolt.horde.shoot()
  assert.equal(bolt.shotFX.surface,'projectile')
  assert.equal(bolt.horde.sounds.events.length,1)
  const hit=[]
  bolt.sound=(id,p)=>hit.push({id,p})
  bolt.effects.update(bolt,.48)
  const strike=bolt.horde.sounds.events[1]
  assert.equal(hit[0].id,'boltStrike')
  assert.deepEqual(strike.p,hit[0].p)
  assert.ok(Math.abs(strike.p[1]+18)<.2)
  const miss=world()
  miss.effects.launch(miss,{p:[0,-4],y:3},1.3,'fw190')
  miss.effects.update(miss,2)
  assert.equal(miss.horde.sounds.events.length,0)
})

test('a released grenade sounds on the traced bounces, while prediction and cancellation stay silent',()=>{
  const g=world(),audio=[],heard=[]
  g.sound=(id,p)=>audio.push({id,p:p.slice()})
  const probe=handThrow(g.space,g,0,g.pitch,'grenade')
  for(let i=0;i<120;i++)if(g.effects.step(g,probe,1/60,0,true))break
  assert.ok(probe.bounced)
  assert.equal(audio.length,0)
  assert.equal(g.horde.sounds.events.length,0)
  g.bag.grenade=1
  assert.ok(g.effects.throw(g))
  g.stagger=.5
  advance(g,.55)
  assert.equal(audio.length,0)
  assert.equal(g.horde.sounds.events.length,0)
  assert.ok(g.effects.throw(g))
  for(let i=0;i<120;i++){
    g.update(1/60,input)
    for(const e of g.horde.sounds.events)if(!heard.includes(e))heard.push(e)
  }
  assert.deepEqual(audio.map(c=>c.id),['throw','clang','clang','boom'])
  assert.deepEqual(audio.map(c=>c.p),heard.map(e=>e.p))
  assert.ok(heard[0].radius<heard[2].radius&&heard[2].radius<heard[1].radius)
  assert.ok(heard[3].radius>80&&heard.every(e=>!e.decoy))
  assert.ok(dist(heard[3].p,probe.p)<.1)
})

test('charges tick for nearby ears and muted warnings, mines and remote charges fall quiet once armed',()=>{
  for(const source of ['fw171','fw161','fw170']){
    const g=world(),s=new Sound({captionMode:1,mute:true})
    g.sound=(id,p,amp,y)=>s.play(id,g,p,amp,y)
    const e={p:[6,-2],y:.078,source,fast:false,age:.3}
    assert.equal(g.effects.settle(g,e),false)
    assert.equal(g.horde.sounds.events.length,1)
    const [placed]=g.horde.sounds.events
    assert.deepEqual(placed.p,e.p)
    g.time=.51
    g.effects.stationary(g,e,.51)
    g.horde.sounds.sample(g)
    const cues=g.horde.sounds.events
    if(source==='fw171'){
      assert.equal(cues.length,1)
      assert.equal(cues[0].radius,5)
      assert.equal(s.captions.read().lines[0].text,'Countdown ticks')
    }else assert.equal(cues.length,0)
  }
})

test('a reload makes a short mechanical contact only if the survivor reaches the refill',()=>{
  for(const cancel of [false,true]){
    const g=lane('warden',20)
    g.loaded.warden=0
    assert.ok(reloadField(g))
    const t=g.reload.length
    updateField(g,t*.43,input)
    assert.equal(g.horde.sounds.events.length,0)
    updateField(g,t*.21,{...input,jump:cancel})
    updateField(g,t*.42,input)
    assert.equal(g.horde.sounds.events.length,cancel?0:1)
    if(!cancel)assert.equal(g.horde.sounds.events[0].radius,4)
  }
})

test('a crossed upper pane reports its own storey once, and an intervening solid intercepts the shot',()=>{
  const pane={x:3,w:1.4,b:.66,h:1.7}
  const glazing={room:'shop',wall:1,a:[-3,-2],u:[1,0],out:[0,1],y:0,rise:3,levels:[[],[pane]]}
  for(const blocked of [true,false]){
    const solids=[{a:glazing.a,b:[3,-2],y:0,r:.055,h:8,glazing}]
    if(blocked)solids.push({...wall(-1),h:7})
    const g=world({},flat(0,0,solids)),audio=[]
    g.sound=id=>audio.push(id)
    const fire=()=>breakCrossed(g,{p:g.p,y:4.24},{p:[0,-6],y:4.24})
    assert.equal(fire(),!blocked)
    assert.equal(fire(),false)
    assert.equal(g.horde.sounds.events.length,blocked?0:1)
    if(blocked)continue
    assert.deepEqual(audio,['shatter'])
    const [cue]=g.horde.sounds.events
    assert.deepEqual(cue.p,[0,-2])
    assert.equal(cue.y,3)
    assert.equal(cue.radius,21)
  }
})

test('crowded incidental impacts preserve every explicit report and cannot occupy more than three slots',()=>{
  for(const count of [5,8]){
    const g=world()
    const alarms=Array.from({length:count},(_,i)=>g.horde.hear([i,9],i?47:22,1,i>0))
    const last=g.horde.noise
    for(let i=0;i<200;i++)impactNoise(g,[i,-7],0,5+i%25)
    const list=g.horde.sounds.events
    assert.equal(list.length,8)
    assert.equal(list.filter(e=>e.impact).length,8-count)
    assert.ok(alarms.every(a=>list.includes(a)))
    assert.equal(g.horde.noise,last)
  }
})

test('a careful latch, a normal opening and a rushed opening carry different distances with one door event',()=>{
  const f={id:'shop',p:[0,-1],u:[1,0],out:[0,1],y:0,w:1.4}
  const radii=[],gains=[]
  for(const [crouch,speed] of [[true,.72],[false,0],[false,4.7]]){
    const g=world()
    Object.assign(g,{crouch,speed})
    g.sound=(id,p,gain)=>{assert.equal(id,'door');gains.push(gain)}
    assert.ok(useDoor(g,f))
    const [e]=g.horde.sounds.events
    assert.equal(e.door,f.id)
    radii.push(e.radius)
    const guest={g,following:true,nearby:true,outbox:[['door',f.id,true]],peer:{}}
    assert.equal(privateSignals(guest),undefined)
    assert.equal(g.horde.sounds.events.length,1)
  }
  for(const values of [radii,gains])assert.ok(values[0]<values[1]&&values[1]<values[2])
})

test('a guest lure rings and captions its actual deck on the host without a second save or throw',()=>{
  const g=world(),s=new Sound({captionMode:1,mute:true})
  const host={g,peer:{p:[0,0],y:3},elapsed:1}
  const sounds=[]
  g.sound=(id,p,amp,y)=>{sounds.push(id);s.play(id,g,p,amp,y)}
  const data={noise:[8,0,3,47,true,false]}
  hearVisitor(host,data)
  hearVisitor(host,data)
  assert.deepEqual(sounds,['lure'])
  assert.equal(g.horde.sounds.events.length,1)
  assert.ok(!g.lure&&!g.snapshot().lures)
  assert.equal(ringingLure(g).y,3)
  s.captions.advance(g,true)
  assert.equal(s.captions.read().lines[0].direction,'Right · Above')
  g.time=8.01
  assert.ok(!ringingLure(g))
})
