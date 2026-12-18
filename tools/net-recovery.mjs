// Recovery exercise for the disposable loopback socket benchmark. Start a
// separate Node gateway with only the verified SQLite snapshot and a fresh
// synthetic owner key. No process memory, live WAL or server flags survive.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {copyFile,mkdir,stat} from 'node:fs/promises'
import {createServer as httpServer} from 'node:http'
import {createServer as httpsServer} from 'node:https'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {backupWorlds} from './backup-worlds.mjs'
import {openWorldStore} from './world-store.mjs'

export async function captureRecovery(worldDir,group,kills){
  const started=performance.now(),copies=join(worldDir,'snapshots')
  const name=await backupWorlds(worldDir,copies),file=join(copies,name)
  const directory=join(worldDir,'recovery')
  await mkdir(directory)
  await copyFile(file,join(directory,'worlds.sqlite'))
  const store=openWorldStore(directory,1,true)
  const host=group[0],profiles=new Map()
  let shared,revision
  try{
    for(const c of group){
      const {role}=c.welcome
      const snapshot=store.load(host.welcome.room,role)
      assert(snapshot?.personal,'Missing saved survivor for '+role)
      assert(snapshot.revision>=host.saved.revision,'Snapshot predates acknowledged save')
      revision??=snapshot.revision
      assert.equal(revision,snapshot.revision)
      shared??=snapshot.shared
      profiles.set(role,{profile:snapshot.profile,personal:snapshot.personal})
    }
  }finally{store.close()}
  for(const id of kills)assert(Object.hasOwn(shared.killed,id),'A credited death was missing from the backup')
  const metrics={snapshotBytes:(await stat(file)).size,backupMs:Math.round(performance.now()-started),revision,
    savedDeaths:kills.size}
  function verify({welcome}){
    const {role}=welcome,expected=profiles.get(role)
    assert.equal(welcome.revision,revision)
    for(const key of ['personal','profile'])assert(isDeepStrictEqual(welcome[key],expected[key]),'Changed '+role+' '+key)
    assert(isDeepStrictEqual(welcome.shared,shared),'Changed shared world for '+role)
    profiles.delete(role)
  }
  return {directory,metrics,verify,remaining:()=>profiles.size}
}

export async function recoveryServer(directory,options,transport){
  const hostKey=randomBytes(32).toString('hex')
  const child=fork(new URL(import.meta.url),[],{serialization:'advanced',windowsHide:true})
  const finished=once(child,'exit')
  const ready=once(child,'message')
  child.send({options:{...options,hostKey,worldDir:directory},transport})
  try{
    const [origin]=await Promise.race([ready,finished])
    assert.match(origin,/^https?:\/\/127\.0\.0\.1:\d+$/)
    return {origin,hostKey,async close(){
      if(child.connected)child.disconnect()
      const [code]=await finished
      assert.equal(code,0,'Failed to flush recovered world')
    }}
  }catch(e){
    if(child.connected)child.disconnect()
    await finished
    throw e
  }
}

if(process.send&&process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const [{options,transport}]=await once(process,'message')
  const stop=once(process,'disconnect')
  const {attachRooms}=await import('./rooms.mjs')
  const server=transport?httpsServer(transport):httpServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin=(transport?'https':'http')+'://127.0.0.1:'+server.address().port
  const rooms=attachRooms(server,{...options,origin,dedicated:true,maxRooms:1})
  if(process.connected)process.send(origin)
  await stop
  const flushed=rooms.close()
  await new Promise(resolve=>server.close(resolve))
  await flushed
}
