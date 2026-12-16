import {chmodSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {validateCheckpoint} from '../src/coop-save.js'
import {restoreState} from '../src/shared-state.js'

// One database per dedicated server. Credentials for the host and live seats
// never go to disk. The invitation is the key for the guest's saved character.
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
  return {
    close:()=>db.close(),
    has:key=>!!exists.get(key),
    list(key){
      const rows=key?[invitation.get(key)].filter(Boolean):catalog.all()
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
    load(room,role,profile){
      const seat=seats[role],record=seat.load.get(room)
      if(!record)return
      const personal=JSON.parse(record.personal),game=JSON.parse(record.game),shared=JSON.parse(record.shared)
      if(dedicated)restoreState(game,personal,shared)
      else validateCheckpoint(game,personal,shared??undefined)
      // Returning players keep the name and appearance normally shown in
      // their lobby. Only a guest joining for the first time fills a profile.
      if(record.profile)profile=JSON.parse(record.profile)
      else seat.identify.run(JSON.stringify(profile),room)
      return {game,profile,personal,shared,revision:record.revision}
    },
    commitWorld(roomId,revision,personalByRole,shared){
      if(!dedicated||shared?.version!==2||!Number.isSafeInteger(revision)||revision<0)
        throw Error('Invalid dedicated checkpoint.')
      const record=gameFor.get(roomId)
      if(!record)throw Error('Unknown world.')
      const game=JSON.parse(record.game),args=[]
      if(!Object.keys(personalByRole).length||Object.keys(personalByRole).some(role=>!Object.hasOwn(seats,role)))
        throw Error('Invalid world membership.')
      for(const role of ['host','guest']){
        const present=Object.hasOwn(personalByRole,role),player=personalByRole[role]
        if(present){
          const profile=JSON.parse(record[role])
          if(!profile||player!==null&&(player?.worldFormat!==2||player.outfit!==profile.outfit))
            throw Error('Invalid saved survivor.')
          restoreState(game,player,shared)
        }
        // An absent seat retains its save. An explicit null records death.
        args.push(Number(present),present&&player?JSON.stringify(player):null)
      }
      // One statement commits the world, both packs and every shared transfer.
      // CAS rejects delayed writes from a previous worker after a restart.
      if(!commit.run(...args,JSON.stringify(shared),Date.now(),roomId,revision).changes)
        throw Error('Stale dedicated checkpoint.')
      return revision+1
    },
    save(room,slot,{personal,shared,revision}){
      if(dedicated)return {message:'This world only accepts server checkpoints.'}
      if(personal&&personal.outfit!==slot.profile.outfit)return {message:'Survivor outfit differs from this seat.'}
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
