import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {Records,RunStore,runId,saveKey} from '../src/saves.js'
import {panelRequest,retryRun,claimRun,copyRun,openRun,deleteRun,importOptions,readBackup,validateLocalRun} from '../src/run-session.js'
import {localTrail} from '../src/trail-library.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {panel} from '../src/panels.js'
import {createWorld} from '../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'

test('an empty, unreadable or malformed file leaves the next valid backup available',async()=>{
  const current=()=>true
  await assert.rejects(readBackup({size:0,text:assert.fail},current),/empty.*no saved progress/)
  await assert.rejects(readBackup({size:9*1024**2,text:assert.fail},current),/8 MiB/)
  const bad={size:5,text(){throw Error('/private/directory')}}
  await assert.rejects(readBackup(bad,current),e=>e.message.includes('Could not read')&&!e.message.includes('private'))
  await assert.rejects(readBackup(new Blob(['{']),current),/complete Elsewhere save/)
  assert.equal(await readBackup(new Blob(['{']),()=>false),undefined)
  const progress=state()
  const text=await saveWorld(createWorld(progress.seed),{progress})
  const preview=await readBackup(new Blob([text]),current)
  assert.equal(preview.saved.nonce,progress.nonce)
  assert.equal(preview.seed,progress.seed)
})

test('superseding a menu read prevents a stale selection, including same-panel revisits',()=>{
  const app={game:null,panelId:'saves'}
  const previous=panelRequest(app),fresh=panelRequest(app)
  assert(!previous())
  assert(fresh())
  app.panelId='new'
  assert(!fresh())
  app.panelTicket=null
  app.panelId='saves'
  assert(!fresh())
  const another=panelRequest(app)
  app.game={seed:'Halcyon'}
  assert(!another())
  const last=panelRequest(app)
  app.loading=true
  assert(!last())
})

function state(nonce=1,clock=500){
  const game=world({mode:'explore',nonce})
  game.readyAtSpawn()
  game.clock=clock
  return structuredClone(game.snapshot())
}
class Local{
  data=new Map()
  get length(){return this.data.size}
  key(i){return [...this.data.keys()][i]}
  setItem(k,v){
    if(this.full)throw Error('Quota exceeded')
    this.data.set(k,v)
  }
  getItem(k){
    if(this.blocked)throw Error('Access denied')
    return this.data.get(k)??null
  }
  removeItem(k){this.data.delete(k)}
}
class Catalogue{
  runs=new Map()
  async put(info,state){
    if(this.full)throw Error('Transaction aborted')
    this.runs.set(info.id,structuredClone({info,state}))
  }
  async list(){
    if(this.blocked)throw Error('Unavailable')
    return [...this.runs.values()].map(e=>e.info)
  }
  async get(id){return structuredClone(this.runs.get(id)?.state)}
  async died(id){this.runs.delete(id)}
}
function locks(){
  const keys=new Set()
  return {async request(key,options,callback){
    assert.ok(options.ifAvailable)
    if(keys.has(key))return callback(null)
    keys.add(key)
    try{return await callback({name:key})}finally{keys.delete(key)}
  }}
}
async function last(records){
  const [entry]=await records.list()
  return validateSurvivor(await records.get(entry))
}

test('deleting one of thirty mixed saves preserves its exported copy and every neighbouring run after restart',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local),manager=locks()
  const base=state(),expected=new Map()
  for(let i=0;i<30;i++){
    const saved={...base,mode:['explore','survival','horde'][i%3],nonce:i+1}
    await records.put(saved)
    expected.set(runId(saved),JSON.stringify(saved))
  }
  const rows=await records.list()
  assert.equal(rows.length,30)
  const selected=rows[14]
  const exported=JSON.stringify(await records.get(selected))
  local.setItem(saveKey,exported)
  await deleteRun(records,selected,manager)
  expected.delete(selected.id)
  const restart=new Records(store,local)
  assert.equal((await restart.list()).length,29)
  assert.equal(local.getItem(saveKey),null)
  assert.equal(local.length,29)
  assert.equal(store.runs.size,29)
  for(const row of await restart.list())assert.equal(JSON.stringify(await restart.get(row)),expected.get(row.id))
  assert.equal(runId(JSON.parse(exported)),selected.id)
  assert.equal((await records.put(JSON.parse(exported))).saved,false)
})
test('deletion respects active tabs, stale selections, partial outages and transaction failures',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local),manager=locks()
  const saved=state()
  await records.put(saved)
  const [row]=await records.list()
  const release=await claimRun(row.id,manager)
  await assert.rejects(deleteRun(records,row,manager),/lock/)
  await release()
  await assert.rejects(deleteRun(records,row,null),/lock/)
  local.blocked=true
  await assert.rejects(deleteRun(records,row,manager),/storage/)
  local.blocked=false
  await records.put(saved)
  await assert.rejects(deleteRun(records,row,manager),/changed/)
  const [fresh]=await records.list()
  store.died=async()=>{throw Error('Transaction aborted')}
  await assert.rejects(deleteRun(records,fresh,manager),/aborted/)
  assert.equal(local.length,1)
  assert.deepEqual(await records.get(fresh),saved)
  delete store.died
  await deleteRun(records,fresh,manager)
  assert.deepEqual(await records.list(),[])
})
test('a legacy slot is deleted only when it is the selected survivor',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local),manager=locks()
  const old=state(34)
  local.setItem(saveKey,JSON.stringify(old))
  await records.put(state(1))
  const [recent,legacy]=await records.list()
  await deleteRun(records,recent,manager)
  assert.equal(runId(await records.get(legacy)),runId(old))
  await deleteRun(records,legacy,manager)
  assert.equal(local.length,0)
})
test('Continue uses the newest confirmed revision across quota and transaction failures',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local)
  await records.put(state())
  for(const [full,blocked,clock,expected] of [[true,false,600,600],[false,true,700,700],[true,true,800,700],[true,false,900,900]]){
    local.full=full;store.full=blocked
    const result=await records.put(state(1,clock))
    assert.deepEqual(result,{checkpoint:!full,catalogue:!blocked,saved:clock===expected})
    const reopened=new Records(store,local)
    assert.equal((await last(reopened)).clock,expected)
    assert.equal((await reopened.list()).length,1)
  }
})
test('a changed generator offers a separate copy and keeps the old slot and map version intact',async()=>{
  const store=new Catalogue(),records=new Records(store,new Local()),manager=locks()
  const original=state(),id=runId(original)
  await records.put(original)
  const current=original.savedGenerator
  assert.match(current,/^[a-f0-9]{64}$/)
  store.runs.get(id).state.savedGenerator='0'.repeat(64)
  const prior=await openRun(records,id,manager)
  assert.ok(prior.changed&&!prior.release)
  const copy=copyRun(prior.saved)
  await records.put(copy)
  assert.equal(copy.savedGenerator,current)
  assert.equal((await store.get(id)).savedGenerator,'0'.repeat(64))
  assert.equal((await records.list()).length,2)
})
test('local map upgrades leave old trail packs in the original slot and keep portable imports strict',async()=>{
  for(const enabled of [true,false]){
    const store=new Catalogue(),records=new Records(store,new Local()),manager=locks()
    const original=state(),id=runId(original)
    original.trailPack={enabled,next:1,data:localTrail(original)}
    await records.put(original)
    const current=await openRun(records,id,manager)
    assert.deepEqual(copyRun(current.saved).trailPack,original.trailPack)
    await current.release()
    const old=store.runs.get(id).state
    old.savedGenerator=old.trailPack.data.generator='0'.repeat(64)
    const previous=structuredClone(old)
    assert.throws(()=>validateSurvivor(old),/trail pack/)
    const imported=importOptions({seed:old.seed,camera:{x:0,y:0},progress:old})
    assert.match(imported.problem,/trail pack/)
    assert.equal(imported.saved,undefined)
    assert.throws(()=>validateLocalRun({...old,health:0}),/health/)
    assert.throws(()=>validateLocalRun({...old,savedGenerator:'1'.repeat(64)}),/trail pack/)
    const prior=await openRun(records,id,manager)
    assert.ok(prior.changed&&prior.omittedTrail&&!prior.release)
    assert.deepEqual({...prior.saved,trailPack:previous.trailPack},previous)
    const copy=copyRun(prior.saved)
    assert.equal(copy.trailPack,undefined)
    await records.put(validateSurvivor(copy))
    assert.deepEqual(await store.get(id),previous)
    assert.equal((await store.get(runId(copy))).trailPack,undefined)
  }
})
test('an undated legacy slot cannot eclipse newer indexed progress or poison the revision clock',async()=>{
  const store=new Catalogue(),local=new Local()
  const records=new Records(store,local)
  local.setItem(saveKey,JSON.stringify(state(2)))
  assert.equal((await last(records)).nonce,2)
  local.setItem(saveKey,JSON.stringify(state()))
  await store.put({...state(),id:runId(state()),at:999},state(1,650))
  assert.equal((await last(records)).clock,650)
  for(const savedAt of ['tomorrow',Number.MAX_SAFE_INTEGER]){
    local.setItem(saveKey,JSON.stringify({...state(3),savedAt}))
    await records.list()
    await records.put(state(1,700))
    assert.equal((await last(records)).clock,700)
  }
})
test('two tabs can save separate survivors while the catalogue is down',async()=>{
  const store=new Catalogue(),local=new Local()
  store.full=true
  const a=new Records(store,local),b=new Records(store,local)
  await a.put(state(1))
  await b.put(state(2))
  await a.put(state(1,900))
  const records=new Records(store,local),rows=await records.list()
  assert.equal(rows.length,2)
  const loaded=await Promise.all(rows.map(entry=>records.get(entry)))
  assert.deepEqual(loaded.map(s=>[s.nonce,s.clock]).sort(),[[1,900],[2,500]])
})
test('a second editor may fork. A later Continue rereads the original after taking the lock',async()=>{
  const records=new Records(new Catalogue(),new Local()),manager=locks()
  const original=state(),id=runId(original)
  await records.put(original)
  const first=await openRun(records,id,manager)
  const other=await openRun(records,id,manager)
  assert.equal(other.release,null)
  const copy=copyRun(other.saved)
  assert.notEqual(runId(copy),id)
  const game=world({saved:copy,mode:copy.mode,nonce:copy.nonce})
  game.readyAtSpawn(true)
  assert.equal(runId(game.snapshot()),runId(copy))
  await records.put(copy)
  await records.put(state(1,800))
  await first.release()
  const current=await openRun(records,id,manager)
  assert.equal(current.saved.clock,800)
  await current.release()
  assert.equal((await records.list()).length,2)
  assert.equal(await claimRun(id,null),null)
})
test('a partial catalogue read only offers a new copy, preserving unseen progress',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local),manager=locks()
  const id=runId(state())
  for(const source of [local,store]){
    await records.put(state())
    const other=source===local?store:local
    other.full=true
    await records.put(state(1,750))
    other.full=false;source.blocked=true
    const stale=await openRun(records,id,manager)
    assert.ok(stale.degraded&&!stale.release)
    assert.equal(stale.saved.clock,500)
    source.blocked=false
    const latest=await openRun(records,id,manager)
    assert.equal(latest.saved.clock,750)
    await latest.release()
  }
})
test('interrupted deletion hides only the deceased survivor and blocks delayed saves',async()=>{
  const store=new Catalogue(),local=new Local(),records=new Records(store,local)
  const id=runId(state())
  await records.put(state())
  await records.put(state(2))
  local.setItem(saveKey,JSON.stringify(state()))
  store.died=async()=>{throw Error('interrupted')}
  await assert.rejects(records.died(id),/interrupted/)
  assert.equal((await records.put(state())).saved,false)
  const fresh=new Records(store,local)
  assert.deepEqual((await fresh.list()).map(s=>s.nonce),[2])
  assert.equal(local.getItem(saveKey),null)
  await assert.rejects(openRun(fresh,id,locks()),/no longer available/)
})
test('transaction success waits for commit, while abort and stalls cannot report success',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const store=Object.create(RunStore.prototype)
  let tx
  store.db=Promise.resolve({transaction(){
    return tx={objectStore:()=>({get(){return tx.read={}},put(){},delete(){}}),abort(){tx.onabort()}}
  }})
  const records=new Records(store,null)
  const first=records.put(state())
  await Promise.resolve()
  tx.read.onsuccess()
  tx.oncomplete()
  assert.ok((await first).saved)
  const second=records.put(state())
  await Promise.resolve()
  tx.abort()
  assert.ok(!(await second).saved)
  const third=records.put(state())
  await Promise.resolve()
  t.mock.timers.tick(8100)
  assert.ok(!(await third).saved)
})
test('native imports preserve the original and never silently discard unsupported progress',async()=>{
  const progress=state(),w=createWorld(progress.seed)
  const read=async progress=>importOptions(await readWorldSave(await saveWorld(w,{progress})))
  const file=await read(progress)
  assert.deepEqual(file.saved,progress)
  const separate=copyRun(file.saved)
  assert.equal(separate.nonce,progress.nonce)
  assert.notEqual(runId(separate),runId(progress))
  assert.deepEqual(file.saved,progress)
  const future=await read({...progress,format:'elsewhere3d/999'})
  assert.match(future.problem,/Unsupported/)
  assert.equal(future.saved,undefined)
  assert.deepEqual(future.point,[0,-165])
  assert.equal((await read(null)).problem,undefined)
})
test('save failure and import panels expose explicit choices without a running browser',t=>{
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  const actions=(panelId,data)=>{
    panel({panelId,data})
    return [...element.innerHTML.matchAll(/data-do="([^"]+)"/g)].map(m=>m[1])
  }
  assert.deepEqual(actions('saving'),[])
  const entry={town:'<Lake>',mode:'survival',seed:'West & East',health:72,clock:600,kills:2}
  assert.deepEqual(actions('saves',[entry]),['close','loadRun:0','archive:0','removeRun:0','close','import'])
  assert.match(element.innerHTML,/Export a backup/)
  assert.deepEqual(actions('confirmDelete',{entry,index:0}),['close','close','deleteRun'])
  assert.match(element.innerHTML,/&lt;Lake&gt;/)
  assert.match(element.innerHTML,/West &amp; East/)
  assert.deepEqual(actions('saveFailed'),['close','resume','quit','home','export'])
  assert.deepEqual(actions('runCopy',{problem:'Unsupported'}),['close','close','worldOnly'])
  assert.deepEqual(actions('runCopy',{saved:state(),locked:true}),['close','close','copyRun'])
  assert.deepEqual(actions('runCopy',{saved:state(),locked:true,changed:true,omittedTrail:true}),['close','close','copyRun'])
  assert.match(element.innerHTML,/trail pack and its progress stay in the original save/)
  const named={...state(),street:'Old Lane'}
  actions('runCopy',{saved:named,locked:true,changed:true})
  assert.match(element.innerHTML,/id="findBank" type="checkbox" checked/)
  for(const saved of [{...named,swimming:true},{...named,driving:'car'},{...named,street:''}]){
    actions('runCopy',{saved,changed:true})
    assert.doesNotMatch(element.innerHTML,/findBank/)
  }
  actions('runCopy',{saved:named})
  assert.doesNotMatch(element.innerHTML,/findBank/)
  assert.deepEqual(actions('runCopy',{saved:state()}),['close','close','worldOnly','copyRun'])
  assert.doesNotMatch(element.innerHTML,/trail pack/)
})

test('retry preserves the selected character and geography without reusing progress or a fixed start',()=>{
  for(const mode of ['horde','survival']){
    const original=world({mode,nonce:81})
    original.outfit='mechanic'
    if(mode==='survival')original.dna='B'+'0'.repeat(54)
    original.round.siege=true
    original.slot='dead'
    const next=retryRun(original,93)
    assert.equal(next.mode,mode)
    assert.equal(next.seed,original.seed)
    assert.equal(next.nonce,93)
    assert.equal(next.point,null)
    assert.equal(next.outfit,original.outfit)
    assert.ok(Object.hasOwn(next,'dna'))
    assert.equal(next.dna,original.dna)
    assert.equal(next.testKit,original.testKit)
    if(mode==='horde')assert.equal(next.siege,true)
    else{
      assert.deepEqual(next.rules,original.rules)
      assert.notEqual(next.rules,original.rules)
    }
    for(const key of ['slot','saved','fieldNotes','cache','kills','postcard'])assert.ok(!(key in next))
  }
})

test('endings identify the mode and map and distinguish a retry from a new round',t=>{
  const element={querySelectorAll:()=>[]}
  globalThis.document={getElementById:()=>element}
  t.after(()=>{delete globalThis.document})
  const game=world({mode:'horde',nonce:34})
  game.seed='<seed> & co'
  game.deathCause='Cold'
  for(const panelId of ['death','victory','success']){
    game.mode=panelId==='success'?'survival':'horde'
    panel({panelId,game})
    assert.match(element.innerHTML,/&lt;seed&gt; &amp; co/)
    assert.match(element.innerHTML,panelId==='success'?/Survival/:/Horde/)
    assert.equal(element.innerHTML.includes('data-do="retry"'),panelId==='death')
    assert.equal(element.innerHTML.includes('data-do="nextRound"'),panelId==='victory')
    if(panelId==='death')assert.match(element.innerHTML,/fresh equipment and no progress/)
  }
})
