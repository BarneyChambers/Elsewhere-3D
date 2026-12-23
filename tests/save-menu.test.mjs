import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {createWorld} from '../Elsewhere/src/world.js'
import {saveWorld} from '../Elsewhere/src/saves.js'
import {applyRoute} from '../src/itinerary.js'
import {exportRun} from '../src/saves.js'
import {panelRequest} from '../src/run-session.js'
import {importSurvivor,exportSurvivor,saveAndQuit} from '../src/save-menu.js'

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
