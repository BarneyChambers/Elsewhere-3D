import assert from 'node:assert/strict'
import test from 'node:test'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {listen} from '../src/infected-perception.js'
import {paneKey} from '../src/windows.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist} from '../src/geo.js'

const wall=(z,extra)=>({a:[-20,z],b:[20,z],r:.08,h:3,y:0,...extra})
function scene(solids=[],p=[0,46]){
  const g=world({mode:'survival'},flat(0,0,solids))
  const z=Object.assign(infected('ear',[0,0],g.seedInt),{dormant:true,yaw:0,sight:0,pace:2.4,pursuit:3})
  g.enemies=[z];g.p=p;g.ready=true;g.clock=720;g.torch=false;g.rain=g.volume=0
  const calls=[]
  g.sound=name=>calls.push(name)
  function run(ticks=1,hz=60){
    for(let i=0;i<ticks;i++){g.time+=1/hz;g.horde.update(1/hz)}
  }
  return {g,z,calls,run}
}

test('a short nearby tap wakes a distant listener before its next eye check at every simulation rate',()=>{
  for(const hz of [30,60,120]){
    const {g,z,run}=scene()
    z.sight=.66
    const p=[0,-5]
    g.horde.hear(p,9,.44)
    p[1]=10
    run(hz/5,hz)
    assert.ok(z.alert>0&&z.notice&&!z.see)
    assert.deepEqual(z.memory,[0,-5])
    run(hz,hz)
    assert.ok(z.p[1]<-1)
    assert.deepEqual(z.memory,[0,-5])
  }
})

test('a footfall can be heard on the way past, even if the next one falls beyond earshot',()=>{
  for(const hz of [30,60,120]){
    const {g,z,run}=scene([],[0,22])
    g.volume=25;g.sprint=true;z.sight=.63
    run(hz/6,hz)
    assert.deepEqual(z.memory,[0,22])
    g.p[1]=56
    run(hz,hz)
    assert.ok(!z.see&&z.p[1]>0)
    assert.deepEqual(z.memory,[0,22])
  }
})

test('a crouched survivor can stay behind a listener until a sound turns its head',()=>{
  const {g,z,calls,run}=scene([],[0,4])
  g.crouch=true;g.volume=1.34
  run(60)
  assert.ok(!z.see&&!z.alert&&!z.notice)
  assert.deepEqual(calls,[])
  g.signal()
  run(9)
  assert.ok(!z.see&&z.notice)
  assert.deepEqual(z.memory,[0,4])
  run(60)
  assert.ok(z.see&&z.alert>10)
  assert.deepEqual(calls,['call','investigate','spotted'])
})

test('a sighting supersedes a loud report and a masked step even while both are in the sound history',()=>{
  const {g,z,run}=scene([wall(1.5)])
  g.horde.hear([-12,0],74,2)
  run()
  assert.deepEqual(z.memory,[-12,0])
  g.p=[0,-9];g.velocity=[3,0];g.volume=10;z.sight=0
  run()
  assert.ok(z.see)
  g.p=[0,14];g.volume=0;z.sight=0
  run(55)
  assert.ok(!z.see&&z.alert<10.2)
  assert.deepEqual(z.seenVelocity,[3,0])
  assert.deepEqual(z.memory,[0,-9])
  g.horde.hear([8,0],38,1)
  run(12)
  assert.deepEqual(z.memory,[8,0])
  assert.equal(z.seenVelocity,undefined)
})

test('weak late impacts cannot replace a crash or reappear when it expires',()=>{
  const {g,z,run}=scene()
  g.horde.hear([-8,0],74,.6)
  run(12)
  g.horde.hear([3,0],6,2)
  run(60)
  assert.deepEqual(z.memory,[-8,0])
  g.horde.hear([3,0],6,1)
  run(12)
  assert.deepEqual(z.memory,[3,0])
})

test('opening a door admits a ringing alarm but cannot replay an already muffled impact',()=>{
  for(const decoy of [false,true]){
    const {g,z,run}=scene([wall(-4,{door:'gate'})])
    g.horde.hear([0,-8],10,2,decoy)
    run(12)
    assert.equal(z.alert,0)
    g.space.open.add('gate');g.navVersion++
    run(30)
    assert.equal(z.alert>0,decoy)
    if(decoy)assert.deepEqual(z.memory,[0,-8])
  }
})

test('an unseen player on either side of the lure range boundary makes no difference to the investigation',()=>{
  const paths=[]
  for(const distance of [2.9,26]){
    const {g,z,run}=scene([wall(1.5)],[0,distance])
    g.horde.hear([5,0],47,1.6,true)
    const path=[]
    for(let i=0;i<12;i++){
      run(7)
      assert.ok(z.decoy&&!z.see)
      assert.deepEqual(z.memory,[5,0])
      path.push(z.p)
    }
    paths.push(path)
  }
  assert.deepEqual(...paths)
})

test('two closed partitions muffle walking farther than one, while a gunshot carries through both',()=>{
  const {g,z}=scene([wall(-1),wall(-3,{door:'gate'})])
  const step={p:[0,-4.2],at:0,until:1,y:0,radius:10,motion:true}
  const shot={...step,motion:false,radius:74}
  assert.equal(listen(g,z,0,[step]),undefined)
  assert.equal(listen(g,z,0,[shot]),shot)
  g.space.open.add('gate')
  assert.equal(listen(g,z,0,[step]),step)
  assert.ok(g.space.cast(z.p,1.2,step.p,.91,.035)<.3)
})

test('an intact window transmits more than a board and less than an open pane',()=>{
  const pane={x:20,w:1.6,b:.65,h:1.7}
  const glazing={a:[-20,-4],u:[1,0],out:[0,1],y:0,room:'flat',wall:1,rise:3.1,levels:[[pane]]}
  const {g,z}=scene([wall(-4,{glazing})])
  const near={p:[0,-6.2],at:0,until:1,y:0,radius:10,motion:true}
  const far={...near,p:[0,-8.3]}
  const key=paneKey(glazing,pane,0)
  assert.equal(listen(g,z,0,[near]),near)
  assert.equal(listen(g,z,0,[far]),undefined)
  g.brokenPanes[key]=true
  assert.equal(listen(g,z,0,[far]),far)
  g.space.patches.set(key,{})
  assert.equal(listen(g,z,0,[near]),undefined)
})

test('rain masks exposed footfalls but a sheltered step and an engine retain their reach',()=>{
  const {g,z}=scene()
  const step={p:[0,-8],at:0,until:1,y:0,radius:10,motion:true}
  g.rain=1
  assert.equal(listen(g,z,0,[step]),undefined)
  step.sheltered=true
  assert.equal(listen(g,z,0,[step]),step)
  step.sheltered=false;step.vehicle='truck'
  assert.equal(listen(g,z,0,[step]),step)
})

test('a fast moving engine emits distinct detached positions and only its own vehicle is ignored',()=>{
  const {g,z}=scene([],[0,-10]),sounds=g.horde.sounds
  g.driving='truck';g.speed=45;g.volume=100
  sounds.sample(g)
  const start=sounds.step
  g.p[1]=-17.5;g.time=1/6
  sounds.sample(g)
  assert.deepEqual(start.p,[0,-10])
  assert.deepEqual(sounds.step.p,[0,-17.5])
  assert.ok(dist(start.p,sounds.step.p)<8)
  g.driving='other'
  const parked=id=>g.space.setDynamic([{id,p:[0,-5],u:[1,0],w:4,d:2,y:0,h:3}])
  const far={...start,radius:18}
  parked('truck')
  assert.equal(listen(g,z,0,[far]),far)
  parked('other')
  assert.equal(listen(g,z,0,[far]),undefined)
})

test('a soft step carries around an open jamb only when both legs of the sound path are clear',()=>{
  for(const mode of ['open','closed','boarded','blocked']){
    const left=wall(-4,{b:[.94,-4]}),right=wall(-4,{a:[2.46,-4]})
    const leaf=wall(-4,{door:'passage',a:left.b,b:right.a})
    const walls=[left,right,leaf]
    if(mode==='blocked')walls.push(wall(-6))
    const {g,z,run}=scene(walls)
    g.space.get(z.p).doors.push({p:[1.7,-4],id:'passage',y:0,u:[1,0],out:[0,1],w:1.52})
    if(mode!=='closed')g.space.open.add('passage')
    if(mode==='boarded')g.space.blocked.add('passage')
    g.p=[0,-8];g.volume=10
    run()
    assert.equal(z.alert>0,mode==='open',mode)
    if(mode==='open'){
      assert.ok(!z.see)
      assert.deepEqual(z.memory,[1.7,-4])
      assert.notDeepEqual(z.memory,g.p)
      assert.equal(z.notice.bearing,Math.atan2(1.7,4))
    }
  }
})

test('a slamming door does not muffle its own sound but a second door still can',()=>{
  for(const extra of [false,true]){
    const leaf=wall(-10,{door:'front'})
    const {g,z,run}=scene(extra?[leaf,wall(-4,{door:'hall'})]:[leaf])
    g.horde.hear([0,-10],12,.74)
    run()
    assert.equal(z.alert>0,!extra)
  }
})

test('a footfall around an alley end gives away the opening but a return wall blocks the path',()=>{
  for(const side of [-1,1])for(const mode of ['open','return','long','quiet']){
    const end=[.75*side,-4],walls=[wall(-4,{a:[-17*side,-4],b:end})]
    if(mode==='return')walls.push(wall(-4,{a:end,b:[.75*side,-10]}))
    if(mode==='long')walls.push(wall(-4,{a:end,b:[20*side,-4]}))
    const {g,z,run}=scene(walls,[0,-8])
    g.volume=mode==='quiet'?8.4:10
    run()
    assert.equal(z.alert>0,mode==='open',mode)
    assert.ok(!z.see&&!z.strideClue)
    if(mode==='open'){
      assert.ok(z.memory[0]*side>1&&z.memory[1]===-4)
      assert.deepEqual(g.horde.sounds.step.p,[0,-8])
    }
  }
})

test('a blocked first opening cannot silence a second audible door',()=>{
  const walls=[wall(-4,{b:[-1.82,-4]}),wall(-4,{a:[-.62,-4],b:[1.8,-4]}),
    wall(-4,{a:[3,-4]}),wall(-5,{a:[-1.5,-5],b:[-.45,-5]})]
  const {g,z,run}=scene(walls,[0,-8])
  for(const x of [-1.22,2.4]){
    const id='door/'+x
    g.space.get(z.p).doors.push({p:[x,-4],id,y:0,u:[1,0],out:[0,1],w:1.2})
    g.space.open.add(id)
  }
  // The near doorway itself is open, but a cupboard blocks the path
  // from that doorway to the walker. The farther one is clear.
  assert.equal(g.space.cast(z.p,1.2,[-1.22,-4],1.1,.035),1)
  assert.ok(g.space.cast([-1.22,-4],1.1,g.p,.91,.035)<1)
  g.volume=11;run()
  assert.deepEqual(z.memory,[2.4,-4])
  assert.ok(!z.see&&!z.strideClue)
})

test('the closest partition supplies a bearing regardless of which wall the sector stored first',()=>{
  const points=[]
  for(const order of [[-1.5,-3.1],[-3.1,-1.5]]){
    const {g,z,run}=scene(order.map(p=>wall(p)),[0,-4])
    g.volume=18;run()
    assert.ok(z.memory[1]>-1.3&&z.memory[1]<-.7)
    points.push(z.memory)
  }
  assert.deepEqual(...points)
})

test('a shot around the corner reaches ears between eye checks without overriding a clear sighting',()=>{
  for(const hidden of [true,false]){
    const {g,z,run}=scene([wall(-4,{door:'gate'})],[0,-10])
    g.space.open.add('gate')
    run()
    assert.ok(z.see)
    if(hidden){g.space.open.delete('gate');g.navVersion++}
    g.horde.hear([8,-6],74,.48)
    run(10)
    assert.deepEqual(z.memory,hidden?[8,-6]:[0,-10])
    assert.equal(z.see,!hidden)
  }
})

test('a loud passing footstep across the street leaves time to inspect its last position and then go quiet',()=>{
  for(const hz of [30,60,120]){
    const {g,z,run}=scene([],[0,-14])
    g.volume=25;g.sprint=true;z.sight=.63
    run(1,hz)
    g.volume=0;g.p=[0,46]
    run(Math.round(6.5*hz),hz)
    assert.deepEqual(z.memory,[0,-14])
    assert.ok(!z.see&&z.search&&z.alert>0&&z.alert<2)
    assert.ok(dist(z.p,z.memory)<1)
    run(3*hz,hz)
    assert.ok(!z.alert&&!z.search&&!z.notice)
  }
})

test('an inaudible tap behind a wall cannot advance the next visual sample',()=>{
  for(const blocked of [true,false]){
    const {g,z,run}=scene(blocked?[wall(4)]:[],[0,-10])
    run()
    assert.ok(z.see)
    g.p=[1,-10]
    g.horde.hear([0,8],10,.74)
    run(10)
    assert.deepEqual(z.memory,blocked?[0,-10]:[1,-10])
    run(8)
    assert.deepEqual(z.memory,[1,-10])
  }
})

test('a faint impact cannot displace the last gunshot in a busy alarm history',()=>{
  const {g,z,run}=scene()
  for(let i=0;i<7;i++)g.horde.hear([55+i,0],47,8,true)
  g.horde.hear([-15,-6],80,1.18)
  g.horde.hear([10,-4],6,.48)
  assert.equal(g.horde.sounds.events.length,8)
  run()
  assert.deepEqual(z.memory,[-15,-6])
  assert.ok(!z.decoy)
})

test('muffled footfalls reveal the same face of masonry at different depths, never the person beyond it',()=>{
  const memories=[]
  for(const d of [3.4,5.2]){
    const {g,z,run}=scene([wall(-2)],[0,-d])
    g.volume=14
    run()
    assert.ok(z.alert>0&&!z.see&&!z.strideClue&&!z.observedAt)
    assert.ok(z.memory[1]>-1.7&&z.memory[1]<-1.25)
    assert.deepEqual(g.horde.sounds.step.p,[0,-d])
    memories.push(z.memory[1])
  }
  assert.ok(Math.abs(memories[0]-memories[1])<1e-6)
})

test('a short trail requires three consistent clear strides from one seat and survives a save',()=>{
  for(const kind of ['straight','reversal','seats','pause','slow','bent','engine']){
    const {g,z,run}=scene(kind==='bent'?[wall(-2)]:[])
    const steps=kind==='slow'?[-.4,-.2,0]:kind==='reversal'?[-2,-1,-2]:[-2,-1,0]
    for(let i=0;i<3;i++){
      g.time+=kind==='pause'&&i===2?1:.3
      const e=g.horde.sounds.step={p:[steps[i],-4],y:0,at:g.time,until:g.time+.6,radius:14,
        seat:kind==='seats'&&i===1?'guest':'home',motion:true}
      if(kind==='engine')e.vehicle='truck'
      g.horde.sense(z,46,g)
      if(i<2)assert.ok(!z.strideClue)
    }
    assert.equal(!!z.strideClue,kind==='straight',kind)
    assert.ok(!z.see&&!z.seenVelocity)
    if(kind!=='straight')continue
    const saved=validateSurvivor(structuredClone(g.snapshot()))
    assert.deepEqual(saved.enemies[0].strideClue,z.strideClue)
    assert.notEqual(saved.enemies[0].strideClue,z.strideClue)
    assert.ok(z.strideClue[0]>3)
    for(let i=0;!z.search&&i<240;i++)run()
    assert.ok(z.search&&z.search[0]>1.4&&z.search[0]<=2.6)
    assert.ok(!z.strideClue)
    g.horde.hear([-3,0],45,1,true)
    run(20)
    assert.ok(z.decoy&&!z.search&&!z.strideClue)
    assert.deepEqual(z.memory,[-3,0])
  }
})

test('a weak unrelated clink cannot erase a fresh sighting. An urgent new sound can',()=>{
  const {g,z,run}=scene([wall(-4,{door:'front'})],[0,-8])
  g.space.open.add('front')
  run()
  assert.ok(z.see)
  g.space.open.delete('front');g.navVersion++
  g.p=[9,-12]
  g.horde.hear([1,1],6,.48)
  run(20)
  assert.ok(!z.see&&z.observedAt>0)
  assert.deepEqual(z.memory,[0,-8])
  g.horde.hear([-4,0],51,.9)
  run(15)
  assert.deepEqual(z.memory,[-4,0])
  assert.equal(z.observedAt,undefined)
})
