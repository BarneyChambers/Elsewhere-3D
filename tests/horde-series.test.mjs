import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance,flat} from './fixture.mjs'
import {MAX_INFECTED} from '../src/horde.js'
import {bonusAmmo,bonusMet,deadline,earned,radius,seriesLength,streakGap,streakTarget} from '../src/horde-series.js'
import {spawnExposed} from '../src/population.js'
import {hordeAmmo} from '../src/field-kit.js'
import {dist} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {panel} from '../src/panels.js'
import {mountInstruments} from '../src/mount-hud.js'
import {armedVehicle,mountState} from '../src/mount-core.js'
import {boardAircraft} from '../src/aircraft.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {retryRun} from '../src/run-session.js'

function start(options={}){
  const g=world({mode:'horde',...options})
  g.readyAtSpawn(!!options.saved)
  return g
}
function clear(g){
  for(const z of g.enemies)g.horde.hurt(z,999)
  advance(g,1/60)
  assert(g.round.cleared)
}
function save(g){
  return validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
}
function screens(t){
  const host={querySelectorAll:()=>[]}
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  Object.defineProperty(globalThis,'document',{configurable:true,value:{getElementById:()=>host}})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'document',original);else delete globalThis.document})
  return (game,panelId)=>{
    panel({game,panelId})
    return host.innerHTML
  }
}

test('a cleared save can review the result in Pause and start again exactly once',t=>{
  const screen=screens(t),g=start()
  assert.doesNotMatch(screen(g,'pause'),/data-do="victory"/)
  clear(g)
  for(const h of [g,start({saved:save(g)})]){
    assert.match(screen(h,'pause'),/data-do="victory"/)
    assert.match(screen(h,'victory'),/data-do="nextRound"/)
    assert.match(h.objective().hint,/Esc.*next horde/)
    let saves=0
    h.onSave=()=>saves++
    assert.equal(h.nextRound(),true)
    assert.equal(h.nextRound(),false)
    assert.equal(saves,1)
    assert.equal(h.round.number,2)
    assert.equal(h.horde.count,MAX_INFECTED)
    assert.doesNotMatch(screen(h,'pause'),/data-do="victory"/)
  }
})

test('unsafe requests preserve the cleared checkpoint and the current vehicle',t=>{
  const screen=screens(t),g=start()
  clear(g)
  const previous=g.round
  for(const [key,value,explain] of [['flight',{},/Land before/],['helm',{},/ashore/],['air',true,/Finish moving/]]){
    g[key]=value
    assert.match(screen(g,'victory'),explain)
    assert.doesNotMatch(screen(g,'victory'),/data-do="nextRound"/)
    assert.equal(g.nextRound(),false)
    assert.equal(g[key],value)
    assert.equal(g.round,previous)
    g[key]=null
  }
  g.space.metro=()=>({y:-10})
  assert.match(screen(g,'victory'),/Return to the surface/)
  assert.equal(g.nextRound(),false)
  assert.equal(g.round,previous)
})

test('a fresh round removes old pressure, noise, interrupted attacks and accumulated survival costs',()=>{
  const g=start()
  clear(g)
  g.horde.lure([4,8],0)
  Object.assign(g,{food:0,water:0,energy:0,warmth:0,health:2,stamina:0,
    illness:31,charge:0,cooldown:1,handBusy:g.time+3,attack:1,stagger:2,bleed:1})
  Object.assign(g.horde,{pressure:16,attackWait:1,tangle:.5})
  g.wellbeing.hands=84
  g.wellbeing.background='keeper'
  g.melee.queue={shove:true}
  assert(g.nextRound())
  for(const k of ['food','water','energy','warmth','health','stamina','charge'])assert.equal(g[k],100,k)
  for(const k of ['illness','attack','cooldown','handBusy','stagger','bleed'])assert.equal(g[k],0,k)
  for(const k of ['pressure','tangle','attackWait'])assert.equal(g.horde[k],0,k)
  assert.equal(g.wellbeing.hands,0)
  assert.equal(g.wellbeing.background,'keeper')
  assert(!g.lure&&!g.melee.queue)
  assert(!save(g).lures)
})

test('a missing population cannot give a free clear or duplicate a live wave',()=>{
  const initial=start(),s=save(initial)
  assert(!initial.horde.startRound())
  assert.equal(initial.wave,1)
  s.enemies=[]
  s.round.size=21
  const h=start({saved:validateSurvivor(s)})
  assert.equal(h.horde.count,21)
  assert.equal(h.round.size,21)
  advance(h,.1)
  assert(!h.round.cleared)
  const wrong=save(h)
  wrong.round.remaining=1
  assert.throws(()=>validateSurvivor(wrong),/Horde count/)
  delete wrong.round.remaining
  wrong.round.start=h.time+1
  assert.throws(()=>validateSurvivor(wrong),/round time/)
  clear(h)
  const badTime=save(h)
  badTime.round.duration=badTime.time+1
  assert.throws(()=>validateSurvivor(badTime),/round time/)
})

test('surface waves reject underground starts and access doors outside the flood grid',()=>{
  for(const underground of [true,false]){
    const g=world({mode:'horde'})
    if(underground)g.space.metro=()=>({y:-11})
    assert.equal(g.horde.startRound(underground?undefined:{target:[320,0]}),false)
    assert.equal(g.horde.count,0)
    assert.equal(g.enemies.length,0)
    assert.equal(g.wave,0)
  }
})

test('a series uses explicit choices and ten escalating rounds, then continues with fresh targets',()=>{
  const g=start(),choices=['standard','hold','chain','clock']
  const panels=[],saves=[]
  g.onPanel=id=>panels.push(id)
  g.onSave=()=>saves.push([g.round.number,g.round.cleared])
  let points=0
  assert(g.round.series)
  assert(!start({benchmark:true}).round.series)
  assert(!world().round.series)
  for(let n=1;n<=seriesLength+2;n++){
    const rule=choices[(n-1)%choices.length]
    if(n>1){
      assert(!g.nextRound('unknown'))
      assert(!g.nextRound('__proto__'))
      assert(g.nextRound(rule))
    }
    assert.equal(g.round.number,n)
    assert.equal(g.round.series.choice,rule)
    assert.equal(g.horde.count,MAX_INFECTED)
    assert.equal(new Set(g.enemies.map(z=>z.id)).size,MAX_INFECTED)
    assert(g.enemies.every(z=>z.hp>0&&!g.killed[z.id]))
    const bag=g.bag.ammo
    g.give('ammo',-47)
    assert(bag>=hordeAmmo)
    if(n===3)assert.equal(bag,bonusAmmo)
    advance(g,.1)
    clear(g)
    const s=g.round.series,row=s.history.at(-1)
    assert.equal(row.number,n)
    assert.equal(row.choice,rule)
    assert.equal(row.best,MAX_INFECTED)
    assert.equal(row.duration,g.round.duration)
    assert.equal(bonusMet(row),rule!=='standard')
    points+=MAX_INFECTED*(rule==='standard'?1:2)
    assert.equal(s.points,points)
    assert.equal(s.history.length,Math.min(n,seriesLength))
    assert.equal(s.history[0].number,Math.max(1,n-seriesLength+1))
    assert(Object.keys(g.killed).length<=2*MAX_INFECTED)
    assert(g.drops.filter(d=>d.id.startsWith('drop/wave/')).length<=2*MAX_INFECTED)
    assert.deepEqual(save(g).round.series,s)
    advance(g,.05)
    assert.equal(s.points,points)
    assert.equal(panels.length,n)
    assert.equal(saves.length,n*2-1)
  }
  assert(panels.every(id=>id==='victory'))
  assert.equal(g.stats.kills,MAX_INFECTED*(seriesLength+2))
  assert(deadline(10)<deadline(2)&&radius(10)<radius(2))
  assert(streakTarget(10,MAX_INFECTED)>streakTarget(2,MAX_INFECTED))
  assert.equal(radius(11),radius(1))
  assert.equal(streakTarget(10,4),4)
})

test('three challenge formations use distinct approaches and still honour exposure and clearance',()=>{
  for(const choice of ['clock','chain','hold']){
    const g=start()
    clear(g)
    g.aim={p:g.p.slice(),y:1.5,axis:[0,0,-1],fov:76,aspect:2.5}
    assert(g.nextRound(choice))
    assert.equal(g.horde.count,MAX_INFECTED)
    let left=0,right=0,close=0
    for(const z of g.enemies){
      const d=dist(z.p,g.p)
      assert(d>=20&&!spawnExposed(g,z.p))
      assert(!g.space.solid(z.p,0,.43)&&!g.space.water(z.p))
      if(z.p[0]<-d*.61)left++
      if(z.p[0]>d*.61)right++
      if(d<31)close++
    }
    if(choice==='clock')assert(left+right<10)
    if(choice==='chain')assert(left>90&&right>90)
    if(choice==='hold')assert(close>50)
    assert.match(g.objective().title,/250 left/)
    clear(g)
    assert(g.nextRound())
    assert.equal(g.round.series.choice,'standard')
    assert.equal(g.objective().title,'Defeat all infected')
  }
})

test('leaving the hold circle costs the bonus only once, even after returning and reloading',()=>{
  const g=start()
  clear(g)
  g.nextRound('hold')
  const {series:s,number}=g.round
  assert.deepEqual(s.anchor,g.p)
  assert.notEqual(s.anchor,g.p)
  g.p=[radius(number),0]
  advance(g,.05)
  assert.deepEqual(g.objective().p,[0,0])
  assert.match(g.objective().hint,/Stay within/)
  g.p=[radius(number)+.1,0]
  advance(g,.05)
  g.p=[0,0]
  advance(g,.05)
  assert.match(g.objective().hint,/Bonus missed/)
  const h=start({saved:save(g)})
  assert.match(h.objective().hint,/Bonus missed/)
  clear(h)
  assert.equal(earned(h.round.series.history.at(-1)),MAX_INFECTED)
  assert.equal(h.round.series.points,2*MAX_INFECTED)
  h.nextRound()
  assert.equal(h.bag.ammo,hordeAmmo)
})

test('a streak survives a mid-wave checkpoint and the first down after a gap starts a fresh chain',()=>{
  const g=start()
  clear(g)
  g.nextRound('chain')
  function hit(h,n){
    for(const z of h.enemies.filter(z=>z.hp>0).slice(0,n))h.horde.hurt(z,999)
    advance(h,1/60)
  }
  hit(g,4)
  const h=start({saved:save(g)})
  assert.match(h.objective().hint,/4\/10 in a row/)
  hit(h,2)
  assert.equal(h.round.series.chain,6)
  h.time+=streakGap+.1
  assert.match(h.objective().hint,/0\/10/)
  hit(h,3)
  assert.equal(h.round.series.best,6)
  assert.equal(h.round.series.chain,3)
  hit(h,7)
  assert.match(h.objective().hint,/Streak reached/)
  assert.equal(h.round.series.best,10)
  h.time+=streakGap+.1
  assert.match(h.objective().hint,/Streak reached/)
  clear(h)
  assert.equal(h.round.series.points,3*MAX_INFECTED)
})

test('a late clear keeps its base points, a finish on the deadline scores the bonus, and neither changes on reload',()=>{
  for(const late of [true,false]){
    const g=start()
    clear(g)
    g.nextRound('clock')
    g.time=g.round.start+deadline(g.round.number)-(late?0:1/60)
    clear(g)
    const total=MAX_INFECTED*(late?2:3)
    assert.equal(g.round.series.points,total)
    const h=start({saved:save(g)})
    advance(h,.1)
    assert.equal(h.round.series.points,total)
    assert.equal(h.round.series.history.length,2)
    assert.equal(h.nextRound(),true)
    assert.equal(h.bag.ammo,late?hordeAmmo:bonusAmmo)
  }
})

test('series validation rejects inconsistent scoring, oversize history and impossible active records',()=>{
  const g=start()
  clear(g)
  g.nextRound('hold')
  const state=save(g)
  for(const breakSeries of [
    s=>{s.points++},s=>{s.choice='constructor'},s=>{s.history[0].number=2},s=>{s.history[0].duration=-1},
    s=>{s.history[0].choice='unknown'},s=>{s.history=Array(11).fill(s.history[0])},s=>{s.anchor=[1]},
    s=>{s.down=1},s=>{s.chain=-1},s=>{s.at=3},s=>{s.extent=-4},s=>{s.extra=true}
  ]){
    const copy=structuredClone(state)
    breakSeries(copy.round.series)
    assert.throws(()=>validateSurvivor(copy),/Horde series/)
  }
  delete state.round.series
  const h=start({saved:validateSurvivor(state)})
  clear(h)
  assert.equal(h.round.series.points,h.round.size)
  assert.equal(save(h).round.series.history.length,1)
})

test('the results show every route and the ten-round break, while death and a retry keep distinct stakes',t=>{
  const screen=screens(t),g=start()
  g.seed='<Lake> & Islands'
  clear(g)
  const first=screen(g,'victory')
  assert.match(first,/Horde · <bdi translate="no">&lt;Lake&gt; &amp; Islands/)
  for(const cmd of ['resume','nextRound','home','nextRound:clock','nextRound:hold','nextRound:chain'])
    assert(first.includes('data-do="'+cmd+'"'))
  assert.match(first,/Close ring · Stay within 26 m/)
  assert.match(first,/Rear column · Clear the wave in 5:32/)
  assert.match(first,/Twin packs · Down 10 in a row/)
  assert.match(first,/double points/)
  assert.match(first,/Last 1/)
  assert(!screen(start({benchmark:true}),'pause').includes('Round history'))
  for(let i=2;i<=10;i++){
    g.nextRound('clock')
    assert.match(screen(g,'pause'),/left · .* points/)
    assert.match(screen(g,'pause'),/to clear/)
    clear(g)
    const report=screen(g,'victory')
    assert.match(report,/Bonus won/)
    assert(report.includes('Set 1 · '+i+' / 10'))
    assert.equal(report.includes('Set complete'),i===10)
  }
  const final=screen(g,'victory')
  assert.match(final,/4,750 points this set/)
  assert.match(final,/next set keeps your score and resets the targets/)
  assert.match(final,/Last 10/)
  assert.match(final,/Optional challenges · Round 11/)
  assert.match(final,/Stay within 28 m/)
  assert.match(final,/data-do="home"/)
  assert(g.nextRound('hold'))
  g.health=0
  advance(g,.05)
  const loss=screen(g,'death')
  assert.match(loss,/Final score · <strong>4,750 points/)
  assert.match(loss,/data-do="retry"/)
  assert.doesNotMatch(loss,/data-do="nextRound/)
  const fresh=start(retryRun(g,777))
  assert.equal(fresh.round.number,1)
  assert.equal(fresh.round.series.points,0)
  assert.deepEqual(fresh.round.series.history,[])
})

test('ground crews keep their objective, airborne crews get the challenge beside the mount gauges',t=>{
  const screen=screens(t)
  for(const air of [false,true]){
    const sector=flat()
    if(air)sector.planes=[{type:'kestrel',id:'lift',paint:0,p:[0,0],u:[0,-1],yaw:0}]
    else militaryVehicle(sector,[-3.31,0],0,[0,-1],'carrier')
    const g=world({mode:'horde'},sector)
    g.p=air?[3.31,0]:[0,0]
    g.readyAtSpawn()
    const v=air?g.planes.get('lift'):Object.values(g.vehicles)[0]
    if(air){
      Object.assign(v,{y:12,airborne:true,agl:12,throttle:.75})
      boardAircraft(g,v)
    }else g.drive(v,false,true)
    assert.equal(armedVehicle(g),v)
    mountState(v,g.time).ammo=19
    clear(g)
    assert.match(screen(g,'victory'),/mount also reloads/)
    assert(g.nextRound('clock'))
    assert(!g.needsRally)
    assert.equal(armedVehicle(g),v)
    assert.equal(v.mount.ammo,air?900:480)
    advance(g,.1)
    const panel=mountInstruments(g,v)
    assert.match(panel.ammo,/250 left/)
    if(air)assert.match(panel.ammo,/gunChallenge">5:32 to clear/)
    else{
      assert.doesNotMatch(panel.ammo,/gunChallenge/)
      assert.match(g.objective().hint,/5:32 to clear/)
    }
    assert.equal(save(g).round.series.choice,'clock')
  }
})
