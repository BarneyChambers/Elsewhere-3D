import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance,flat} from './fixture.mjs'
import {MAX_INFECTED} from '../src/horde.js'
import {boardAircraft} from '../src/aircraft.js'
import {mountState} from '../src/mount-core.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist} from '../src/geo.js'
import {PlayClock,input} from '../src/play-clock.js'
import {pointLimit,waveLimit} from '../src/horde-rules.js'
import {rememberStart} from '../src/replay-start.js'
import {hurtSurvivor} from '../src/after-action.js'
import {readBackup,restartRun} from '../src/run-session.js'
import {summary,exportRun,runId} from '../src/saves.js'
import {launchDraft} from '../src/load-control.js'
import {chooseEncounter} from '../src/encounter-visits.js'
import {panel} from '../src/panels.js'

function start(options={},sector=flat()){
  const g=world({mode:'horde',...options},sector)
  if(!options.saved)rememberStart(g,options)
  g.readyAtSpawn(!!options.saved)
  return g
}
function save(g){
  return validateSurvivor(structuredClone(g.snapshot()))
}
function down(g,count=MAX_INFECTED){
  for(const z of g.enemies.filter(z=>z.hp>0).slice(0,count))g.horde.hurt(z,999)
  advance(g,1/60)
}
function screens(t){
  const host={querySelectorAll:()=>[]}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else delete globalThis.document
  })
  return (panelId,game,extra={})=>{
    panel({panelId,game,...extra})
    return host.innerHTML
  }
}

test('an empty mid-wave checkpoint restores only uncredited actors and remains immediately saveable',()=>{
  const g=start()
  down(g,40)
  const missing=save(g)
  missing.enemies=[]
  const h=start({saved:validateSurvivor(missing)})
  assert.equal(h.horde.count,210)
  assert.equal(h.round.size,250)
  assert.equal(h.round.series.down,40)
  assert.deepEqual(h.enemies.map(z=>z.id),g.enemies.slice(40).map(z=>z.id))
  assert(h.enemies.every(z=>!Object.hasOwn(h.killed,z.id)))
  const restored=start({saved:save(h)})
  down(restored)
  assert(restored.round.cleared)
  assert.equal(restored.stats.kills,250)
  assert.equal(restored.round.series.points,250)
  save(restored)
})

test('a torn roster recovers just the missing living IDs, with no duplicated deaths or lost wounds',()=>{
  const g=start({hordeProfile:'practice'})
  down(g,8)
  g.horde.hurt(g.enemies[8],999)
  const wounded=g.enemies[9]
  wounded.hp=11
  wounded.missing=1
  const partial=save(g)
  partial.enemies=partial.enemies.filter((_,i)=>![0,8,11,20,21].includes(i))
  assert.match(summary(partial).roundStatus,/31 left/)
  const h=start({saved:validateSurvivor(partial)})
  assert.equal(h.enemies.length,38)
  assert.equal(h.horde.count,31)
  assert.equal(h.wave,g.wave)
  assert.equal(h.enemies.find(z=>z.id===wounded.id).hp,11)
  assert.equal(h.enemies.find(z=>z.id===wounded.id).missing,1)
  const live=sim=>sim.enemies.filter(z=>z.hp>0).map(z=>z.id).sort()
  assert.deepEqual(live(h),live(g))
  advance(h,1/60)
  assert.equal(h.round.series.down,9)
  const again=start({saved:save(h)})
  assert.deepEqual(live(again),live(g))
  for(const z of again.enemies)again.horde.hurt(z,999)
  again.horde.prune(true)
  const ended=save(again)
  assert.equal(ended.enemies.length,0)
  assert.equal(ended.round.series.down,9)
  const final=start({saved:ended})
  assert.equal(final.horde.count,0)
  advance(final,1/60)
  assert.equal(final.round.cleared,true)
  assert.equal(final.stats.kills,40)
  assert.equal(final.round.series.points,40)
  save(final)
})

test('a missing actor cannot be counted as a kill on cramped ground or disappear during relocation',()=>{
  const g=start({hordeProfile:'practice'})
  down(g,37)
  const partial=save(g),lost=partial.enemies.pop().id
  for(const travel of [false,true]){
    const h=world({saved:structuredClone(partial)}),water=h.space.water
    h.space.water=p=>dist(p,h.p)>7
    h.readyAtSpawn(true)
    assert.equal(h.horde.count,3)
    down(h)
    assert(!h.round.cleared)
    assert.equal(h.horde.count,1)
    assert.equal(h.round.series.down,39)
    assert.match(h.objective().hint,/open street/)
    save(h)
    if(travel){
      h.relocate({town:'Field',p:[0,0],centre:[0,0]})
      assert.equal(save(h).round.remaining,1)
      h.integrate(flat())
      h.readyAtSpawn(false,true)
    }else{
      h.space.water=water
      advance(h,1.4)
    }
    assert.equal(h.enemies.find(z=>z.hp>0)?.id,lost)
    down(h)
    assert(h.round.cleared)
    assert.equal(h.stats.kills,40)
    save(h)
  }
})

test('a pilot over water or a dry islet keeps the cleared round, seat, ammunition and drops',()=>{
  const sector=flat()
  sector.planes=[{type:'kestrel',id:'lift',paint:0,p:[0,0],u:[0,-1],yaw:0}]
  const g=start({},sector)
  const v=g.planes.get('lift')
  Object.assign(v,{y:13,airborne:true,agl:13,climb:0})
  boardAircraft(g,v)
  down(g)
  assert(g.round.cleared)
  mountState(v,g.time).ammo=81
  const before=save(g),water=g.space.water
  let writes=0
  g.onSave=()=>writes++
  for(const radius of [-1,7]){
    g.space.water=q=>dist(q,g.p)>radius
    assert.equal(g.nextRound('clock'),false)
    assert.equal(g.pilot,v)
    assert(g.ready&&!g.needsRally)
    assert.equal(writes,0)
    assert.deepEqual(save(g),before)
  }
  g.space.water=water
  assert(g.nextRound('clock'))
  assert.equal(g.horde.count,250)
  assert.equal(g.pilot,v)
  assert.equal(v.mount.ammo,900)
  assert.equal(writes,1)
  save(g)
})

test('Build up and Practice complete a set, repeat on the right terms and restart after a native backup',async t=>{
  const screen=screens(t)
  for(const hordeProfile of ['build','practice']){
    let g=start({hordeProfile,nonce:87,testKit:false}),points=0
    for(let i=1;i<=11;i++){
      if(i>1)assert(g.nextRound(['hold','clock','chain'][i%3]))
      const expected=hordeProfile==='build'?25*((i-1)%10+1):40
      assert.equal(g.round.profile,hordeProfile)
      assert.equal(g.round.size,expected)
      assert.equal(g.enemies.length,expected)
      assert.equal(g.horde.count,expected)
      assert.equal(g.round.series.down,0)
      assert(save(g))
      if(i===5){
        down(g,4)
        const portable=await readBackup(new Blob([await exportRun(save(g))]),()=>true)
        g=start({saved:portable.saved})
        assert.equal(g.horde.count,expected-4)
        assert.equal(g.round.series.down,4)
        assert.equal(g.round.profile,hordeProfile)
      }
      down(g)
      points+=expected*(i===1?1:2)
      assert.equal(g.round.series.points,points)
      assert.equal(g.round.cleared,true)
      const saved=save(g)
      assert.equal(pointLimit(hordeProfile,i),points+waveLimit(hordeProfile,1))
      if(i===10){
        g=start({saved})
        const result=screen('victory',g)
        assert(result.includes('Set complete'))
        assert(result.includes('Up to '+waveLimit(hordeProfile,1)+' next round'))
        const repeated=restartRun({panelId:'victory',game:g},'saveReplay')
        assert.equal(repeated.hordeProfile,hordeProfile)
        assert.notEqual(runId(repeated),runId(g))
        const fresh=start(repeated)
        assert.equal(fresh.round.series.points,0)
        assert.equal(fresh.round.size,waveLimit(hordeProfile,1))
        assert.equal(save(fresh).runStart.previous.points,points)
      }
    }
    g.die()
    const report=screen('death',g)
    assert.match(report,hordeProfile==='practice'?/Practice · 75% speed · Game time/:/Build up/)
    for(const cmd of ['retry','replayStart']){
      const next=restartRun({panelId:'death',game:g},cmd)
      assert.equal(next.hordeProfile,hordeProfile)
      assert.equal(start(next).round.size,waveLimit(hordeProfile,1))
    }
  }
})

test('only the solo Practice simulation clock slows, at every frame rate and with real input timing',()=>{
  for(const hz of [30,60,120])for(const scenario of ['practice','host','server','benchmark','survival','build','dead']){
    const clock=new PlayClock()
    let played=0,looked=0
    const game={mode:scenario==='survival'?'survival':'horde',round:{profile:scenario==='build'?'build':'practice'},
      dead:scenario==='dead',serverReplica:scenario==='server',benchmark:scenario==='benchmark',update(dt){played+=dt}}
    const app={game,online:scenario==='host'?{}:null,playing:true,input:input(),controls(dt){looked+=dt}}
    for(let frame=1;frame<=4*hz;frame++){
      const now=1000*frame/hz
      clock.frame(now);clock.advance(app,now)
    }
    assert(Math.abs(played-(scenario==='practice'?3:4))<1e-8,scenario)
    assert(Math.abs(looked-(game.dead?0:4))<1e-8,scenario)
    app.playing=false
    clock.frame(4100);clock.advance(app,4100)
    assert(Math.abs(played-(scenario==='practice'?3:4))<1e-8,scenario)
  }
  const b=start({benchmark:true,hordeProfile:'practice'})
  assert.equal(b.horde.count,250)
  assert(!b.round.profile)
  assert(!b.round.series)
})

test('settings, cancellation, military links and the catalogue explain which game is being played',t=>{
  const screen=screens(t),draft=launchDraft({mode:'horde',outfit:'hiker',siege:true,hordeProfile:'practice'},'Unit')
  const app={...draft,panelId:'new',fitting:{mount(){}},show(){}}
  const menu=screen('new',null,app)
  assert.match(menu,/value="practice" selected>Practice/)
  assert.match(menu,/Four real seconds give three game seconds/)
  assert.match(menu,/class="hordeGrowth" aria-hidden="true"/)
  assert.match(menu,/R1 · 25.*R5 · 125.*R10 · 250/)
  assert(chooseEncounter(app,'gunship-horde'))
  const direct=screen('new',null,app)
  assert.match(direct,/Standard pace .*250 infected/)
  assert.doesNotMatch(direct,/id="hordeProfile"/)
  const g=start(draft)
  down(g,3)
  assert.match(screen('pause',g),/Practice · 75% speed · Times in game seconds/)
  const active=summary(save(g))
  assert.equal(active.roundStatus,'Practice · Round 1 · 37 left · 0 points')
  down(g)
  const final=summary(save(g))
  assert.equal(final.roundStatus,'Practice · Round 1 · cleared · 40 points')
  const list=screen('saves',null,{data:[active,final]})
  assert(list.includes(active.roundStatus))
  assert(list.includes(final.roundStatus))
})

test('unknown profiles, excessive crowds and inflated marks cannot be installed on a saved run',()=>{
  const g=start({hordeProfile:'build'}),state=save(g)
  for(const patch of [{profile:'super'},{profile:'__proto__'},{profile:0},{profile:null},{size:26}]){
    assert.throws(()=>validateSurvivor({...state,round:{...state.round,...patch}}),/Horde profile/)
  }
  assert.throws(()=>validateSurvivor({...state,runStart:{...state.runStart,previous:{clears:1,points:51}}}),/original start/)
  const s=save(world())
  assert.throws(()=>validateSurvivor({...s,round:{...s.round,profile:'build'}}),/Horde profile/)
  down(g)
  assert(g.nextRound())
  const bad=save(g)
  bad.round.series.history[0].size=26
  bad.round.series.points=26
  assert.throws(()=>validateSurvivor(bad),/Horde series/)
})

test('after a lull the last few pursuers get bearings without taking over a personal pin or showing an ended actor',t=>{
  const screen=screens(t),g=start({hordeProfile:'practice'})
  const mark=g.marker=[15,3]
  down(g,36)
  g.time+=8
  assert(!g.objective().p)
  down(g,1)
  const targets=g.enemies.filter(z=>z.hp>0)
  for(const [i,z] of targets.entries())z.p=[18+i*9,0]
  advance(g,1/60)
  assert(!g.objective().p)
  g.time+=6
  assert.equal(g.objective().kind,'pursuer')
  assert.equal(g.objective().p,targets[0].p)
  assert.match(g.objective().hint,/Nearest E/)
  assert.match(screen('pause',g),/Nearest E · 18 m/)
  assert.equal(g.marker,mark)
  down(g,2)
  assert(!g.objective().p)
  const h=start({saved:save(g)})
  h.time+=6
  advance(h,1/60)
  assert.match(h.objective().hint,/Last E/)
  const last=h.horde.closest
  last.floorY=h.y+3.4
  assert.match(h.objective().hint,/Last E · above/)
  h.horde.underground=true
  assert.match(h.objective().hint,/Return to the surface/)
  h.horde.underground=false
  h.horde.hurt(last,999)
  assert(!h.objective().p)
  advance(h,1/60)
  assert(h.round.cleared)
  assert(!h.objective().p)
  assert(h.nextRound('hold'))
  assert(!h.horde.closest)
})

test('history retains first contact, final group and clear health across saves',async t=>{
  const screen=screens(t),g=start({hordeProfile:'practice'})
  g.time=3
  g.enemies[0].p=[4,0]
  advance(g,1/60)
  assert.equal(g.round.series.timing.near,g.time)
  g.time=6.25
  hurtSurvivor(g,21,'Caught in an explosion')
  g.time=9
  down(g,38)
  const split={...g.round.series.timing}
  assert.equal(split.hit,6.25)
  assert.equal(split.left,2)
  assert.equal(split.final,g.time)
  const portable=await readBackup(new Blob([await exportRun(save(g))]),()=>true)
  const h=start({saved:portable.saved})
  assert.deepEqual(h.round.series.timing,split)
  h.time+=8.2
  hurtSurvivor(h,5,'Infected attack')
  down(h)
  assert.deepEqual(h.round.series.history[0].timing,{...split,health:h.health})
  const before=screen('victory',h)
  assert.match(before,/74 HP left · First damage at 0:06 · First within 5 m at 0:03 · Last 2 took 0:09/)
  assert.match(before,/After six seconds without a kill/)
  hurtSurvivor(h,9,'Caught in the fire')
  assert.equal(screen('victory',h),before)
  const winner=start({saved:save(h)})
  assert.equal(screen('victory',winner),before)
  assert(winner.nextRound())
  assert.deepEqual(winner.round.series.timing,{})
  assert.match(screen('pause',winner),/74 HP left/)
  const legacy=save(g)
  delete legacy.round.series.timing
  const old=start({saved:legacy})
  down(old)
  assert.doesNotMatch(screen('victory',old),/HP left|First damage|Unhurt/)
  save(old)
})

test('only a repeated opening compares first damage, even after healing, reloading or another ten clears',t=>{
  const screen=screens(t),g=start({hordeProfile:'practice',nonce:59})
  function fatal(h,at){
    h.time=at
    hurtSurvivor(h,150,'Infected attack')
    advance(h,2)
    assert(h.dead)
    return {panelId:'death',game:h}
  }
  const first=fatal(g,4.8)
  assert.match(screen('death',g),/First damage at 0:04/)
  assert.equal(restartRun(first,'retry').previous,undefined)
  const again=restartRun(first,'replayStart')
  assert.deepEqual(again.previous,{clears:0,points:0,opening:{clean:false,seconds:4}})
  const repeat=start(again)
  repeat.time=9.3
  hurtSurvivor(repeat,5,'Infected attack')
  repeat.health=100
  const h=start({saved:save(repeat)})
  h.time=12
  down(h)
  assert.match(screen('victory',h),/Round 1 · First damage at 0:09 · 5 s later than last time/)
  for(let i=2;i<=12;i++){
    assert(h.nextRound())
    down(h)
  }
  assert.equal(h.round.series.history[0].number,3)
  assert.deepEqual(h.round.series.opening,{clean:false,seconds:9})
  const last=start({saved:save(h)})
  last.die()
  const next=restartRun({panelId:'death',game:last},'replayStart')
  assert.deepEqual(next.previous,{clears:12,points:480,opening:{clean:false,seconds:9}})
  const clean=start(next)
  clean.time=18.2
  down(clean)
  assert.match(screen('victory',clean),/Round 1 cleared unhurt · First damage at 0:09 last time/)
  const another=start(restartRun(fatal(clean,31),'replayStart'))
  assert.deepEqual(another.runStart.previous.opening,{clean:true,seconds:18})
  fatal(another,8)
  assert.match(screen('death',another),/Round 1 · First damage at 0:08 · Last time you cleared unhurt in 0:18/)
})

test('needs count as damage and display marks cannot carry equipment, scores or false durations',t=>{
  const screen=screens(t),g=start({hordeProfile:'build'})
  g.time=5
  g.water=0
  advance(g,1/60)
  assert(g.health<100)
  assert.equal(g.round.series.timing.hit,g.time)
  const before=save(g)
  for(const timing of [null,[],{hit:-1},{hit:6},{near:1},{health:99},{final:3,left:2},{bag:{}},{hit:Infinity}]){
    const bad=structuredClone(before)
    bad.round.series.timing=timing
    assert.throws(()=>validateSurvivor(bad),/Horde series|saved values/)
  }
  for(const opening of [null,[],{clean:false,seconds:-2},{clean:true,seconds:3},{clean:0,seconds:0},
    {clean:false,seconds:NaN},{clean:false,seconds:2,kit:true}]){
    const bad=structuredClone(before)
    bad.runStart.previous={clears:0,points:0,opening}
    assert.throws(()=>validateSurvivor(bad),/original start|saved values/)
  }
  down(g)
  assert.match(screen('victory',g),/First damage at 0:05/)
  for(const patch of [{hit:4},{hit:undefined},{health:0},{health:101},{left:2},{points:5000}]){
    const bad=save(g)
    Object.assign(bad.round.series.history[0].timing,patch)
    assert.throws(()=>validateSurvivor(bad),/Horde series/)
  }
})
