// Run in a one-off backup job, on the proposed read-only release mount.
// Only the SQLite backup API opens the source. Validate the new store and
// control protocol on a private scratch copy, never on live characters.
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {copyFile,mkdtemp,readFile,rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {WebSocket} from 'ws'
import {backupWorlds} from './backup-worlds.mjs'
import {openWorldStore,worldContract,worldIdentity} from './world-store.mjs'
import {createGameServer} from './serve.mjs'

const folder=await mkdtemp(join(tmpdir(),'release-'))
async function verify(source,target){
  const name=await backupWorlds(source,target)
  const file=join(folder,'worlds.sqlite')
  await copyFile(join(target,name),file)
  const store=openWorldStore(folder,10000,true)
  const db=new DatabaseSync(file,{readOnly:true})
  let worlds=0,characters=0
  try{
    const rows=db.prepare('SELECT room,guest,revision FROM worlds').all()
    const extras=db.prepare('SELECT seat FROM world_members WHERE room=? AND profile IS NOT NULL')
    for(const row of rows){
      worlds++
      const roles=['host',...row.guest?['guest']:[],...extras.all(row.room).map(r=>'guest'+r.seat)]
      for(const role of roles){
        const saved=store.load(row.room,role)
        assert.equal(saved.revision,row.revision)
        if(saved.personal)characters++
        worldIdentity(saved.game)
      }
    }
  }finally{db.close();store.close()}
  console.log(JSON.stringify({verifiedBackup:name,worlds,characters}))
}

async function canary(){
  const build=(await readFile(new URL('./release-id.txt',import.meta.url),'utf8')).trim()
  const service=createGameServer({dedicated:true,serverBuild:build,worldDir:join(folder,'test'),maxRooms:1,maxPlayers:3})
  service.server.listen(0,'127.0.0.1')
  await once(service.server,'listening')
  const origin='http://127.0.0.1:'+service.server.address().port
  const clients=[]
  async function until(condition){
    const end=performance.now()+90000
    while(!condition()){
      if(performance.now()>end||clients.some(c=>c.error||c.ws.readyState===3))throw Error('Staged room verification failed')
      await wait(25)
    }
  }
  async function connect(hello){
    const ws=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
    const c={ws,send:m=>ws.send(JSON.stringify(m))}
    clients.push(c)
    ws.on('message',raw=>{const m=JSON.parse(raw);c[m.type]=m})
    ws.on('error',()=>{c.error=true})
    await once(ws,'open')
    c.send({build,protocol:2,worldContract,name:'Trial',outfit:'hiker',...hello})
    await until(()=>c.welcome)
    assert.equal(c.welcome.worldId,worldIdentity(c.welcome.game))
    c.send({type:'load'})
    await until(()=>c.ready)
    c.send({type:'active'})
    await until(()=>c.frame)
    return c
  }
  try{
    const host=await connect({type:'host',seed:'Rye',nonce:2,mode:'survival'})
    await Promise.all(host.welcome.invites.slice(0,2).map(room=>connect({type:'join',room})))
    for(const c of clients)c.send({type:'controls',seq:1,data:{input:{w:true},camYaw:0,pitch:.1,paused:false}})
    await until(()=>clients.every(c=>c.frame?.peers?.length===2&&c.frame.seq===1))
    host.send({type:'save',seq:1})
    await until(()=>host.saved)
    console.log(JSON.stringify({release:build,connected:clients.length,tick:host.frame.tick,metrics:host.frame.net,save:true}))
  }finally{
    for(const c of clients)c.ws.terminate()
    await service.stop()
  }
}

try{
  const [source,target]=process.argv.slice(2)
  if(source&&target)await verify(source,target)
  await canary()
}finally{await rm(folder,{recursive:true,force:true,maxRetries:3})}
