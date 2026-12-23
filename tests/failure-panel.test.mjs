import test from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {world} from './fixture.mjs'
import {Records} from '../src/saves.js'
import {checkpointName} from '../src/save-status.js'
import {panelRequest,saveLocal,stopRun} from '../src/run-session.js'
import {failureCode} from '../src/runtime.js'
import {copyText} from '../src/browser-actions.js'
import {PlayClock} from '../src/play-clock.js'
import {panel} from '../src/panels.js'
import {Atlas} from '../src/map.js'

function install(t,globals){
  for(const [key,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
}

function player(){
  const game=world({mode:'explore',nonce:4188})
  game.readyAtSpawn()
  const rows=new Map(),storage={
    get length(){return rows.size},key:n=>[...rows.keys()][n],
    getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v)
  }
  const records=new Records({list:async()=>[]},storage)
  return {game,rows,records,playing:true,packChanged:true,panelId:'',keys:new Set(),wheel:{reset(){}},
    audio:{active(){}},release(){},save(){return saveLocal(this,game)}}
}

test('a fatal frame stops writes before blur or page hide and preserves the prior playable checkpoint',async()=>{
  const app=player(),g=app.game
  assert(await app.save())
  const confirmed=structuredClone(app.saved)
  const files=[...app.rows]
  const late=panelRequest(app)
  g.p=[98,-13.9]
  const result=stopRun(app,Error('WebGL renderer failure'))
  assert.equal(late(),false)
  assert.equal(app.playing,false)
  assert.equal(g.ready,false)
  assert.equal(app.packChanged,false)
  assert.equal(result.checkpoint,checkpointName(confirmed))
  assert.match(result.code,/^E3D-PLAY-GFX-/)
  app.panelId='error'
  const host=new EventTarget(),page=new EventTarget(),clock=new PlayClock()
  clock.bind(app,page,host)
  g.snapshot=assert.fail
  host.dispatchEvent(new Event('blur'))
  host.dispatchEvent(new Event('pagehide'))
  assert.equal(await app.save(),false)
  app.panelId='pause'
  g.ready=true
  assert.equal(await app.save(),false)
  assert.deepEqual([...app.rows],files)
  const loaded=await app.records.get((await app.records.list())[0])
  assert.deepEqual(loaded.p,confirmed.p)
  const restored=world({saved:loaded})
  assert.deepEqual(restored.p,confirmed.p)
  assert.equal(restored.nonce,4188)
})

test('a reply awaited by Save and quit cannot overtake a fatal screen or show another survivor’s receipt',async()=>{
  const app=player()
  assert(await app.save())
  const previous=app.saved
  let reply
  app.records.put=()=>new Promise(resolve=>{reply=resolve})
  app.panelId='saving'
  const current=panelRequest(app)
  const pending=app.save()
  stopRun(app,Error('Unexpected error'))
  reply({saved:true,catalogue:true,checkpoint:true})
  assert.equal(await pending,false)
  assert.equal(current(),false)
  assert.equal(app.saved,previous)
  app.game=world({nonce:853})
  assert.equal(stopRun(app,Error()).checkpoint,'')
})

test('codes contain a coarse cause, stage and validated build prefix without exception text or identifiers',()=>{
  const manifest={build:'fa37'.repeat(16),source:'personal',label:'test account'}
  const data='file:///private/notes/seed?name=Unshared#invite=token'
  for(const [app,error,part] of [
    [{loading:true},Error('worker failed '+data),'LOAD-MAP'],
    [{playing:true},Error('webgl '+data),'PLAY-GFX'],
    [{panelId:'pack'},new DOMException(data,'QuotaExceededError'),'MENU-SAVE'],
    [{online:true},Error(data),'START-ROOM'],
    [{},Error(data),'START-OTHER']
  ]){
    const details=failureCode(app,error,manifest)
    assert.equal(details.code,'E3D-'+part+'-fa37fa37fa37')
    assert.doesNotMatch(JSON.stringify(details),/private|Unshared|token|personal|test account|file:|#invite/)
  }
  assert.equal(failureCode({},null,{build:data}).code,'E3D-START-OTHER-dev')
})

test('the stopped screen offers Saved games and a copyable read-only code even with a blocked clipboard',async t=>{
  const host={querySelectorAll:()=>[]}
  install(t,{document:{getElementById:()=>host}})
  const app=player()
  await app.save()
  app.data=stopRun(app,Error('<private path>'))
  app.panelId='error'
  panel(app)
  assert.match(host.innerHTML,/data-do="recoverSaves"/)
  assert.match(host.innerHTML,/data-do="copyCode"/)
  assert.match(host.innerHTML,/data-do="quit"/)
  assert.match(host.innerHTML,/Run 4188/)
  assert.doesNotMatch(host.innerHTML,/private path|data-do="resume"/)
  const value=host.innerHTML.match(/id="failureCode"[^>]*translate="no"[^>]*readonly value="([^"]+)"/)[1]
  const field={value,isConnected:true,focus(){},select(){this.selected=this.value}},note={isConnected:true}
  await copyText(field,note,'Copied',{})
  assert.equal(field.selected,app.data.code)
  assert.doesNotMatch(field.selected,/4188/)
  assert.match(note.textContent,/Ctrl\+C/)
  app.online={}
  app.data=stopRun(app,Error('lost peer'))
  panel(app)
  assert.match(host.innerHTML,/Multiplayer/)
  assert.doesNotMatch(host.innerHTML,/Run 4188|recoverSaves/)
})

test('embedded map unpack failure offers a local retry and late failure cannot change an unrelated frame',async t=>{
  const elements={atlas:{querySelector:()=>({dataset:{},remove(){this.removed=true}})},where3d:{},atlasActions:{}}
  // Valid base64 passes the synchronous reader. The gzip stream fails later.
  const files={atlas:btoa('invalid gzip data')}
  install(t,{document:{getElementById:id=>elements[id]},GAME_FILES:files,location:{protocol:'file:'}})
  const atlas=Object.create(Atlas.prototype)
  const first=atlas.show('湖',[-3,4])
  atlas.hide()
  await first
  assert.equal(elements.where3d.innerHTML,undefined)
  files.atlas='!'
  await atlas.show('湖',[-3,4])
  assert.equal(atlas.frame,null)
  assert.match(elements.where3d.innerHTML,/role="alert".*Retry.*Back/)
  assert.match(elements.atlasActions.innerHTML,/data-do="retryAtlas"/)
  assert.match(elements.atlas.innerHTML,/data-do="close"/)
  files.atlas=gzipSync('<p>A map</p>').toString('base64')
  await atlas.show('湖',[-3,4])
  assert.equal(atlas.frame.srcdoc,'<p>A map</p>')
  assert.equal(atlas.frame.dataset.atlas,'1')
  assert.equal(atlas.frame.dataset.survivor,undefined)
  assert.equal(new URLSearchParams(atlas.frame.dataset.viewport).get('seed'),'湖')
  assert.equal(atlas.frame.dataset.link,'')
  atlas.hide()
})
