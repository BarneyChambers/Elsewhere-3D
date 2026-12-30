import test from 'node:test'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {tile} from '../src/geo.js'
import {speak} from '../src/company.js'
import {writeNote,recallNote} from '../src/field-log.js'
import {gameFormat,runId} from '../src/saves.js'
import {backupBody,copyStart,readBackup} from '../src/run-session.js'
import {restoreLedger} from '../src/world-depth/save/contract.js'

const current=()=>true
const digest=text=>createHash('sha256').update(text).digest('hex')
const active=state=>state.slots[state.active]
const wire=data=>JSON.parse(JSON.stringify(data))
const read=(file,source)=>readBackup(new Blob([file]),current,source)
const archive=(world,checkpoint,copies)=>saveWorld(world,{progress:{checkpoint,copies}})
const published=(state,text)=>({active:state.active,slot:wire(active(state)),digest:digest(text)})

function open(world,settings){
  const start={...chooseSpawn(world,0,settings.saved?.p),seed:world.seed}
  const game=new Game(start,settings)
  game.integrate(new Land(world).generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce))
  game.readyAtSpawn(!!settings.saved)
  return game
}

// The host and the file reader share a real native origin. Only the normal
// transfer and journal commands change the game. Never apply the delta again.
async function profile(seed){
  const world=new World(seed,{cacheScale:.06})
  const game=open(world,{mode:'explore',nonce:0,testKit:false})
  const crew=game.partner
  game.p=crew.p.slice()
  game.y=crew.y
  assert(speak(game,'join'))
  let pack
  game.onPanel=(id,data)=>{if(id==='loot')pack=data}
  speak(game,'packs')
  assert(pack.companion&&pack.storage&&pack.id===crew.id)
  const backup=()=>backupBody({game},null,current)
  const baseFile=await backup()
  const {saved}=await read(baseFile)
  const lead=runId(saved)
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role='crew-pack',entity=pack.id
  const pair={game:gameFormat,generator:GENERATOR_ID,atlas:GENERATOR_ID,pin:GENERATOR_ID}
  const at=[crew.p[0],crew.y,crew.p[1]]
  const plan={key,seed,version:1,bindings:[{role,id:entity,siteId:crew.id,at,slot:0,level:0}]}
  const resolved=resolveRole({planKey:key},{schema:1,planKey:key,entity,role,level:0,slot:0},{plan,pair,lookup})
  assert.equal(resolved.ok,true,resolved.reason)
  const {siteId,schema,planKey}=resolved.receipt
  const binding={siteId,schema,planKey,role,entity}
  const count=saved.cache[entity].beans
  const base={schema,world:key,seq:6,shared:{role,entity,siteId,cargo:'beans',count},
    progress:{lead,companion:crew.id,visits:0}}
  const baseDigest=digest(baseFile)
  const context={generator:GENERATOR_ID,baseDigest,lead,binding,base,available:1}
  const state={active:0,slots:[{...base,baseDigest,lead,changes:[],receipts:[]},null],migrations:[]}
  function change(seq,kind,subject,amount){
    const id=JSON.stringify([lead,entity,seq])
    return {schema,world:key,baseDigest,lead,seq,receipts:[id],
      changes:[{id,schema,seq,kind,subject,target:entity,lead,amount}]}
  }
  assert.equal(game.transfer(pack,'beans',1,true,true),1)
  const seven=change(7,'cargo.add','beans',game.cache[entity].beans-count)
  const cargo=await backup()
  assert(writeNote(game,'Trail','Met '+crew.name,undefined,crew.p))
  const eight=change(8,'lead.visit',crew.id,game.fieldNotes.length-(saved.fieldNotes?.length??0))
  const visit=await backup()
  return {world,baseFile,saved,cargo,visit,state,context,seven,eight}
}

async function verify(run,foreign){
  const {world,baseFile,saved,cargo,visit,state,context,seven,eight}=run
  const {seed}=world
  const entity=context.base.shared.entity
  const submit=(checkpoint,input,mode='host')=>{
    if(mode!=='host')return {mode,input,context}
    const result=wire(restoreLedger(checkpoint,input,context))
    // Model the selected native bytes even for a delayed earlier receipt.
    result.nativeDigest=digest(active(result.next).seq===seven.seq?cargo:visit)
    return {mode,input,context,result}
  }
  const storage=(checkpoint,text,frame)=>({baseFile,frame,published:published(checkpoint,text)})
  const first=await archive(world,state,[baseFile,null])
  const start=storage(state,baseFile,submit(state,seven))
  const staged=await read(first,start)
  assert.equal(staged.ledger.ok,true,staged.ledger.reason)
  assert.equal(staged.ledger.staged,true)
  assert.equal(staged.saved,undefined)
  const accepted=staged.ledger.next
  assert.deepEqual(accepted,start.frame.result.next)
  assert.deepEqual(active(accepted).receipts,seven.receipts)
  assert.equal(active(accepted).shared.count,saved.cache[entity].beans+1)
  assert.deepEqual(staged.ledger.events,[])

  // Storage publishes seven, then persists the eighth native file and
  // record but loses the marker update. The other profile must open seven.
  const next=restoreLedger(accepted,eight,context)
  assert(next.ok)
  const interrupted={...next.next,active:accepted.active}
  const copies=[visit,cargo]
  const file=await archive(world,interrupted,copies)
  const recorded=storage(accepted,cargo,submit(interrupted,seven,'local'))
  const original=wire(recorded)
  const result=await read(file,recorded)
  assert.deepEqual(result.ledger.receipt,staged.ledger.receipt)
  assert.deepEqual(result.ledger.next,interrupted)
  assert.equal(result.ledger.staged,false)
  assert.equal(result.ledger.published,accepted.active)
  assert.deepEqual(result.saved,(await readWorldSave(cargo)).progress)
  const copy=copyStart(result.saved,false)
  assert.notEqual(runId(copy.saved),context.lead)
  // The simulation worker receives a structured clone of the launch data.
  const restored=open(world,structuredClone(copy))
  assert.equal(restored.cache[entity].beans,saved.cache[entity].beans+1)
  assert.equal(restored.partner.id,entity)
  assert.deepEqual(restored.fieldNotes??[],saved.fieldNotes??[])
  assert.deepEqual(recorded,original)
  const retry=await read(file,storage(accepted,cargo,submit(interrupted,eight)))
  assert.deepEqual(retry.ledger.next,next.next)
  assert.equal(retry.saved,undefined)
  const complete=await archive(world,next.next,copies)
  const delayed=storage(next.next,visit,submit(next.next,seven))
  const later=await read(complete,delayed)
  assert.equal(later.ledger.receipt.seq,7)
  assert.equal(active(later.ledger.next).seq,8)
  assert.deepEqual(later.saved,(await readWorldSave(visit)).progress)
  const resumed=open(world,structuredClone(copyStart(later.saved,false)))
  assert(recallNote(resumed,0))
  assert.deepEqual(resumed.marker,saved.partner.p)
  assert.equal(resumed.cache[entity].beans,restored.cache[entity].beans)

  async function blocked(text,source,reason){
    const before=source&&wire(source)
    const denied=await read(text,source)
    assert.equal(denied.saved,undefined)
    assert.equal(denied.ledger.ok,false)
    assert.equal(denied.ledger.reason,reason)
    assert.deepEqual(denied.ledger.events,[])
    assert(denied.problem.includes('original'))
    assert.deepEqual(source,before)
    return denied.ledger.receipt
  }
  await blocked(file,undefined,'missing_provider')
  await blocked(baseFile,recorded,'invalid_archive')
  const mismatch=wire(recorded)
  mismatch.published.slot.receipts[0]+='-changed'
  await blocked(file,mismatch,'checkpoint_conflict')
  const owner=wire(recorded)
  owner.frame.context.lead=foreign.context.lead
  await blocked(file,owner,'wrong_lead')
  const noSpace=wire(start)
  noSpace.frame.context.available=0
  await blocked(first,noSpace,'storage_full')
  const stale=wire(delayed)
  stale.frame.result=start.frame.result
  await blocked(complete,stale,'result_mismatch')
  const missing=wire(delayed)
  delete missing.frame.result
  await blocked(complete,missing,'invalid_frame')
  const replaced=wire(delayed)
  active(replaced.frame.result.next).shared.count++
  await blocked(complete,replaced,'result_mismatch')
  const gap=wire(eight)
  gap.seq=gap.changes[0].seq=9
  for(const [input,reason] of [[gap,'sequence_gap'],[{...seven,schema:3},'unknown_schema'],[foreign.seven,'foreign_world']]){
    const receipt=await blocked(file,storage(accepted,cargo,submit(interrupted,input,'local')),reason)
    assert.equal(receipt.recovery,'open_pinned_version')
    assert.equal(receipt.alternative,'migrate_explicit_copy')
    if(input===gap)assert.equal(receipt.accepted,7)
  }
  await blocked(file,{...recorded,baseFile:foreign.baseFile},'invalid_base')
  await blocked(file,{...recorded,baseFile:cargo},'base_mismatch')
  await blocked(file,{...recorded,published:published(next.next,visit)},'checkpoint_conflict')
  await blocked(await archive(world,interrupted,[visit,visit]),recorded,'native_conflict')
  const corrupt=wire(interrupted)
  active(corrupt).shared.count++
  const recovery=await blocked(await archive(world,corrupt,copies),recorded,'corrupt_snapshot')
  assert.equal(recovery.recovery,'inspect_retained_copy')
  assert.equal(recovery.slot,next.next.active)
  assert.deepEqual((await read(file,recorded)).saved,result.saved)
  assert.deepEqual((await read(baseFile)).saved,saved)
  assert.equal(digest(baseFile),context.baseDigest)
  assert.equal(await readBackup(new Blob([file]),()=>false,recorded),undefined)
  let check=0
  assert.equal(await readBackup(new Blob([file]),()=>++check<3,recorded),undefined)
  return {seed,lead:context.lead,entity,through:result.ledger.receipt,resumed:active(later.ledger.next).seq}
}

test('native ledger backups respect the published slot across a second profile and a delayed host reply',async()=>{
  const a=await profile('0'),b=await profile('00')
  await verify(b,a)
  await verify(a,b)
})

test('crew journals survive quota, publication cuts and a fresh process in reverse seed order',async()=>{
  const rows=[]
  for(const seed of ['0','00']){
    const {baseFile,cargo,visit,state,context,seven,eight}=await profile(seed)
    rows.push({seed,baseFile,cargo,visit,state,context,seven,eight})
  }
  const fixture=fileURLToPath(new URL('./fixtures/save-boundaries/isolated.mjs',import.meta.url))
  function isolated(input,...args){
    const result=spawnSync(process.execPath,['--experimental-webstorage',fixture,...args],
      {input:JSON.stringify(input),encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024})
    assert.equal(result.status,0,result.stderr)
    return JSON.parse(result.stdout)
  }
  const profiles=isolated(rows)
  assert.deepEqual(profiles.map(row=>row.seed),['0','00'])
  assert.deepEqual(isolated(profiles.reverse(),'reopen'),[
    {seed:'00',sequences:[7,8],log:[[7,8]]},
    {seed:'0',sequences:[7,8],log:[[7,8]]}
  ])
})

import {bindRestoreLedger} from '../src/world-depth/save/client/bind.js'

test('a missing lead or interrupted base digest cannot select a replacement save',()=>{
  const state=Object.freeze({active:0})
  const base={seed:'00',lead:'guest',baseDigest:'a'.repeat(64)}
  for(const anchor of [{...base,lead:''},{...base,baseDigest:base.baseDigest.slice(0,63)},
    {...base,baseDigest:'x'.repeat(64)}]){
    const reply=bindRestoreLedger(state,null,anchor)
    assert.equal(reply.ok,false)
    assert.equal(reply.reason,'missing_base')
    assert.equal(reply.next,state)
    assert.equal(reply.published,null)
    assert.equal(reply.receipt.recovery,'preserve_original')
    assert.deepEqual(reply.events,[])
  }
})
