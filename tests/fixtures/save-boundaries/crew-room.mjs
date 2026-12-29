// Run in a short-lived child process against a generated, private room.
// The worker uses its real terrain, actors, action path and checkpoint port.
// The gateway's socket is substituted at its bound-seat interface only.
import assert from 'node:assert/strict'
import {writeSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {openWorldStore} from '../../../tools/world-store.mjs'
import {startRoom} from '../../../tools/dedicated-room.mjs'

const [dir,phase]=process.argv.slice(2)
assert.ok(dir&&['publish','recover'].includes(phase))
function row(){
  const db=new DatabaseSync(join(dir,'worlds.sqlite'),{readOnly:true})
  try{
    const r=db.prepare("SELECT * FROM crew_copies WHERE room='crew'").get()
    return {accepted:r.revision,approval:JSON.parse(r.approval),journal:JSON.parse(r.journal)}
  }finally{db.close()}
}
const sequence=j=>j.ledger.slots[j.ledger.active].seq
let cut=false,owner='second-profile',writes=0
function profile({operation,room,revision}){
  assert.equal(room,'crew')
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
const id=personal.partner.id,first=phase==='publish'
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
  assert.notEqual(packet.type,'saveError')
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
async function save(ws,seq){
  sim.post(ws,'save',{seq})
  const reply=await wait(m=>m.ws===ws&&m.type==='saved'&&m.seq===seq)
  assert.equal(reply.revision,room.revision)
}
try{
  if(first){
    await load(host,saved)
    await save(host,1)
    const prior=await store.readCrew('crew',room.revision)
    assert.equal(prior.receipt.seq,0)
    assert.equal(prior.saved.cache[id].beans,1)
    sim.post(host,'action',{seq:1,data:{cmd:'contactAction',k:'packs',source:id}})
    sim.post(host,'action',{seq:2,data:{cmd:'stow',k:'beans',source:id,count:1}})
    cut=true
    await save(host,2)
    assert.fail('Missing interruption between publication and profile acknowledgment')
  }
  const before=row()
  assert.equal(before.accepted,revision)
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
  const after=row()
  assert.deepEqual(after.approval,before.approval)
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
  writeSync(1,JSON.stringify({phase,seed:game.seed,revision,seq:confirmed.receipt.seq,writes,events,rejoined:true,
    digest:after.approval.published.digest,crew:id,beans:confirmed.saved.cache[id].beans}))
}finally{
  await sim.stop()
  store.close()
}
