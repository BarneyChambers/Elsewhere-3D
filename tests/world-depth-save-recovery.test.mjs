import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createWorld} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {shareViewLink,readViewSeed,viewWorldKey} from '../Elsewhere/app/view-link.js'
import {fromSeedToken} from '../Elsewhere/src/world-depth/seed.js'
import {readLocation} from '../src/location.js'
import {requireGameWorld,exportRun} from '../src/saves.js'
import {importOptions,readBackup,backupBody} from '../src/run-session.js'
import {validWorldRequest} from '../src/worker-contract.js'
import {chooseSpawn} from '../src/spawn.js'
import {Game} from '../src/game.js'
import {writeNote,recallNote} from '../src/field-log.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {inspect} from '../src/inspection.js'

import {recordedLink,replaySurvey} from './survey-replay.mjs'

const fixture=new URL('./fixtures/world-depth-roundtrip.json',import.meta.url)
const archive=()=>JSON.parse(readFileSync(fixture,'utf8'))
const load=()=>replaySurvey(archive())
const digest=text=>createHash('sha256').update(text).digest('hex')
const group=values=>digest(values.join('\n'))
const active=()=>true
const options={cacheScale:.05}

// Each pin and playable backup is an original native save. Check the source
// vertex independently of the safe survivor position the game selected.
function point(world,row){
  const chunk=world.chunk(-1,0,16)
  const feature=chunk.features.find(item=>item.id===row.feature)
  assert.ok(feature,row.id)
  const p=feature.p[row.vertex].slice(0,2)
  assert.equal(fromSeedToken(chunk.id.split('/')[2]),world.seed)
  return {id:chunk.id,point:p}
}
function share(seed,camera){
  const key=viewWorldKey(seed,GENERATOR_ID)
  const url=shareViewLink('',{seed,...camera})
  assert.equal(readViewSeed(url.slice(1),key),seed)
  const parsed=readLocation(url)
  assert.deepEqual(parsed,{seed,point:[camera.x,camera.y]})
  return {url,parsed}
}
function start(world,p){
  const seed=world.seed,generator=world.generatorId,planKey=viewWorldKey(seed,generator)
  assert.equal(validWorldRequest({id:1,op:'start',seed,point:p,planKey,generator,nonce:0}),true)
  return {...chooseSpawn(world,0,p),seed,generator,planKey}
}

async function create(row){
  const seed=String.fromCharCode(...row.units)
  const world=createWorld(seed,options)
  const objective=point(world,row)
  const [x,y]=objective.point
  const {url,parsed}=share(world.seed,{x,y,z:16})
  const spawn=start(world,parsed.point)
  assert.deepEqual(spawn.p,objective.point)
  const game=new Game(spawn,{mode:'explore',nonce:0})
  const snapshot=JSON.parse(JSON.stringify(game.snapshot()))
  const fresh=await exportRun({...snapshot,planKey:spawn.planKey,objective})
  assert.equal(fresh,JSON.stringify(row.pin),row.id+' map export')
  return recordedLink(url)
}

async function resume(row){
  const seed=String.fromCharCode(...row.units)
  const archive=JSON.stringify(row.pin),backup=JSON.stringify(row.backup)
  const opened=await restoreWorld(archive,options)
  const {world,camera,progress}=opened
  assert.equal(world.generatorId,GENERATOR_ID)
  assert.equal(world.seed,seed)
  assert.equal(progress.planKey,viewWorldKey(seed,GENERATOR_ID))
  assert.equal(importOptions(await readWorldSave(archive)).saved.seed,seed)
  assert.equal(await saveWorld(world,opened),archive)
  const objective=point(world,row)
  assert.deepEqual(objective,progress.objective)
  const {url,parsed}=share(seed,camera)
  assert.deepEqual(start(world,parsed.point).p,objective.point)
  const restored=await readBackup(new Blob([backup]),active)
  assert.equal(restored.problem,undefined)
  assert.equal(restored.seed,seed)
  assert.equal(await readBackup(new Blob([backup]),()=>false),undefined)
  const {saved}=restored
  assert.equal(saved.seed,seed)
  const game=new Game(start(world,saved.p),{mode:saved.mode,nonce:saved.nonce,saved:structuredClone(saved)})
  const land=new Land(world)
  const sector=land.generate(tile(saved.p[0]),tile(saved.p[1]),0,saved.mode,'coarse',saved.nonce)
  assert.equal(sector.key,row.sector)
  game.integrate(sector)
  game.readyAtSpawn(true)
  const checked=inspect(world,game.p,land)
  assert.equal(checked.seed,seed)
  assert.deepEqual(checked.p,saved.p)
  assert.equal(game.health,saved.health)
  assert.equal(await backupBody({game},null,active),backup,row.id+' survivor retry')
  // Continue playing on the reopened sector. Record the original surveyed
  // vertex, which can differ from the safe landing chosen by the game.
  const prior=structuredClone(game.fieldNotes??[])
  const text='Return to '+row.id
  assert(writeNote(game,'Trail',text,undefined,objective.point),row.id)
  const continued=await backupBody({game},null,active)
  assert.notEqual(continued,backup)
  const again=await readBackup(new Blob([continued]),active)
  assert.equal(again.problem,undefined)
  assert.equal(again.seed,seed)
  const next=new Game(start(world,again.saved.p),{
    mode:again.saved.mode,nonce:again.saved.nonce,saved:structuredClone(again.saved)
  })
  const regenerated=new Land(world)
  const fresh=regenerated.generate(tile(next.p[0]),tile(next.p[1]),0,next.mode,'coarse',next.nonce)
  assert.equal(fresh.key,row.sector)
  next.integrate(fresh)
  next.readyAtSpawn(true)
  assert.deepEqual(next.p,saved.p)
  assert.deepEqual(next.fieldNotes,[...prior,{kind:'Trail',text,p:objective.point}])
  assert.equal(await backupBody({game:next},null,active),continued,row.id+' continued retry')
  assert(recallNote(next,prior.length))
  assert.deepEqual(next.marker,objective.point)
  assert.notEqual(next.marker,next.fieldNotes.at(-1).p)
  assert.deepEqual(next.p,saved.p)
  // Import the player's own new checkpoint and open the map from its
  // actual saved pin. This must survive UTF-16 isolation and flight-safe
  // spawn adjustments without subtly changing the original survey target.
  const selected=await backupBody({game:next},null,active)
  const pinned=await readBackup(new Blob([selected]),active)
  assert.equal(pinned.seed,seed)
  assert.deepEqual(pinned.saved.marker,objective.point)
  assert.deepEqual(pinned.saved.p,saved.p)
  const [x,y]=pinned.saved.marker
  const shared=share(pinned.saved.seed,{x,y,z:16})
  assert.deepEqual(shared.parsed.point,objective.point)
  assert.equal(shared.url,share(seed,{x:objective.point[0],y:objective.point[1],z:16}).url)
  assert.deepEqual(pinned.saved.fieldNotes,next.fieldNotes)
  assert.equal(JSON.stringify(row.backup),backup)
  return recordedLink(url)
}

async function rejectStage(document){
  const raw=JSON.stringify(document)
  const restored=await restoreWorld(raw,options)
  const {world,progress}=restored
  assert.equal(world.seed,document.world.seed)
  assert.equal(world.lakeStage,document.world.lakeStage)
  assert.equal(world.chunk(-1,0,16).id,progress.objective)
  assert.equal(await saveWorld(world,restored),raw)
  const decoded=await readWorldSave(raw)
  const reason={message:'Open this lake stage in Elsewhere. The 3D game requires the current water level.'}
  assert.throws(()=>requireGameWorld(decoded),reason)
  assert.throws(()=>importOptions(decoded),reason)
  await assert.rejects(readBackup(new Blob([raw]),active),reason)
}

test('the 80-unit export retains its checksum and rejects a single-unit change',async()=>{
  const {worlds,stages,previous}=archive()
  const documents=[...worlds.flatMap(row=>[row.pin,row.backup]),...stages,previous]
  assert.equal(group(documents.map(doc=>JSON.stringify(doc))),
    '5b5b14d6fa940d02d8a7f6048ecf0aa4c861e685090080b7ff3b5477335f3f02')
  const {pin}=worlds.find(row=>row.id==='CP13')
  const raw=JSON.stringify(pin)
  assert.equal(Buffer.byteLength(raw),3114)
  assert.equal(digest(raw),'4b8226a90a16103d53e8df4b133b15d57a4dcf271b7f27a8f15e0ea23b49ad0c')
  await assert.rejects(readWorldSave(raw),{code:'DIFFERENT_GENERATOR'})
  const current=load().worlds.find(row=>row.id==='CP13').pin
  assert.equal((await readWorldSave(JSON.stringify(current))).seed,'A'.repeat(80))
  current.world.seed='A'.repeat(79)+'B'
  await assert.rejects(restoreWorld(JSON.stringify(current),options),{code:'DAMAGED_SAVE'})
  pin.world.seed='A'.repeat(79)+'B'
  await assert.rejects(restoreWorld(JSON.stringify(pin),options),{code:'DAMAGED_SAVE'})
  await assert.rejects(restoreWorld(JSON.stringify(previous),options),{code:'DIFFERENT_GENERATOR'})
})

test('public links and backups preserve each world through a reverse-order return, a new note and another reload',async t=>{
  const created=[],reopened=[]
  const {worlds}=load()
  assert.equal(worlds.length,22)
  assert.equal(new Set(worlds.map(row=>String.fromCharCode(...row.units))).size,22)
  for(const row of worlds)created.push(await create(row))
  for(const row of load().worlds.reverse())reopened.push(await resume(row))
  // Independent byte sequences for the first share and the reopened camera.
  assert.equal(group(created),'2ba6752223ff4addb11646f96416dbdb9b3dc44e04e61f72cc08b8b8ac1ab5b0')
  assert.equal(group(reopened),'3b24ab65698af51da16346fd69415f523432e0dfd9628adc33351f554624cd44')
  t.diagnostic(JSON.stringify({created:created.length,reopened:reopened.length,continued:reopened.length,
    firstLinks:group(created),recoveredLinks:group(reopened)}))
})

test('six checksummed alternate lake stages reopen in the atlas and refuse game import',async()=>{
  const {stages}=load()
  assert.equal(stages.length,6)
  for(const document of stages.reverse())await rejectStage(document)
})
