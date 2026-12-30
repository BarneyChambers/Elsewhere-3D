import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../../../../Elsewhere/src/world.js'
import {saveWorld,readWorldSave} from '../../../../Elsewhere/src/saves.js'
import {Game} from '../../../../src/game.js'
import {Land} from '../../../../src/tiles.js'
import {chooseSpawn} from '../../../../src/spawn.js'
import {tile} from '../../../../src/geo.js'
import {Records,runId} from '../../../../src/saves.js'
import {readBackup,saveLocal,readCheckpoint} from '../../../../src/run-session.js'
import {stageJournalCopy} from '../../../../src/journal-copy.js'
import {orderRestoreLedger as writePrior} from './order.js'

const digest=text=>createHash('sha256').update(text).digest('hex')
const active=state=>state.slots[state.active]

// A preserved development writer, not a published schema 0. The storage
// is an isolated Web Storage profile owned by this test process.
export async function observeJournal(run,storage,retain){
  const {seed,baseFile,cargo,visit,state,context,seven,eight}=run
  const world=new World(seed,{cacheScale:.06})
  const rows=[{id:seven.receipts[0],priority:1,input:seven}]
  const prior=writePrior(state,rows,context)
  assert.equal(prior.ok,true,prior.reason)
  const previous=JSON.stringify(prior.next)
  const marker=(checkpoint,file)=>({active:checkpoint.active,slot:active(checkpoint),digest:digest(file)})
  storage.setItem('original',previous)
  storage.setItem('base',baseFile)
  storage.setItem('marker',JSON.stringify(marker(prior.next,cargo)))
  const copies=[visit,cargo]
  const stage=await stageJournalCopy(world,storage.getItem('original'),eight,context,copies)
  assert.equal(stage.ok,true,stage.reason)
  const file=stage.text
  const {progress}=await readWorldSave(file)
  assert.equal(progress.journal.previous,previous)
  assert.equal(stage.staged,true)
  assert.deepEqual(stage.events,[])
  storage.setItem('copy',file)
  // The inactive file exists, but its publication was interrupted.
  const read=async(input,available=1,published=JSON.parse(storage.getItem('marker')))=>readBackup(new Blob([storage.getItem('copy')]),()=>true,{
    previous:storage.getItem('original'),baseFile:storage.getItem('base'),
    published,frame:{mode:'local',input,context:{...context,available}}
  })
  const restored=await read(seven,0)
  assert.equal(restored.ledger.ok,true,restored.ledger.reason)
  assert.equal(restored.ledger.migrationPending,true)
  assert.equal(restored.ledger.receipt.seq,7)
  assert.deepEqual(active(restored.ledger.next).receipts,seven.receipts)
  assert.deepEqual(restored.ledger.events,[])
  assert.equal(restored.ledger.migrationLog.length,1)
  const [entry]=restored.ledger.migrationLog
  assert.deepEqual([entry.fromRevision,entry.fromSeq,entry.toSeq,entry.last],[6,7,8,eight.receipts[0]])
  assert.equal((await read(eight,0)).ledger.reason,'storage_full')
  const entity=context.base.shared.entity
  async function restart(candidate,visits){
    const saved=candidate.saved
    const start={...chooseSpawn(world,0,saved.p),seed}
    const game=new Game(start,{mode:'explore',nonce:0,saved:structuredClone(saved)})
    game.integrate(new Land(world).generate(...start.p.map(tile),0,'explore','coarse',0))
    game.readyAtSpawn(true)
    const id=runId(game)
    assert.equal(id,context.lead)
    assert.equal(game.partner.id,entity)
    assert.ok(await saveLocal({game,records:new Records(null,storage)},game))
    const next=new Records(null,storage)
    const reopened=await readCheckpoint(next,(await next.list(id))[0])
    assert.equal(reopened.saved.partner.id,entity)
    assert.equal(reopened.saved.cache[entity].beans,context.base.shared.count+1)
    assert.equal(reopened.saved.bag.beans,saved.bag.beans)
    assert.equal((reopened.saved.fieldNotes??[]).length,visits)
    retain?.(Array.from({length:storage.length},(_,i)=>{
      const key=storage.key(i)
      return [key,storage.getItem(key)]
    }))
  }
  await restart(restored,0)
  const retry=await read(eight)
  assert.equal(retry.ledger.staged,true)
  assert.deepEqual(retry.ledger.next,progress.checkpoint)
  assert.equal(retry.saved,undefined)
  // Verify the inactive native file before publishing the new marker.
  const next=marker(retry.ledger.next,visit)
  const rejected=await read(eight,0,{...next,digest:digest(cargo)})
  assert.equal(rejected.ledger.reason,'native_conflict')
  assert.equal(rejected.saved,undefined)
  const verified=await read(eight,0,next)
  assert.equal(verified.ledger.staged,false)
  assert.equal(verified.saved.fieldNotes.length,1)
  storage.setItem('marker',JSON.stringify(next))
  const later=await read(seven,0)
  assert.equal(later.ledger.receipt.seq,7)
  assert.equal(active(later.ledger.next).seq,8)
  assert.equal(later.ledger.migrationPending,false)
  assert.deepEqual(later.ledger.migrationLog,restored.ledger.migrationLog)
  assert.deepEqual(active(later.ledger.next).receipts,[...seven.receipts,...eight.receipts])
  await restart(later,1)
  const replay=await read(eight,0)
  assert.deepEqual(replay.ledger.events,[])
  assert.deepEqual(replay.ledger.migrationLog,later.ledger.migrationLog)
  assert.equal(replay.ledger.staged,false)
  for(const schema of [0,2]){
    const unsupported=await read({...eight,schema})
    assert.equal(unsupported.saved,undefined)
    assert.equal(unsupported.ledger.reason,'unknown_schema')
    assert.equal(unsupported.ledger.receipt.recovery,'open_pinned_version')
  }
  assert.equal(storage.getItem('original'),previous)
  assert.equal(storage.getItem('copy'),file)
  assert.equal((await read(eight,0,{...next,inventory:[]})).ledger.reason,'invalid_frame')
  storage.setItem('original',previous+' ')
  assert.equal((await read(seven)).saved,undefined)
  storage.setItem('original',previous)
  const changed=structuredClone(progress)
  changed.journal.log[0].toSeq=9
  storage.setItem('copy',await saveWorld(world,{progress:changed}))
  const denied=await read(seven)
  assert.equal(denied.saved,undefined)
  assert.equal(denied.ledger.reason,'checkpoint_conflict')
  assert.equal(storage.getItem('original'),previous)
  storage.clear()
  return {seed,entity,original:digest(previous),file:digest(file),entry,
    retained:restored.ledger.receipt,committed:replay.ledger.receipt,denial:denied.ledger.reason}
}

// Rebuild the storage area in a fresh process. Only the bytes and the
// originating command inputs cross this boundary. No live game is shared.
export async function reopenJournal(row,storage){
  const {seed,seven,eight,context,profiles}=row
  const sequences=[]
  let retry,log
  assert.equal(profiles.length,2)
  for(const image of profiles){
    assert.equal(storage.length,0)
    for(const [key,text] of image)storage.setItem(key,text)
    const records=new Records(null,storage)
    const profile=await readCheckpoint(records,(await records.list(context.lead))[0])
    const published=JSON.parse(storage.getItem('marker'))
    const load=(input,available=0)=>readBackup(new Blob([storage.getItem('copy')]),()=>true,{
      previous:storage.getItem('original'),baseFile:storage.getItem('base'),published,
      frame:{mode:'local',input,context:{...context,available}}
    })
    const {saved,ledger}=await load(seven)
    assert.equal(ledger.ok,true,ledger.reason)
    assert.deepEqual(ledger.events,[])
    assert.equal(ledger.receipt.seq,7)
    const slot=active(ledger.next)
    sequences.push(slot.seq)
    assert.equal(saved.seed,seed)
    const entity=context.base.shared.entity
    assert.equal(profile.saved.partner.id,entity)
    assert.deepEqual(profile.saved.cache[entity],saved.cache[entity])
    assert.equal(profile.saved.bag.beans,saved.bag.beans)
    assert.deepEqual(profile.saved.fieldNotes??[],saved.fieldNotes??[])
    if(!retry){
      assert.equal(ledger.migrationPending,true)
      assert.deepEqual(slot.receipts,seven.receipts)
      log=ledger.migrationLog
      const pending=await load(eight,1)
      assert.equal(pending.ledger.staged,true)
      assert.equal(pending.saved,undefined)
      retry=pending.ledger.next
    }else{
      assert.equal(ledger.migrationPending,false)
      assert.deepEqual(ledger.next,retry)
      assert.deepEqual(ledger.migrationLog,log)
      const repeat=await load(eight)
      assert.equal(repeat.ledger.staged,false)
      assert.deepEqual(repeat.ledger.events,[])
      assert.deepEqual(slot.receipts,[...seven.receipts,...eight.receipts])
    }
    for(const [key,text] of image)assert.equal(storage.getItem(key),text)
    storage.clear()
  }
  return {seed,sequences,log:log.map(entry=>[entry.fromSeq,entry.toSeq])}
}
