// Run in a short-lived child process against a generated, private room.
// The worker uses its real terrain, actors, action path and checkpoint port.
// The gateway's socket is substituted at its bound-seat interface only.
import assert from 'node:assert/strict'
import {writeSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openWorldStore} from '../../../tools/world-store.mjs'
import {openCrewCopy} from '../../../src/room-ledger.js'
import {startRoom} from '../../../tools/dedicated-room.mjs'

const [dir,phase]=process.argv.slice(2)
assert.ok(dir&&['publish','recover','hold','damaged','restore','acquire','fresh','movement','retry'].includes(phase))
const held=phase==='hold'||phase==='damaged'
const damaged=phase==='movement'||phase==='retry'
// Damage only the old approval in this isolated room. Repair the exact
// bytes only after the primary write and the untouched journal are proven.
function damageApproval(seed){
  const db=new DatabaseSync(join(dir,'worlds.sqlite'))
  const read=db.prepare("SELECT * FROM crew_copies WHERE room='crew'")
  const prior=read.get(),approval=seed==='0'?'{':''
  const alter=db.prepare(`UPDATE crew_copies SET approval=? WHERE room=? AND profile=?
    AND revision=? AND approval=? AND journal=?`)
  function replace(before,after){
    assert.equal(alter.run(after,prior.room,prior.profile,prior.revision,before,prior.journal).changes,1)
  }
  replace(prior.approval,approval)
  return ()=>{
    try{
      assert.deepEqual({...read.get()},{...prior,approval})
      replace(approval,prior.approval)
      assert.deepEqual(read.get(),prior)
    }finally{db.close()}
  }
}
function row(){
  const db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
  try{
    const r=db.prepare("SELECT * FROM crew_copies WHERE room='crew'").get()
    return {accepted:r.revision,approval:JSON.parse(r.approval),journal:JSON.parse(r.journal)}
  }finally{db.close()}
}
function retained(){
  const db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
  try{return db.prepare("SELECT capture FROM crew_retries WHERE room='crew'").get()?.capture}
  finally{db.close()}
}
const sequence=j=>j.ledger.slots[j.ledger.active].seq
let cut=false,owner='second-profile',writes=0
function profile({operation,room,revision}){
  assert.equal(room,'crew')
  if(phase==='hold'&&cut&&operation==='checkpoint'&&owner==='second-profile')
    throw Error('Profile temporarily unavailable')
  if(operation==='replace'){
    if(cut){
      // The SQLite transaction is durable. Exit without unwinding the
      // writer, simulation or WAL before the second profile acknowledges.
      const {approval,accepted,journal}=row()
      assert.equal(accepted,revision)
      assert.equal(approval.published.slot.seq,1)
      assert.equal(sequence(journal),0)
      assert.equal(journal.pending.input.seq,1)
      assert.equal(journal.completed.length,0)
      writeSync(1,JSON.stringify({phase,revision,seq:approval.published.slot.seq,prior:sequence(journal),
        digest:approval.published.digest}))
      process.exit(73)
    }
    writes++
  }
  return {profile:owner,cargo:'beans'}
}
const store=openWorldStore(dir,1,true,undefined,profile)
const saved=store.load('crew','host')
const {game,personal,shared,revision}=saved
const id=personal.partner.id,first=phase==='publish'||held||phase==='acquire'
assert.equal(personal.partner.joined,true)
const slot={role:'host',profile:saved.profile}
const room={id:'crew',game,slots:new Map([['host',slot]]),revision,sharedText:JSON.stringify(shared)}
const host=slot.socket={room,slot,epoch:'host-'+phase,loaded:true,readyState:1}
const inbox=[]
let pending,events=0
function receive(){
  if(!pending)return
  const index=inbox.findIndex(pending.matches)
  if(index<0)return
  const [msg]=inbox.splice(index,1)
  pending.resolve(msg)
}
function wait(matches){
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('No dedicated reply')),60000)
    pending={matches,resolve(msg){pending=null;clearTimeout(timer);resolve(msg)}}
    receive()
  })
}
function send(ws,packet){
  const text=typeof packet==='string'?packet:JSON.stringify(packet)
  assert.ok(!text.includes('second-profile')&&!text.includes('nativeDigest')&&!text.includes('baseDigest'))
  if(typeof packet==='string')return
  if(ws!==host){
    assert.equal(packet.crewStatus,undefined)
    assert.equal(packet.worldSaved,undefined)
  }
  if(packet.type==='saveError')assert.ok((damaged||held&&cut||phase==='fresh'&&packet.crewStatus==='unsupported')&&ws===host)
  assert.notEqual(packet.type,'error')
  if(packet.type==='saved')events++
  inbox.push({ws,...packet})
  receive()
}
function reject(){throw Error('Dedicated room rejected the saved seat')}
const sim=startRoom(room,store,{send,reject,idle(){},hz:20,snapHz:5,heapMb:768})
async function load(ws,data){
  const {profile,personal,shared}=data
  sim.post(ws,'load',{profile,personal,shared})
  await wait(m=>m.ws===ws&&m.type==='ready')
  sim.post(ws,'active')
}
async function save(ws,seq,type='saved'){
  sim.post(ws,'save',{seq})
  const reply=await wait(m=>m.ws===ws&&['saved','saveError'].includes(m.type)&&m.seq===seq)
  assert.equal(reply.type,type)
  assert.equal(reply.revision,room.revision)
  return reply
}
try{
  if(damaged){
    // Exercise the real action while secondary evidence is unavailable.
    // An interrupted copy cannot stand in for another transfer.
    const prior=row(),capture=retained()
    await load(host,saved)
    const verify=async(seq,count)=>{
      const reply=await save(host,seq,'saveError')
      assert.equal(reply.crewStatus,'incomplete')
      assert.ok(reply.worldSaved)
      const primary=store.load('crew','host')
      assert.equal(primary.revision,reply.revision)
      assert.equal(primary.personal.cache[id].beans,count)
      assert.equal(primary.personal.bag.beans??0,(personal.bag.beans??0)+2-count)
      assert.deepEqual(row(),prior)
      assert.equal(retained(),capture)
      assert.equal(writes,0)
    }
    if(phase==='movement'){
      sim.post(host,'action',{seq:1,data:{cmd:'contactAction',k:'packs',source:id}})
      sim.post(host,'action',{seq:2,data:{cmd:'take',k:'beans',source:id,count:1}})
      await verify(1,1)
      sim.post(host,'action',{seq:3,data:{cmd:'stow',k:'beans',source:id,count:1}})
    }
    await verify(2,2)
    if(phase==='retry'){
      // A repair can start while this session is open. Even an unchanged
      // simulation checkpoint must not overwrite what the other writer did.
      const db=new DatabaseSync(join(dir,'worlds.sqlite'))
      try{
        const read=db.prepare("SELECT entries FROM crew_stows WHERE room='crew'")
        const change=db.prepare("UPDATE crew_stows SET entries=? WHERE room='crew' AND entries=?")
        const entries=read.get().entries
        assert.equal(change.run('[null]',entries).changes,1)
        await verify(3,2)
        assert.equal(change.run(entries,'[null]').changes,1)
      }finally{db.close()}
    }
    writeSync(1,JSON.stringify({phase,revision:room.revision,writes}))
    await sim.stop()
    store.close()
    process.exit(0)
  }
  if(first){
    await load(host,saved)
    await save(host,1)
    const prior=await store.readCrew('crew',room.revision)
    assert.equal(prior.receipt.seq,0)
    assert.equal(prior.saved.cache[id].beans,1)
    let seq=0
    if(phase==='acquire'){
      const source=shared.drops.find(d=>d.id!=='drop/camp-kit'&&shared.cache[d.id]?.beans)?.id
      assert.ok(source)
      sim.post(host,'action',{seq:++seq,data:{cmd:'pack',kind:'take',source,k:'beans',one:true}})
    }
    sim.post(host,'action',{seq:++seq,data:{cmd:'contactAction',k:'packs',source:id}})
    sim.post(host,'action',{seq:++seq,data:{cmd:'stow',k:'beans',source:id,count:1}})
    cut=true
    if(held){
      const repair=phase==='damaged'?damageApproval(game.seed):null
      const reply=await save(host,2,'saveError')
      assert.ok(reply.worldSaved)
      assert.match(reply.message,/save again/i)
      const text=retained(),op=JSON.parse(text)
      assert.equal(op.revision,reply.revision)
      const primary=store.load('crew','host')
      assert.deepEqual(JSON.parse(op.host),primary.personal)
      assert.deepEqual(JSON.parse(op.shared),primary.shared)
      assert.equal(primary.personal.bag.beans??0,(personal.bag.beans??0)-1)
      if(repair){
        assert.equal(reply.crewStatus,'incomplete')
        assert.equal(primary.revision,reply.revision)
        assert.equal(primary.personal.cache[id].beans,2)
        assert.equal(await store.readCrew('crew',room.revision),null)
        assert.equal(writes,0)
        repair()
      }
      const previous=row()
      assert.equal(previous.accepted,prior.accepted)
      assert.equal(sequence(previous.journal),0)
      assert.equal(previous.journal.pending,null)
      // Another profile cannot settle or replace the captured operation.
      owner='other'
      const refused=await save(host,3,'saveError')
      assert.equal(refused.crewStatus,'incomplete')
      assert.equal(await store.readCrew('crew',room.revision),null)
      assert.equal(retained(),text)
      assert.deepEqual(row(),previous)
      assert.equal(writes,0)
      writeSync(1,JSON.stringify({phase,status:reply.crewStatus,retained:op.revision,ack:reply.type,
        primary:primary.personal.cache[id].beans,secondary:prior.saved.cache[id].beans,
        pack:primary.personal.bag.beans??0}))
      process.exit(0)
    }
    await save(host,2)
    assert.fail('Missing interruption between publication and profile acknowledgment')
  }
  const before=row()
  const text=retained(),op=phase==='restore'?JSON.parse(text):null
  if(op){
    assert.equal(before.accepted,op.prior)
    assert.ok(op.revision<revision)
  }else assert.equal(before.accepted,revision)
  assert.equal(sequence(before.journal),0)
  assert.equal(personal.cache[id].beans,2)
  owner='other'
  assert.equal(await store.readCrew('crew',revision),null)
  owner='second-profile'
  assert.equal(await store.readCrew('crew',revision-1),null)
  assert.equal(writes,0)
  assert.deepEqual(row(),before)
  // On a fresh process a guest can rejoin and save but cannot adopt the
  // host's pending operation.
  const other=store.load('crew','guest')
  assert.equal(other.personal.cache[id],undefined)
  assert.equal(other.shared.cache[id],undefined)
  assert.deepEqual(other.personal.cache[other.personal.partner.id],{beans:1,bandage:1})
  assert.deepEqual(Object.keys(other).sort(),['game','personal','profile','revision','shared'])
  const guestSlot={role:'guest',profile:other.profile}
  room.slots.set('guest',guestSlot)
  const guest=guestSlot.socket={room,slot:guestSlot,epoch:'guest',loaded:true,readyState:1}
  await load(guest,other)
  await save(guest,1)
  assert.equal(writes,0)
  assert.deepEqual(row(),before)
  assert.equal(retained(),text)
  const reconnect=store.load('crew','host')
  assert.equal(reconnect.revision,room.revision)
  await load(host,reconnect)
  // No explicit host save or manual private read initiates recovery.
  // A second guest checkpoint serialises after any in-flight rejoin.
  await save(guest,2)
  assert.equal(writes,1)
  assert.equal(row().journal.pending,null)
  const restored=await store.readCrew('crew',room.revision)
  assert.equal(restored.receipt.seq,1)
  assert.equal(restored.receipt.count,1)
  assert.equal(restored.saved.partner.id,id)
  assert.deepEqual(restored.saved.cache[id],{beans:2,bandage:1})
  assert.deepEqual(restored.saved.partner.passbook.watch,personal.partner.passbook.watch)
  if(phase==='fresh'){
    assert.equal(restored.saved.bag.beans,1)
    assert.equal(personal.bag.beans,1)
    assert.equal(retained(),undefined)
  }
  const after=row()
  if(op){
    assert.equal(after.accepted,op.revision)
    assert.equal(retained(),undefined)
    assert.equal(restored.saved.bag.beans??0,personal.bag.beans??0)
    assert.deepEqual(restored.saved.cache[id],JSON.parse(op.host).cache[id])
    assert.deepEqual(after.approval.frame.result.events,[])
    assert.deepEqual(after.approval.published.slot.receipts,[restored.receipt.last])
    assert.equal(after.approval.published.slot.changes[0].amount,1)
  }else assert.deepEqual(after.approval,before.approval)
  assert.equal(after.journal.pending,null)
  assert.equal(sequence(after.journal),1)
  assert.equal(after.journal.completed.length,1)
  assert.equal(writes,1)
  assert.deepEqual(await store.readCrew('crew',room.revision),restored)
  // An unchanged host save must not record the crew transfer again.
  await save(host,1)
  const confirmed=await store.readCrew('crew',room.revision)
  assert.deepEqual(confirmed,restored)
  assert.deepEqual(row(),after)
  assert.equal(writes,1)
  assert.equal(store.load('crew','host').personal.cache[id].beans,2)
  let next
  if(phase==='fresh'){
    // The authenticated transfer saw the acquisition, even though total
    // bag change since the base is zero. Neither an edited transition nor
    // removing it from that publication can validate the saved copy.
    const proof=after.approval.published.inventory
    assert.deepEqual(proof.rows,[{entity:id,cargo:'beans',from:1,to:2,held:2,left:1}])
    for(const alter of [m=>m.inventory.rows[0].left++,m=>{delete m.inventory},m=>{m.inventory.prior='wrong'}]){
      const bad=structuredClone(after.approval)
      alter(bad.published)
      const denied=await openCrewCopy(bad)
      assert.ok(!denied.saved&&denied.ledger.reason==='native_conflict')
    }
    // An unsupported removal saves the primary world only, with no
    // permanent retry. A later supported addition still publishes once.
    const move=(seq,cmd,k)=>sim.post(host,'action',{seq,data:{cmd,k,source:id}})
    move(1,'contactAction','packs')
    move(2,'take','beans')
    const unsupported=await save(host,2,'saveError')
    assert.equal(unsupported.crewStatus,'unsupported')
    assert.equal(retained(),undefined)
    assert.deepEqual(row(),after)
    assert.equal(store.load('crew','host').personal.cache[id].beans,1)
    move(3,'stow','beans')
    move(4,'stow','beans')
    await save(host,3)
    const latest=await store.readCrew('crew',room.revision)
    assert.equal(latest.receipt.seq,2)
    assert.equal(latest.saved.cache[id].beans,3)
    assert.equal(latest.saved.bag.beans??0,0)
    assert.equal(writes,2)
    assert.equal(row().journal.completed.length,2)
    next={seq:latest.receipt.seq,beans:latest.saved.cache[id].beans,pack:latest.saved.bag.beans??0}
  }
  writeSync(1,JSON.stringify({phase,seed:game.seed,revision,seq:confirmed.receipt.seq,writes,events,rejoined:true,next,
    digest:after.approval.published.digest,crew:id,beans:confirmed.saved.cache[id].beans,
    accepted:after.accepted,pack:confirmed.saved.bag.beans??0,
    count:confirmed.receipt.count,applied:after.approval.frame.result.events.length}))
}finally{
  await sim.stop()
  store.close()
}
