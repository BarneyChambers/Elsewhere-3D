import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {Records,summary,backupFilename} from '../src/saves.js'
import {saveLocal} from '../src/run-session.js'
import {checkpointName,localStamp,saveReference,importName,worldTime} from '../src/save-status.js'
import {panel} from '../src/panels.js'

const copy='81ac65f0-17b4-4a4c-a0e1-fe3cbcfdf4ae'
function player(){
  const game=world({mode:'explore',nonce:4270911210})
  game.readyAtSpawn()
  const storage={saved:new Map(),setItem(key,value){if(this.full)throw Error('Quota');this.saved.set(key,value)}}
  const store={async put(info,state){if(this.full)throw Error('Transaction');this.saved=structuredClone({info,state})}}
  const records=new Records(store,storage)
  return {game,storage,store,records,panelId:'pause',status:[],saveStatus(text){this.status.push(text)}}
}

test('the suggested download identifies an instant and a survivor without exposing the world or file path',()=>{
  const at=Date.UTC(2026,11,19,0,0,5,37)
  const original={seed:'Private / 海',mode:'explore',nonce:42,savedAt:at}
  const a=backupFilename(original),b=backupFilename({...original,slot:copy})
  assert.match(a,/^Elsewhere-3D-backup-2026-12-19T000005037Z-run-42-[a-f0-9]{8}\.json$/)
  assert.match(b,/-copy-81ac65f0-[a-f0-9]{8}\.json$/)
  assert.equal(saveReference({...original,slot:copy},true),'Copy 81ac65f0')
  assert.match(backupFilename({...original,slot:'../../private.json'}),/-run-42-[a-f0-9]{8}\.json$/)
  assert.match(backupFilename({...original,nonce:3994201567}),/-run-3994201567-[a-f0-9]{8}\.json$/)
  assert.notEqual(b,backupFilename({...original,slot:copy.slice(0,-1)+'0'}))
  assert.notEqual(a,backupFilename({...original,seed:'Another world'}))
  assert(a<backupFilename({...original,savedAt:at+1}))
  assert.equal(a,backupFilename({...original,savedAt:undefined},at))
  assert.equal(a,backupFilename({...original,savedAt:Number.MAX_SAFE_INTEGER},at))
  assert.equal(importName({name:'C:\\Users\\Someone\\trip-a.json'}),'trip-a.json')
  assert.equal(importName({name:'/private/path/旅程.json'}),'旅程.json')
})

test('local confirmations and catalogue entries identify the same run or full copy, including midnight',()=>{
  const at=new Date(2026,11,19,0,0,5).getTime()
  const app=player(),state=app.game.snapshot()
  state.savedAt=at
  assert.equal(localStamp(at),'2026-12-19 00:00:05 local')
  assert.equal(localStamp(0),'Undated save')
  assert.equal(localStamp(Number.MAX_SAFE_INTEGER),'Undated save')
  assert.equal(checkpointName(state),'Run 4270911210 · 2026-12-19 00:00:05 local')
  assert.equal(checkpointName(summary(state)),checkpointName(state))
  state.slot=copy
  assert.equal(saveReference(state),'Copy '+copy)
  assert.equal(checkpointName(summary(state)),checkpointName(state))
  assert.equal(saveReference({id:'bad',nonce:0}),'Run 0')
})

test('the synchronous and transaction copies report independently and match the stored revision',async()=>{
  for(const checkpoint of [false,true])for(const catalogue of [false,true]){
    const app=player(),g=app.game
    app.storage.full=!checkpoint
    app.store.full=!catalogue
    const call=saveLocal(app,g)
    // Page hide needs its checkpoint before the next task or microtask.
    assert.equal(app.storage.saved.size,Number(checkpoint))
    assert.deepEqual(app.status,[])
    assert.equal(await call,checkpoint||catalogue)
    assert.equal(app.status.length,1)
    const text=app.status[0]
    if(!checkpoint&&!catalogue){
      assert.match(text,/Save failed.*Local storage.*Export/)
      assert.equal(app.saved,undefined)
      continue
    }
    assert.match(text,/Saved on this device/)
    assert.equal(text.includes('Only one local copy'),checkpoint!==catalogue)
    if(checkpoint){
      const {state}=JSON.parse([...app.storage.saved.values()][0])
      assert.ok(text.includes(checkpointName(state)))
      assert.equal(state.savedAt,app.saved.savedAt)
    }
    if(catalogue){
      assert.ok(text.includes(checkpointName(app.store.saved.info)))
      assert.equal(app.store.saved.state.savedAt,app.saved.savedAt)
    }
  }
})

test('a failed write reports an earlier receipt only for this exact survivor and never revises it',async()=>{
  const app=player(),g=app.game
  assert.equal(await saveLocal(app,g),true)
  const previous=app.saved,receipt=checkpointName(previous)
  app.storage.full=app.store.full=true
  g.clock+=8
  assert.equal(await saveLocal(app,g),false)
  assert.match(app.saveProblem,/Last confirmed/)
  assert.ok(app.saveProblem.includes(receipt))
  assert.equal(app.saved,previous)
  assert.equal(app.store.saved.state.clock,previous.clock)
  g.slot=copy
  assert.equal(await saveLocal(app,g),false)
  assert.doesNotMatch(app.saveProblem,/Last confirmed/)
  app.store.full=false
  assert.equal(await saveLocal(app,g),true)
  assert.equal(app.saveProblem,'')
  assert.ok(app.status.at(-1).includes(copy))
  assert.equal(app.saved.slot,copy)
})

test('late and replaced writes cannot report success over a newer attempt or a different session',async()=>{
  const app=player(),g=app.game
  const pending=[]
  app.records.put=state=>new Promise(resolve=>{
    state.savedAt=1000+pending.length
    pending.push(saved=>resolve({saved,checkpoint:saved,catalogue:saved}))
  })
  const old=saveLocal(app,g)
  g.clock+=9
  const latest=saveLocal(app,g)
  pending[1](true)
  assert.equal(await latest,true)
  pending[0](false)
  assert.equal(await old,false)
  assert.equal(app.status.length,1)
  assert.equal(app.saved.clock,g.clock)
  assert.equal(app.saveWarning,false)
  const stale=saveLocal(app,g)
  app.game=player().game
  pending[2](true)
  assert.equal(await stale,false)
  assert.equal(app.status.length,1)
})

test('validation and interrupted storage fail locally with no raw diagnostics or success receipt',async()=>{
  const app=player(),g=app.game
  for(const put of [()=>{throw Error('private path')},async()=>{throw Error('private path')}]){
    app.records.put=put
    assert.equal(await saveLocal(app,g),false)
    assert.doesNotMatch(app.status.at(-1),/private path|Saved on/)
  }
  app.records.put=assert.fail
  g.snapshot=()=>({seed:'damaged'})
  assert.equal(await saveLocal(app,g),false)
  assert.match(app.status.at(-1),/validated/)
  assert.equal(app.saved,undefined)
})

test('the world picker isolates mixed-script names, private seeds and the local date',t=>{
  const panelNode={querySelectorAll:()=>[]}
  for(const [key,value] of Object.entries({document:{getElementById:()=>panelNode},location:{protocol:'https:'}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
    globalThis[key]=value
  }
  const updated=new Date(2026,9,4,0,2,5).getTime(),game={mode:'explore',seed:'سافر+aA<海>'}
  const name='أرض'.repeat(7)+' Å'
  panel({panelId:'multiplayer',data:{pick:true,worlds:[{game,updated,name}]}})
  const when=new Date(updated).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
  for(const text of ['سافر+aA&lt;海&gt;',name,when])assert(panelNode.innerHTML.includes('<bdi translate="no">'+text+'</bdi>'))
})

test('identical seeds and towns remain distinguishable in the list and delete confirmation',t=>{
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  const state=player().game.snapshot()
  state.seed='旭川 & <شجر>'
  state.savedAt=new Date(2026,11,19,4,5,6).getTime()
  const one=summary({...state,clock:518.99}),two=summary({...state,slot:copy,clock:0})
  panel({panelId:'saves',data:[one,two]})
  assert.match(element.innerHTML,/2 local survivors/)
  assert.match(element.innerHTML,/Day 1 · 08:38/)
  assert.match(element.innerHTML,/Day 1 · 00:00/)
  assert.equal(worldTime({clock:1440}),'Day 2 · 00:00')
  assert.match(element.innerHTML,/More saves/)
  assert.match(element.innerHTML,/旭川 &amp; &lt;شجر&gt;/)
  assert.ok(element.innerHTML.includes(checkpointName(one)))
  assert.ok(element.innerHTML.includes(checkpointName(two)))
  panel({panelId:'confirmDelete',data:{entry:two,index:1}})
  assert.ok(element.innerHTML.includes(checkpointName(two)))
  assert.ok(!element.innerHTML.includes(checkpointName(one)))
  panel({panelId:'saves',data:[two]})
  assert.match(element.innerHTML,/1 local survivor</)
})

test('export shows the selected saved world and import labels are isolated from markup',t=>{
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  const saved={...player().game.snapshot(),clock:8*60,seed:'Cairn',town:'Леснск'}
  panel({panelId:'exportReview',seed:'Wintercove',data:{saved}})
  assert.match(element.innerHTML,/Cairn/)
  assert.match(element.innerHTML,/Леснск/)
  assert.match(element.innerHTML,/Day 1 · 08:00/)
  assert.match(element.innerHTML,/0 down/)
  assert.doesNotMatch(element.innerHTML,/Wintercove/)
  const name=importName({name:'/private/folder/<img>.json'})
  for(const panelId of ['runCopy','importFailed']){
    panel({panelId,data:{name,saved,seed:saved.seed}})
    assert.match(element.innerHTML,/<bdi translate="no">&lt;img&gt;.json<\/bdi>/)
    assert.doesNotMatch(element.innerHTML,/private|<img>/)
  }
})

test('a failed follow-up still identifies the pending save that really committed',async()=>{
  for(const cause of ['validation','storage']){
    const app=player(),g=app.game,queued=Promise.withResolvers()
    app.store.put=async info=>{
      if(info.clock===701)return queued.promise
      throw Error('Quota')
    }
    g.clock=701
    const writing=saveLocal(app,g)
    g.clock=746
    app.storage.full=true
    if(cause==='validation')g.snapshot=()=>({seed:'damaged'})
    const followup=saveLocal(app,g)
    assert.deepEqual(app.status,[])
    queued.resolve()
    assert.equal(await writing,false)
    assert.equal(await followup,false)
    assert.equal(app.status.length,1)
    assert.equal(app.saved?.clock,701)
    assert.ok(app.saveWarning)
    assert.match(app.saveProblem,/Last confirmed/)
    assert.ok(app.saveProblem.includes(checkpointName(app.saved)))
    assert.doesNotMatch(app.status[0],/Saved on this device/)
  }
})
