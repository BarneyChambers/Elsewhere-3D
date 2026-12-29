import assert from 'node:assert/strict'
import {serialize,deserialize} from 'node:v8'
import {createHash} from 'node:crypto'
import {World} from '../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../Elsewhere/src/revision.js'
import {Game} from '../../../src/game.js'
import {Land} from '../../../src/tiles.js'
import {tile} from '../../../src/geo.js'
import {chooseSpawn} from '../../../src/spawn.js'
import {mapChanged,exportRun,runId} from '../../../src/saves.js'
import {copyStart,readBackup,readCheckpoint,saveLocal} from '../../../src/run-session.js'
import {checkMapCopy} from '../../../src/recovery.js'
import {writeNote,recallNote} from '../../../src/field-log.js'
import legacy from './legacy.json' with {type:'json'}

const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const comparable=s=>JSON.parse(JSON.stringify({...s,savedAt:undefined}))
const dump=({db,local})=>serialize([db.data,local.data])
const read=async(records,id)=>{
  const [entry]=await records.list(id)
  return entry&&readCheckpoint(records,entry)
}
const reopen=(storage,bytes)=>{
  const fresh=storage()
  const [database,checkpoint]=deserialize(bytes)
  fresh.db.data=database
  fresh.local.data=checkpoint
  return fresh
}

// Hydrate the earlier game's exact synchronous record. A differently pinned
// portable file must fail. Only the explicit copy receives a current slot.
export async function migrate(storage,seed){
  const row=legacy.rows.find(r=>r.seed===seed)
  const {key,raw,text}=row,original=JSON.parse(raw).state
  const id=runId(original),f=storage()
  f.local.setItem(key,raw)
  const before=dump(f)
  const old=await read(f.records,id)
  assert.ok(old.changed&&mapChanged(old.saved))
  assert.equal(original.partner.joined,true)
  assert.equal(original.partner.follow,true)
  assert.equal(old.saved.savedGenerator,'347f57073d8d1af3e48d064e0d8a59be1cb1ca8d06120e215076c7aa0887b5f3')
  assert.throws(()=>exportRun(old.saved),/matching game version/)
  await assert.rejects(readBackup(new Blob([text]),()=>true),{code:'DIFFERENT_GENERATOR'})
  assert.deepEqual(dump(f),before)
  const world=new World(seed,{cacheScale:.06})
  const options=copyStart(old.saved)
  assert.ok(options.mapCopy)
  assert.notEqual(id,runId(options.saved))
  const land=new Land(world)
  function enter(settings){
    const start={...chooseSpawn(world,settings.nonce,settings.saved.p),seed}
    const g=new Game(start,structuredClone(settings))
    g.integrate(land.generate(...start.p.map(tile),0,g.mode,'coarse',g.nonce))
    g.readyAtSpawn(true)
    if(settings.mapCopy)checkMapCopy(g,settings.mapCopy)
    assert.equal(g.partner.id,original.partner.id)
    assert.equal(g.partner.name,original.partner.name)
    for(const field of ['joined','follow','settled','health','outfit'])
      assert.equal(g.partner[field],original.partner[field],field)
    assert.deepEqual(g.cache[g.partner.id],original.cache[original.partner.id])
    assert.deepEqual(g.bag,original.bag)
    return g
  }
  const g=enter(options)
  assert.deepEqual(old.saved,original)
  assert.equal(f.local.getItem(key),raw)
  return {row,original,id,game:g,bytes:before,enter}
}

async function cuts(storage,source,game,row,initial,retain){
  const id=runId(game)
  async function run(at=-1){
    const f=reopen(storage,source)
    const [entry]=await f.records.list(id)
    const release=f.records.hold(entry??{id},()=>{})
    if(entry)f.records.last=entry.at
    const trace=[]
    let interrupted
    f.db.cut=f.local.cut=(when,op,key)=>{
      if(interrupted)throw Error('Writer stopped')
      trace.push([when,op,Array.isArray(key)?'previous':key===undefined?'marker':'current'])
      if(trace.length!==at)return
      // Capture only durable bytes. Never serialise the transaction's
      // private maps. An interrupted catalogue cannot publish half a head.
      interrupted=dump(f)
      if(when!=='after'||op!=='transaction.commit')throw Error('Writer stopped')
    }
    const app={game,records:f.records}
    const ok=await saveLocal(app,game)
    release()
    if(at<0)assert.equal(ok,true)
    else assert.ok(interrupted)
    return {bytes:interrupted??dump(f),trace,saved:app.saved}
  }
  const complete=await run(),evidence=[]
  assert.deepEqual(complete.trace.map(([,op])=>op),[
    'checkpoint.setItem','checkpoint.setItem',...(initial?['runs.delete','runs.delete']:['runs.put','runs.put']),
    'runs.put','runs.put','catalogue.put','catalogue.put','transaction.commit','transaction.commit'])
  assert.equal(complete.trace[2][2],'previous')
  const previous=await read(reopen(storage,source).records,id)
  for(let index=0;index<complete.trace.length;index++){
    const {bytes,trace}=await run(index+1)
    assert.deepEqual(trace,complete.trace.slice(0,index+1))
    const recovered=reopen(storage,bytes)
    const selected=await read(recovered.records,id)
    const expected=index===0?previous?.saved:complete.saved
    if(expected){
      assert.deepEqual(comparable(selected.saved),comparable(expected))
      assert.equal(selected.saved.savedGenerator,GENERATOR_ID)
    }else assert.equal(selected,undefined)
    const old=await read(recovered.records,runId(JSON.parse(row.raw).state))
    assert.ok(old.changed)
    assert.equal(recovered.local.getItem(row.key),row.raw)
    const head=recovered.db.run(id)
    if(index===complete.trace.length-1)assert.deepEqual(comparable(head),comparable(complete.saved))
    else assert.deepEqual(head,previous?.saved)
    // Retry only the storage write. Never recruit again or transfer beans again.
    const retry=reopen(storage,bytes)
    retry.records.last=selected?.saved.savedAt??0
    assert.ok(await saveLocal({game,records:retry.records},game))
    const after=await read(retry.restart(),id)
    assert.deepEqual(comparable(after.saved),comparable(complete.saved))
    const sha=hash(bytes)
    retain?.(sha,bytes)
    evidence.push({cut:trace.at(-1),sha,catalogue:!!head,copy:!!selected,
      visits:selected?.saved.fieldNotes?.length??0,retry:after.saved.fieldNotes?.length??0})
  }
  return {bytes:complete.bytes,evidence,saved:complete.saved}
}

export async function observeRecovery(storage,seed,retain){
  const {game,bytes,row,original,enter}=await migrate(storage,seed)
  const first=await cuts(storage,bytes,game,row,true,retain)
  assert.ok(writeNote(game,'Trail','Crew checkpoint',undefined,game.partner.p))
  const second=await cuts(storage,first.bytes,game,row,false,retain)
  const saved=(await read(reopen(storage,second.bytes).records,runId(game))).saved
  const text=await exportRun(saved)
  const copy=(await readBackup(new Blob([text]),()=>true)).saved
  const resumed=enter(copyStart(copy))
  assert.equal(resumed.fieldNotes.length,1)
  assert.ok(recallNote(resumed,0))
  assert.deepEqual(resumed.marker,game.partner.p)
  const actor=original.partner.id
  return {seed,from:original.savedGenerator,to:saved.savedGenerator,actor,cargo:resumed.cache[actor],
    joined:resumed.partner.joined,following:resumed.partner.follow,
    prior:hash(row.raw),portable:hash(row.text),first:first.evidence,second:second.evidence}
}
