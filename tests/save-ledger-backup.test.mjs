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
import {releaseRestoreLedger} from '../src/world-depth/save/client/release.js'
import {progressRestoreLedger as progress} from '../src/world-depth/save/client/progress.js'
import {fallbackRestoreLedger as report} from '../src/world-depth/save/client/fallback.js'
import examples from '../src/world-depth/save/examples.json' with {type:'json'}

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

// The local session owns request identity. Only the host result is wire data.
function issue(state,reader,{mode,input,context}){
  return Object.freeze({reader,slot:active(state),mode,input,context})
}

// A listener can publish eight while the request still acknowledges seven.
// The report must use the reconciled publication and stop on profile exit.
function checkListener(cut,complete,{input,context},anchor){
  const owner=releaseRestoreLedger()
  let notify,removed=0
  const updates=[]
  const handle=owner.attach('copy',cut,input,context,
    receive=>{notify=receive;return ()=>{removed++}},
    (profile,result)=>{
      const frame={mode:'local',input,context}
      const view=compareReports(result.next,frame,anchor)
      updates.push([profile,view.shared.seq,view.receipt.seq,view.owner.visits])
    })
  assert.equal(handle.ok,true)
  const reply=wire(restoreLedger(complete,input,context))
  assert.equal(notify(complete,input,reply).ok,true)
  assert.equal(notify(complete,input,reply).ok,true)
  assert.equal(notify(cut,input,wire(restoreLedger(cut,input,context))).ok,true)
  assert.equal(handle.exit(),true)
  assert.equal(removed,1)
  assert.equal(notify(complete,input,reply),false)
  assert.deepEqual(updates,[['copy',8,7,1]])
}

// Contract boundary only. Native backups in this test start at six.
function checkWideSequence(base,envelope,source,anchor){
  const [state,input,context]=wire([base,envelope,source])
  const last='18446744073709551615'
  active(state).seq=context.base.seq='18446744073709551614'
  input.seq=input.changes[0].seq=last
  input.receipts[0]=input.changes[0].id=JSON.stringify([anchor.lead,input.changes[0].target,last])
  const frame={mode:'local',input,context}
  const staged=compareReports(state,frame,anchor)
  assert.equal(staged.shared.seq,'18446744073709551614')
  assert.equal(staged.receipt.seq,last)
  const complete=wire(restoreLedger(state,input,context).next)
  assert.equal(compareReports(complete,frame,anchor).shared.seq,last)
  const request=issue(complete,anchor,frame)
  const resolved=progress(complete,request,anchor,{request})
  assert.equal(resolved.status,'resolved')
  assert.equal(resolved.shared.seq,last)
}

function compareReports(state,frame,anchor){
  const full=report(state,frame,anchor,anchor,1)
  const low=report(state,frame,anchor,anchor,0)
  if(!full.ok){
    assert.deepEqual(full,low)
    assert.equal(full.shared,null)
    assert.equal(full.owner,null)
    assert.equal(full.sourceId,undefined)
    return full
  }
  const {detail,rows,...facts}=full
  assert.equal(detail,'full')
  assert.equal(low.detail,'condensed')
  assert.deepEqual(low,{...facts,detail:'condensed'})
  assert.deepEqual(rows.map(row=>row.value),[low.shared.seq,low.receipt.seq,low.owner.visits,low.shared.schema].map(String))
  assert.equal(low.sourceId,anchor.baseDigest)
  assert.ok(JSON.stringify(low).length<JSON.stringify(full).length)
  assert.equal(JSON.stringify(low).includes('slots'),false)
  assert.equal(JSON.stringify(low).includes(anchor.lead),false)
  return low
}

test('A-SAVE.B11 and B12 select only the current profile and separate a delayed receipt from the loaded slot',async t=>{
  for(const seed of ['0','00']){
    const {world,baseFile,cargo,visit,state,context,seven,eight}=await profile(seed)
    const anchor=Object.freeze({seed,lead:context.lead,baseDigest:digest(baseFile)})
    const host=(slot,input,text)=>({mode:'host',input,context,
      result:{...wire(restoreLedger(slot,input,context)),nativeDigest:digest(text)}})
    const publish=host(state,seven,cargo)
    const start=issue(state,anchor,publish)
    const proposed=progress(state,start,anchor,{request:start,result:publish.result})
    assert.equal(proposed.status,'pending')
    assert.equal(proposed.shared.seq,6)
    assert.equal(proposed.receipt.seq,7)
    assert.equal(proposed.local.action,'verify_staged_copy')
    assert.equal(compareReports(state,publish,anchor).shared.seq,6)
    const accepted=wire(publish.result.next)
    const complete=wire(restoreLedger(accepted,eight,context).next)
    const cut={...complete,active:accepted.active}
    const before=wire(cut)
    const copies=[visit,cargo]
    const file=await archive(world,cut,copies)
    const frame=host(cut,seven,cargo)
    const source={baseFile,frame,published:published(cut,cargo)}
    const readback=await read(file,source)
    assert.equal(readback.ledger.published,cut.active)
    assert.deepEqual(active(readback.ledger.next).receipts,seven.receipts)
    const second=copyStart(readback.saved,false)
    assert.notEqual(runId(second.saved),anchor.lead)
    assert.equal(second.saved.cache[context.binding.entity].beans,context.base.shared.count+1)
    assert.deepEqual(second.saved.fieldNotes??[],[])
    const latest=issue(cut,anchor,frame)
    const old={request:start,result:publish.result}
    const current={request:latest,result:wire(frame.result)}
    assert.equal(progress(cut,null,anchor).status,'idle')
    assert.equal(progress(cut,null,anchor,old).status,'superseded')
    const paint={frame:7,last:6}
    assert.equal(progress(cut,latest,anchor,null,paint).cosmetic,false)
    assert.equal(progress(cut,latest,anchor,null,{frame:10,last:6}).cosmetic,true)
    assert.equal(progress(cut,latest,anchor,null,{frame:-1,last:null}).cosmetic,false)
    for(const order of [[old,current],[current,old]]){
      const visible=[]
      for(const delivery of order){
        const result=progress(cut,latest,anchor,delivery,paint)
        assert.deepEqual(result.events,[])
        if(delivery===current){
          assert.equal(result.status,'resolved')
          assert.equal(result.local.action,'verify_published_file')
          visible.push(result.shared.seq)
        }else{
          assert.equal(result.status,'superseded')
          assert.equal(result.local,null)
        }
      }
      assert.deepEqual(visible,[7])
    }
    // Reopening the same bytes still replaces the local session. Do not
    // touch the stale result or rebind it to an equivalent new dispatch.
    const expired={request:latest,get result(){return assert.fail('expired callback')}}
    assert.equal(progress(cut,latest,{...anchor},expired).status,'superseded')
    assert.equal(progress(cut,issue(cut,anchor,frame),anchor,expired).status,'superseded')
    assert.equal(progress(complete,latest,anchor,expired).status,'superseded')
    const missing=progress(cut,latest,anchor,{request:latest})
    assert.equal(missing.status,'rejected')
    assert.equal(missing.reason,'result_mismatch')
    const altered=wire(frame.result)
    active(altered.next).shared.count++
    assert.equal(progress(cut,latest,anchor,{request:latest,result:altered}).reason,'result_mismatch')
    const secondary=compareReports(cut,frame,anchor)
    assert.deepEqual(secondary.shared,{schema:1,seq:7})
    assert.equal(secondary.owner.visits,0)
    const delayed=host(complete,seven,visit)
    checkListener(cut,complete,delayed,anchor)
    checkWideSequence(state,seven,context,anchor)
    const projection=compareReports(complete,delayed,anchor)
    assert.equal(projection.shared.seq,8)
    assert.equal(projection.receipt.seq,7)
    assert.equal(projection.owner.visits,1)
    for(const budget of [-1,1.5,NaN,Infinity,'1',null]){
      assert.equal(report(cut,frame,anchor,anchor,budget).reason,'invalid_budget')
    }
    const gap=wire(eight)
    gap.seq=gap.changes[0].seq=9
    for(const [input,reason] of [[gap,'sequence_gap'],[{...seven,schema:3},'unknown_schema'],
      [{...seven,world:seven.world+' '},'foreign_world']]){
      const failed={mode:'local',input,context}
      const request=issue(cut,anchor,failed)
      const denial=progress(cut,request,anchor,{request},paint)
      assert.equal(denial.status,'rejected')
      assert.equal(denial.reason,reason)
      assert.equal(denial.receipt.recovery,'open_pinned_version')
      assert.equal(denial.shared,null)
      assert.equal(compareReports(cut,failed,anchor).reason,reason)
    }
    assert.deepEqual(cut,before)
    assert.equal((await read(file,source)).ledger.receipt.seq,7)
    assert.deepEqual((await read(file,source)).saved,readback.saved)
    assert.equal(digest(baseFile),context.baseDigest)
    if(process.env.ELSEWHERE_SAVE_VECTORS==='1')t.diagnostic('SAVE_PROFILE '+JSON.stringify({seed,state,context,seven,eight,anchor,
      cargo:digest(cargo),visit:digest(visit),published:secondary.shared.seq,
      visits:projection.owner.visits,companion:readback.saved.partner.name}))
  }
})

test('a historical generator and a private reader expose neither slots nor a source digest',()=>{
  for(const {seed,state,input,context} of examples.cases){
    const anchor={seed,lead:context.lead,baseDigest:context.baseDigest}
    const local={mode:'local',input,context}
    assert.notEqual(context.generator,GENERATOR_ID)
    const request=issue(state,anchor,local)
    assert.equal(progress(state,request,anchor,{request}).reason,'foreign_world')
    assert.equal(compareReports(state,local,anchor).reason,'foreign_world')
    const untrusted={get mode(){return assert.fail('unbound reader')}}
    for(const budget of [0,1]){
      const hidden=report(state,untrusted,anchor,{...anchor},budget)
      assert.equal(hidden.reason,'private_restore')
      assert.equal(hidden.sourceId,undefined)
      assert.equal(hidden.shared,null)
      assert.equal(hidden.owner,null)
    }
  }
})
