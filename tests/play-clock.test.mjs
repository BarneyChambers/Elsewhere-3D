import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {PlayClock,input,discardControls} from '../src/play-clock.js'
import {Sound} from '../src/audio.js'
import {DriverInput} from '../src/drive-input.js'
import {GamePointer} from '../src/game-pointer.js'
import {HeldKeys} from '../src/input-keys.js'
import {dist} from '../src/geo.js'

const near=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance,a+' and '+b+' differ by '+Math.abs(a-b))

function player(){
  const host=new EventTarget(),page=new EventTarget()
  page.hidden=false
  page.focused=true
  page.hasFocus=()=>page.focused
  page.exitPointerLock=()=>{page.pointerLockElement=null}
  const canvas={ownerDocument:page}
  const clock=new PlayClock()
  const app={
    clock,game:world({mode:'survival',nonce:73}),input:input(),playing:true,
    audio:new Sound({}),pointer:new GamePointer(canvas),keys:new HeldKeys(),wheel:new DriverInput(),
    host,page,canvas,pauses:0,saves:0,
    controls(){this.input.w=this.keys.has('KeyW');this.input.d=this.keys.has('KeyD')},
    save(){this.saves++},
    release(){this.pointer.release()},
    show(id){
      assert.equal(id,'pause')
      this.pauses++
      this.panelId=id
      this.playing=false
      this.release()
      discardControls(this)
      this.save()
    },
    resume(now){
      assert.ok(clock.ready(this))
      clock.reset(now)
      discardControls(this)
      this.playing=true
      this.panelId=''
    },
    frame(now){clock.frame(now);clock.advance(this,now)}
  }
  clock.bind(app,page,host)
  return app
}

function replay(hz){
  const app=player(),{game:g,host,page,keys,clock}=app
  const start=g.time,stamps=[]
  g.onSave=()=>stamps.push(g.time)
  for(let i=1;i<=60*hz;i++){
    // The same minute contains a half-second foreground stall and four
    // seconds off the page. Include controls pressed on both sides.
    if(i>30*hz&&i<30.5*hz)continue
    const t=1000*i/hz
    if(i===1)keys.press('KeyW','KeyW')
    if(i===3*hz+1)keys.release('KeyW')
    if(i===29*hz+1)keys.press('KeyD','KeyD')
    if(i===32*hz+1)keys.release('KeyD')
    if(i===40*hz+1){
      keys.press('KeyW','KeyW')
      app.input.tap=app.input.shove=true
      page.focused=false
      host.dispatchEvent(new Event('blur'))
      assert.equal(app.playing,false)
    }
    app.frame(t)
    if(i===30.5*hz){
      near(clock.raw,.5)
      near(clock.dt,.082)
      assert.equal(clock.steps,3)
      near(g.time-start,30.082)
    }
    if(i===44*hz){
      near(g.time-start,39.582)
      page.focused=true
      host.dispatchEvent(new Event('focus'))
      assert.equal(app.playing,false)
      app.resume(t)
    }
    if(i===51*hz)keys.press('KeyW','KeyW')
    if(i===53*hz)keys.release('KeyW')
  }
  near(g.time-start,55.582)
  assert.equal(app.pauses,1)
  assert.equal(g.dead,false)
  assert.equal(stamps.length,3)
  assert.equal(g.attack,0)
  assert.ok(g.stats.distance>15)
  return {position:g.p,walk:g.stats.distance,clock:g.clock,health:g.health,food:g.food,stamps}
}

test('a 60 s survival replay at 30, 60 and 120 Hz drops the same stall debt and four seconds of pause',()=>{
  const reference=replay(60)
  for(const run of [replay(30),replay(120)]){
    near(dist(run.position,reference.position),0,.06)
    near(run.walk,reference.walk,.06)
    near(run.clock,reference.clock)
    near(run.health,reference.health)
    for(let i=0;i<3;i++)near(run.stamps[i],reference.stamps[i],.06)
  }
})

test('duplicate and stale callbacks create no time and a long gap never spills into the next frame',()=>{
  const app=player(),{clock,game:g}=app
  const before=g.time
  clock.reset(400)
  for(const t of [395,400,NaN,Infinity])app.frame(t)
  assert.equal(g.time,before)
  assert.equal(clock.steps,0)
  app.frame(3600400)
  assert.equal(clock.raw,3600)
  assert.equal(clock.steps,3)
  assert.ok(clock.step<=1/35)
  app.frame(3600410)
  assert.equal(clock.steps,1)
  near(g.time-before,.092)
})

test('any single blur, hide, page exit, freeze or graphics loss clears pending commands and fades audio',()=>{
  for(const reason of ['blur','visibilitychange','pagehide','freeze','graphics']){
    const app=player(),{host,page,pointer,game:g,clock}=app
    const volume=[]
    app.audio.mixer={activate:on=>volume.push(on)}
    app.dragging=true
    app.dragDistance=81
    app.wheel.index=2
    app.wheel.held=318
    app.keys.press('KeyW','KeyW')
    app.input.effort.on.add('forward')
    app.input.yoke.x=.8
    Object.assign(app.input,{w:true,tap:true,shove:true,primary:true,jump:true,maybeTap:true,placeTap:true,taps:{KeyW:14}})
    g.focus=g.holdingBreath=g.rearView=g.melee.held=true
    g.aimPress={source:'mouse'}
    g.melee.queue={shove:true,until:g.time+.245}
    // Model a granted capture and an outstanding browser reply. The
    // synthetic canvas deliberately has no request method.
    pointer.requested=true
    pointer.pending={}
    page.pointerLockElement=app.canvas
    const video=[g.time,g.clock,g.tick,g.stats.distance]
    if(reason==='graphics'){
      app.graphicsLost=true
      clock.interrupt(app,'Graphics context lost')
    }else{
      if(reason==='blur')page.focused=false
      if(reason==='visibilitychange')page.hidden=true
      const target=reason==='blur'||reason==='pagehide'?host:page
      target.dispatchEvent(new Event(reason))
    }
    assert.equal(app.playing,false)
    assert.equal(app.pauses,1)
    assert.equal(app.saves,1)
    assert.equal(clock.ready(app),false)
    assert.deepEqual(volume,[false])
    assert.equal(app.audio.live,false)
    assert.equal(pointer.locked,false)
    assert.equal(pointer.requested,false)
    assert.equal(pointer.pending,null)
    assert.equal(app.dragging,false)
    assert.equal(app.keys.size,0)
    assert.equal(app.wheel.index,null)
    assert.equal(app.wheel.held,-1)
    assert.deepEqual(app.input,input())
    assert.equal(g.focus||g.rearView||g.holdingBreath||g.melee.held,false)
    assert.equal(g.melee.queue,null)
    assert.equal(g.aimPress,null)
    // Even an immediately lethal pending check cannot run on a panel.
    const health=g.health
    g.health=0
    for(const t of [20,1000,60000])app.frame(t)
    assert.deepEqual([g.time,g.clock,g.tick,g.stats.distance],video)
    assert.equal(g.dead,false)
    g.health=health
    page.focused=true
    page.hidden=false
    app.graphicsLost=false
    page.dispatchEvent(new Event('resume'))
    host.dispatchEvent(new Event('pageshow'))
    host.dispatchEvent(new Event('focus'))
    assert.deepEqual(volume,[false,true])
    assert.equal(clock.ready(app),true)
    assert.equal(app.playing,false)
    app.frame(70000)
    assert.equal(g.time,video[0])
    app.resume(80000)
    app.frame(80016)
    near(g.time,video[0]+.016)
    assert.equal(g.attack,0)
    assert.equal(g.stats.distance,video[3])
    assert.equal(pointer.requested,false)
  }
})

test('a focus event cannot restore sound through a hidden, frozen or failed graphics context',()=>{
  const app=player(),{host,page,clock}=app
  app.graphicsLost=page.hidden=true
  page.dispatchEvent(new Event('freeze'))
  page.dispatchEvent(new Event('visibilitychange'))
  host.dispatchEvent(new Event('focus'))
  page.hidden=false
  page.dispatchEvent(new Event('visibilitychange'))
  assert.equal(app.audio.live,false)
  page.dispatchEvent(new Event('resume'))
  assert.equal(app.audio.live,false)
  app.graphicsLost=false
  clock.wake(app)
  assert.equal(app.audio.live,true)
  assert.equal(app.pauses,1)
  assert.equal(app.playing,false)
})

test('dedicated prediction sees input edges once per draw, then receives an immediate stop before suspension',()=>{
  const app=player(),{game:g,host}=app
  const frames=[],packets=[]
  let complete=0
  app.online={dedicated:true,controlSeq:72,
    input:(i,paused)=>packets.push([paused,!!i.tap,i.jump]),
    replica:{prediction:{
      record:(game,i,dt,seq)=>frames.push([game===g,seq,dt,!!i.tap,i.jump,!!i.shove]),
      finish:()=>complete++
    }}}
  app.input.tap=app.input.shove=app.input.jump=true
  app.frame(500)
  assert.equal(complete,3)
  assert.deepEqual(frames,[true,false,false].map(edge=>[true,72,.082/3,edge,edge,edge]))
  host.dispatchEvent(new Event('blur'))
  assert.deepEqual(packets,[[false,true,true],[true,false,false]])
  assert.equal(app.playing,false)
})

test('an interruption from the controller or the first simulation step stops the rest of a stalled frame',()=>{
  for(const before of [false,true]){
    const app=player()
    let ticks=0
    if(before)app.controls=()=>app.show('pause')
    app.game.update=()=>{ticks++;app.show('pause')}
    app.frame(500)
    assert.equal(ticks,before?0:1)
    assert.equal(app.pauses,1)
  }
})

test('boat brakes stay held through every substep but a jump on foot fires once',()=>{
  for(const helm of [true,false]){
    const app=player(),seen=[]
    app.game.helm=helm?{}:null
    app.game.update=(dt,input)=>seen.push(input.jump)
    app.input.jump=true
    app.clock.reset(0)
    app.clock.frame(82)
    app.clock.advance(app,82)
    assert.deepEqual(seen,[true,helm,helm])
  }
})
