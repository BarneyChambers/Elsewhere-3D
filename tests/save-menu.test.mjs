import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {createWorld} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {applyRoute} from '../src/itinerary.js'
import {exportRun,runId} from '../src/saves.js'
import {backupBody,copyStart,exportProblem,panelRequest} from '../src/run-session.js'
import {importSurvivor,exportSurvivor,recoveryReady,saveAndQuit,prepareSaves,removeSurvivor} from '../src/save-menu.js'
import {checkpointName} from '../src/save-status.js'
import {panel} from '../src/panels.js'

function menu(){
  const origin={id:'saves',focus:'import'}
  return {origin,panelId:'saves',fileOrigin:()=>origin,
    show(id,data){this.panelId=id;this.data=data;this.panelTicket=null}}
}

function selection(text,name='/private/旅程.json'){
  const file={name,size:20,text:async()=>text}
  return {target:{files:[file],value:name}}
}

test('the save picker keeps the original panel, short filename and journey in a portable copy',async()=>{
  const app=menu(),g=world({mode:'explore',nonce:57})
  g.readyAtSpawn()
  g.marker=[46,-15]
  applyRoute(g,{p:[[0,0],[40,-15]]},'wheelchair')
  const input=selection(await exportRun(g.snapshot()))
  await importSurvivor(app,input)
  assert.equal(input.target.value,'')
  assert.equal(app.panelId,'runCopy')
  assert.equal(app.data.fileOrigin,app.origin)
  assert.equal(app.data.name,'旅程.json')
  assert.equal(app.data.saved.nonce,57)
  assert.deepEqual(app.data.saved.marker,g.marker)
  assert.deepEqual(app.data.saved.navigation,{mode:'wheelchair',origin:[0,0],cursor:0,regional:false})
})

test('a portable Practice file shows its round and checkpoint and remains independent of the old local slot',async t=>{
  const app=menu(),g=world({mode:'horde',nonce:47,hordeProfile:'practice',testKit:false})
  g.readyAtSpawn()
  const saved={...g.snapshot(),savedAt:Date.UTC(2026,11,20,6),roundStatus:'Untrusted label'}
  const text=await exportRun(saved)
  app.records={list:assert.fail,get:assert.fail}
  await importSurvivor(app,selection(text,'/private/practice.json'))
  assert.equal(app.panelId,'runCopy')
  assert.equal(await recoveryReady(app),true)
  const host={querySelectorAll:()=>[]},prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
  globalThis.document={getElementById:()=>host}
  panel(app)
  assert.match(host.innerHTML,/Practice · Round 1 · 40 left/)
  assert.ok(host.innerHTML.includes(checkpointName(saved)))
  assert.match(host.innerHTML,/practice\.json/)
  assert.doesNotMatch(host.innerHTML,/private|Saved games database|Browser checkpoint|Untrusted label/)
  const copy=copyStart(app.data.saved)
  assert.notEqual(runId(copy.saved),runId(saved))
  assert.equal(copy.saved.savedAt,undefined)
  const restored=world(copy)
  restored.readyAtSpawn(true)
  assert.equal(restored.round.profile,'practice')
  assert.equal(restored.horde.count,g.horde.count)
  assert.equal(app.data.saved.savedAt,saved.savedAt)
  // A file can carry extra data from an older client. Only validated
  // progress fields may identify this survivor and its save date.
  const undated={...g.snapshot(),id:runId(copy.saved),at:saved.savedAt}
  await importSurvivor(app,selection(await exportRun(undated)))
  panel(app)
  assert.match(host.innerHTML,/Run 47 · Undated save/)
  assert.ok(!host.innerHTML.includes(copy.saved.slot))
})

test('a different lake stage stays in the atlas and a later import wins a slow file read',async()=>{
  for(const lakeStage of ['high','low']){
    const app=menu(),slow=Promise.withResolvers()
    const waiting=importSurvivor(app,selection(slow.promise,'earlier.json'))
    const text=await saveWorld(createWorld('Halcyon',{lakeStage}))
    await importSurvivor(app,selection(text,'/private/shore.json'))
    slow.resolve('{')
    await waiting
    assert.equal(app.panelId,'importFailed')
    assert.equal(app.data.fileOrigin,app.origin)
    assert.equal(app.data.name,'shore.json')
    assert.match(app.data.problem,/Open this lake stage in Elsewhere/)
    assert.equal(app.data.saved,undefined)
  }
})

test('leaving a save panel invalidates a pending export and a pending quit',async()=>{
  const app=menu(),pending=Promise.withResolvers(),messages=[]
  app.game=world({mode:'explore'})
  app.game.readyAtSpawn()
  app.exportStatus=text=>messages.push(text)
  app.world={seed:app.game.seed,ask:()=>pending.promise}
  const exporting=exportSurvivor(app,null,panelRequest(app))
  app.show('pause')
  pending.resolve('superseded')
  await exporting
  assert.deepEqual(messages,['Preparing your backup…'])
  app.home=assert.fail
  app.save=async()=>false
  await saveAndQuit(app)
  assert.equal(app.panelId,'saveFailed')
  const quit=Promise.withResolvers()
  app.save=()=>quit.promise
  const leaving=saveAndQuit(app)
  app.show('pause')
  quit.resolve(true)
  await leaving
  assert.equal(app.panelId,'pause')
})

test('a truncated, stale or misdirected worker backup never reaches the download action',async()=>{
  const app=menu(),g=app.game=world({mode:'explore',nonce:18})
  g.readyAtSpawn()
  g.cache.box={beans:1}
  const state=structuredClone(g.snapshot())
  const native=createWorld(g.seed)
  const bad=['{',await exportRun({...state,nonce:19}),await exportRun({...state,bag:{water:-1}}),
    await exportRun({...state,cache:{...state.cache,box:{}}}),
    await saveWorld(native,{progress:state,camera:{x:state.p[0]+1,y:state.p[1],z:17}})]
  for(const file of bad){
    app.world={seed:g.seed,worker:{},ask:async()=>file}
    await assert.rejects(backupBody(app,null,panelRequest(app)),error=>{
      assert.match(exportProblem(error),/failed its check.*No file was downloaded/)
      return true
    })
  }
  const statuses=[]
  app.exportStatus=text=>statuses.push(text)
  await exportSurvivor(app,null,panelRequest(app))
  assert.match(statuses.at(-1),/failed its check/)
  assert.deepEqual(g.snapshot(),state)
})

test('a lost worker retries the original checkpoint while passengers and supplies keep moving',async()=>{
  const app=menu(),g=app.game=world({mode:'explore',nonce:18})
  g.readyAtSpawn()
  g.cache.box={water:2}
  const pending=Promise.withResolvers()
  app.world={seed:g.seed,ask:()=>pending.promise}
  const expected=structuredClone(g.snapshot())
  const backup=backupBody(app,null,panelRequest(app))
  g.cache.box.water--
  g.p[0]+=2
  g.time++
  pending.reject(Error('Worker stopped'))
  const {progress}=await readWorldSave(await backup)
  assert.deepEqual(progress,expected)
  assert.equal(g.cache.box.water,1)
})

test('a native envelope cannot silently relabel a survivor from a different generator',async()=>{
  const app=menu(),g=world({mode:'explore'})
  g.readyAtSpawn()
  const progress={...g.snapshot(),savedGenerator:'0'.repeat(64)}
  await importSurvivor(app,selection(await saveWorld(createWorld(g.seed),{progress})))
  assert.equal(app.panelId,'runCopy')
  assert.equal(app.data.saved,undefined)
  assert.match(app.data.problem,/different map version/)
  assert.equal(app.data.seed,g.seed)
})

test('an intact native file cannot install broken camera, movement or clock data over the active survivor',async()=>{
  const app=menu(),g=world({mode:'explore',nonce:739})
  g.readyAtSpawn()
  const prior=app.saved=structuredClone(g.snapshot())
  const before=structuredClone(prior)
  for(const [patch,problem] of [
    [{shoulder:'left'},/camera/],[{shoulder:0},/camera/],[{skyYaw:[]},/camera/],
    [{skills:{fitness:'eight'}},/skill/],[{skills:{stealth:-1}},/skill/],
    [{alarm:1440},/alarm/],[{lastPlayed:'never'},/playback/],
    [{bikeTelemetry:{}},/bikeTelemetry/],[{support:{}},/support/]
  ]){
    const file=await exportRun({...prior,...patch})
    await importSurvivor(app,selection(file))
    assert.equal(app.panelId,'runCopy')
    assert.match(app.data.problem||'',problem)
    assert.deepEqual(app.data.point,prior.p)
    assert.equal(app.data.saved,undefined)
    assert.equal(app.saved,prior)
    assert.deepEqual(app.saved,before)
  }
  const legacy={...prior,skills:{fitness:.25},alarm:-1,shoulder:-1}
  delete legacy.skyYaw
  await importSurvivor(app,selection(await exportRun(legacy)))
  assert.ok(app.data.saved)
  assert.equal(app.data.saved.shoulder,-1)
  assert.deepEqual(app.data.saved.skills,legacy.skills)
})

function withGlobal(t,key,value){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key)
  Object.defineProperty(globalThis,key,{value,configurable:true})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
}

test('a delayed deletion cannot reopen Saved games or clear a new session’s confirmed survivor',async t=>{
  const app=menu(),g=world({mode:'explore',nonce:751})
  g.readyAtSpawn()
  const original=app.saved={...g.snapshot(),savedAt:140}
  const entry={id:runId(original),at:140}
  app.show('confirmDelete',{entry,index:0})
  const entered=Promise.withResolvers(),gate=Promise.withResolvers()
  withGlobal(t,'navigator',{locks:{request:async(id,opts,fn)=>fn({name:id})}})
  let removed=false
  app.records={
    list:async()=>removed?[]:[entry],get:async()=>original,
    async erase(){entered.resolve();await gate.promise;removed=true}
  }
  const pending=removeSurvivor(app)
  await entered.promise
  const next=app.opening={},other=app.saved={...original,nonce:752}
  app.show('settings')
  gate.resolve()
  await pending
  assert.ok(removed)
  assert.equal(app.panelId,'settings')
  assert.equal(app.saved,other)
  assert.equal(app.opening,next)
})

test('the latest title refresh owns Continue, even if an older lookup resolves first',async t=>{
  const app=menu(),g=world({mode:'explore',nonce:761})
  g.readyAtSpawn()
  const first={...g.snapshot(),savedAt:20},newer={...first,savedAt:45,clock:980}
  const a=Promise.withResolvers(),b=Promise.withResolvers(),requests=[a,b]
  const shell={querySelectorAll:()=>[],querySelector:()=>null}
  withGlobal(t,'document',{getElementById:()=>shell})
  withGlobal(t,'GAME_FILES',{build:'test-game'})
  app.settings={}
  app.saved=null
  app.records={
    list:()=>requests.shift().promise,
    get:async({at})=>at===20?first:newer
  }
  const early=prepareSaves(app),latest=prepareSaves(app)
  a.resolve([{id:runId(first),at:20}])
  await early
  assert.equal(app.saved,null)
  b.resolve([{id:runId(newer),at:45}])
  await latest
  assert.equal(app.saved,newer)
  assert.ok(!app.saveWarning)
})
