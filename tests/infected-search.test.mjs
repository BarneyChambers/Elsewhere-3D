import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,input,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {searchNearby} from '../src/infected-perception.js'
import {searchStreet} from '../src/infected-search.js'
import {alertTurn,chooseCue,motionTrack} from '../src/infected-motion.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dir,dist,heading,rect,sub,TAU,turn} from '../src/geo.js'
import {PursuitTrace} from '../tools/pursuit-trace.mjs'

const wall=(a,b,h=3)=>({a,b,h,y:0,r:.08})
function street(tile=flat(),p=[0,0],id='look'){
  const g=world({mode:'survival'},tile)
  const z=Object.assign(infected(id,p,g.seedInt),{yaw:0,sight:0,dormant:true,pace:2.5,pursuit:3})
  g.ready=true;g.clock=720;g.p=[0,47];g.volume=g.rain=0;g.torch=false;g.enemies=[z]
  const calls=[]
  g.sound=name=>{if(['spotted','investigate','warning','packCall'].includes(name))calls.push(name)}
  return {g,z,calls}
}
function run(g,ticks=1,hz=60){
  for(let i=0;i<ticks;i++){g.time+=1/hz;g.horde.update(1/hz)}
}

function threshold(side=1){
  const a=[-.85,0],b=[.85,0]
  const tile=flat(0,0,[wall([-12,0],a),{...wall(a,b),door:'shop'},wall(b,[12,0])])
  tile.doors.push({p:[0,0],id:'shop',y:0,out:[0,1],u:[1,0],w:1.7})
  const scene=street(tile,[0,side*2.8],'doorway')
  scene.g.space.open.add('shop')
  return scene
}

test('a footstep around the jamb gives the same first search on either side of a hidden room',()=>{
  for(const hz of [20,30,60,120])for(const sign of [-1,1]){
    const {g,z}=threshold()
    z.yaw=Math.PI
    g.p=[sign*3.2,-1.6]
    g.horde.sounds.step={p:g.p.slice(),at:g.time,until:g.time+.39,y:0,radius:8,motion:true}
    run(g,1,hz)
    assert.deepEqual(z.memory,[0,0])
    assert(!z.see)
    for(let i=0;i<3*hz&&!z.search&&!z.see;i++)run(g,1,hz)
    assert.deepEqual(z.search,[0,-1.5])
    assert.deepEqual(z.memory,[0,0])
    for(let i=0;i<2*hz&&!z.see;i++)run(g,1,hz)
    assert(z.see)
    assert.deepEqual(z.memory,g.p)
  }
})

test('the first listener checks the travel side, door and footing again at the threshold',()=>{
  for(const sign of [-1,1])for(const barrier of ['clear','closed','boarded','shelf','drop','water','unloaded']){
    const {g,z}=threshold(sign)
    const space=g.space
    Object.assign(z,{p:[0,.74*sign],yaw:sign===1?0:Math.PI,memory:[0,0],memoryY:0,alert:3,i:0,j:0})
    if(barrier==='closed')space.open.delete('shop')
    if(barrier==='boarded')space.blocked.add('shop')
    const beyond=p=>p[1]*sign<-.15
    if(barrier==='shelf')space.setDynamic([{id:'shelf',p:[0,-sign*.61],u:[1,0],w:4,d:.38,y:0,h:1.6}])
    if(barrier==='drop')space.height=p=>beyond(p)?-1.8:0
    if(barrier==='water')space.water=beyond
    if(barrier==='unloaded'){
      const get=space.get.bind(space)
      space.get=p=>beyond(p)?undefined:get(p)
    }
    searchStreet(space,z,0,g.time,{},()=>0)
    if(barrier==='clear')assert.deepEqual(z.search,[0,-1.5*sign])
    else assert(!beyond(z.search),barrier)
  }
})

test('walk past a corner then creep back behind cover, or stop in the alley and be spotted again',()=>{
  for(const hz of [30,60,120])for(const hide of [true,false]){
    const {g,z,calls}=street(flat(0,0,[wall([0,1],[23,1]),wall([-23,-1.35],[2.38,-1.35])]),[-1,14],'corner')
    g.p=[-3,0]
    z.yaw=heading(sub(g.p,z.p));z.pace=z.pursuit=2.1
    const trace=new PursuitTrace(z.id)
    let leg=0,last,first,expired
    // A visible shoulder can persist one eye check past the centre of
    // the doorway. Allow a full eleven seconds after that final sample.
    for(let i=0;i<hz*13;i++){
      if(!leg&&g.p[0]>3.35){g.crouch=hide;leg=hide?1:3}
      if(leg===1&&g.p[1]<-2.5)leg=2
      const from=z.p
      g.update(1/hz,{...input,d:leg===0,w:leg===1,a:leg===2})
      assert.ok(dist(from,z.p)<=z.pursuit/hz+1e-6)
      assert.ok(!g.space.solid(z.p,0,.28))
      const row=trace.sample(g)
      // Visibility stays sampled until the next staggered eye check.
      if(row.visible&&row.alert>11-1.5/hz)last=row
      if(!hide&&calls.length===2)break
      if(row.target.kind==='memory')assert.deepEqual(row.target.p,last.target.p)
      if(!first&&z.search){
        first=row
        assert.equal(row.target.kind,'search')
        assert.ok(z.notice&&dist(z.p,z.memory)<=.54)
        assert.deepEqual(z.memory,last.target.p)
        assert.ok(z.search[0]-z.memory[0]>2.4&&Math.abs(z.search[1])<.001)
        assert.ok(!row.visible&&!row.clear)
      }
      if(!z.alert&&!expired)expired=g.time
    }
    if(hide){
      assert.deepEqual(calls,['spotted'])
      assert.ok(first&&g.p[0]<-5&&z.p[0]>-1)
      assert.ok(Math.abs(expired-last.at-11)<1/hz+.0001)
      assert.ok(!z.search&&!z.notice&&!z.seenVelocity)
      assert.ok(!trace.report().samples.some(r=>r.reachableStall))
    }else{
      assert.deepEqual(calls,['spotted','spotted'])
      assert.ok(z.see&&g.time>6&&g.time<7)
    }
  }
})

test('a lost sighting prompts a look around a visible wall end, with no knowledge beyond it',()=>{
  for(const hz of [20,30,60,120])for(const side of [-1,1]){
    const beginnings=[]
    for(const mode of ['stay','leave','solid','dogleg','noise']){
      const tile=()=>flat(0,0,[wall([-11*side,0],[0,0]),
        ...mode==='solid'?[wall([0,0],[10*side,0])]:mode==='dogleg'?[wall([0,0],[0,-8])]:[]])
      const {g,z}=street(tile(),[-.85*side,6],'edge')
      const last=[-.85*side,.68]
      g.p=last
      run(g,1,hz)
      assert.ok(z.see)
      g.p=mode==='leave'?[40,41]:[-2*side,-1.76]
      z.sight=0
      let copy,first,seen
      const path=[]
      for(let i=0;i<hz*8;i++){
        run(g,1,hz)
        assert.ok(!g.space.solid(z.p,0,.28))
        if(copy){
          run(copy,1,hz)
          const a=copy.enemies[0]
          assert.deepEqual([a.p,a.yaw,a.search,a.peek,a.see],[z.p,z.yaw,z.search,z.peek,z.see])
        }
        if(z.see){
          seen=g.time
          assert.ok(z.p[0]*side>0&&g.space.cast(z.p,1.3,g.p,1.16,.03)>.998)
          break
        }
        assert.deepEqual(z.memory,last)
        if(g.time<3.8)path.push([z.p,z.yaw,z.search,z.peek])
        if(!z.peek||first)continue
        first=z.peek
        assert.ok(z.search[0]*side>1&&first[0]*side< -1&&first[1]<0)
        const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
        copy=world({mode:'survival',saved:save},tile())
        assert.deepEqual(copy.enemies[0].peek,first)
        assert.notEqual(copy.enemies[0].peek,first)
        if(mode==='noise'){
          z.sight=0;g.horde.hear([-6*side,4],45,.7)
          run(g,1,hz)
          assert.ok(!z.peek&&!z.search&&!z.see)
          assert.deepEqual(z.memory,[-6*side,4])
          break
        }
      }
      if(mode==='stay'||mode==='leave')beginnings.push(path)
      assert.equal(!!first,mode!=='solid')
      assert.equal(!!seen,mode==='stay')
      if(seen)assert.ok(seen>3.8&&seen<6.2)
    }
    assert.deepEqual(...beginnings)
  }
})

test('a crossing trail survives a save and is identical for opposite turns by an unseen survivor',()=>{
  const tile=()=>flat(0,0,[wall([-32,-3],[32,-3])])
  const trails=[]
  for(const side of [-1,1]){
    const {g,z}=street(tile(),[0,7])
    g.p=[0,0];g.velocity=[4,0]
    run(g,30)
    g.p=[side*15,-8];g.velocity=[side*4,0];z.sight=0
    run(g,60)
    assert.ok(!z.see&&!z.search)
    assert.deepEqual(z.seenVelocity,[4,0])
    const resume=()=>world({saved:validateSurvivor(JSON.parse(JSON.stringify(g.snapshot()))),mode:'survival'},tile())
    const copy=resume()
    run(g,120);run(copy,120)
    assert.deepEqual(z.search,copy.enemies[0].search)
    assert.ok(z.search[0]>3&&Math.abs(z.search[1])<.001&&!z.seenVelocity)
    assert.ok(z.notice.age>0&&z.notice.age<z.notice.duration)
    const again=resume(),track=motionTrack(again.enemies[0])
    assert.equal(chooseCue(again.enemies[0],track,again.time),alertTurn+1)
    const path=[]
    for(let i=0;i<8;i++){
      run(g,30);run(again,30)
      const a=again.enemies[0]
      assert.deepEqual([a.p,a.yaw,a.phase,a.search,a.searchUntil],[z.p,z.yaw,z.phase,z.search,z.searchUntil])
      path.push(z.p)
    }
    trails.push(path)
  }
  assert.deepEqual(...trails)
})

test('a thrown lure reverses a running pursuer once, feet planted until it faces the noise',()=>{
  for(const hz of [30,60,120]){
    const {g,z,calls}=street()
    g.p=[0,-16]
    run(g,hz*1.5,hz)
    assert.ok(z.see&&z.speed>2.9)
    const p=z.p,phase=z.phase
    z.sight=0;g.horde.hear([0,5],47,4,true)
    let launch,glance
    for(let i=0;i<hz*4;i++){
      run(g,1,hz)
      assert.ok(z.decoy&&!z.seenVelocity)
      assert.deepEqual(z.memory,[0,5])
      if(z.notice){
        glance??=z.notice
        assert.equal(z.notice,glance)
      }
      if(!launch&&dist(z.p,p)>1e-8){
        launch=(i+1)/hz
        assert.ok(Math.abs(turn(z.yaw,Math.PI))<.12)
      }
      if(!launch)assert.equal(z.phase,phase)
    }
    assert.ok(glance&&launch>.55&&launch<.72&&z.p[1]>3.8)
    run(g,hz/2,hz)
    assert.ok(z.search&&!z.see&&!z.decoy)
    assert.deepEqual(calls,['spotted','investigate'])
  }
})

test('an impact can interrupt the first glance but never distract from a survivor in reach',()=>{
  const {g,z,calls}=street()
  Object.assign(z,{alert:5,memory:[0,0],memoryY:0,seenVelocity:[4,0]})
  run(g,12)
  assert.ok(z.search[0]>3&&z.notice.bearing>1)
  const impact=[-8,0]
  z.sight=0;g.horde.hear(impact,45,.7)
  run(g)
  assert.ok(z.notice.bearing< -1&&!z.search&&!z.seenVelocity)
  assert.deepEqual(z.memory,impact)
  g.p=[0,-1.15];z.wait=z.sight=0
  run(g)
  assert.ok(z.see&&z.attack>0&&!z.notice)
  assert.deepEqual(z.memory,g.p)
  assert.deepEqual(calls,['spotted','warning'])
})

test('five listeners look in separate directions after a lure goes quiet',()=>{
  for(const hz of [30,60,120]){
    const {g}=street()
    g.enemies=Array.from({length:5},(_,i)=>{
      const p=dir(TAU*i/5).map(x=>5*x)
      return Object.assign(infected('pack/'+i,p,g.seedInt),{
        sight:0,dormant:true,pace:2.5,pursuit:3,yaw:heading(sub([0,0],p))})
    })
    g.horde.hear([0,0],47,4,true)
    run(g,hz*3.9,hz)
    assert.ok(g.enemies.every(a=>a.decoy&&!a.search))
    run(g,Math.round(hz*.5),hz)
    const ages=[]
    for(const a of g.enemies){
      assert.ok(a.notice&&!a.decoy&&a.search&&!a.see)
      assert.deepEqual(a.memory,[0,0])
      ages.push(a.notice.duration-a.notice.age)
      for(const b of g.enemies)if(a!==b)assert.ok(dist(a.search,b.search)>2)
    }
    assert.ok(Math.max(...ages)-Math.min(...ages)>.1)
    run(g,hz*2,hz)
    assert.ok(g.enemies.every(a=>dist(a.p,a.memory)>1.3))
  }
})

test('eight listeners choose separate first walks between two market counters',()=>{
  function counter(x,width,depth){
    const shape=rect([x,0],[0,1],width,depth)
    return shape.map((a,i)=>({...wall(a,shape[(i+1)%4],.61),shape,r:.055}))
  }
  for(const hz of [20,24,30,60,120]){
    const {g}=street(flat(0,0,[...counter(-2.1,2.32,.46),...counter(2.15,1.76,.64)]))
    g.enemies=Array.from({length:8},(_,i)=>{
      const p=dir(TAU*i/8).map(x=>x*1.13)
      return Object.assign(infected('pack/'+i,p,g.seedInt),{
        sight:0,dormant:true,pace:2.5,pursuit:3,yaw:heading(sub([0,0],p))})
    })
    g.horde.hear([0,0],47,4,true)
    const first=new Map()
    for(let i=0;i<hz*7;i++){
      run(g,1,hz)
      for(const z of g.enemies){
        assert.ok(!g.space.solid(z.p,0,.29)&&!z.vault&&!z.see)
        if(!z.search||first.has(z))continue
        assert.ok(!g.space.solid(z.search,0,.291)&&g.space.cast(z.p,.82,z.search,.82,.286)>.998)
        for(const point of first.values())assert.ok(dist(z.search,point)>2)
        first.set(z,z.search)
      }
    }
    assert.equal(first.size,8)
  }
})

test('a crowd follows the running trail once, then spreads before the middle jams',()=>{
  for(const hz of [30,60,120]){
    const {g}=street()
    g.enemies=Array.from({length:24},(_,i)=>{
      const p=dir(TAU*i/24).map(x=>5*x)
      return Object.assign(infected('crowd/'+i,p,g.seedInt),{
        sight:0,dormant:true,pace:2.5,pursuit:3,yaw:heading(sub([0,0],p)),
        memory:[0,0],memoryY:0,seenVelocity:[4,0],alert:11})
    })
    const started=new Map()
    for(let i=0;i<hz*6;i++){
      run(g,1,hz)
      for(const a of g.enemies)if(a.search&&!started.has(a)){
        started.set(a,a.search)
        assert.ok(!a.seenVelocity&&!a.see)
      }
    }
    const paths=[...started.values()]
    assert.equal(paths.length,24)
    assert.ok(paths.some(([x,y])=>x>3&&Math.abs(y)<.01))
    assert.ok(paths.some(([x])=>x<-2)&&paths.some(([,y])=>y>2)&&paths.some(([,y])=>y< -2))
  }
})

test('a sealed wall draws a sideways check while a breakable door keeps taking blows',()=>{
  for(const hz of [30,60,120])for(const door of [false,true]){
    const tile=flat(0,0,[wall([-6,-3],[-6,-7]),wall([-6,-7],[6,-7]),wall([6,-7],[6,-3])])
    if(door){
      tile.solids.push(wall([-6,-3],[-.69,-3]),wall([.69,-3],[6,-3]),{...wall([-.69,-3],[.69,-3]),door:'gate'})
      tile.doors.push({id:'gate',p:[0,-3],out:[0,1],u:[1,0],w:1.38,y:0,h:2.4})
    }else tile.solids.push(wall([-6,-3],[6,-3]))
    const {g,z}=street(tile,[0,4])
    g.horde.hear([0,-5],47,1)
    let sideways=0
    for(let i=0;i<9*hz;i++){
      run(g,1,hz)
      assert.deepEqual(z.memory,[0,-5])
      assert.ok(!g.space.solid(z.p,0,.28))
      if(!g.space.open.has('gate')){
        assert.ok(z.p[1]>-2.64)
        sideways=Math.max(sideways,Math.abs(z.p[0]))
      }
    }
    if(door){
      assert.equal(g.doorDamage.gate,4)
      assert.ok(sideways<.01&&z.p[1]<-4)
    }else assert.ok(sideways>2&&z.stuck<.1)
  }
})

test('a slammed gate keeps the chase at the witnessed door, unless a second clear walk is visible',()=>{
  for(const hz of [30,60,120])for(const alternative of [false,true]){
    const t=flat()
    const gate=(id,x)=>{
      const a=[x-.85,-3],b=[x+.85,-3]
      t.solids.push({...wall(a,b),door:id})
      t.doors.push({id,p:[x,-3],out:[0,1],u:[1,0],a,b,w:1.7,h:2.4,y:0})
    }
    gate('front',0);gate('side',2.6)
    t.solids.push(wall([-32,-3],[-.85,-3]),wall([.85,-3],[1.75,-3]),wall([3.45,-3],[32,-3]),
      wall([-32,-8],[32,-8]))
    const fresh=structuredClone(t)
    const {g,z}=street(t,[0,4],'shop')
    g.p=[0,-6]
    g.space.open.add('front')
    if(alternative)g.space.open.add('side')
    run(g,1,hz)
    assert.ok(z.see)
    g.space.open.delete('front');g.navVersion++
    g.p=[-5,-10]
    run(g,Math.round(.4*hz),hz)
    assert.ok(!z.see)
    assert.deepEqual(z.memory,[0,-6])
    assert.equal(!!z.doorClue,!alternative)
    const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    assert.deepEqual(saved.enemies[0].doorClue,z.doorClue)
    if(!alternative)assert.notEqual(saved.enemies[0].doorClue.p,z.doorClue.p)
    const copy=world({mode:'survival',saved},fresh),other=copy.enemies[0]
    assert.deepEqual(other.doorClue,z.doorClue)
    let crossing
    for(let i=0;i<9*hz;i++){
      run(g,1,hz)
      run(copy,1,hz)
      assert.ok(dist(z.p,other.p)<.01)
      assert.ok(Math.abs(z.p[0])<6&&!g.space.solid(z.p,0,.28)&&!z.see)
      if(z.p[1]<-3&&crossing==null)crossing=z.p[0]
    }
    assert.ok(Math.abs(crossing-(alternative?2.6:0))<.56)
    assert.equal(g.doorDamage.front||0,alternative?0:4)
    assert.equal(copy.doorDamage.front||0,alternative?0:4)
    assert.ok(!z.doorClue)
  }
})

test('search legs reject low dividers and water even if the far endpoint is clear',()=>{
  for(const pond of [false,true]){
    const t=flat()
    if(pond)t.features.push({kind:'area',p:[[1,-4],[2,-4],[2,4],[1,4]],box:[1,-4,2,4],tags:{natural:'water'}})
    else t.solids.push(wall([1.8,-4],[1.8,4],.25))
    const {g,z}=street(t)
    Object.assign(z,{alert:5,memory:[0,0],memoryY:0,seenVelocity:[4,0]})
    run(g)
    assert.ok(z.search[0]<1&&dist(z.memory,z.search)>2)
    for(let i=0;i<240;i++){
      run(g)
      assert.ok(z.p[0]<1&&!z.vault&&!g.space.water(z.p)&&!g.space.solid(z.p,0,.28))
    }
  }
})

test('when every exit is blocked the head and shoulders scan, then settle on expiry',()=>{
  const p=[[-.68,-.68],[.68,-.68],[.68,.68],[-.68,.68]]
  const {g,z}=street(flat(0,0,p.map((a,i)=>wall(a,p[(i+1)%4]))))
  Object.assign(z,{alert:6,memory:[0,0],memoryY:0})
  const phase=z.phase
  run(g,60)
  assert.ok(Math.abs(z.yaw)>1&&Math.abs(z.yaw)<1.5)
  const sides=new Set()
  for(let i=0;i<330;i++){
    run(g)
    if(z.notice)sides.add(z.notice.side)
  }
  assert.equal(sides.size,2)
  assert.ok(!z.alert&&!z.notice&&!z.search)
  assert.equal(z.phase,phase)
  assert.deepEqual(z.p,z.home)
})

test('forced waves still use the existing rally search',()=>{
  const g=world({mode:'horde'}),z=infected('wave/1/9',[0,0],g.seedInt,true)
  g.p=[0,45];g.enemies=[z];g.clock=720;g.volume=0;g.horde.cooldown=5
  Object.assign(z,{sight:0,memory:[0,0],memoryY:0,seenVelocity:[4,0]})
  const reference={...z}
  run(g)
  searchNearby(g,reference,0)
  assert.deepEqual(z.search,reference.search)
  assert.equal(z.searchUntil,reference.searchUntil)
  assert.ok(!z.notice&&!z.seenVelocity)
})

test('a search cannot walk across missing floor, a gap in the platform or a low counter',()=>{
  for(const type of ['floor','platform','furniture']){
    const {g,z}=street()
    Object.assign(z,{floorY:3.12,memory:[0,0],memoryY:3.12,alert:6})
    const gap=p=>dist(z.p,p)>.43&&dist(z.p,p)<1.4
    g.space.ground=p=>type==='floor'&&gap(p)?0:z.floorY
    if(type==='platform'){
      z.metro='station'
      g.space.metro=p=>gap(p)?null:{y:z.floorY}
    }
    g.space.solid=p=>type==='furniture'&&gap(p)
    searchNearby(g,z,z.floorY)
    assert.deepEqual(z.search,z.p)
    z.searchUntil=0
    g.space.solid=()=>false;g.space.ground=()=>z.floorY
    if(z.metro)g.space.metro=()=>({y:z.floorY})
    searchNearby(g,z,z.floorY)
    assert.ok(dist(z.search,z.p)>1.3)
  }
})
