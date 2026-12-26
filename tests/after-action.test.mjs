import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {encounters,postings} from '../src/encounter-visits.js'
import {metroStart} from '../src/underworld-visits.js'
import {positionVisit} from '../src/benchmark-camera.js'
import {tripState} from '../src/postcards.js'
import {boardAircraft,aircraftStep} from '../src/aircraft.js'
import {mountState} from '../src/mount-core.js'
import {receiveShot} from '../src/raider-ai.js'
import {hurtSurvivor,recentHits} from '../src/after-action.js'
import {rememberStart,replaySource} from '../src/replay-start.js'
import {claimStart,copyRun,copyStart,readBackup,restartRun,saveLocal} from '../src/run-session.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Records,exportRun,runId} from '../src/saves.js'
import {journeys} from '../src/world-rules.js'
import {relayStages} from '../src/mission-rules.js'
import {bindings} from '../src/key-bindings.js'
import {panel} from '../src/panels.js'
import {advance,flat,world} from './fixture.mjs'

const death=g=>({game:g,panelId:'death'})
const save=g=>validateSurvivor(structuredClone(g.snapshot()))
function screens(t){
  const host={querySelectorAll:()=>[]},prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
  globalThis.document={getElementById:()=>host}
  return (game,panelId='death',online,records)=>{
    panel({game,panelId,online,records})
    return host.innerHTML
  }
}
function begin(options={}){
  const g=world({testKit:false,...options})
  if(!options.saved){
    if(options.slot)g.slot=options.slot
    if(options.dna)g.dna=options.dna
    rememberStart(g,options,options.facing)
  }
  g.readyAtSpawn(!!options.saved)
  return g
}

test('a pinned start survives travel, a native backup and two reopens without inheriting progress',async t=>{
  const screen=screens(t),pin=[-26.25,11],facing=-.89
  const g=begin({nonce:280,point:pin,facing,rules:journeys['After the grid'],outfit:'female-mechanic',dna:'B'+'0'.repeat(54)})
  pin[0]=17
  g.town='Across the sea';g.p=[10,1];g.stats.searched=7;g.stats.kills=11;g.clock+=1440
  g.bag.water=9
  const state=save(g),portable=await readBackup(new Blob([await exportRun(state)]),()=>true)
  assert(!copyStart({...state,savedGenerator:'other-map'}).saved.runStart)
  assert.deepEqual(copyStart(state).saved.runStart,state.runStart)
  const copy=begin({saved:copyRun(portable.saved)})
  copy.health=.2;copy.water=copy.food=0;copy.advance(1)
  assert(copy.dead)
  assert.throws(()=>save(copy),/health/)
  const html=screen(copy)
  assert.match(html,/aria-describedby="runCause slotEnd"/)
  assert.match(html,/Final position · .*X 10.0 m/)
  assert.match(html,/Starting pin · .*X -26.3 m/)
  for(const text of ['After the grid','Mechanic','Standard kit','Mains power off','Dehydration · Starvation','Spring water × 9',
    'Same pin · Field','starting outfit','data-do="replayStart"','data-do="retry"','recovery checkpoint','separate copy'])assert(html.includes(text),text)
  const replay=restartRun(death(copy),'replayStart'),fresh=restartRun(death(copy),'retry')
  assert.equal(replay.nonce,g.nonce)
  assert.deepEqual(replay.point,[-26.25,11])
  assert.equal(replay.facing,facing)
  assert.deepEqual(replay.previous,{day:2,kills:11,searched:7})
  assert.equal(fresh.point,null)
  for(const key of ['slot','previous','facing','visit'])assert(!Object.hasOwn(fresh,key))
  for(const start of [replay,fresh]){
    assert.equal(start.seed,g.seed)
    assert.equal(start.mode,g.mode)
    assert.equal(start.testKit,false)
    assert.equal(start.outfit,g.outfit)
    assert.equal(start.dna,g.dna)
    assert.deepEqual(start.rules,g.rules)
    assert.notEqual(start.rules,g.rules)
    assert(!start.saved)
  }
  const again=begin({saved:save(begin(replay))})
  assert.equal(again.day,1)
  assert.equal(again.stats.kills,0)
  assert.equal(again.bag.water,2)
  assert.equal(again.slot,replay.slot)
  assert.match(screen(again),/Last attempt · Day 2 · 11 infected down · 7 searches/)
  again.die()
  assert.deepEqual(restartRun(death(again),'replayStart').previous,{day:1,kills:0,searched:0})
})

test('repeated random openings reproduce the initial street and draw while dead slots stay closed',async()=>{
  const g=begin({nonce:37}),draw=new World(g.seed)
  const start=chooseSpawn(draw,g.nonce)
  const states=new Map(),local=new Map()
  const store={
    put(info,state){states.set(info.id,{info,state})},
    list(){return [...states.values()].map(r=>r.info)},
    get(id){return states.get(id)?.state},
    died(id){states.delete(id)}
  }
  const storage={get length(){return local.size},key:i=>[...local.keys()][i],
    getItem:key=>local.get(key)??null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)}
  const locks={async request(name,options,callback){await callback({name})}}
  const records=new Records(store,storage),original=save(g),copy=copyRun(original)
  await records.put(original);await records.put(copy)
  g.die()
  const pending=records.died(runId(g))
  const replay=restartRun(death(g),'replayStart')
  assert.deepEqual(chooseSpawn(draw,replay.nonce,replay.point),start)
  const claim=await claimStart(records,replay,locks)
  assert.equal(claim.slot,replay.slot)
  const live=begin(replay)
  await records.put(save(live))
  await claim.release()
  await pending
  assert.equal((await records.put(original)).saved,false)
  const ids=(await new Records(store,storage).list()).map(e=>e.id)
  assert.deepEqual(new Set(ids),new Set([runId(copy),runId(live)]))
  assert(!ids.includes(runId(original)))
  const duplicate=restartRun(death(g),'replayStart')
  assert.equal(new Set([runId(original),runId(copy),runId(live),runId(duplicate)]).size,4)
})

test('only a local death offers the original opening and earlier survivors retain their random restart',t=>{
  const screen=screens(t),g=begin({mode:'horde',siege:true})
  for(const cmd of ['retry','replayStart'])assert(!restartRun(death(g),cmd))
  const original=save(g)
  delete original.runStart
  const old=begin({saved:validateSurvivor(original)})
  old.die()
  assert(!restartRun(death(old),'replayStart'))
  assert(restartRun(death(old),'retry').siege)
  assert.match(screen(old),/no matching start to replay/)
  assert.doesNotMatch(screen(old),/data-do="replayStart"/)
  g.die()
  assert(restartRun(death(g),'replayStart').siege)
  assert(!restartRun(death(g),'bogus'))
  for(const cmd of ['retry','replayStart']){
    for(const override of [{panelId:'pause'},{panelId:'victory'},{online:{}},{game:{...g,benchmark:true}},{game:{...g,serverReplica:true}}])
      assert(!restartRun({...death(g),...override},cmd))
  }
  for(const online of [{host:true},{durable:true,host:true},{host:false}]){
    const html=screen(g,'death',online)
    assert.doesNotMatch(html,/replayStart|data-do="retry"|local save|checkpoint|backup/)
    assert.match(html,online.host&&!online.durable?/End session/:/Main menu/)
  }
  for(const [status,text] of [['pending',/Closing this local save/],['closed',/Death ends this local save/],['unconfirmed',/could not confirm removal/]]){
    g.slotEnd=status
    assert.match(screen(g),text)
  }
})

test('start records reject state injection, invalid geography, mismatched visits and fabricated scores',()=>{
  const g=save(begin()),base={town:'Field'}
  for(const patch of [null,{},[],{...base,bag:{water:9}},{...base,rules:{}},{...base,nonce:44},{...base,slot:'new'},
    {...base,point:[1]},{...base,point:[1,2,3]},{...base,point:[2**40,0]},{...base,facing:1},{...base,point:[1,2],facing:7},
    {...base,visit:'nightfall'},{...base,visit:'__proto__'},{town:' '},{town:'A'.repeat(121)},
    {...base,previous:{day:0,kills:0,searched:1}},{...base,previous:{day:1,kills:0,searched:1,prior:{}}}]){
    assert.throws(()=>validateSurvivor({...g,runStart:patch}))
  }
  const story={...g,seed:'Halcyon',nightfall:true,runStart:{...base,visit:'nightfall'}}
  assert.throws(()=>validateSurvivor({...story,nightfall:undefined}),/original start/)
  assert.throws(()=>validateSurvivor({...story,runStart:{...base,visit:'gunship'}}),/original start/)
  assert.throws(()=>validateSurvivor({...story,rules:{...g.rules,population:0}}),/original start/)
  assert.throws(()=>validateSurvivor({...story,runStart:{...story.runStart,point:[0,0]}}),/original start/)
  assert.throws(()=>validateSurvivor({...g,mode:'explore'}),/original start/)
  for(const previous of [{clears:1,points:501},{clears:-1,points:0},{clears:0,points:1},{day:2}]){
    assert.throws(()=>validateSurvivor({...g,mode:'horde',runStart:{...base,previous}}),/original start/)
  }
  assert(!replaySource({...story,mode:'horde'}))
  assert(!replaySource({...g,runStart:undefined,militaryStart:true}))
})

test('an authored start is looked up without rolling a new actor or retaining a live position',()=>{
  for(const key of ['nightfall','raiders','getaway','military','airlift','motorpool','sentinel','gunship',
    'sentinel-horde','gunship-horde','metro-outbreak','metro-bunker','metro-infested','metro-siege']){
    const site=encounters.lookup(key)||metroStart(key)
    assert(!Object.hasOwn(site,'nonce'))
    const g=new Game({seed:site.seed,town:'Here',p:site.point,centre:[0,0],yaw:1},{mode:site.mode,nonce:91})
    rememberStart(g,site)
    if(key==='nightfall')g.nightfall=true
    if(postings.includes(key))g.militaryStart=true
    g.p=[12,20]
    const state=save(g)
    const copy=new Game({seed:g.seed,town:'Elsewhere',p:g.p,yaw:2},{saved:state})
    copy.die()
    const replay=restartRun(death(copy),'replayStart')
    assert.equal(replay.nonce,91)
    assert.equal(replay.visit,key)
    assert.deepEqual(replay.point,site.point)
    replay.point[0]++
    assert.deepEqual(replaySource(copy).point,site.point)
    if(key==='nightfall'){
      delete copy.runStart;copy.nightfall=true
      assert.equal(replaySource(copy).visit,key)
    }
  }
})

test('Nightfall and underground replays restore the authored clock, supplies and actual floor after a reload',t=>{
  const screen=screens(t),w=new World('Halcyon')
  const sector=new Land(w).generate(0,0,0,'survival','full',51)
  function arrive(options){
    const start={seed:w.seed,...chooseSpawn(w,51,options.saved?.p||options.point)}
    const g=new Game(start,options)
    if(!options.saved){
      rememberStart(g,options)
      g.firstVisit=options.visit
    }
    g.integrate(structuredClone(sector));g.readyAtSpawn(!!options.saved,!options.saved,!options.saved)
    if(!options.saved)positionVisit(g,options.visit)
    return g
  }
  for(const site of [encounters.lookup('nightfall'),metroStart('metro-outbreak')]){
    const g=arrive({...site,nonce:51,testKit:false}),copy=arrive({saved:save(g)})
    copy.die()
    const html=screen(copy)
    if(site.visit==='nightfall'){
      assert.match(html,/Nightfall · 1:15 until sunset/)
      assert.equal(copy.bag.board,1)
      delete copy.bag.board
    }else{
      assert.match(html,/Underground/)
      assert.doesNotMatch(html,/Crowood Place/)
    }
    const replay=arrive(restartRun(death(copy),'replayStart'))
    assert.equal(replay.clock,g.clock)
    assert.equal(replay.y,g.y)
    assert.deepEqual(replay.p,g.p)
    assert.equal(replay.bag.board,g.bag.board)
    assert.equal(save(replay).runStart.visit,site.visit)
  }
})

test('a reloaded Glenfield opening restores the gunship and column at round one, with a separate score',t=>{
  const screen=screens(t),site=encounters.lookup('gunship-horde'),w=new World(site.seed)
  const d=new Land(w).generate(...site.point.map(tile),0,site.mode,'full',31)
  function arrive(options){
    const g=new Game({seed:site.seed,...chooseSpawn(w,options.nonce,options.point)},options)
    rememberStart(g,options)
    g.firstVisit=options.visit
    g.integrate(structuredClone(d));g.readyAtSpawn(false,true,true)
    positionVisit(g,options.visit)
    return g
  }
  const g=arrive({...site,nonce:31,testKit:false}),s=save(g)
  const copy=new Game({seed:g.seed,...chooseSpawn(w,31,s.p)},{saved:s})
  copy.integrate(structuredClone(d));copy.readyAtSpawn(true)
  mountState(copy.pilot,copy.time).ammo=0
  copy.die()
  assert.match(screen(copy),/Same encounter · Glenfield · Kestrel gunship/)
  const h=arrive(restartRun(death(copy),'replayStart'))
  assert.equal(h.pilot.id,g.pilot.id)
  assert.equal(mountState(h.pilot,h.time).ammo,mountState(g.pilot,g.time).ammo)
  assert(h.pilot.mount.ammo>0)
  assert.equal(h.round.number,1)
  assert.equal(h.round.series.points,0)
  assert.equal(h.horde.count,250)
  assert.deepEqual(h.enemies.map(z=>[z.id,z.p]),g.enemies.map(z=>[z.id,z.p]))
})

test('the original Broadcast postcard restores only the shipped supplies and the authored draw',()=>{
  const start=JSON.parse(readFileSync(new URL('../assets/postcards/broadcast.json',import.meta.url)))
  const trips={broadcast:{start}},state=tripState(trips,'broadcast',true,998)
  const g=new Game(state,{saved:state})
  g.bag.water=99;g.stats.kills=18;g.die()
  const next=restartRun(death(g),'replayStart',trips)
  assert.equal(next.saved.nonce,start.nonce)
  assert.notEqual(runId(next.saved),runId(g))
  assert.notEqual(runId(next.saved),runId(restartRun(death(g),'replayStart',trips).saved))
  assert.deepEqual(next.saved.bag,tripState(trips,'broadcast',true,999).bag)
  assert.equal(next.saved.stats.kills,0)
  assert.equal(next.saved.runStart.previous.kills,18)
  assert(!restartRun(death(g),'replayStart',{}))
  g.rules.needs=.5
  assert(!restartRun(death(g),'replayStart',trips))
})

test('the first lethal hit wins, with true angles, current key labels and a bounded private hit record',t=>{
  const screen=screens(t),g=begin()
  t.after(()=>bindings.load())
  assert(bindings.assign('lure',0,'Numpad8').ok)
  for(let i=0;i<7;i++)hurtSurvivor(g,3,'Infected attack',[1,0])
  assert.equal(recentHits(g).length,5)
  const s=save(g),copy=begin({saved:s})
  assert.deepEqual(recentHits(copy),[])
  assert(!Object.hasOwn(s,'recentHits'))
  g.health=2
  const z={id:'test',p:[0,1]}
  g.bite(z)
  g.effects.detonate(g,{p:[0,0],y:0,source:'grenade'})
  assert.equal(g.deathCause,'Infected attack')
  z.p[1]=-1;g.camYaw=Math.PI
  advance(g,2)
  const html=screen(g)
  assert.match(html,/1 m · behind/)
  assert.match(html,/class="hitBearing"/)
  assert.match(html,/cx="24" cy="41"/)
  assert.equal((html.match(/class="hitHealth"/g)||[]).length,5)
  assert.match(html,/2 → 0 health/)
  assert.match(html,/<kbd>Num 8<\/kbd>/)
  assert.doesNotMatch(html,/Caught in an explosion/)
  assert.equal((html.match(/<li>/g)||[]).length,5)
})

test('debrief names direct damage from fire, blast, raiders and an actual hard landing',t=>{
  const screen=screens(t)
  for(const [cause,name] of [['Caught in the fire','Incendiary grenade'],['Caught in an explosion','Orchard grenade'],
    ['Raider gunfire','Warden rifle'],['Aircraft impact','Lark 4']]){
    const sector=flat()
    if(cause==='Aircraft impact')sector.planes=[{type:'lark',id:'test',paint:0,p:[0,0],u:[0,-1],yaw:0}]
    const g=world({testKit:false},sector)
    g.health=2
    if(cause==='Aircraft impact'){
      const plane=g.planes.get('test')
      boardAircraft(g,plane)
      Object.assign(plane,{airborne:true,y:.05,agl:.05,climb:-13,v:18,throttle:0})
      aircraftStep(g,{},.05)
    }else if(cause==='Raider gunfire'){
      assert(receiveShot(g,{role:'guard',hp:100,gun:'warden',seed:8,yaw:0,p:[3,0],y:0},16))
    }else if(cause==='Caught in the fire'){
      g.effects.flying.push({p:[0,0],y:0,source:'fw154',age:0,stage:'zone'})
      g.effects.update(g,.05)
    }else g.effects.detonate(g,{p:[0,0],y:0,source:'grenade'})
    assert.equal(g.deathCause,cause)
    advance(g,2)
    assert(g.dead)
    const html=screen(g)
    assert(html.includes(name))
    assert(html.includes(cause))
  }
})

test('a long time skip excludes old hits and only suggests supplies still carried',t=>{
  const screen=screens(t)
  for(const [effect,name] of [['bleed','Blood loss'],['illness','Illness'],['infection','Infection']]){
    const g=begin()
    hurtSurvivor(g,1,'Infected attack',[1,0])
    g.clock+=240
    g.health=.1;g[effect]=effect==='bleed'?1:100
    delete g.bag.bandage
    g.advance(1)
    assert.equal(g.deathCause,name)
    const html=screen(g)
    assert(html.includes(name))
    assert.doesNotMatch(html,/Recent hits|In your pack|Infected attack/)
  }
})

test('an earned milestone shows confirmation or a storage warning on its own sheet, with no copy in progress',async t=>{
  const screen=screens(t)
  for(const panelId of ['success','victory']){
    const mode=panelId==='victory'?'horde':'survival',game=begin({mode})
    if(mode==='horde'){
      for(const z of game.enemies)game.horde.hurt(z,999)
      advance(game,1/60)
    }else{
      game.mission.phase=relayStages.answer
      game.activateRelay()
    }
    const records={put(s){s.savedAt=1700000000000;return {saved:true,checkpoint:true,catalogue:false}}}
    const app={game,records,panelId,saveStatus(text){this.status=text}}
    const write=saveLocal(app,game)
    assert.match(screen(game,panelId,null,records),/id="saveStatus">Saving…/)
    assert(await write)
    assert.match(app.status,/Saved on this device/)
    assert.match(screen(game,panelId,null,records),/Only one local copy/)
    assert(!Object.hasOwn(save(game),'checkpointReceipt'))
    records.put=()=>({saved:false})
    assert(!await saveLocal(app,game))
    assert.match(screen(game,panelId,null,records),/Save failed.*Last confirmed.*Export a backup/)
    assert.doesNotMatch(screen(game,panelId,{},records),/id="saveStatus"/)
  }
})

test('a ten-round death and a death between rounds retain cleared scores without turning a retry into round eleven',t=>{
  const screen=screens(t),g=begin({mode:'horde',nonce:21,siege:true})
  function clear(h){
    for(const z of h.enemies)h.horde.hurt(z,999)
    advance(h,1/60)
    assert(h.round.cleared)
  }
  for(let i=1;i<=10;i++){
    if(i>1)assert(g.nextRound('clock'))
    if(i===10)hurtSurvivor(g,8,'Infected attack')
    clear(g)
    if(i<10){
      assert(!restartRun({panelId:'victory',game:g},'saveReplay'))
      assert.doesNotMatch(screen(g,'victory'),/data-do="saveReplay"/)
    }
  }
  const between=begin({saved:save(g)})
  assert.match(screen(between,'pause'),/data-do="victory"/)
  const winner=screen(between,'victory')
  assert.match(winner,/Set complete/)
  assert.match(winner,/ · Siege/)
  assert.match(winner,/data-do="saveReplay"/)
  assert.match(winner,/data-do="nextRound"/)
  assert.doesNotMatch(screen(between,'victory',{}),/data-do="saveReplay"/)
  const app={panelId:'victory',game:between}
  for(const key of ['retry','replayStart'])assert(!restartRun(app,key))
  for(const patch of [{panelId:'pause'},{panelId:'death'},{online:{}}])assert(!restartRun({...app,...patch},'saveReplay'))
  between.flight={}
  assert(!restartRun(app,'saveReplay'))
  assert.doesNotMatch(screen(between,'victory'),/data-do="saveReplay"/)
  between.flight=null
  const before=save(between),start=restartRun(app,'saveReplay')
  assert.deepEqual(save(between),before)
  assert.notEqual(runId(start),runId(between))
  assert.deepEqual(start.previous,{clears:10,points:4750})
  assert.equal(start.nonce,between.nonce)
  const repeat=begin(start)
  assert.equal(repeat.round.number,1)
  assert(repeat.round.siege)
  assert.equal(repeat.round.series.points,0)
  between.die()
  assert(!restartRun(app,'saveReplay'))
  const report=screen(between)
  assert.match(report,/Round 10 cleared.*Died between rounds/)
  assert.match(report,/Final score · <strong>4,750 points/)
  assert.doesNotMatch(report,/unfinished round|Survived|data-do="nextRound/)
  assert(g.nextRound('hold'))
  g.round.series.extent=32**2
  g.time=g.round.start+11.8
  g.die();advance(g,2)
  assert.equal(recentHits(g).length,0)
  const lost=screen(g)
  assert.match(lost,/Round 11 · Survived 0:11/)
  assert.match(lost,/Hold the line · Farthest 32 m of 28 m/)
  assert.match(lost,/No points for an unfinished round/)
  assert.match(lost,/Round one, zero points/)
  const replay=begin(restartRun(death(g),'replayStart'))
  assert.equal(replay.round.number,1)
  assert.equal(replay.round.series.points,0)
  assert.deepEqual(replay.round.series.history,[])
  clear(replay)
  const restored=begin({saved:save(replay)})
  assert.match(screen(restored,'victory'),/Last attempt · 10 rounds cleared · 4,750 points · 4,500 points to match/)
  assert.equal(restored.round.series.points,250)
  assert(restored.nextRound('chain'))
  restored.die()
  assert.match(screen(restored),/4,500 fewer points this time/)
})

test('a fatal blast between ticks credits the last takedown without awarding the round',t=>{
  const screen=screens(t),g=begin({mode:'horde'})
  for(const z of g.enemies.slice(1))g.horde.hurt(z,999)
  const last=g.enemies[0]
  last.hp=1;last.p=[0,-.66];last.floorY=0
  g.health=1
  g.effects.detonate(g,{p:[0,-.5],y:.8,source:'grenade'})
  assert(last.hp<=0)
  assert(g.horde.count>0)
  advance(g,2)
  const report=screen(g)
  assert.match(report,/250 of 250 infected down/)
  assert.match(report,/Survive the last takedown to score/)
  assert(!g.round.cleared)
  assert.equal(g.round.series.points,0)
})

test('the relay distinguishes a missed answer from an earned signal and keeps dangerous content as text',t=>{
  const screen=screens(t),g=begin({nonce:3})
  g.seed='<script> & "Lake"'
  g.street='<svg onload=bad>'
  g.records.push({time:'<b>',text:'<img onerror=bad>',day:3})
  g.mission.phase=relayStages.defend;g.mission.timer=18.2
  assert.match(screen(g),/19 s left to hold the signal/)
  g.mission.phase=relayStages.answer
  assert.match(screen(g),/broadcast went unanswered/)
  g.activateRelay()
  assert.equal(g.mission.phase,relayStages.complete)
  const html=screen(g,'success')
  assert.match(html,/Signal established/)
  assert.match(html,/held the signal for 60 seconds/)
  assert.match(html,/data-do="home"/)
  assert.match(html,/data-do="resume"/)
  assert.doesNotMatch(html,/data-do="retry"|replayStart/)
  assert.doesNotMatch(screen(g,'success',{}),/data-do="home"/)
  g.die()
  const end=screen(g)
  assert.match(end,/Relay restored/)
  assert.match(end,/&lt;script&gt;/)
  assert.match(end,/&lt;img onerror=bad&gt;/)
  assert.doesNotMatch(end,/<script>|<svg onload|<img onerror/)
})
