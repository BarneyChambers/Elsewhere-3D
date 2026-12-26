import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,dot,heading,sub} from '../src/geo.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {restAngle} from '../src/cycles/balance.js'
import {bindings} from '../src/key-bindings.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {exportRun} from '../src/saves.js'
import {readBackup} from '../src/run-session.js'
import {toggleFlight} from '../src/flight.js'
import {deathReport} from '../src/after-action-panel.js'
import {hordeResults,hordePause} from '../src/horde-panel.js'
import {bonusAmmo,bonusMet} from '../src/horde-series.js'
import {advanceBreakout,breakoutLane,escapeMethods,escapeRadius,escapeSeconds,escapeTarget,signalNames,signalReady} from '../src/horde-breakout.js'
import {advance,aimAt,flat,input,world} from './fixture.mjs'

const save=g=>validateSurvivor(structuredClone(g.snapshot()))
const sprint={...input,w:true,run:true}
function clear(g){
  for(const z of g.enemies)if(z.hp>0)g.horde.hurt(z,999)
  advance(g,1/60)
  assert(g.round.cleared)
}
function ready(profile='practice',tile=flat()){
  const g=world({mode:'horde',nonce:31,testKit:false,hordeProfile:profile},tile)
  g.readyAtSpawn()
  clear(g)
  return g
}
function until(g,done,keys=input,hz=60,limit=15){
  for(let i=0;i<limit*hz&&!done()&&!g.dead;i++)g.update(1/hz,keys)
  assert(g.health>0&&done(),g.objective().hint+' · '+g.health+' HP')
}
function start(g){
  const exit=breakoutLane(g)
  assert(exit)
  assert(g.nextRound('breakout'))
  assert.deepEqual(g.objective().escapeLane,exit)
  return g.round.series.breakout
}

test('each pace leaves a surveyed opening and supports a live sprint, a single score and a normal following round',()=>{
  for(const [profile,hz] of [['build',30],['standard',60],['practice',120]]){
    const g=ready(profile),before=g.round.size,marker=g.marker=[4,9]
    assert.match(hordeResults(g),/Breakout · Opening NE/)
    assert.doesNotMatch(hordeResults(g,'',true),/nextRound:breakout/)
    const b=start(g),axis=sub(b.lane.exit,g.p)
    assert(g.enemies.every(z=>dot(sub(z.p,g.p),axis)<0))
    assert.match(hordePause(g),/Signal within 10 m/)
    g.signal()
    assert(!b.attempt)
    g.camYaw=heading(axis)
    until(g,()=>signalReady(g),input,hz)
    assert.match(g.objective().hint,/Call now/)
    advance(g,.3,{},hz)
    assert(!b.attempt,'entering the signal range alone does not start a timer')
    g.signal()
    const signal=b.attempt
    assert.equal(signal.signal,'call')
    advance(g,.33,sprint,hz)
    g.signal()
    assert.equal(b.attempt,signal,'a second signal cannot buy more time')
    until(g,()=>b.runs.length,sprint,hz)
    assert.equal(b.runs[0].by,'foot')
    assert(Math.abs(b.runs[0].seconds-6.35)<.05)
    assert(!b.lane&&!b.attempt)
    assert.equal(g.horde.count,g.round.size)
    assert.equal(g.marker,marker)
    assert.equal(g.round.series.points,before)
    assert.match(g.objective().hint,/Escaped/)
    clear(g)
    const total=before+2*g.round.size
    assert.equal(g.round.series.points,total)
    assert(bonusMet(g.round.series.history.at(-1)))
    assert.match(hordeResults(g),/Call → On foot/)
    const h=world({saved:save(g)})
    h.readyAtSpawn(true)
    assert(h.nextRound())
    assert.equal(h.bag.ammo,bonusAmmo)
    assert.equal(h.round.series.points,total)
    assert(!h.round.series.breakout)
    save(h)
  }
})

test('a real Northwick launch, a running escape and a partial second outside the ring survive native backups',async()=>{
  const map=new World('Halcyon'),nonce=47,launch={seed:map.seed,...chooseSpawn(map,nonce,[0,0])}
  const tile=new Land(map).generate(0,0,0,'horde','full',nonce)
  function arrive(saved){
    const g=new Game(launch,{mode:'horde',hordeProfile:'practice',testKit:false,nonce,saved})
    g.integrate(structuredClone(tile))
    g.readyAtSpawn(!!saved,!saved)
    return g
  }
  async function resume(g){
    const file=await readBackup(new Blob([await exportRun(save(g))]),()=>true)
    assert.equal(file.saved.round.profile,'practice')
    const h=arrive(file.saved)
    assert.deepEqual(h.round.series.breakout,g.round.series.breakout)
    return h
  }
  const first=arrive()
  clear(first)
  first.camYaw=heading(sub(breakoutLane(first),first.p))
  const g=await resume(first)
  assert.match(hordeResults(g),/Breakout · Opening NW/)
  start(g)
  const h=await resume(g)
  until(h,()=>signalReady(h))
  h.signal()
  advance(h,2,sprint)
  const running=await resume(h)
  const a=running.round.series.breakout.attempt
  assert(a&&!running.round.series.breakout.lane)
  until(running,()=>a.clear!==undefined,sprint)
  advance(running,.4,sprint)
  assert.match(running.objective().hint,/Stay clear/)
  const outside=await resume(running)
  advance(outside,.7,sprint)
  assert.equal(outside.round.series.breakout.runs.length,1)
  assert.equal(outside.horde.count,40)
  clear(outside)
  assert.equal((await resume(outside)).round.series.points,120)
})

function parked(kind,saved){
  const tile=flat(),order=buildOrder('Breakout vehicle',kind)
  const v={...orderVehicle(order,'vehicle/'+order.stamp),p:[kind==='sedan'?2.2:1.35,0],yaw:0,y:0}
  if(kind==='sedan')tile.vehicles=[v]
  else{
    tile.cycles=[v]
    tile.vehicles=[{id:'car/open',p:[-41,-12],y:0,yaw:0,model:1}]
  }
  const g=saved?world({saved},tile):ready('practice',tile)
  g.integrate(flat(0,-1))
  for(const d of g.space.sectors.values())
    d.roads.push({p:[[0,64],[0,-190]],tags:{highway:'motorway',width:'114'}})
  if(saved)g.readyAtSpawn(true)
  return {g,v:g.vehicles[v.id]}
}
function board(g,v){
  aimAt(g,v.p,v.y+1)
  assert.equal(g.prompt?.item,v)
  g.interact()
  assert.equal(g.driving,v.id)
}

test('a call beside a parked motorbike, a horn and a bicycle bell all work with real boarding and driving',()=>{
  for(const [kind,mounted,signal,by] of [
    ['superbike',false,'call','motorbike'],['superbike',true,'horn','motorbike'],
    ['citybike',true,'bell','bicycle'],['sedan',true,'horn','car']
  ]){
    const {g,v}=parked(kind)
    if(mounted){board(g,v);advance(g,3.6)}
    const b=start(g)
    until(g,()=>signalReady(g))
    assert.match(g.objective().hint,new RegExp(signalNames[signal]+' now'))
    g.signal()
    if(!mounted)board(g,v)
    assert.equal(b.attempt.signal,signal)
    assert.match(hordePause(g),/30 m to go/)
    until(g,()=>b.runs.length,sprint)
    assert.equal(b.runs[0].by,by)
    assert.equal(b.runs[0].signal,signal)
    assert(v.metres>=escapeRadius)
    assert.equal(g.driving,v.id)
    clear(g)
    assert.match(hordeResults(g),new RegExp(signalNames[signal]+' → '+escapeMethods[by]))
    assert.match(hordeResults(g),/Breakout records · 1\/4 methods/)
    assert.equal(save(g).round.series.points,120)
  }
})

function lift(){
  const {g,v}=parked('superbike')
  v.tip=restAngle(coachPlan(v),1)
  g.reindex()
  const b=start(g)
  until(g,()=>signalReady(g))
  g.signal()
  const before=g.bag.lure
  g.camYaw=Math.PI
  assert(g.use('lure'))
  assert.equal(g.bag.lure,before-1)
  aimAt(g,v.p,v.y+.5)
  assert.match(g.prompt.label,/Pick up/)
  g.interact()
  assert(g.board?.pickup)
  return {g,v,b}
}
test('throwing a lure buys time to lift a fallen motorbike and ride through the opening',()=>{
  const {g,v,b}=lift()
  until(g,()=>g.driving)
  assert.equal(g.driving,v.id)
  assert(!v.tip)
  assert(!b.runs.length)
  until(g,()=>b.runs.length,sprint)
  assert.equal(b.runs[0].by,'motorbike')
  assert.equal(b.runs[0].lifted,true)
  assert(b.runs[0].seconds>7&&b.runs[0].seconds<escapeSeconds)
  assert.equal(g.health,100)
  clear(g)
  assert.match(hordeResults(g),/Call → Motorbike · Lifted bike/)
  assert.equal(save(g).round.series.points,120)
})

test('a half-lift reload parks the bike, a completed lift resumes in the saddle and only a full ride earns the mark',()=>{
  const {g,v,b}=lift()
  until(g,()=>g.board.rise>.33)
  assert(!b.attempt.lift&&g.board.rise<1)
  const midway=save(g)
  assert.equal(midway.vehicles[v.id].tip,g.board.pickup.tip)
  assert.notEqual(midway.vehicles[v.id].tip,v.tip)
  const retry=parked('superbike',midway)
  assert(!retry.g.board&&!retry.g.driving)
  assert.equal(retry.g.round.series.breakout.attempt.at,b.attempt.at)
  aimAt(retry.g,retry.v.p,retry.v.y+.5)
  retry.g.interact()
  until(retry.g,()=>retry.g.driving)
  advance(retry.g,.7,sprint)
  const mounted=save(retry.g)
  assert.equal(mounted.round.series.breakout.attempt.lift.id,v.id)
  for(const patch of [{id:'missing'},{id:{}},{from:-1},{from:50},{award:true}]){
    const wrong=structuredClone(mounted)
    Object.assign(wrong.round.series.breakout.attempt.lift,patch)
    assert.throws(()=>validateSurvivor(wrong),/Horde series/)
  }
  const {g:h}=parked('superbike',mounted)
  assert.equal(h.driving,v.id)
  until(h,()=>h.round.series.breakout.runs.length,sprint)
  assert(h.round.series.breakout.runs[0].lifted)
  clear(h)
  const won=save(h)
  delete won.round.series.history.at(-1).breakout.runs[0].lifted
  assert.throws(()=>validateSurvivor(won),/Horde series/)
})

test('switching to a second motorcycle keeps the escape eligible and releases the recovery mark',()=>{
  const {g,v,b}=lift()
  until(g,()=>g.driving)
  assert.equal(b.attempt.lift.id,v.id)
  const other={...orderVehicle(buildOrder('Alternate','superbike'),'bike/spare'),p:[-1.65,0],y:0,
    yaw:0,u:[0,-1],type:'car',hp:100,v:0,fuel:100}
  g.vehicles[other.id]=other
  g.reindex()
  g.drive(v,true)
  assert(!b.attempt.lift)
  advance(g,1.7)
  board(g,other)
  until(g,()=>b.runs.length,sprint)
  assert.equal(b.runs[0].by,'motorbike')
  assert.equal(b.runs[0].lifted,undefined)
  clear(g)
  assert.doesNotMatch(hordeResults(g),/Lifted bike/)
  assert.equal(save(g).round.series.points,120)
})

test('a parked ride is a suggestion and the offer does not ask its driver to turn through the horde',()=>{
  const {g,v}=parked('superbike')
  v.nick='West <A&B>'
  aimAt(g,v.p,v.y+1)
  assert.match(hordeResults(g),/West &lt;A&amp;B&gt; faces N/)
  v.fuel=0
  assert.doesNotMatch(hordeResults(g),/West &lt;/)
  v.fuel=55
  board(g,v);advance(g,3)
  assert(breakoutLane(g))
  const water=g.space.water
  g.space.water=p=>p[1]<-8
  assert(!breakoutLane(g),'the long opening behind the bike would require a U-turn')
  assert(!g.nextRound('breakout'))
  assert.equal(g.driving,v.id)
  assert(g.round.cleared)
  g.space.water=water
  start(g)
})

test('repeated stationary horns time out without a record or an extra point',()=>{
  const {g,v}=parked('sedan')
  board(g,v);advance(g,3.6)
  const b=start(g)
  until(g,()=>signalReady(g))
  for(let i=0;i<130;i++){
    g.signal()
    advance(g,.2)
  }
  assert.equal(g.stats.driven,0)
  assert.equal(b.timeouts,2)
  assert.equal(b.runs.length,0)
  assert.equal(g.round.series.points,40)
  save(g)
  clear(g)
  assert.equal(save(g).round.series.points,80)
  assert.doesNotMatch(hordeResults(g),/Breakout records/)
})

test('an injured runner can distract the pack without killing it or abandoning the original escape',()=>{
  for(const lure of [false,true]){
    const g=ready(),b=start(g)
    g.camYaw=heading(sub(b.lane.exit,g.p))
    until(g,()=>signalReady(g))
    g.signal()
    g.pain=60;g.health=40;g.stamina=22;g.wellbeing.legs=30
    if(lure){
      g.camYaw+=Math.PI
      assert(g.use('lure'))
      g.camYaw-=Math.PI
    }
    until(g,()=>!b.attempt,sprint)
    assert.equal(b.runs.length,Number(lure))
    assert.equal(b.timeouts,Number(!lure))
    assert.equal(g.horde.count,g.round.size)
    assert.equal(g.round.series.points,40)
    if(!lure){
      assert(signalReady(g))
      g.signal()
      assert(b.attempt)
      assert.match(hordePause(g),/30 m to go/)
    }
    save(g)
    clear(g)
    assert.equal(save(g).round.series.points,lure?120:80)
    if(!lure)assert.match(hordeResults(g),/Bonus missed.*1 timed out/)
  }
})

test('one, two and three real escapes lead into a fresh set with comparable splits and bounded history',()=>{
  const g=ready()
  for(let x=0;x<=2;x++)for(let z=-2;z<=0;z++)if(x||z)g.integrate(flat(x,z))
  for(let n=2;n<=11;n++){
    if(![2,5,9,10,11].includes(n)){assert(g.nextRound());clear(g);continue}
    const b=start(g)
    g.camYaw=heading(sub(b.lane.exit,g.p))
    const target=n===11||n===2?1:n===5?2:3
    assert.equal(escapeTarget(n),target)
    for(let leg=1;leg<=target;leg++){
      until(g,()=>signalReady(g))
      g.signal()
      until(g,()=>b.runs.length===leg,sprint)
      assert(!b.attempt)
      assert.equal(g.horde.count,g.round.size)
      save(g)
    }
    g.signal()
    assert(!b.attempt,'a completed goal cannot pay twice')
    const before=g.round.series.points
    clear(g)
    assert.equal(g.round.series.points,before+2*g.round.size)
    if(n>2)assert.match(hordeResults(g),/Fastest Call → On foot this round/)
    if(n===10)assert.match(hordeResults(g),/Save here or continue/)
    save(g)
  }
  assert.equal(g.round.series.history.length,10)
  assert.equal(g.round.series.points,640)
})

test('the launch is optional, honours remapped controls and never spends a rejected checkpoint',t=>{
  const original=bindings.save()
  t.after(()=>bindings.load(original))
  assert(bindings.assign('call',0,'KeyE',true).ok)
  assert(bindings.assign('horn',0,'KeyF',true).ok)
  const g=ready(),s=g.space,checkpoint=save(g)
  assert.match(hordeResults(g),/Call <kbd>E<\/kbd> or use the horn or bell <kbd>F<\/kbd>/)
  const {water,move}=s,prepare=g.horde.prepareRound
  let saves=0
  g.onSave=()=>saves++
  const reject=()=>{
    assert(!g.nextRound('breakout'))
    assert(g.ready&&!g.needsRally)
    assert.equal(saves,0)
  }
  s.water=p=>dist(g.p,p)>escapeRadius+1
  assert.doesNotMatch(hordeResults(g),/nextRound:breakout/)
  reject()
  s.water=water
  s.move=p=>p
  reject()
  s.move=move
  for(const key of ['serverReplica','coopWorld','pilot']){
    g[key]={};reject();delete g[key]
  }
  g.horde.prepareRound=()=>undefined
  reject()
  assert.match(hordeResults(g,'',false,'breakout'),/Breakout needs room/)
  g.horde.prepareRound=prepare
  assert.deepEqual(save(g),checkpoint)
  start(g)
  assert.equal(saves,1)
  assert.match(g.objective().hint,/E Call/)
  assert.match(hordePause(g),/Call <kbd>E<\/kbd>/)
})

test('one pursuer can start the escape, disappears from the compass while fleeing and returns for the final kill',()=>{
  const g=ready('standard'),b=start(g)
  g.camYaw=heading(sub(b.lane.exit,g.p))
  for(const z of g.enemies.slice(1))g.horde.hurt(z,999)
  until(g,()=>signalReady(g))
  assert.equal(g.horde.count,1)
  g.signal()
  advance(g,2,sprint)
  assert(!g.objective().p)
  assert.doesNotMatch(hordePause(g),/Last [NSEW]{1,2} ·/)
  until(g,()=>b.runs.length,sprint)
  assert.equal(g.objective().kind,'pursuer')
  assert.equal(g.horde.count,1)
  const wrong=save(g)
  wrong.stats.distance=10
  assert.throws(()=>validateSurvivor(wrong),/Horde series/)
  clear(g)
  assert.equal(save(g).round.series.points,750)
})

test('displacement, real travel and a full uninterrupted second matter even on the last frame',()=>{
  for(const late of [false,true]){
    const g=ready(),b=start(g)
    until(g,()=>signalReady(g))
    g.signal()
    const a=b.attempt,at=g.time
    function step(t){
      g.time=at+t
      advanceBreakout(g)
    }
    g.horde.nearest=8
    g.p=[0,escapeRadius+5]
    step(1)
    assert.equal(a.clear,undefined,'a recovery is not travel')
    g.stats.distance+=40
    g.p=a.p
    step(6)
    assert.equal(a.clear,undefined,'running in a circle does not leave the area')
    g.p=[0,escapeRadius]
    step(9)
    assert(a.clear>0)
    g.horde.nearest=4.99
    step(9.99)
    assert.equal(a.clear,undefined)
    g.horde.nearest=5
    step(escapeSeconds-1+(late?.001:0))
    step(escapeSeconds)
    assert(!b.attempt)
    assert.equal(b.runs.length,Number(!late))
    assert.equal(b.timeouts,Number(late))
    if(!late)assert(Math.abs(b.runs[0].seconds-escapeSeconds)<1e-6)
  }
})

test('travel, noclip and early clears end only the current attempt, with no free bonus at death',()=>{
  for(const how of ['travel','noclip','early','death','earned']){
    const g=ready(),b=start(g)
    g.camYaw=heading(sub(b.lane.exit,g.p))
    until(g,()=>signalReady(g))
    g.signal()
    if(how==='earned')until(g,()=>b.runs.length,sprint)
    if(how==='travel'){
      g.relocate({town:'Next',p:[0,0],centre:[0,0]})
      save(g)
      g.integrate(flat());g.readyAtSpawn(false,true)
      assert.equal(g.horde.count,40)
    }else if(how==='noclip'||how==='earned'){
      toggleFlight(g)
      advance(g,1/60)
      toggleFlight(g)
    }else if(how==='death'){
      g.die()
      assert.match(deathReport(g),/Last escape unfinished.*No points for an unfinished round/)
      assert.equal(g.round.series.points,40)
      continue
    }
    if(how!=='early')assert(!b.attempt&&!b.lane)
    clear(g)
    assert(!b.attempt&&!b.lane)
    assert.equal(save(g).round.series.points,how==='earned'?120:80)
    assert.match(hordeResults(g),how==='earned'?/Bonus won/:/Bonus missed/)
  }
})

test('save validation rejects impossible launches, active timers, invented splits and altered results',()=>{
  const g=ready(),b=start(g)
  const reject=(saved,edit)=>{
    const s=structuredClone(saved)
    edit(s.round.series.breakout,s.round.series)
    assert.throws(()=>validateSurvivor(s),/Horde series/)
  }
  const launch=save(g)
  reject(launch,b=>b.lane.start=[0,0,0])
  reject(launch,b=>b.lane.exit=[0,0])
  reject(launch,b=>b.lane.exit[0]=2**40)
  reject(launch,b=>b.timeouts=1)
  reject(launch,(_,s)=>s.choice='standard')
  g.camYaw=heading(sub(b.lane.exit,g.p))
  until(g,()=>signalReady(g))
  g.signal()
  advance(g,.3,sprint)
  const underway=save(g)
  for(const patch of [{at:-1},{at:100},{signal:'toString'},{clear:0},{clear:.1},{clear:9},{p:[0,2**40]},
    {from:[0]},{from:[0,10,0,0]},{from:[0,0,-1,0]},{from:[0,0,0,'0']},{gift:'ammo'}])
    reject(underway,b=>Object.assign(b.attempt,patch))
  until(g,()=>b.runs.length,sprint)
  const done=save(g)
  reject(done,b=>b.attempt=underway.round.series.breakout.attempt)
  reject(done,b=>b.runs.push(b.runs[0]))
  for(const patch of [{by:'constructor'},{signal:'missed'},{seconds:1},{seconds:'5'},{seconds:12.1},{reward:600}])
    reject(done,b=>Object.assign(b.runs[0],patch))
  clear(g)
  const winner=save(g)
  reject(winner,b=>b.runs[0].by='car')
  reject(winner,(_,s)=>s.history.at(-1).breakout.runs[0].seconds-=.2)
  reject(winner,(_,s)=>s.history.at(-1).breakout.lane=launch.round.series.breakout.lane)
  reject(winner,(_,s)=>s.points-=40)
})
