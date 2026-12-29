import test from 'node:test'
import {observeRecovery} from './fixtures/save-boundaries/operations.mjs'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {Records,RunStore,runId,saveKey} from '../src/saves.js'
import {claimRun,claimStart,copyRun,openRun,deleteRun,stopRun,panelRequest,readBackup} from '../src/run-session.js'
import {archiveSelection,otherCheckpoint,recoverSaves,recoveryReady,reviewEarlier,showSaves,exportSurvivor} from '../src/save-menu.js'
import {checkpointName} from '../src/save-status.js'
import {panel} from '../src/panels.js'

function survivor(nonce=51,clock=600){
  const g=world({mode:'explore',nonce})
  g.readyAtSpawn()
  g.clock=clock
  g.cache.box={beans:2}
  return structuredClone(g.snapshot())
}

class Local{
  data=new Map()
  get length(){return this.data.size}
  key(i){return [...this.data.keys()][i]}
  getItem(key){
    if(this.unreadable)throw Error('Blocked')
    return this.data.get(key)??null
  }
  setItem(key,value){
    if(this.full)throw Error('Full')
    this.cut?.('before','checkpoint.setItem',key)
    this.data.set(key,value)
    this.cut?.('after','checkpoint.setItem',key)
  }
  removeItem(key){
    if(this.blocked)throw Error('Blocked')
    this.data.delete(key)
  }
  keyFor(id){return [...this.data.keys()].find(key=>key.endsWith(id))}
}

// Only the IndexedDB operations used by RunStore. Requests queued inside
// success handlers belong to the same atomic transaction. A fault discards
// its private copy and leaves the next simulated tab the original records.
class Database{
  data={runs:new Map(),catalogue:new Map()}
  transaction(stores,mode){
    assert.deepEqual(stores,['catalogue','runs'])
    const transaction={abort(){this.aborted=true}}
    const requests=[]
    transaction.objectStore=name=>Object.fromEntries(['getAll','getAllKeys','get','put','delete'].map(op=>[op,(...args)=>{
      const request={}
      requests.push({name,op,args,request})
      return request
    }]))
    queueMicrotask(()=>{
      const next=structuredClone(this.data)
      try{
        for(const {name,op,args,request} of requests){
          const values=next[name],key=args.at(-1),index=JSON.stringify(key)
          this.before?.(name,op,key)
          const write=op==='put'||op==='delete'
          if(write)this.cut?.('before',name+'.'+op,key)
          if(op==='getAll')request.result=structuredClone(key===undefined?[...values.values()]:values.has(index)?[values.get(index)]:[])
          if(op==='getAllKeys')request.result=key===undefined?[...values.keys()].map(k=>JSON.parse(k)):values.has(index)?[key]:[]
          if(op==='get')request.result=structuredClone(values.get(index))
          if(op==='put')values.set(index,structuredClone(args[0]))
          if(op==='delete')values.delete(index)
          if(write)this.cut?.('after',name+'.'+op,key)
          request.onsuccess?.()
        }
        if(mode==='readwrite')this.cut?.('before','transaction.commit')
      }catch(error){transaction.error=error;transaction.aborted=true}
      if(transaction.aborted){transaction.onabort();return}
      if(mode==='readwrite'){
        this.data=next
        this.cut?.('after','transaction.commit')
      }
      transaction.oncomplete()
    })
    return transaction
  }
  run(id){return this.data.runs.get(JSON.stringify(id))}
}

function storage(){
  const db=new Database(),local=new Local(),held=new Set()
  const locks={async request(key,options,callback){
    if(held.has(key))return callback(null)
    held.add(key)
    try{return await callback({name:key})}finally{held.delete(key)}
  }}
  const store=Object.create(RunStore.prototype)
  store.db=Promise.resolve(db)
  const restart=()=>new Records(store,local)
  return {db,store,local,held,locks,restart,records:restart()}
}

function menu(records){
  return {panelId:'saves',records,exportStatus(text){this.status=text},
    fileOrigin(action){return {action,id:this.panelId}},
    show(id,data){this.panelId=id;this.data=data;this.panelTicket=null}}
}

function markup(t,app){
  const host={querySelectorAll:()=>[]},prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
  globalThis.document={getElementById:()=>host}
  panel(app)
  return host.innerHTML
}

function downloads(t){
  const files=[],prior=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'document',prior);else delete globalThis.document})
  t.mock.timers.enable({apis:['setTimeout']})
  let blob
  t.mock.method(URL,'createObjectURL',file=>{blob=file;return 'blob:test'})
  t.mock.method(URL,'revokeObjectURL',()=>{})
  globalThis.document={createElement:()=>({click(){files.push({blob,name:this.download})}})}
  return files
}

test('one damaged catalogue state offers its verified twin as a separate copy',async t=>{
  const {records,db,local,restart,locks,held}=storage()
  const saved=survivor(),id=runId(saved)
  await records.put(saved)
  db.run(id).bag.water=-1
  const before=structuredClone([db.data,local.data])
  const returned=await openRun(restart(),id,locks)
  assert.equal(returned.release,undefined)
  assert.equal(returned.recovery,true)
  assert.equal(held.size,0)
  assert.deepEqual(returned.saved,saved)
  const app=menu(restart())
  app.data=await app.records.list()
  await archiveSelection(app,0)
  assert.equal(app.panelId,'runCopy')
  assert.equal(app.data.fileOrigin.action,'archive:0')
  const html=markup(t,app)
  assert.match(html,/Recover a survivor/)
  assert.match(html,/Export this checkpoint/)
  assert.match(html,/Open as a copy/)
  assert.ok(html.includes(checkpointName(saved)))
  assert.doesNotMatch(html,/worldOnly/)
  assert.deepEqual([db.data,local.data],before)
  const fork=copyRun(returned.saved)
  await records.put(fork)
  assert.equal(db.run(id).bag.water,-1)
  assert.deepEqual(db.run(runId(fork)),fork)
})

test('one corrupt local JSON record does not force the other survivors into copies',async()=>{
  const {records,local,locks,restart}=storage()
  const good=survivor(),bad=survivor(52)
  await records.put(good)
  await records.put(bad)
  local.data.set(local.keyFor(runId(bad)),'{')
  const fresh=restart()
  const [second,first]=await fresh.list()
  assert.equal(second.damaged,true)
  assert.equal(first.damaged,undefined)
  assert.equal((await openRun(fresh,second.id,locks)).recovery,true)
  const original=await openRun(fresh,first.id,locks)
  await original.release()
  await deleteRun(fresh,first,locks)
  assert.deepEqual((await fresh.list()).map(row=>row.id),[second.id])
})

test('older or incomplete summaries can be reconstructed from the same verified slot without replacing it',async()=>{
  const {records,db,local,restart,locks}=storage()
  const a=survivor(),b=survivor(52)
  await records.put(a)
  await records.put(b)
  local.data.delete(local.keyFor(runId(a)))
  delete db.data.catalogue.get(JSON.stringify(runId(a))).kills
  const key=local.keyFor(runId(b))
  local.data.set(key,JSON.stringify({state:b}))
  db.data.catalogue.delete(JSON.stringify(runId(b)))
  const before=structuredClone([db.data,local.data])
  const fresh=restart()
  assert.equal((await fresh.list()).length,2)
  for(const saved of [a,b]){
    const opened=await openRun(fresh,runId(saved),locks)
    assert.equal(opened.recovery,true)
    assert.deepEqual(opened.saved,saved)
  }
  assert.deepEqual([db.data,local.data],before)
})

test('equal dates with different progress require a choice and preserve both versions',async t=>{
  const {records,db,local,locks,restart}=storage()
  const saved=survivor(),id=runId(saved)
  await records.put(saved)
  const key=local.keyFor(id),sync=JSON.parse(local.data.get(key))
  sync.state.clock=sync.info.clock=995
  sync.state.cache.box.beans--
  local.data.set(key,JSON.stringify(sync))
  const before=structuredClone([db.data,local.data])
  const fresh=restart(),choice=await openRun(fresh,id,locks)
  assert.ok(choice.recovery&&!choice.release)
  const app=menu(fresh)
  app.data=await fresh.list()
  await archiveSelection(app,0)
  assert.match(markup(t,app),/Choose a checkpoint.*same date but different progress.*1 of 2.*Saved containers · Tinned beans × 2/s)
  assert.equal(app.data.saved.cache.box.beans,2)
  const choiceA=app.data.saved
  otherCheckpoint(app)
  assert.equal(app.data.saved.clock,995)
  assert.equal(app.data.saved.cache.box.beans,1)
  assert.match(markup(t,app),/2 of 2.*Saved containers · Tinned beans × 1/s)
  assert.notEqual(app.data.saved,choiceA)
  otherCheckpoint(app)
  assert.equal(app.data.saved,choiceA)
  assert.deepEqual([db.data,local.data],before)
})

test('a stale saved-games row cannot download a newer save or one from a dead slot',async()=>{
  const {records}=storage()
  const first=survivor()
  await records.put(first)
  const app=menu(records)
  app.data=await records.list()
  await records.put(survivor(51,830))
  await archiveSelection(app,0)
  assert.match(app.status,/changed.*choose again/)
  app.status=''
  await records.died(runId(first))
  await archiveSelection(app,0)
  assert.match(app.status,/changed.*choose again/)
})

test('a busy survivor permits an exact copy until the owner advances or ends the original',async t=>{
  const {records,restart,locks,held}=storage()
  const first=survivor(),id=runId(first),other=copyRun(first)
  await records.put(first)
  const release=await claimRun(id,locks),app=menu(restart())
  const review=async()=>app.show('runCopy',{...await openRun(app.records,id,locks),locked:true})
  await review()
  assert.equal(app.data.release,null)
  const html=markup(t,app)
  assert.ok(html.includes(checkpointName(first)))
  assert.match(html,/Saved games database/)
  assert.match(html,/role="status" id="exportStatus"/)
  await records.put(other)
  assert.equal(await recoveryReady(app,undefined,locks),true)
  await records.put(survivor(51,810))
  assert.equal(await recoveryReady(app,undefined,locks),false)
  assert.match(app.status,/changed.*Reopen Saved games/)
  await review()
  assert.equal(app.data.saved.clock,810)
  assert.equal(await recoveryReady(app,undefined,locks),true)
  await records.died(id)
  assert.equal(await recoveryReady(app,undefined,locks),false)
  assert.equal(held.size,1)
  await release()
  assert.deepEqual((await restart().list()).map(e=>e.id),[runId(other)])
})

test('the exact same-date choice is checked again, including inventory absent from the summary',async t=>{
  const {records,local,restart}=storage(),files=downloads(t)
  const saved=survivor(),id=runId(saved),app=menu(restart())
  await records.put(saved)
  app.show('runCopy',{...await openRun(app.records,id,null),locked:true})
  const key=local.keyFor(id),sync=JSON.parse(local.getItem(key))
  sync.state.cache.box.beans=1
  local.setItem(key,JSON.stringify(sync))
  assert.equal(await recoveryReady(app),false)
  assert.match(app.status,/needs review/)
  await showSaves(app)
  await archiveSelection(app,0)
  await exportSurvivor(app,app.data.saved,panelRequest(app))
  assert.equal(files.length,1)
  assert.match(files[0].name,/-run-51-[a-f0-9]{8}-checkpoint-1-of-2\.json$/)
  assert.deepEqual((await readBackup(files[0].blob,()=>true)).saved,saved)
  otherCheckpoint(app)
  assert.equal(app.data.saved.cache.box.beans,1)
  assert.equal(await recoveryReady(app),true)
  await exportSurvivor(app,app.data.saved,panelRequest(app))
  assert.equal(files.length,2)
  assert.equal(files[1].name,files[0].name.replace('1-of-2','2-of-2'))
  assert.doesNotMatch(files[1].name,/Unit|Field|local-run/)
  assert.deepEqual((await readBackup(files[1].blob,()=>true)).saved,sync.state)
  sync.state.cache.box.beans=3
  local.setItem(key,JSON.stringify(sync))
  assert.equal(await recoveryReady(app),false)
  await exportSurvivor(app,app.data.saved,panelRequest(app))
  assert.equal(files.length,2)
  assert.match(app.status,/changed.*Reopen Saved games/)
})

test('the latest-save preview cannot export an erased slot or silently switch to a neighbouring copy',async t=>{
  const {records,restart,locks}=storage(),files=downloads(t)
  const saved=survivor(),app=menu(restart())
  await records.put(saved)
  const [row]=await records.list()
  app.show('exportReview',{saved:structuredClone(saved)})
  const download=()=>exportSurvivor(app,app.data.saved,panelRequest(app))
  const other=copyRun(saved)
  await records.put(other)
  await exportSurvivor(app,other,panelRequest(app))
  assert.equal(files.length,0)
  assert.match(app.status,/selection changed/)
  await download()
  assert.equal(files.length,1)
  assert.match(files[0].name,/-run-51-[a-f0-9]{8}\.json$/)
  assert.deepEqual((await readBackup(files[0].blob,()=>true)).saved,saved)
  await deleteRun(records,row,locks)
  await download()
  assert.match(app.status,/changed.*Reopen Saved games/)
  assert.equal(files.length,1)
})

test('a saved-games download rechecks the slot after preparing the portable file',async t=>{
  const {records,restart}=storage(),files=downloads(t)
  const saved=survivor(),app=menu(restart())
  await records.put(saved)
  await showSaves(app)
  let ending
  app.exportStatus=text=>{
    if(text.startsWith('Preparing'))ending=records.died(runId(saved))
    app.status=text
  }
  await archiveSelection(app,0)
  assert.ok(ending)
  await ending
  assert.match(app.status,/changed.*Reopen Saved games/)
  assert.equal(files.length,0)
})

test('an undated single-slot save stays usable until its content changes',async()=>{
  const {records,local}=storage()
  const old=survivor(),app=menu(records),id=runId(old)
  local.setItem(saveKey,JSON.stringify(old))
  app.show('runCopy',{...await openRun(records,id,null),locked:true})
  assert.equal(app.data.at,0)
  assert.equal(app.data.source,saveKey)
  assert.equal(await recoveryReady(app),true)
  old.cache.box.beans--
  local.setItem(saveKey,JSON.stringify(old))
  assert.equal(await recoveryReady(app),false)
  local.setItem(saveKey,JSON.stringify(copyRun(app.data.saved)))
  assert.equal(await recoveryReady(app),false)
})

test('a third legacy checkpoint has a distinct source and can be compared without rewriting any of the three',async t=>{
  const {records,local,db}=storage(),app=menu(records)
  const saved=survivor(),id=runId(saved)
  await records.put(saved)
  const key=local.keyFor(id),sync=JSON.parse(local.getItem(key))
  sync.state.cache.box.beans=3
  local.setItem(key,JSON.stringify(sync))
  sync.state.cache.box.beans=4
  local.setItem(saveKey,JSON.stringify(sync.state))
  const before=structuredClone([db.data,local.data])
  await showSaves(app)
  await archiveSelection(app,0)
  otherCheckpoint(app)
  otherCheckpoint(app)
  assert.equal(app.data.source,saveKey)
  assert.match(markup(t,app),/3 of 3 · Legacy browser checkpoint.*Saved containers · Tinned beans × 4/s)
  assert.equal(await recoveryReady(app),true)
  assert.deepEqual([db.data,local.data],before)
  local.removeItem(saveKey)
  assert.equal(await recoveryReady(app),false)
})

test('a changed-map copy can be opened only while the original revision is still present',async()=>{
  const {records,local,db,locks,restart}=storage()
  const saved=survivor(),id=runId(saved),app=menu(restart())
  await records.put(saved)
  local.data.clear()
  db.run(id).savedGenerator='0'.repeat(64)
  app.show('runCopy',{...await openRun(app.records,id,locks),locked:true})
  assert.equal(app.data.changed,true)
  assert.equal(await recoveryReady(app),true)
  db.run(id).savedGenerator=saved.savedGenerator
  assert.equal(await recoveryReady(app),false)
  assert.equal(app.data.saved.savedGenerator,'0'.repeat(64))
})

test('conflicts show the changed pack item even when the number of items stays the same',async t=>{
  const {records,local}=storage()
  const saved=survivor(),app=menu(records)
  await records.put(saved)
  const key=local.keyFor(runId(saved)),sync=JSON.parse(local.getItem(key))
  const count=sync.state.bag.beans||0
  sync.state.bag.beans=count+1
  if(sync.state.bag.water>1)sync.state.bag.water--
  else delete sync.state.bag.water
  local.setItem(key,JSON.stringify(sync))
  await showSaves(app)
  await archiveSelection(app,0)
  assert.match(markup(t,app),/Pack · (?:Spring water|Tinned beans) × \d+/)
})

test('Saved games retains Practice progress from the catalogue, the synchronous copy and the legacy slot',async t=>{
  const {records,db,local,restart}=storage(),app=menu(restart())
  const g=world({mode:'horde',nonce:47,hordeProfile:'practice',testKit:false})
  g.readyAtSpawn()
  const saved=structuredClone(g.snapshot()),id=runId(saved)
  await records.put(saved)
  const status='Practice · Round 1 · 40 left · 0 points'
  await showSaves(app)
  assert.ok(markup(t,app).includes(status))
  const [row]=app.data
  assert.equal(row.roundStatus,status)
  assert.equal(row.others[0].roundStatus,status)
  db.data.catalogue.clear()
  local.data.clear()
  local.setItem(saveKey,JSON.stringify(saved))
  assert.equal((await restart().list(id))[0].roundStatus,status)
})

test('a scoped review leaves list warnings intact and never scans unrelated campaigns',async t=>{
  const {records,local,db,restart}=storage()
  const chosen=survivor(),id=runId(chosen)
  await records.put(chosen)
  for(let i=1;i<=12;i++)await records.put(survivor(i))
  local.setItem('elsewhere-3d.local-run.broken','{')
  const app=menu(restart())
  await showSaves(app)
  assert.equal(app.records.unreadable,1)
  const reads=t.mock.method(local,'getItem'),keys=t.mock.method(local,'key'),queries=[]
  db.before=(name,op,key)=>queries.push([name,op,key])
  app.show('runCopy',{...await openRun(app.records,id,null),locked:true})
  assert.equal(await recoveryReady(app),true)
  assert.equal(keys.mock.callCount(),0)
  assert.ok(reads.mock.calls.every(({arguments:[key]})=>key===saveKey||key.endsWith(id)))
  assert.ok(queries.some(([name])=>name==='catalogue'))
  assert.ok(queries.every(([,op,key])=>op.startsWith('get')&&key===id))
  assert.equal(app.records.unreadable,1)
})

test('new loss of storage requires review, while an acknowledged single source still permits a copy',async()=>{
  const {records,local,restart}=storage()
  const saved=survivor(),app=menu(restart()),id=runId(saved)
  await records.put(saved)
  app.show('runCopy',{...await openRun(app.records,id,null),locked:true})
  local.unreadable=true
  assert.equal(await recoveryReady(app),false)
  assert.match(app.status,/One save location is unavailable/)
  app.show('runCopy',{...await openRun(app.records,id,null),locked:true})
  assert.equal(app.data.degraded,true)
  assert.equal(await recoveryReady(app),true)
  const waiting=Promise.withResolvers(),list=app.records.list.bind(app.records)
  app.records.list=async only=>{await waiting.promise;return list(only)}
  const pending=recoveryReady(app)
  app.show('runCopy',{saved:survivor(52)})
  app.status='A different preview'
  await records.died(id)
  waiting.resolve()
  assert.equal(await pending,false)
  assert.equal(app.status,'A different preview')
})

test('a newly hidden store requires a fresh list before exporting from the remaining source',async t=>{
  const {records,local,restart}=storage(),files=downloads(t)
  const saved=survivor(),app=menu(restart())
  await records.put(saved)
  await showSaves(app)
  local.unreadable=true
  await archiveSelection(app,0)
  assert.equal(files.length,0)
  assert.match(app.status,/Reopen the list/)
  await showSaves(app)
  assert.match(app.saveNotice,/One save location is unavailable/)
  await archiveSelection(app,0)
  assert.equal(files.length,1)
  assert.deepEqual((await readBackup(files[0].blob,()=>true)).saved,saved)
})

test('a fresh start forks on a repeated nonce, a leased slot or uncertain storage',async()=>{
  const {records,locks,held,local}=storage()
  const source=survivor(),id=runId(source)
  const fresh=await claimStart(records,source,locks)
  assert.equal(fresh.slot,undefined)
  await fresh.release()
  const busy=await claimRun(id,locks)
  const concurrent=await claimStart(records,source,locks)
  assert.ok(concurrent.slot&&concurrent.release)
  await concurrent.release()
  await busy()
  await records.put(source)
  const later=await claimStart(records,source,locks)
  assert.notEqual(later.slot,concurrent.slot)
  assert.ok(later.slot&&later.release)
  await later.release()
  local.unreadable=true
  const unknown=await claimStart(records,survivor(65),locks)
  assert.ok(unknown.slot)
  await unknown.release()
  const noLocks=await claimStart(records,source,null)
  assert.ok(noLocks.slot&&!noLocks.release)
  assert.equal(held.size,0)
  local.unreadable=false
  assert.deepEqual(await records.get((await records.list())[0]),source)
})

test('one rotating checkpoint survives a damaged newest pair without rolling back the slot',async t=>{
  const {records,store,db,local,restart,locks}=storage()
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const first=survivor(),second=survivor(51,710),third=survivor(51,720),last=survivor(51,970)
  const id=runId(first)
  await records.put(first)
  await records.put(second)
  await records.put(third)
  assert.deepEqual(await store.previous(id),first)
  now+=300001
  await records.put(last)
  assert.deepEqual(await store.previous(id),third)
  assert.equal(db.data.catalogue.size,1)
  assert.equal(db.data.runs.size,2)
  local.data.set(local.keyFor(id),'{')
  db.run(id).health=0
  const fresh=restart(),old=await openRun(fresh,id,locks)
  assert.equal(old.source,'previous')
  assert.ok(old.recovery&&!old.release)
  assert.deepEqual(old.saved,third)
  assert.equal(old.latest,last.savedAt)
  const app=menu(fresh)
  app.data=await fresh.list()
  await archiveSelection(app,0)
  const html=markup(t,app)
  assert.match(html,/earlier checkpoint.*Earlier database checkpoint/s)
  assert.ok(html.includes(checkpointName(third)))
  assert.equal(db.run(id).health,0)
  assert.equal(local.getItem(local.keyFor(id)),'{')
  await fresh.died(id)
  assert.equal(db.data.catalogue.size,0)
  assert.equal(db.data.runs.size,0)
  assert.deepEqual(await restart().list(),[])
})

test('a previous record must belong to this exact slot and to its advertised date',async()=>{
  const {records,db,local,locks,restart}=storage()
  const first=survivor(),id=runId(first)
  await records.put(first)
  await records.put(survivor(51,700))
  db.run(id).health=0
  local.data.clear()
  const prior=db.run(['previous',id])
  prior.nonce++
  await assert.rejects(openRun(restart(),id,locks),/health/)
  prior.nonce--
  prior.savedAt++
  await assert.rejects(openRun(restart(),id,locks),/health/)
  assert.equal(db.run(id).health,0)
})

test('power loss at any transaction step preserves the last committed current and recovery pair',async t=>{
  const {records,store,local,db,locks,restart}=storage()
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  const first=survivor(),id=runId(first)
  await records.put(first)
  local.full=true
  await records.put(survivor(51,750))
  const before=structuredClone(db.data)
  now+=300001
  // Catalogue read, current read, prior write, current write and index write.
  for(let step=1;step<=5;step++){
    let count=0
    db.before=()=>{if(++count===step)throw Error('Interrupted')}
    assert.equal((await records.put(survivor(51,820))).saved,false)
    db.before=null
    assert.deepEqual(db.data,before)
    assert.deepEqual(await store.previous(id),first)
    const saved=await openRun(restart(),id,locks)
    assert.equal(saved.saved.clock,750)
    await saved.release()
  }
  local.full=false
  db.before=()=>{throw Error('Unavailable')}
  const after=survivor(51,880)
  assert.deepEqual(await records.put(after),{saved:true,checkpoint:true,catalogue:false})
  db.before=null
  const newer=await openRun(restart(),id,locks)
  assert.deepEqual(newer.saved,after)
  await newer.release()
})

test('a quota retry can relinquish only the extra record and cannot strand a partial write',async()=>{
  const {records,local,store,db}=storage()
  const first=survivor(),id=runId(first)
  await records.put(first)
  await records.put(survivor(51,700))
  const before=structuredClone(db.data)
  local.full=true
  let attempts=0
  db.before=(name,op)=>{
    if(name==='catalogue'&&op==='put'){
      attempts++
      throw new DOMException('Full','QuotaExceededError')
    }
  }
  assert.equal((await records.put(survivor(51,850))).saved,false)
  assert.equal(attempts,2)
  assert.deepEqual(db.data,before)
  attempts=0
  db.before=(name,op)=>{
    if(name==='catalogue'&&op==='put'&&++attempts===1)throw new DOMException('Full','QuotaExceededError')
  }
  const latest=survivor(51,880)
  assert.deepEqual(await records.put(latest),{saved:true,checkpoint:false,catalogue:true})
  assert.equal(attempts,2)
  assert.equal(await store.previous(id),undefined)
  assert.deepEqual(await store.get(id),latest)
  assert.equal(db.data.runs.size,1)
})

test('a queued autosave cannot replay a death while another slot is still being edited',async()=>{
  const {records,db,local,store,restart}=storage()
  const first=survivor(),id=runId(first),neighbor=survivor(52,760)
  await records.put(first)
  await records.put(neighbor)
  const slow=Promise.withResolvers()
  const put=store.put.bind(store)
  store.put=async(info,state)=>{
    if(info.id===id)await slow.promise
    return put(info,state)
  }
  const saving=records.put(survivor(51,840))
  const queued=records.put(survivor(51,850))
  assert.equal(JSON.parse(local.getItem(local.keyFor(id))).state.clock,850)
  const dying=records.died(id)
  const before=await restart().list()
  assert.deepEqual(before.map(row=>row.id),[runId(neighbor)])
  assert.equal((await records.put(first)).saved,false)
  const other=survivor(52,910)
  assert.equal((await records.put(other)).saved,true)
  slow.resolve()
  await dying
  assert.equal((await saving).saved,false)
  assert.equal((await queued).saved,false)
  assert.equal(await store.get(id),undefined)
  assert.equal(await store.previous(id),undefined)
  assert.deepEqual(db.run(runId(other)),other)
  assert.deepEqual((await restart().list()).map(row=>row.id),[runId(other)])
})

test('a denied synchronous death marker or removal still leaves a durable end to the run',async()=>{
  const {records,store,db,local,restart}=storage()
  const first=survivor(),id=runId(first),other=survivor(52)
  await records.put(first)
  await records.put(survivor(51,720))
  await records.put(other)
  local.data.set(saveKey,JSON.stringify(first))
  local.unreadable=local.full=local.blocked=true
  await records.died(id)
  assert.equal(await store.get(id),undefined)
  assert.equal(await store.previous(id),undefined)
  assert.deepEqual(db.data.catalogue.get(JSON.stringify(id)),{id,ended:true})
  local.unreadable=local.full=local.blocked=false
  const fresh=restart()
  assert.deepEqual((await fresh.list()).map(row=>row.id),[runId(other)])
  assert.equal((await fresh.put(first)).saved,false)
  assert.deepEqual(db.run(runId(other)),other)
})

test('manual deletion removes the one selected history only after a successful transaction',async()=>{
  const {records,db,local,locks,store,restart}=storage()
  const a=survivor(),b=survivor(52)
  for(const state of [a,b]){
    await records.put(state)
    await records.put(survivor(state.nonce,825))
  }
  const [target]=await records.list()
  const before=structuredClone([db.data,local.data])
  db.before=(name,op,key)=>{
    if(name==='runs'&&op==='delete'&&Array.isArray(key))throw Error('Interrupted')
  }
  await assert.rejects(deleteRun(records,target,locks),/Interrupted/)
  assert.deepEqual([db.data,local.data],before)
  db.before=null
  await deleteRun(records,target,locks)
  assert.equal(await store.previous(target.id),undefined)
  assert.deepEqual(await store.previous(runId(a)),a)
  assert.deepEqual((await restart().list()).map(row=>row.id),[runId(a)])
})

test('a legacy single slot changed by a neighbour during deletion survives',async()=>{
  const {records,db,local,locks}=storage()
  const saved=survivor(),other=survivor(52)
  await records.put(saved)
  local.setItem(saveKey,JSON.stringify(saved))
  const [row]=await records.list()
  db.before=(name,op)=>{if(op==='delete')local.setItem(saveKey,JSON.stringify(other))}
  await deleteRun(records,row,locks)
  assert.deepEqual(JSON.parse(local.getItem(saveKey)),other)
})

test('only a stopped local survivor can review an earlier checkpoint, and the selection expires on a competing claim or death',async t=>{
  const {records,db,local,locks,held}=storage()
  const first=survivor(),latest=survivor(51,830),other=survivor(52)
  for(const saved of [first,latest,other,survivor(52,910)])await records.put(saved)
  const app=menu(records)
  app.home=()=>{app.game=null;app.panelId='';app.failedRun=null}
  await showSaves(app)
  assert.ok(app.data.every(row=>!row.stopped))
  await reviewEarlier(app,0,locks)
  assert.equal(app.panelId,'saves')
  const before=structuredClone([db.data,local.data])
  app.game=world({saved:structuredClone(latest)})
  app.saved=latest
  app.show('error',stopRun(app,Error('Stopped')))
  await recoverSaves(app)
  assert.equal(app.panelId,'saves')
  assert.equal(app.data.length,2)
  assert.equal(app.data[0].stopped,undefined)
  assert.equal(app.data[1].stopped,true)
  assert.match(markup(t,app),/earlierRun:1/)
  await reviewEarlier(app,1,locks)
  assert.equal(app.panelId,'runCopy')
  assert.equal(app.data.fileOrigin.action,'earlierRun:1')
  assert.deepEqual(app.data.saved,first)
  assert.match(markup(t,app),/last save stops play again/)
  assert.equal(held.size,0)
  assert.equal(await recoveryReady(app,undefined,locks),true)
  const busy=await claimRun(runId(latest),locks)
  assert.equal(await recoveryReady(app,undefined,locks),false)
  assert.match(app.status,/Close other tabs/)
  await busy()
  assert.deepEqual([db.data,local.data],before)
  await records.died(runId(latest))
  assert.equal(await recoveryReady(app,undefined,locks),false)
  assert.match(app.status,/changed or is unavailable/)
  assert.equal(held.size,0)
  assert.deepEqual((await records.list()).map(row=>row.id),[runId(other)])
})

test('failed recovery does not offer a branch for a dead survivor, another save or a room',async()=>{
  const {records}=storage()
  const first=survivor(),latest=survivor(51,900)
  await records.put(first)
  await records.put(latest)
  for(const kind of ['dead','other','room']){
    const app=menu(records)
    app.home=()=>{app.game=null;app.panelId='';app.failedRun=null}
    app.game=world({saved:structuredClone(latest)})
    app.saved=kind==='other'?survivor(52):latest
    if(kind==='dead')app.game.dead=true
    if(kind==='room')app.online={}
    app.show('error',stopRun(app,Error('Stopped')))
    await recoverSaves(app)
    if(kind==='room')assert.equal(app.panelId,'error')
    else assert.ok(app.data.every(row=>!row.stopped))
  }
})

test('a missing index keeps a verified campaign or its earlier checkpoint available as a copy only',async()=>{
  for(const loss of ['summary','current','contents']){
    const {records,db,local,locks,restart}=storage()
    const first=survivor(),latest=survivor(51,910),id=runId(first)
    await records.put(first)
    await records.put(latest)
    local.data.clear()
    db.data.catalogue.delete(JSON.stringify(id))
    if(loss==='current')db.data.runs.delete(JSON.stringify(id))
    if(loss==='contents')db.run(id).bag.water=-4
    const before=structuredClone(db.data)
    const fresh=restart()
    assert.ok(await fresh.occupied(id),loss)
    const [row]=await fresh.list()
    assert.equal(row.id,id)
    assert.ok(row.damaged)
    const result=await openRun(fresh,id,locks)
    assert.deepEqual(result.saved,loss==='summary'?latest:first)
    assert.equal(result.recovery,true)
    assert.ok(!result.release)
    assert.equal(result.source,loss==='summary'?'catalogue':'previous')
    const app=menu(fresh)
    app.show('runCopy',{...result,locked:true})
    assert.ok(await recoveryReady(app))
    assert.deepEqual(db.data,before)
  }
})

test('a damaged summary cannot claim or end an adjacent slot and intact campaigns stay lazy',async()=>{
  const {records,db,local,locks,restart}=storage()
  const a=survivor(),b=survivor(52),c=survivor(53)
  for(const s of [a,b,c])await records.put(s)
  local.data.clear()
  db.data.catalogue.get(JSON.stringify(runId(a))).id=runId(b)
  db.data.catalogue.set(JSON.stringify(runId(c)),{id:runId(b),ended:true})
  const fresh=restart(),reads=[]
  db.before=(name,op,key)=>{if(name==='runs'&&op==='get')reads.push(key)}
  const rows=await fresh.list()
  assert.deepEqual(rows.map(r=>r.id),[runId(b),runId(a)])
  assert.ok(!rows[0].damaged&&rows[1].damaged)
  assert.ok(!reads.includes(runId(b)))
  const normal=await openRun(fresh,runId(b),locks)
  assert.deepEqual(normal.saved,b)
  await normal.release()
  const copy=await openRun(fresh,runId(a),locks)
  assert.deepEqual(copy.saved,a)
  assert.ok(copy.recovery&&!copy.release)
  await assert.rejects(openRun(fresh,runId(c),locks),/no longer available/)
})

test('a detached local summary cannot hide its own newer data or displace another survivor',async()=>{
  const {records,db,local,locks,restart}=storage()
  const a=survivor(),b=survivor(52)
  await records.put(a)
  await records.put(b)
  const id=runId(a),key=local.keyFor(id)
  const slot=JSON.parse(local.getItem(key))
  slot.info.seed='Other'
  slot.info.at=b.savedAt+5000
  local.setItem(key,JSON.stringify(slot))
  db.data.runs.delete(JSON.stringify(id))
  db.data.catalogue.delete(JSON.stringify(id))
  const fresh=restart(),before=structuredClone(local.data)
  const rows=await fresh.list()
  assert.deepEqual(rows.map(r=>r.at),[b.savedAt,a.savedAt])
  assert.equal(rows[1].seed,a.seed)
  const result=await openRun(fresh,id,locks)
  assert.deepEqual(result.saved,a)
  assert.ok(result.recovery&&!result.release)
  assert.deepEqual(local.data,before)
})

// A suspended context may no longer hold the grant it remembers. Use two
// independent lock managers over one pair of stores to simulate that gap.
test('a stale writer cannot undo a change in either store, a deletion, or an end of life',async t=>{
  let now=Date.now()
  t.mock.method(Date,'now',()=>now)
  for(const change of ['both','local','database','delete','death']){
    const {records,db,local,locks,restart}=storage()
    const first=survivor(),id=runId(first)
    await records.put(first)
    const stale=await openRun(records,id,locks)
    const rival=restart(),freshLocks=storage().locks
    now+=1000
    if(change==='delete')await deleteRun(rival,(await rival.list())[0],freshLocks)
    else if(change==='death')await rival.died(id)
    else{
      const latest=await openRun(rival,id,freshLocks)
      if(change==='local')db.before=()=>{throw Error('temporarily unavailable')}
      if(change==='database')local.full=true
      assert.ok((await rival.put(survivor(51,900))).saved)
      db.before=null;local.full=false
      await latest.release()
    }
    const before=structuredClone([db.data,local.data])
    now+=1000
    for(const clock of [705,710]){
      const attempt=await records.put(survivor(51,clock))
      assert.ok(attempt.conflict&&!attempt.saved,change)
    }
    await assert.rejects(records.died(id),/changed/)
    assert.deepEqual([db.data,local.data],before,change)
    await stale.release()
    const fresh=restart()
    if(change==='delete'||change==='death')assert.deepEqual(await fresh.list(),[])
    else{
      const current=await openRun(fresh,id,locks)
      assert.equal(current.saved.clock,900)
      await current.release()
    }
  }
})

test('a rejected database revision cannot roll back a later checkpoint from another tab',async()=>{
  const {records,store,db,local,locks,restart}=storage()
  const first=survivor(),id=runId(first)
  await records.put(first)
  const stale=await openRun(records,id,locks)
  const gate=Promise.withResolvers(),put=store.put.bind(store)
  store.put=async(...args)=>{
    if(args[1].clock===730)await gate.promise
    return put(...args)
  }
  const one=records.put(survivor(51,730)),two=records.put(survivor(51,740))
  const other=survivor(51,960)
  other.savedAt=first.savedAt+1000
  db.run(id).savedAt=other.savedAt
  db.run(id).clock=other.clock
  const info=db.data.catalogue.get(JSON.stringify(id))
  info.at=other.savedAt;info.clock=other.clock
  const key=local.keyFor(id)
  local.setItem(key,JSON.stringify({info,state:db.run(id)}))
  const before=structuredClone([db.data,local.data])
  gate.resolve()
  for(const pending of [one,two]){
    const result=await pending
    assert.ok(!result.saved&&result.conflict)
  }
  assert.deepEqual([db.data,local.data],before)
  await stale.release()
  const opened=await openRun(restart(),id,locks)
  assert.equal(opened.saved.clock,960)
  await opened.release()
})

test('a suspended survivor dying before another autosave cannot end another tab’s newer run',async()=>{
  for(const change of ['local','database','both','pending']){
    const {records,db,local,locks,store,restart}=storage()
    const first=survivor(),id=runId(first)
    await records.put(first)
    local.setItem(saveKey,JSON.stringify(first))
    const stale=await openRun(records,id,locks)
    const rival=restart()
    const gate=Promise.withResolvers(),put=store.put.bind(store)
    store.put=async(...args)=>{
      if(args[1].clock===735)await gate.promise
      return put(...args)
    }
    const pending=change==='pending'&&records.put(survivor(51,735))
    await rival.list()
    const newer=survivor(51,928)
    if(change==='local')db.before=()=>{throw Error('unavailable')}
    if(change==='database'||change==='pending')local.full=true
    await rival.put(newer)
    db.before=null;local.full=false
    const before=structuredClone([db.data,local.data])
    const dying=records.died(id)
    gate.resolve()
    await assert.rejects(dying,/changed/,change)
    if(pending)assert.ok((await pending).conflict)
    await stale.release()
    if(!pending)assert.deepEqual([db.data,local.data],before,change)
    const fresh=await openRun(restart(),id,locks)
    assert.equal(fresh.saved.clock,928,change)
    await fresh.release()
  }
})

test('the active claim ends once, even with an interrupted or in-flight final save',async()=>{
  for(const kind of ['pending','quota','abort']){
    const {records,db,local,locks,store,restart}=storage()
    const first=survivor(),id=runId(first)
    await records.put(first)
    const active=await openRun(records,id,locks)
    const gate=Promise.withResolvers(),put=store.put.bind(store)
    store.put=async(...args)=>{await gate.promise;return put(...args)}
    const pending=records.put(survivor(51,740))
    const queued=records.put(survivor(51,765))
    if(kind==='quota')local.full=local.blocked=true
    if(kind==='abort')db.before=(name,op)=>{if(op==='delete')throw Error('interrupted')}
    const dying=records.died(id)
    if(kind!=='quota')assert.deepEqual(await restart().list(),[])
    gate.resolve()
    if(kind==='abort')await assert.rejects(dying,/interrupted/)
    else await dying
    assert.ok(!(await pending).saved&&!(await queued).saved)
    await active.release()
    local.full=local.blocked=false
    assert.deepEqual(await restart().list(),[],kind)
    if(kind!=='abort')assert.equal(db.run(id),undefined)
  }
})

test('deletion rechecks both heads while waiting for the database to finish',async()=>{
  for(const target of ['local','database']){
    const {records,db,local,locks,store,restart}=storage()
    const first=survivor(),id=runId(first),newer=survivor(51,957)
    await records.put(first)
    const row=(await records.list())[0]
    const remove=store.died.bind(store)
    store.died=async(...args)=>{
      const rival=restart()
      await rival.list()
      if(target==='local')db.before=()=>{throw Error('unavailable')}
      else local.full=true
      await rival.put(newer)
      db.before=null;local.full=false
      return remove(...args)
    }
    await assert.rejects(deleteRun(records,row,locks),/changed/,target)
    const fresh=await openRun(restart(),id,locks)
    assert.equal(fresh.saved.clock,957)
    await fresh.release()
  }
})

test('a summary with another seed or an omitted prior date cannot strand an intact checkpoint',async()=>{
  for(const damage of ['seed','mode','nonce','missing current']){
    const {records,db,local,locks,restart}=storage()
    const first=survivor(),latest=survivor(51,839),id=runId(first),key=JSON.stringify(id)
    await records.put(first)
    await records.put(latest)
    local.data.clear()
    const summary=db.data.catalogue.get(key)
    if(damage==='missing current'){
      db.data.runs.delete(key)
      delete summary.previousAt
    }else summary[damage]=damage==='nonce'?99:'Other'
    const before=structuredClone(db.data)
    const fresh=restart(),[row]=await fresh.list()
    assert.ok(row.damaged,damage)
    assert.equal(row.seed,first.seed)
    assert.equal(row.mode,first.mode)
    assert.equal(row.nonce,first.nonce)
    const result=await openRun(fresh,id,locks)
    assert.ok(result.recovery&&!result.release)
    assert.deepEqual(result.saved,damage==='missing current'?first:latest)
    assert.deepEqual(db.data,before)
  }
})

test('one unreadable local summary cannot suppress later saves, including out-of-range historical dates',async()=>{
  const {records,db,local,locks,restart}=storage()
  const strange=survivor(),good=survivor(52),legacy=survivor(53)
  for(const state of [strange,good,legacy])await records.put(state)
  db.data.catalogue.clear();db.data.runs.clear()
  const key=local.keyFor(runId(strange))
  strange.mode='horde'
  strange.round={number:1,size:1,remaining:{toString:null}}
  local.removeItem(key)
  local.data=new Map([[key.replace('explore','horde'),JSON.stringify({state:strange})],...local.data])
  const old=local.keyFor(runId(legacy)),saved=JSON.parse(local.getItem(old))
  legacy.savedAt=saved.state.savedAt=saved.info.at=Number.MAX_SAFE_INTEGER
  local.setItem(old,JSON.stringify(saved))
  const fresh=restart(),before=structuredClone(local.data)
  assert.deepEqual((await fresh.list()).map(row=>row.id),[runId(good),runId(legacy)])
  assert.equal(fresh.unreadable,1)
  assert.ok(!fresh.degraded)
  const normal=await openRun(fresh,runId(good),locks)
  assert.deepEqual(normal.saved,good)
  await normal.release()
  const check=await openRun(fresh,runId(legacy),locks)
  assert.deepEqual(check.saved,legacy)
  assert.ok(check.recovery&&!check.release)
  assert.deepEqual(local.data,before)
})

test('structured-clone omissions and their JSON twin share one known-good revision',async()=>{
  const {records,db,local,locks,restart}=storage()
  const saved=survivor(),id=runId(saved)
  await records.put(saved)
  const raw=db.run(id)
  raw.stats.cycled=undefined
  raw.records[0].location=undefined
  const before=structuredClone([db.data,local.data])
  const open=await openRun(restart(),id,locks)
  assert.ok(!open.recovery&&open.release)
  assert.deepEqual(open.saved,saved)
  assert.deepEqual([db.data,local.data],before)
  await open.release()
})

test('retain an older generator copy through every crew save write and retry',async()=>{
  for(const seed of ['0','00'])await observeRecovery(storage,seed)
})
