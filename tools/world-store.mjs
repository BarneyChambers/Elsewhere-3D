import {isDeepStrictEqual} from 'node:util'
import {chmodSync,mkdirSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {validateCheckpoint} from '../src/coop-save.js'
import {items} from '../src/items.js'
import {validateShopCounters} from '../src/survivor-save.js'
import {restoreState,validSeat} from '../src/shared-state.js'
import {prepareCheckpoint} from './checkpoint-codec.mjs'
import {checkpointService,walMaintenance} from './checkpoint-service.mjs'
import {bindMoveChapter} from '../src/world-depth/arc/client/bind.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
export {worldContract,worldIdentity} from '../Elsewhere/src/world-contract.js'

// A recovered destination is new evidence for the original move, never a
// licence to replace it. The issue tick may advance on retry. Both frames
// are separately checked by the chapter owner against the same saved state.
function samePausedMove(held,offered){
  const prior=held.context.command,next=offered?.context?.command
  return !!next&&['id','actor','payer','world','kind','target','revision'].every(k=>prior[k]===next[k])&&
    isDeepStrictEqual(prior.payload,next.payload)&&isDeepStrictEqual(held.input,offered.input)
}

// Only the room's private simulation produces these rows. A withdrawal can
// retire a tail of the history, but two retained moves cannot cover the same
// unit. Never infer a missing move from the difference between two bags.
function validStows(rows,host){
  if(!Array.isArray(rows))return false
  if(!rows.length)return true
  const entity=host?.partner?.id
  if(typeof entity!=='string'||!entity.endsWith('/host'))return false
  const last=new Map()
  for(const row of rows){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==6)return false
    const {cargo,from,to,held,left}=row
    if(row.entity!==entity||typeof cargo!=='string'||!Object.hasOwn(items,cargo)||
       ![from,to,held,left].every(n=>Number.isSafeInteger(n)&&n>=0)||
       from<(last.get(cargo)??0)||to<=from||to-from!==held-left)return false
    last.set(cargo,to)
  }
  return true
}

// One database per dedicated server. Credentials for the host and live seats
// never go to disk. Invitations are durable bearer keys, one per guest.
export function openWorldStore(directory,capacity,dedicated=false,householdProvider,crewProfile){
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
  // Old dedicated worlds saved a separate till in each personal record.
  // Include absent players and seats above today's capacity. Only inspect
  // their shop tickets, and never rewrite a checkpoint during a read.
  const oldMarkets=db.prepare(`SELECT host_save -> '$.trades' AS tickets FROM worlds WHERE room=?
    UNION ALL SELECT guest_save -> '$.trades' FROM worlds WHERE room=?
    UNION ALL SELECT personal -> '$.trades' FROM world_members WHERE room=?`)
  function openingTrades(room){
    const market=new Map()
    for(const {tickets} of oldMarkets.iterate(room,room,room)){
      if(tickets===null)continue
      const trades=JSON.parse(tickets)
      validateShopCounters(trades)
      for(const [id,{day,float,shelf,wanted}] of Object.entries(trades)){
        const prior=market.get(id)
        if(!prior||day>prior.day)market.set(id,{day,float,shelf,wanted})
        else if(day===prior.day){
          // These were independent inventories, with no common opening
          // receipt. Never pool their stock or increase either balance.
          prior.float=Math.min(prior.float,float)
          for(const [key,count] of Object.entries(prior.shelf)){
            if(!Object.hasOwn(shelf,key))delete prior.shelf[key]
            else prior.shelf[key]=Math.min(count,shelf[key])
          }
          if(wanted<prior.wanted)prior.wanted=wanted
        }
      }
    }
    return Object.fromEntries(market)
  }
  const memberIdentify=db.prepare('UPDATE world_members SET profile=? WHERE room=? AND seat=?')
  const memberProfile=db.prepare('SELECT profile FROM world_members WHERE room=? AND seat=?')
  const memberSave=db.prepare('UPDATE world_members SET personal=? WHERE room=? AND seat=?')
  // Only a locally configured host can opt a dedicated room in. The private
  // checkpoint never enters the public world settings, per-seat payload or
  // shared welcome. A provider must authorize every read independently.
  const campaign=dedicated&&typeof householdProvider==='function'
  let readChapter,writeChapter
  if(campaign){
    db.exec('CREATE TABLE IF NOT EXISTS household_chapters (room TEXT PRIMARY KEY NOT NULL REFERENCES worlds(room), checkpoint TEXT NOT NULL)')
    readChapter=db.prepare('SELECT w.game,w.revision,c.checkpoint FROM worlds w LEFT JOIN household_chapters c ON c.room=w.room WHERE w.room=?')
    writeChapter=db.prepare('INSERT INTO household_chapters(room,checkpoint) VALUES (?,?) ON CONFLICT(room) DO UPDATE SET checkpoint=excluded.checkpoint')
  }
  function chapter(room,revision,operation){
    if(!campaign)return null
    try{
      const row=readChapter.get(room)
      if(!row||row.revision!==revision)return null
      const game=JSON.parse(row.game),{seed,mode,nonce}=game
      if(game.generator!==undefined&&game.generator!==GENERATOR_ID)return null
      const stored=JSON.parse(row.checkpoint)
      if(row.checkpoint!==null&&(!stored||typeof stored!=='object'))return null
      if(!stored&&operation==='resume')return null
      if(stored&&(stored.seed!==seed||stored.mode!==mode||stored.nonce!==nonce||stored.room!==room||
        stored.generator!==GENERATOR_ID||!Number.isSafeInteger(stored.revision)||
        stored.revision<1||stored.revision>revision||!stored.arc||
        (stored.arc.revision===0?(!stored.refusal||stored.receipt!==null):
          stored.receipt?.revision!==stored.arc.revision)))return null
      // A pause preserves the earlier accepted chapter. Check the rejected
      // frame again before asking the owner to resume or retry that chapter.
      const paused=stored?.refusal
      if(paused){
        const reply=bindMoveChapter({seed,mode,nonce,household:stored.household,savedGenerator:GENERATOR_ID,
          arc:stored.arc,arcFrame:stored.pausedFrame,refusal:paused})
        if(reply.ok||reply.reason!=='missing_destination'||reply.publicReturn!==stored.arc.publicReturn)return null
      }
      const selected=householdProvider({operation,room,revision,game,arc:stored&&structuredClone(stored.arc),
        refusal:paused?structuredClone(paused):null})
      if(!selected||!Object.hasOwn(selected,'household')||!Object.hasOwn(selected,'arcFrame'))return null
      const {household,arcFrame}=selected
      const arc=stored?stored.arc:selected.arc
      if(!stored&&arc?.revision!==0||stored&&stored.household!==household)return null
      const selection={household,nonce,savedGenerator:GENERATOR_ID,arc,arcFrame}
      const result=bindMoveChapter({seed,mode,...selection})
      if(operation==='resume'){
        // A fresh, authorised read cannot publish a pending transition.
        if(arcFrame?.input?.next||result.fresh)return null
        if(paused){
          if(!result.ok&&(result.reason!=='missing_destination'||result.publicReturn!==arc.publicReturn))return null
          if(result.ok&&result.receipt.action!=='resume')return null
          return structuredClone({...selection,refusal:paused,arcFrame:stored.pausedFrame})
        }
        return result.ok&&result.receipt.action==='resume'?structuredClone(selection):null
      }
      if(paused&&!samePausedMove(stored.pausedFrame,arcFrame))return null
      if(!result.ok){
        if(result.reason!=='missing_destination'||!arcFrame?.input?.next||
          !result.publicReturn||result.publicReturn!==arc.publicReturn||result.events.length)return null
        const refusal={reason:result.reason,field:result.receipt.field,publicReturn:result.publicReturn,
          commandId:arcFrame.context.command.id}
        // No state advance and no new effects. Even a first, unplaced home
        // must preserve its original public return across a cold save.
        return JSON.stringify({room,seed,mode,nonce,generator:GENERATOR_ID,household,revision:revision+1,
          arc,receipt:stored?.receipt??null,events:stored?.events??[],refusal,pausedFrame:arcFrame})
      }
      if(!result.fresh)return null
      // Publish the owner's state, acknowledgement and events together.
      // Never replay these events on restore. A read emits no new events.
      return JSON.stringify({room,seed,mode,nonce,generator:GENERATOR_ID,household,revision:revision+1,
        arc:result.next,receipt:result.receipt,events:result.events})
    }catch{
      // Loss of the optional provider must not prevent legacy world saves.
      return null
    }
  }
  // Opt-in dedicated profiles are local server custody. The public room
  // row contains neither a second profile nor an approval or journal.
  const crew=dedicated&&typeof crewProfile==='function'
  let getCrew,putCrew,replaceCrew,getRetry,putRetry,clearRetry,getStows,putStows
  if(crew){
    db.exec(`CREATE TABLE IF NOT EXISTS crew_copies (
      room TEXT PRIMARY KEY NOT NULL REFERENCES worlds(room),
      profile TEXT NOT NULL, revision INTEGER NOT NULL, approval TEXT NOT NULL, journal TEXT NOT NULL)`)
    db.exec(`CREATE TABLE IF NOT EXISTS crew_retries (
      room TEXT PRIMARY KEY NOT NULL REFERENCES worlds(room),capture TEXT NOT NULL)`)
    // An autosave may precede a host's explicit copy or a process loss.
    // Keep that exact private movement history with the same room commit.
    db.exec('CREATE TABLE IF NOT EXISTS crew_stows (room TEXT PRIMARY KEY NOT NULL REFERENCES worlds(room),entries TEXT NOT NULL)')
    getStows=db.prepare('SELECT entries FROM crew_stows WHERE room=?')
    putStows=db.prepare('INSERT INTO crew_stows(room,entries) VALUES(?,?) ON CONFLICT(room) DO UPDATE SET entries=excluded.entries')
    getRetry=db.prepare('SELECT capture FROM crew_retries WHERE room=?')
    putRetry=db.prepare('INSERT INTO crew_retries(room,capture) VALUES(?,?)')
    clearRetry=db.prepare(`DELETE FROM crew_retries WHERE room=? AND capture=?
      AND EXISTS(SELECT 1 FROM worlds WHERE room=? AND revision=?)`)
    getCrew=db.prepare(`SELECT w.game,w.revision,c.profile,c.revision AS accepted,c.approval,c.journal
      FROM worlds w LEFT JOIN crew_copies c ON c.room=w.room WHERE w.room=?`)
    putCrew=db.prepare(`INSERT INTO crew_copies(room,profile,revision,approval,journal) VALUES(?,?,?,?,?)
      ON CONFLICT(room) DO UPDATE SET revision=excluded.revision,approval=excluded.approval,journal=excluded.journal
      WHERE profile=excluded.profile AND approval=? AND journal=?`)
    replaceCrew=db.prepare(`UPDATE crew_copies SET journal=? WHERE room=? AND profile=?
      AND revision=? AND approval=? AND journal=? AND EXISTS(SELECT 1 FROM worlds WHERE room=? AND revision=?)`)
  }
  // The optional journal must not prevent the primary room from opening.
  // Only a missing row starts empty. Leave damaged bytes for a cold repair
  // and never hand an unchecked list to the simulation's action handler.
  function movementHistory(room){
    try{
      const text=getStows.get(room)?.entries
      if(text===undefined)return {rows:[]}
      const rows=JSON.parse(text)
      const host=rows?.length?JSON.parse(seats.host.load.get(room).personal):null
      if(validStows(rows,host))return {rows,text}
    }catch{/* The ordinary room and its previous copy remain available. */}
  }
  function accessCrew(room,revision,operation){
    if(!crew)return
    try{
      const row=getCrew.get(room)
      if(!row||row.revision!==revision||row.accepted>revision)return
      const game=JSON.parse(row.game)
      if(game.generator!==undefined&&game.generator!==GENERATOR_ID)return
      const selected=crewProfile({operation,room,revision,seed:game.seed,mode:game.mode,nonce:game.nonce})
      if(selected==null)return null
      const {profile,cargo}=selected
      if(typeof profile!=='string'||!profile||typeof cargo!=='string'||!cargo||
         row.profile!==null&&row.profile!==profile)return
      return {game,profile,cargo,row}
    }catch{return}
  }
  // Reopen the marker independently of the receiving profile's journal.
  // Compare the whole prior journal and publication in one SQLite statement.
  async function resumeCrew(room,revision,live=()=>true,readOnly=false){
    const grant=accessCrew(room,revision,'resume')
    if(!grant?.row.approval||!live())return
    const {game,profile,cargo,row}=grant
    const approval=JSON.parse(row.approval),journal=JSON.parse(row.journal)
    if(readOnly&&journal.pending!==null)return
    const {frame,published,copies,baseFile,id,owner}=approval
    if(owner?.room!==room||owner.profile!==profile||owner.revision!==row.accepted)return
    if(frame?.mode!=='host'||frame.context.base.shared.cargo!==cargo||
       frame.context.base.world!==JSON.stringify([GENERATOR_ID,game.seed,'world',1])||
       published.slot.lead!==JSON.stringify([game.seed,game.mode,game.nonce]))return
    function retained(operation){
      if(!live())return
      const current=accessCrew(room,revision,operation)
      if(current?.profile===profile&&current.cargo===cargo&&current.row.approval===row.approval&&
        current.row.accepted===row.accepted&&live())return current.row
    }
    const secondary=id?{id,journal,
      replaceJournal(before,after){
        if(readOnly||!retained('replace'))return false
        return replaceCrew.run(JSON.stringify(after),room,profile,row.accepted,row.approval,
          JSON.stringify(before),room,revision).changes===1
      },
      readJournal:()=>JSON.parse(retained('read').journal)}:null
    if(!id&&(published.slot.changes.length||!isDeepStrictEqual(journal,
      {ledger:frame.result.next,pending:null,completed:[]})))return
    const {openCrewCopy}=await import('../src/room-ledger.js')
    const copy=await openCrewCopy(approval,secondary,()=>!!retained('check'))
    if(!copy?.saved||(id&&!copy.secondary?.ok))return
    const checked=copy.secondary?.next??journal
    if(retained('read')?.journal!==JSON.stringify(checked))return
    return {saved:copy.saved,receipt:copy.ledger.receipt,context:frame.context,copies,baseFile,
      journal:checked,accepted:row.accepted,digest:published.digest}
  }
  // The room's authoritative capture can outlive its connection. Keep one
  // exact, unpublished host operation until the original owner can verify
  // it. A newer save, a guest, or a changed profile cannot replace it.
  async function prepareCrew(room,revision,op,live,grant=accessCrew(room,revision,'checkpoint')){
    if(!grant||!live())return
    const {game,profile,cargo,row}=grant
    if(op.room!==room||op.game!==row.game||op.profile!==profile||op.cargo!==cargo||
       op.prior!==row.accepted||!Number.isSafeInteger(op.revision)||op.revision<=row.accepted||
       op.revision>revision+1)return
    // Pre-history retries have no stows field. A damaged modern capture
    // must never fall back to that older bag-difference check.
    const host=JSON.parse(op.host)
    if(Object.hasOwn(op,'stows')){
      if(!validStows(op.stows,host))return
    }else if(getStows.get(room))return
    const previous=row.approval!==null?await resumeCrew(room,revision,live):null
    if(row.approval!==null&&!previous||!live())return
    const {prepareCrewCopy}=await import('../src/room-ledger.js')
    const candidate=await prepareCrewCopy(game,host,JSON.parse(op.shared),cargo,previous,op.stows)
    if(!candidate||!live())return
    const before=previous?JSON.stringify(previous.journal):null
    return ()=>{
      const current=accessCrew(room,revision,'publish')
      if(!live()||current?.profile!==profile||current.cargo!==cargo||current.row.game!==op.game||
         current.row.approval!==row.approval||current.row.journal!==before)return
      if(candidate.unchanged)return {unchanged:true}
      if(candidate.unsupported)return {status:'unsupported'}
      const owner={room,profile,revision:op.revision}
      const approval=JSON.stringify({...candidate.approval,owner}),journal=JSON.stringify(candidate.journal)
      return {put:[room,profile,op.revision,approval,journal,row.approval,before]}
    }
  }
  function publishCrew(change){
    if(change?.put&&!putCrew.run(...change.put).changes)throw Error('Stale crew checkpoint.')
  }
  async function settleCrew(room,revision,live){
    try{if(await resumeCrew(room,revision,live))return}
    catch{/* The committed approval still owns its exact pending journal. */}
    return 'incomplete'
  }
  async function retryCrew(room,revision,live){
    const text=getRetry.get(room)?.capture
    if(text===undefined)return
    try{
      const op=JSON.parse(text)
      if(op.revision>revision)return 'incomplete'
      const approve=await prepareCrew(room,revision,op,live)
      const change=approve?.()
      // A retained transfer that cannot be proved is still pending. A
      // later checkpoint must not replace its bytes or claim its receipt.
      // Only a verified no-op has no new approval to publish.
      if(!change?.put&&!change?.unchanged)return 'incomplete'
      transaction(()=>{
        publishCrew(change)
        if(!clearRetry.run(room,text,room,revision).changes)throw Error('Stale crew repair.')
      })
      if(change.put)return settleCrew(room,revision,live)
    }catch{return 'incomplete'}
  }
  async function stageCrew(room,revision,prepared,live,stows){
    const blocked=await retryCrew(room,revision,live)
    if(blocked)return ()=>({status:blocked})
    if(!live())return
    const row=getCrew.get(room)
    if(row?.revision!==revision)throw Error('Stale dedicated checkpoint.')
    // A first copy requires an explicitly selected owner. For an existing
    // copy use its private binding even if the provider is offline. It still
    // needs a fresh grant before *any* part can reach the secondary profile.
    const grant=accessCrew(room,revision,'checkpoint')
    let selected=grant
    if(row.approval!==null){
      // Damaged secondary data must not cancel the primary room save.
      // A fresh grant can identify the retry, never replace the prior copy.
      let cargo
      try{cargo=JSON.parse(row.approval)?.frame?.context?.base?.shared?.cargo}
      catch{/* Keep the private row untouched until it can be reopened. */}
      if(typeof cargo==='string'&&cargo)selected={cargo}
      else if(!grant)return ()=>({status:'incomplete'})
    }
    if(!selected)return selected===null?undefined:()=>({status:'unavailable'})
    const op={room,game:row.game,profile:row.profile??selected.profile,cargo:selected.cargo,
      prior:row.accepted,revision:revision+1,host:prepared.rows.host.text,shared:prepared.sharedText,stows}
    let approve
    try{if(grant)approve=await prepareCrew(room,revision,op,live,grant)}
    catch{/* Keep the exact checked capture with this room save below. */}
    return ()=>approve?.()??{status:'incomplete',retry:[room,JSON.stringify(op)]}
  }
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
  function write(roomId,revision,record,{rows,sharedText},commitCrew){
    const args=[],extra=[]
    for(const [role,row] of Object.entries(rows)){
      const index=Number(role.slice(5))
      const profile=JSON.parse(seats[role]?record[role]:memberProfile.get(roomId,index)?.profile??null)
      if(!profile||row&&row.outfit!==profile.outfit)throw Error('Invalid saved survivor.')
      if(!seats[role])extra.push([row?.text??null,roomId,index])
    }
    // An absent seat retains its save. An explicit null records death.
    for(const role of ['host','guest'])args.push(Number(Object.hasOwn(rows,role)),rows[role]?.text??null)
    const proposed=chapter(roomId,revision,'checkpoint')
    transaction(()=>{
      if(!commit.run(...args,sharedText,Date.now(),roomId,revision).changes)
        throw Error('Stale dedicated checkpoint.')
      for(const row of extra)if(!memberSave.run(...row).changes)throw Error('Unknown survivor.')
      if(proposed)writeChapter.run(roomId,proposed)
      commitCrew?.()
    })
    return revision+1
  }
  return {
    // Separate from load(), whose result can be delivered to remote seats.
    async readCrew(room,revision){
      try{
        const copy=await resumeCrew(room,revision)
        if(copy)return {saved:copy.saved,receipt:copy.receipt,accepted:copy.accepted}
      }catch{}
      return null
    },
    // A second profile can compare an already published migration with
    // this server's accepted crew save. Never offer this on a room socket.
    // This path cannot publish, acknowledge, replay or repair either file.
    async reconcileJournal(room,revision,archive,records,current=()=>true){
      const deny=()=>({ok:false,events:[],reason:'checkpoint_conflict',
        receipt:{recovery:'preserve_original'}})
      try{
        const grant=accessCrew(room,revision,'resume')
        if(!grant?.row.approval||!current())return deny()
        const {profile,cargo,row}=grant
        const live=()=>{
          if(!current()||getRetry.get(room))return false
          const now=accessCrew(room,revision,'check')
          return now?.profile===profile&&now.cargo===cargo&&now.row.game===row.game&&
            now.row.approval===row.approval&&now.row.accepted===row.accepted&&
            now.row.journal===row.journal&&current()
        }
        const host=await resumeCrew(room,revision,live,true)
        if(!host||!live())return deny()
        const {compareJournalCopy}=await import('../src/room-ledger.js')
        const result=await compareJournalCopy(host,archive,records,live)
        if(!result||!live())return deny()
        // Ordinary autosaves can advance the clock past the last accepted
        // transfer. A removed companion or a later transfer invalidates it.
        const seat=seats.host.load.get(room)
        const present=restoreState(grant.game,JSON.parse(seat.personal),JSON.parse(seat.shared))
        const id=host.saved.partner.id
        if(seat.revision!==revision||present?.partner?.id!==id||!present.partner.joined||
          !isDeepStrictEqual(present.cache[id],host.saved.cache[id])||
          present.bag[cargo]!==host.saved.bag[cargo]||!live())return deny()
        return result
      }catch{return deny()}
    },
    openingTrades,
    readHousehold:(room,revision)=>chapter(room,revision,'resume'),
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
      if(dedicated&&shared?.version===2&&shared.trades===undefined&&shared.roomTrades===undefined)shared.trades=openingTrades(room)
      if(dedicated)restoreState(game,personal,shared,role)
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
    openCheckpoints(roomId,revision,notify,fail,currentHost){
      const game=JSON.parse(forCheckpoint(roomId,revision).game)
      let open=true,warming
      const movement=crew&&movementHistory(roomId)
      const retained=()=>movement&&getStows.get(roomId)?.entries===movement.text
      // A returning host can settle a prior publication without another
      // player action. Keep the result private and never block room entry.
      function rejoin(request,warn){
        const active=()=>open&&currentHost?.(request)===true
        if(!crew||!active())return
        if(!retained())return warn?.('incomplete')
        const live=()=>active()&&retained()
        warming=(async()=>{
          let status
          try{
            status=await retryCrew(roomId,revision,live)
            const row=getCrew.get(roomId)
            if(!status&&row?.journal&&JSON.parse(row.journal).pending)
              status=await settleCrew(roomId,revision,live)
          }catch{status='incomplete'}
          if(status&&live())warn?.(status)
        })()
      }
      const session=service.connect(game,async({token,requests,prepared,prepareMs,stows})=>{
        if(warming)await warming
        if(!open)return
        const host=crew&&prepared?.rows.host&&requests.find(r=>r.role==='host')
        const live=()=>open&&!!host&&currentHost?.(host)===true&&retained()
        const began=performance.now()
        let ok=false,crewStatus
        if(prepared)try{
          const track=crew&&Object.hasOwn(prepared.rows,'host')
          const available=track&&movement&&(!prepared.rows.host||
            validStows(stows,stows?.length?JSON.parse(prepared.rows.host.text):null))
          const approve=available&&live()?await stageCrew(roomId,revision,prepared,live,stows):null
          if(!open)return
          let change=approve?.(),text
          revision=write(roomId,revision,forCheckpoint(roomId,revision),prepared,()=>{
            if(!track)return
            // Compare the retained history under the same SQLite write lock
            // as the room. A competing repair still owns its exact bytes.
            if(!available||!retained()){
              change={status:'incomplete'}
              return
            }
            text=JSON.stringify(prepared.rows.host?stows:[])
            putStows.run(roomId,text)
            if(change?.retry)putRetry.run(...change.retry)
            publishCrew(change)
          })
          if(text!==undefined)movement.text=text
          ok=true
          crewStatus=change?.put?await settleCrew(roomId,revision,live):change?.status
          if(!open)return
        }catch(e){
          console.error('Could not commit server world',e.name,e.code,e.stack?.split('\n')[1]?.trim().slice(-150))
        }
        if(ok)wal.written(prepared)
        notify({token,requests,ok,revision,...(crewStatus&&{crewStatus}),wal:wal.latest(),sharedText:ok?prepared.sharedText:undefined,
          seats:Object.keys(prepared?.rows||{}).length,prepareMs,writeMs:+(performance.now()-began).toFixed(2)})
      },fail)
      return {port:session.port,...movement&&{crewStows:movement.rows},rejoin,close(){open=false;session.close()}}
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
