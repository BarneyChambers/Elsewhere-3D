import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {copyFile,mkdtemp,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
import {backupWorlds} from '../tools/backup-worlds.mjs'
import {openWorldStore} from '../tools/world-store.mjs'
import {SharedState} from '../src/shared-state.js'
import {infected} from '../src/horde.js'
import {world} from './fixture.mjs'
import {walMaintenance} from '../tools/checkpoint-service.mjs'

async function until(check){
  const end=performance.now()+15000
  while(!check()){
    if(performance.now()>end)assert.fail('WAL worker did not respond')
    await wait(10)
  }
}

async function setup(t,missing=false){
  const directory=await mkdtemp(join(tmpdir(),'elsewhere-wal-'))
  const file=join(directory,'worlds.sqlite')
  const db=new DatabaseSync(file)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE saves (shared TEXT, personal TEXT, revision INTEGER);
    INSERT INTO saves VALUES ('{}','{}',0)`)
  const reader=new DatabaseSync(file,{readOnly:true})
  const maintenance=walMaintenance(missing?file+'-missing':file,db)
  t.after(async()=>{
    maintenance.close()
    reader.close()
    db.close()
    await rm(directory,{recursive:true,force:true,maxRetries:5})
  })
  const commit=db.prepare('UPDATE saves SET shared=?,personal=?,revision=revision+1')
  const report=db.prepare('PRAGMA wal_autocheckpoint')
  return {maintenance,db,reader,limit:()=>report.get().wal_autocheckpoint,
    submit(i){
      const sharedText=JSON.stringify({id:i}),text=JSON.stringify({id:i,items:'x'.repeat(600*1024)})
      commit.run(sharedText,text)
      maintenance.written({sharedText,rows:{host:{text},guest:null}})
    }}
}

test('passive WAL maintenance respects committed revisions, active readers and full synchronization',async t=>{
  const {db,reader,maintenance,limit,submit}=await setup(t)
  const select=reader.prepare('SELECT * FROM saves')
  submit(1)
  assert.equal(maintenance.latest(),undefined)
  assert.equal(limit(),1000)
  submit(2)
  await until(()=>maintenance.latest())
  assert.equal(maintenance.latest().checkpointed,maintenance.latest().log)
  assert.equal(limit(),8192)
  reader.exec('BEGIN')
  assert.equal(select.get().revision,2)
  submit(3)
  submit(4)
  await until(()=>maintenance.latest().id===2)
  assert.equal(select.get().revision,2)
  assert(maintenance.latest().checkpointed<maintenance.latest().log)
  reader.exec('COMMIT')
  assert.equal(select.get().revision,4)
  for(let i=5;i<=16;i++)submit(i)
  await until(()=>maintenance.latest().id===4)
  const {shared,personal,revision}=select.get()
  assert.equal(revision,16)
  assert.equal(JSON.parse(personal).id,revision)
  assert.equal(JSON.parse(shared).id,revision)
  assert.equal(maintenance.latest().checkpointed,maintenance.latest().log)
  assert.equal(db.prepare('PRAGMA synchronous').get().synchronous,2)
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok')
})

test('a maintenance failure retains automatic checkpointing and the accepted transaction',async t=>{
  const {db,reader,maintenance,limit,submit}=await setup(t,true)
  const warning=t.mock.method(console,'warn',()=>{})
  submit(1)
  submit(2)
  await until(()=>warning.mock.callCount()>0)
  submit(3)
  assert.equal(limit(),1000)
  assert.equal(maintenance.latest(),undefined)
  assert.equal(reader.prepare('SELECT revision FROM saves').get().revision,3)
  assert.equal(db.prepare('PRAGMA synchronous').get().synchronous,2)
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok')
})

test('an online backup includes every seat at the latest revision while an older reader holds the log',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'elsewhere-wal-restore-')),id='a'.repeat(32)
  const store=openWorldStore(directory,1,true),target=join(directory,'backup')
  let reader,copy
  t.after(async()=>{
    reader?.close()
    store.close()
    copy?.close()
    await rm(directory,{recursive:true,force:true,maxRetries:5})
  })
  const settings={seed:'Unit',nonce:2,mode:'explore'},state=new SharedState(settings)
  const actors=Array.from({length:200},(_,i)=>infected('backup/'+i,[i/20-5,i%20-10],42,true))
  const roles=['host','guest',...Array.from({length:6},(_,i)=>'guest'+(i+2))]
  for(const role of roles){
    const g=world(settings)
    g.readyAtSpawn()
    state.bind(role,g)
    g.enemies=actors.slice()
    const profile={name:role,outfit:g.outfit}
    if(role==='host'){
      store.create(id,settings,profile)
      store.invites(id,roles.length)
    }else store.load(id,role,profile)
  }
  let result,revision=0
  const session=store.openCheckpoints(id,0,status=>result.resolve(status),error=>result.reject(error))
  async function save(){
    actors[0].p=[++revision,1]
    result=Promise.withResolvers()
    session.port.postMessage({...state.captureGroup(),requests:[],token:revision})
    const status=await result.promise
    assert(status.ok)
    assert.equal(status.revision,revision)
    return status.wal
  }
  await save()
  reader=new DatabaseSync(join(directory,'worlds.sqlite'),{readOnly:true})
  reader.exec('BEGIN')
  const old=reader.prepare('SELECT revision FROM worlds')
  assert.equal(old.get().revision,1)
  let wal
  while((!wal||wal.log===wal.checkpointed)&&revision<32)wal=await save()
  assert(wal&&wal.log>wal.checkpointed,'Expected an active reader to delay the copy')
  await save()
  const name=await backupWorlds(directory,target)
  assert.equal(old.get().revision,1)
  session.close()
  await copyFile(join(target,name),join(target,'worlds.sqlite'))
  copy=openWorldStore(target,1,true)
  for(const role of roles){
    const saved=copy.load(id,role)
    assert.equal(saved.revision,revision)
    assert.deepEqual(saved.personal.enemies[0].p,[revision,1])
    assert.equal(saved.personal.enemies.length,actors.length)
  }
})
