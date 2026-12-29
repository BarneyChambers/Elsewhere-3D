import {chmodSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {validateCheckpoint} from '../src/coop-save.js'
import {restoreState,validSeat} from '../src/shared-state.js'
import {prepareCheckpoint} from './checkpoint-codec.mjs'
import {checkpointService,walMaintenance} from './checkpoint-service.mjs'
export {worldContract,worldIdentity} from '../Elsewhere/src/world-contract.js'

// One database per dedicated server. Credentials for the host and live seats
// never go to disk. Invitations are durable bearer keys, one per guest.
export function openWorldStore(directory,capacity,dedicated=false){
  if(!Number.isSafeInteger(capacity)||capacity<1||capacity>10000)
    throw Error('MAX_WORLDS must be an integer from 1 to 10000.')
  mkdirSync(directory,{recursive:true,mode:0o700})
  const file=join(directory,'worlds.sqlite')
  const db=new DatabaseSync(file)
  // An existing volume can be more permissive than a directory we create.
  // Restrict the database before SQLite derives its journal permissions.
  if(process.platform!=='win32')chmodSync(file,0o600)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=FULL;
    PRAGMA busy_timeout=100;
    CREATE TABLE IF NOT EXISTS worlds (
      room TEXT PRIMARY KEY NOT NULL,
      game TEXT NOT NULL,
      host TEXT NOT NULL,
      guest TEXT,
      host_save TEXT,
      guest_save TEXT,
      shared TEXT,
      revision INTEGER NOT NULL DEFAULT 0,
      updated INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS world_members (
      room TEXT NOT NULL REFERENCES worlds(room),
      seat INTEGER NOT NULL CHECK(seat BETWEEN 2 AND 199),
      invite TEXT UNIQUE NOT NULL,
      profile TEXT,
      personal TEXT,
      PRIMARY KEY(room,seat)
    );
  `)
  const count=db.prepare('SELECT count(*) AS total FROM worlds')
  const create=db.prepare('INSERT INTO worlds (room,game,host,updated) VALUES (?,?,?,?)')
  const exists=db.prepare('SELECT 1 FROM worlds WHERE room=?')
  const gameFor=db.prepare('SELECT game,host,guest FROM worlds WHERE room=?')
  const commit=db.prepare(`UPDATE worlds SET
    host_save=CASE WHEN ? THEN ? ELSE host_save END,
    guest_save=CASE WHEN ? THEN ? ELSE guest_save END,
    shared=?, updated=?, revision=revision+1 WHERE room=? AND revision=?`)
  const catalog=db.prepare('SELECT room,game,host AS profile,updated FROM worlds ORDER BY updated DESC,room')
  const invitation=db.prepare('SELECT room,game,guest AS profile,updated FROM worlds WHERE room=?')
  // The original guest keeps the world key. The host alone can enumerate
  // additional keys. No schema rewrite, and lowering capacity keeps saves.
  const memberByInvite=db.prepare('SELECT room,seat FROM world_members WHERE invite=?')
  const memberList=db.prepare('SELECT seat,invite,profile FROM world_members WHERE room=? ORDER BY seat')
  const addMember=db.prepare('INSERT INTO world_members (room,seat,invite) VALUES (?,?,?)')
  const memberWorld=db.prepare(`SELECT m.invite AS room, w.game,m.profile,w.updated
    FROM worlds w JOIN world_members m ON w.room=m.room WHERE m.invite=?`)
  const memberLoad=db.prepare(`SELECT w.game,m.profile,m.personal,w.shared,w.revision
    FROM worlds w JOIN world_members m ON w.room=m.room WHERE m.room=? AND m.seat=?`)
  const memberIdentify=db.prepare('UPDATE world_members SET profile=? WHERE room=? AND seat=?')
  const memberProfile=db.prepare('SELECT profile FROM world_members WHERE room=? AND seat=?')
  const memberSave=db.prepare('UPDATE world_members SET personal=? WHERE room=? AND seat=?')
  function transaction(write){
    db.exec('BEGIN IMMEDIATE')
    try{write();db.exec('COMMIT')}
    catch(error){db.exec('ROLLBACK');throw error}
  }
  // Prepare both seats at startup. A client can never choose a column name.
  const seats={}
  for(const role of ['host','guest']){
    seats[role]={
      load:db.prepare(`SELECT game, ${role} AS profile, ${role}_save AS personal, shared, revision FROM worlds WHERE room=?`),
      identify:db.prepare(`UPDATE worlds SET ${role}=? WHERE room=?`),
      personal:db.prepare(`UPDATE worlds SET ${role}_save=?, updated=? WHERE room=?`),
      leader:db.prepare(`UPDATE worlds SET ${role}_save=?, updated=?, shared=?, revision=revision+1 WHERE room=? AND revision=?`)
    }
  }
  const service=checkpointService(),wal=dedicated?walMaintenance(file,db):null
  function forCheckpoint(roomId,revision){
    if(!dedicated||!Number.isSafeInteger(revision)||revision<0)throw Error('Invalid dedicated checkpoint.')
    const record=gameFor.get(roomId)
    if(!record)throw Error('Unknown world.')
    return record
  }
  // Private to this writer. Only the validated codec above or its worker
  // can supply rows. Check live membership and revision at commit time.
  function write(roomId,revision,record,{rows,sharedText}){
    const args=[],extra=[]
    for(const [role,row] of Object.entries(rows)){
      const index=Number(role.slice(5))
      const profile=JSON.parse(seats[role]?record[role]:memberProfile.get(roomId,index)?.profile??null)
      if(!profile||row&&row.outfit!==profile.outfit)throw Error('Invalid saved survivor.')
      if(!seats[role])extra.push([row?.text??null,roomId,index])
    }
    // An absent seat retains its save. An explicit null records death.
    for(const role of ['host','guest'])args.push(Number(Object.hasOwn(rows,role)),rows[role]?.text??null)
    transaction(()=>{
      if(!commit.run(...args,sharedText,Date.now(),roomId,revision).changes)
        throw Error('Stale dedicated checkpoint.')
      for(const row of extra)if(!memberSave.run(...row).changes)throw Error('Unknown survivor.')
    })
    return revision+1
  }
  return {
    close(){service.close();wal?.close();db.close()},
    has:key=>!!exists.get(key),
    member:key=>dedicated?memberByInvite.get(key):undefined,
    guestNames(room,limit){
      const names=[JSON.parse(gameFor.get(room).guest)?.name??null]
      for(const {seat,profile} of memberList.all(room))if(seat<limit)names[seat-1]=JSON.parse(profile)?.name??null
      return names
    },
    invites(room,limit){
      if(!dedicated||!exists.get(room)||!Number.isInteger(limit)||limit<2||limit>200)
        throw Error('Invalid room capacity.')
      const keys=[room]
      for(const {seat,invite} of memberList.all(room))if(seat<limit)keys[seat-1]=invite
      if(keys.length<limit-1)transaction(()=>{
        for(let seat=keys.length+1;seat<limit;seat++){
          const key=randomBytes(16).toString('hex')
          addMember.run(room,seat,key)
          keys.push(key)
        }
      })
      return keys
    },
    list(key){
      const rows=key?[invitation.get(key)??(dedicated?memberWorld.get(key):null)].filter(Boolean):catalog.all()
      return rows.map(({room,game,profile,updated})=>{
        const member=JSON.parse(profile)
        return {room,game:JSON.parse(game),updated,name:member?.name??null,outfit:member?.outfit??null}
      })
    },
    create(room,game,profile){
      if(count.get().total>=capacity)return false
      create.run(room,JSON.stringify(game),JSON.stringify(profile),Date.now())
      return true
    },
    load(room,role,profile,acceptGame){
      if(!validSeat(role))return
      const seat=seats[role],index=Number(role.slice(5))
      const record=seat?seat.load.get(room):dedicated&&memberLoad.get(room,index)
      if(!record)return
      const personal=JSON.parse(record.personal),game=JSON.parse(record.game),shared=JSON.parse(record.shared)
      // Check the game from this same row before either first-guest write.
      // Callers loading an already admitted seat need no extra handshake.
      if(acceptGame&&!acceptGame(game))return {worldMismatch:true}
      if(dedicated)restoreState(game,personal,shared)
      else validateCheckpoint(game,personal,shared??undefined)
      // Returning players keep the name and appearance normally shown in
      // their lobby. Only a guest joining for the first time fills a profile.
      if(record.profile)profile=JSON.parse(record.profile)
      else if(seat)seat.identify.run(JSON.stringify(profile),room)
      else memberIdentify.run(JSON.stringify(profile),room,index)
      return {game,profile,personal,shared,revision:record.revision}
    },
    commitWorld(roomId,revision,personalByRole,shared){
      const record=forCheckpoint(roomId,revision)
      const prepared=prepareCheckpoint(JSON.parse(record.game),personalByRole,shared)
      return write(roomId,revision,record,prepared)
    },
    openCheckpoints(roomId,revision,notify,fail){
      const game=JSON.parse(forCheckpoint(roomId,revision).game)
      return service.connect(game,({token,requests,prepared,prepareMs})=>{
        const began=performance.now()
        let ok=false
        if(prepared)try{
          revision=write(roomId,revision,forCheckpoint(roomId,revision),prepared)
          ok=true
        }catch(e){
          console.error('Could not commit server world',e.name,e.code,e.stack?.split('\n')[1]?.trim().slice(-150))
        }
        if(ok)wal.written(prepared)
        notify({token,requests,ok,revision,wal:wal.latest(),sharedText:ok?prepared.sharedText:undefined,
          seats:Object.keys(prepared?.rows||{}).length,prepareMs,writeMs:+(performance.now()-began).toFixed(2)})
      },fail)
    },
    save(room,slot,{personal,shared,revision}){
      if(dedicated)return {message:'This world only accepts server checkpoints.'}
      if(personal&&personal.outfit!==slot.profile.outfit)return {message:'Survivor outfit differs from this seat.'}
      if(personal&&personal.human!==slot.profile.human)return {message:'Human appearance differs from this seat.'}
      try{validateCheckpoint(room.game,personal,shared)}
      catch{return {message:'Invalid checkpoint. The previous save is intact.'}}
      const seat=seats[slot.role]
      const value=personal===null?null:JSON.stringify(personal)
      // One autocommit transaction makes the leader's character and the
      // shared state visible together, even across a process restart.
      const args=[value,Date.now()]
      if(shared===undefined){
        if(!seat.personal.run(...args,room.id).changes)return {message:'This world is unavailable.'}
      }else{
        const encoded=JSON.stringify(shared)
        if(!seat.leader.run(...args,encoded,room.id,revision).changes)
          return {message:'World changed. Reopen the world before saving.'}
        const changed=encoded!==room.sharedText
        room.sharedText=encoded
        room.revision++
        return {changed}
      }
      return {}
    }
  }
}
