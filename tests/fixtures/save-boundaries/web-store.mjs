import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {World} from '../../../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../../../Elsewhere/src/saves.js'
import {Game} from '../../../src/game.js'
import {Land} from '../../../src/tiles.js'
import {tile} from '../../../src/geo.js'
import {chooseSpawn} from '../../../src/spawn.js'
import {writeNote} from '../../../src/field-log.js'
import {Records,runId} from '../../../src/saves.js'
import {readBackup,readCheckpoint,saveLocal} from '../../../src/run-session.js'
import {restoreLedger} from '../../../src/world-depth/save/contract.js'

const digest=text=>createHash('sha256').update(text).digest('hex')
const encoded=x=>JSON.stringify(x)
const current=()=>true
const active=s=>s.slots[s.active]

// This fixture receives an isolated Node Web Storage area. Never fill a
// user profile. The physical store itself raises the exception on setItem.
function fill(storage){
  const keys=[]
  for(const size of [1048576,65536,4096,256,16,1]){
    const value='x'.repeat(size)
    for(let i=0;i<32;i++){
      const key='padding/'+keys.length
      try{storage.setItem(key,value);keys.push(key)}
      catch(error){assert.equal(error.name,'QuotaExceededError');break}
    }
  }
  assert.ok(keys.length)
  return ()=>{for(const key of keys)storage.removeItem(key)}
}

async function quota(world,storage,cargo){
  const saved=(await readWorldSave(cargo)).progress
  const start={...chooseSpawn(world,saved.nonce,saved.p),seed:saved.seed}
  const game=new Game(start,{mode:saved.mode,nonce:saved.nonce,saved:structuredClone(saved)})
  game.integrate(new Land(world).generate(...start.p.map(tile),0,game.mode,'coarse',game.nonce))
  game.readyAtSpawn(true)
  const unavailable={list:async()=>[],put:async()=>{throw Error('No catalogue')}}
  const app={game,records:new Records(unavailable,storage)}
  assert.ok(await saveLocal(app,game))
  const id=runId(game)
  const checkpoint=async()=>{
    const records=new Records(unavailable,storage)
    const [entry]=await records.list(id)
    return (await readCheckpoint(records,entry)).saved
  }
  const previous=await checkpoint(),key=(await app.records.list(id))[0].source
  const bytes=storage.getItem(key)
  assert.ok(bytes)
  const free=fill(storage)
  let failure
  try{
    assert.ok(writeNote(game,'Trail','The crew and supplies are together at camp.',undefined,game.p))
    // Observe the real exception before Records turns it into save status.
    app.records.storage={
      getItem:k=>storage.getItem(k),
      setItem(k,v){
        try{storage.setItem(k,v)}
        catch(error){failure=error.name;throw error}
      }
    }
    assert.equal(await saveLocal(app,game),false)
    assert.equal(failure,'QuotaExceededError')
    assert.match(app.saveProblem,/full or unavailable/)
    assert.equal(storage.getItem(key),bytes)
    assert.deepEqual(await checkpoint(),previous)
  }finally{free()}
  const message=app.saveProblem
  assert.ok(await saveLocal(app,game))
  const loaded=await checkpoint()
  assert.equal(loaded.fieldNotes.length,1)
  assert.equal(loaded.partner.id,saved.partner.id)
  assert.deepEqual(loaded.cache[saved.partner.id],saved.cache[saved.partner.id])
  assert.deepEqual(loaded.bag,saved.bag)
  storage.removeItem(key)
  return {failure,message,retained:digest(bytes),visits:loaded.fieldNotes.length}
}

// The isolated storage fixture owns the publication marker. Only the native
// backup reader and SAVE owner decide what is accepted. Rebuild a transfer
// envelope strictly from strings read back after each interrupted write.
export async function observeStorage(run,storage,retain){
  const {seed,baseFile,cargo,visit,state,context,seven,eight}=run
  const world=new World(seed,{cacheScale:.06})
  const full=await quota(world,storage,cargo)
  const marker='published',keys=[marker,'body/0','body/1','slot/0','slot/1']
  const put=(key,value)=>storage.setItem(key,typeof value==='string'?value:encoded(value))
  const get=key=>JSON.parse(storage.getItem(key))
  const head=(checkpoint,text)=>({active:checkpoint.active,slot:active(checkpoint),digest:digest(text)})
  const bytes=()=>encoded(keys.map(key=>[key,storage.getItem(key)]))
  const read=async(input,published=get(marker),target)=>{
    const checkpoint={active:published.active,slots:[get('slot/0'),get('slot/1')],migrations:state.migrations}
    const copies=[storage.getItem('body/0'),storage.getItem('body/1')]
    const text=await saveWorld(world,{progress:{checkpoint,copies}})
    const frame=target?{mode:'host',input,context,result:{...JSON.parse(encoded(restoreLedger(checkpoint,input,context))),
      nativeDigest:digest(target)}}:
      {mode:'local',input,context}
    return readBackup(new Blob([text]),current,{baseFile,published,frame})
  }
  async function stage(input,text){
    const offer=await read(input,undefined,text)
    assert.equal(offer.ledger.ok,true,offer.ledger.reason)
    assert.equal(offer.ledger.staged,true)
    assert.equal(offer.saved,undefined)
    const next=offer.ledger.next
    const published=head(next,text)
    return {next,published,steps:[
      ['body/'+next.active,text],['slot/'+next.active,active(next)],[marker,published]
    ]}
  }
  async function write(input,proposal,cut=-1){
    let index=0
    for(const [key,value] of proposal.steps){
      if(key===marker){
        const verified=await read(input,proposal.published)
        assert.equal(verified.ledger.staged,false)
        assert.ok(verified.saved)
        assert.equal(verified.ledger.receipt.seq,input.seq)
      }
      if(++index===cut)return ['before',key]
      put(key,value)
      if(++index===cut)return ['after',key]
    }
  }
  const cuts=[]
  try{
    put('body/0',baseFile)
    put('slot/0',active(state))
    put(marker,head(state,baseFile))
    const accepted=await stage(seven,cargo)
    await write(seven,accepted)
    const durable=bytes()
    const observed=await read(seven)
    const selected=(await readWorldSave(cargo)).progress
    assert.deepEqual(observed.saved,selected)
    assert.equal(observed.ledger.receipt.seq,7)
    assert.equal(observed.ledger.receipt.count,1)
    assert.equal(context.available,1)
    const successor=await stage(eight,visit)
    const free=fill(storage)
    try{
      await assert.rejects(write(eight,successor),{name:'QuotaExceededError'})
      assert.equal(bytes(),durable)
      assert.deepEqual((await read(seven)).saved,selected)
    }finally{free()}
    for(let cut=1;cut<=6;cut++){
      for(const [key,value] of JSON.parse(durable))put(key,value)
      const point=await write(eight,successor,cut)
      const image=bytes(),sha=digest(image)
      retain?.(sha,image)
      const repeated=await read(seven)
      assert.equal(repeated.ledger.staged,false)
      assert.deepEqual(repeated.ledger.receipt,observed.ledger.receipt)
      const expected=cut===6?8:7
      assert.equal(active(repeated.ledger.next).seq,expected)
      assert.deepEqual(repeated.saved,(await readWorldSave(expected===8?visit:cargo)).progress)
      assert.equal(repeated.saved.cache[selected.partner.id].beans,selected.cache[selected.partner.id].beans)
      assert.equal(bytes(),image)
      if(expected===7)await write(eight,await stage(eight,visit))
      const retry=await read(eight)
      assert.equal(retry.ledger.staged,false)
      assert.deepEqual(active(retry.ledger.next).receipts,[...seven.receipts,...eight.receipts])
      assert.equal(retry.saved.fieldNotes.length,1)
      cuts.push({point,sha,selected:expected,receipt:repeated.ledger.receipt.seq,retried:retry.ledger.receipt.seq})
    }
    // A later header paired with a valid, earlier native file is still torn.
    put('body/0',cargo)
    const torn=await read(eight)
    assert.equal(torn.saved,undefined)
    assert.equal(torn.ledger.reason,'native_conflict')
    assert.match(torn.problem,/original/)
    return {seed,full,receipt:observed.ledger.receipt,cuts,torn:torn.ledger.reason}
  }finally{for(const key of keys)storage.removeItem(key)}
}
