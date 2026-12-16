import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,readdir,rm,writeFile} from 'node:fs/promises'
import {once} from 'node:events'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {createGameServer} from '../tools/serve.mjs'
import {CoopSession} from '../src/coop-session.js'
import {world} from './fixture.mjs'

const hostKey='b'.repeat(64)
const hello={type:'host',build:'a'.repeat(64),hostKey,name:'Ash',outfit:'hiker',seed:'Unit',nonce:0,mode:'explore'}
async function until(condition){
  for(let i=0;i<400;i++){
    if(condition())return
    await wait(25)
  }
  assert.fail('Server did not acknowledge the operation in time')
}
async function directory(){
  const path=await mkdtemp(join(tmpdir(),'elsewhere-recovery-'))
  return path
}
function player(s){
  const g=world({mode:'explore',outfit:s.profile.outfit,saved:s.restore()})
  s.prepare(g)
  g.ready=true
  s.attach(g)
  return g
}

test('owner returns as follower, preserves position, and reclaims the world after a process restart',async t=>{
  const worldDir=await directory()
  let service,origin
  async function start(port=0){
    service=createGameServer({worldDir,hostKey})
    service.server.listen(port,'127.0.0.1')
    await once(service.server,'listening')
    origin='http://127.0.0.1:'+service.server.address().port
  }
  const sessions=[]
  t.after(()=>{
    for(const s of sessions)s.finish()
    service?.stop()
    return rm(worldDir,{recursive:true,force:true,maxRetries:3})
  })
  async function open(hello){
    const s=new CoopSession({hello,origin,change(){},socket:url=>new WebSocket(url,{origin})})
    sessions.push(s)
    s.connect()
    await until(()=>s.state!=='connecting')
    assert.equal(s.state,'online',s.problem)
    return s
  }
  await start()
  const owner=await open(hello),room=owner.room,first=player(owner)
  first.p=[4,7];first.space.open.add('Unit-door')
  assert.ok(await owner.save(),owner.saveProblem)
  const join={type:'join',room,build:hello.build,name:'Bay',outfit:'fisherman'}
  const guest=await open(join),other=player(guest)
  assert.ok(other.space.open.has('Unit-door'))
  assert.equal(guest.leader,false)
  other.p=[-1,-2]
  assert.ok(await guest.save())
  owner.finish()
  await until(()=>guest.leader)
  assert.equal(guest.host,false)
  assert.equal(other.coopWorld.host,true)
  other.space.open.add('Tower')
  assert.ok(await guest.save(),guest.saveProblem)
  const returning=await open({...hello,room})
  assert.ok(returning.host&&!returning.leader)
  const restored=player(returning)
  assert.deepEqual(restored.p,[4,7])
  assert.ok(restored.space.open.has('Tower'))
  guest.finish()
  await until(()=>returning.leader)
  const port=service.server.address().port
  const token=returning.token
  const closed=once(service.server,'close')
  service.stop()
  await closed
  await start(port)
  await until(()=>returning.token!==token&&returning.state==='online')
  assert.equal(returning.room,room)
  assert.equal(returning.leader,true)
  assert.ok(await returning.save(),returning.saveProblem)
  const sibling=await open(join)
  assert.deepEqual(player(sibling).p,[-1,-2])
  assert.equal(sibling.host,false)
  assert.equal(sibling.leader,false)
})

test('daily backup captures committed WAL rows and rotates only verified dated snapshots',async t=>{
  const {DatabaseSync}=await import('node:sqlite')
  const {backupWorlds}=await import('../tools/backup-worlds.mjs')
  const source=await directory(),target=join(source,'snapshots')
  const live=new DatabaseSync(join(source,'worlds.sqlite'))
  t.after(()=>{
    live.close()
    return rm(source,{recursive:true,force:true,maxRetries:3})
  })
  live.exec("PRAGMA journal_mode=WAL; CREATE TABLE worlds(room TEXT,revision INTEGER); INSERT INTO worlds VALUES('one',1)")
  await backupWorlds(source,target,new Date('2026-01-01'))
  await writeFile(join(target,'other.sqlite'),'keep')
  for(let day=2;day<=8;day++){
    live.exec('UPDATE worlds SET revision=revision+1')
    await backupWorlds(source,target,new Date(Date.UTC(2026,0,day)))
  }
  const files=await readdir(target)
  assert.equal(files.length,8)
  assert.ok(files.includes('other.sqlite')&&!files.includes('worlds-2026-01-01.sqlite'))
  const restored=new DatabaseSync(join(target,'worlds-2026-01-08.sqlite'),{readOnly:true})
  try{assert.equal(restored.prepare('SELECT revision FROM worlds').get().revision,8)}
  finally{restored.close()}
})
