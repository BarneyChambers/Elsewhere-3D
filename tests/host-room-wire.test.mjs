import assert from 'node:assert/strict'
import test from 'node:test'
import {MessageChannel,Worker} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {dedicatedWelcome} from '../tools/rooms.mjs'
import {applyCommand} from '../src/world-depth/host/contract.js'

const source='drop/camp-kit'
const take={cmd:'pack',kind:'take',k:'wall',source,campTake:1}
const same=assert.deepEqual

// Use the real simulation and terrain workers without a web server. Only
// the final writer acknowledgement is supplied by this test.
async function exercise(seed,accept){
  const settings={seed,mode:'explore',nonce:1,generator:GENERATOR_ID}
  const {port1:writer,port2:saves}=new MessageChannel()
  const worker=new Worker(new URL('../tools/simulation.mjs',import.meta.url),{
    workerData:{settings,shared:null,saves},transferList:[saves],env:{NODE_ENV:'production'},stderr:!accept})
  if(!accept)worker.stderr.resume() // This branch deliberately rejects a write.
  const clients=new Map()
  const captures=[]
  const ack=({token},ok)=>worker.postMessage({op:'committed',token,ok})
  let fault,failed=false,committed=false,visibleBeforeCommit=false,first
  worker.on('error',error=>{fault=error})
  worker.on('message',event=>{
    if(event.op==='failure'){failed=true;return}
    if(event.op==='invalid'){fault=Error('Capture refused');return}
    const c=clients.get(event.role)
    if(!c||event.epoch!==c.epoch)return
    if(event.op==='emit'){
      if(event.message.type==='ready')c.ready=event.message
      else if(event.message.type==='error')fault=Error(event.message.message)
    }else if(event.op==='frame'){
      const m=c.frame=JSON.parse(event.raw)
      c.frames++
      Object.assign(c.view,m.data)
      if(m.campReply)c.replies++
      if(!committed&&(m.campReply?.decision?.result.ok||m.data.pack?.bag.wall))visibleBeforeCommit=true
    }
  })
  writer.on('message',capture=>{
    try{
      const bytes=prepareCheckpoint(settings,capture.personal,capture.shared)
      if(!first&&capture.shared.roomCamp)first={...capture,...bytes}
      else if(capture.requests.length)captures.push({...capture,...bytes})
      else ack(capture,true)
    }catch(error){fault=error}
  })
  async function until(ready){
    const end=Date.now()+45000
    while(!ready()){
      if(fault)throw fault
      if(failed||Date.now()>end)throw Error('Room did not reach '+String(ready))
      await delay(10)
    }
  }
  async function load(role,epoch){
    const c={role,epoch,seq:0,frames:0,replies:0,view:{}}
    clients.set(role,c)
    c.post=(op,body)=>worker.postMessage({op,role,epoch,...body})
    c.act=data=>{c.post('action',{seq:++c.seq,data});return c.seq}
    c.post('load',{personal:null,shared:null,profile:{name:role,outfit:'hiker'}})
    await until(()=>c.ready)
    assert.equal(c.ready.campVersion,1)
    c.post('active')
    await until(()=>c.frames)
    assert.ok(!c.frame.campReply)
    return c
  }
  try{
    const host=await load('host',1)
    const guest=accept?await load('guest',1):null
    const drop=host.view.drops.find(d=>d.id===source)
    const distance=()=>Math.hypot(drop.p[0]-host.view.p[0],drop.p[1]-host.view.p[1])
    assert.ok(distance()>2.75)
    const denied=host.act(take)
    await until(()=>host.frame.campReply?.seq===denied)
    assert.equal(host.frame.campReply.decision.result.reason,'not_eligible')
    const water=host.view.pack.bag.water
    const invalid=host.act({cmd:'drop',k:'water',campTake:1})
    await until(()=>host.frame.campReply?.seq===invalid)
    assert.equal(host.frame.campReply.decision,null)
    assert.equal(host.view.pack.bag.water,water)

    async function move(w){
      const camYaw=Math.atan2(drop.p[0]-host.view.p[0],host.view.p[1]-drop.p[1])
      const seq=++host.seq
      host.post('controls',{seq,data:{input:{w,slow:true},paused:false,camYaw,pitch:.15}})
      await until(()=>host.frame.seq>=seq)
    }
    for(let i=0;i<45&&distance()>2;i++)await move(true)
    await move(false)
    await until(()=>host.view.speed<.2)
    assert.ok(distance()<2.75)

    // Keep a previous, valid checkpoint in flight when the pickup arrives.
    host.post('save',{seq:1})
    await until(()=>captures.length===1)
    const prior=captures.shift()
    assert.ok(!prior.shared.roomCamp)
    assert.equal(prior.shared.cache[source].wall,1)
    const seq=host.act(take)
    ack(prior,true)
    await until(()=>first)
    const saved=JSON.parse(first.sharedText)
    const player=JSON.parse(first.rows.host.text)
    const {receipt,event}=saved.roomCamp
    assert.equal(receipt.actor,'host')
    assert.equal(player.bag.wall,1)
    assert.equal(saved.cache[source].wall,undefined)
    const welcome=dedicatedWelcome(player,saved)
    assert.ok(!Object.hasOwn(welcome.shared,'roomCamp'))
    assert.ok(!Object.hasOwn(welcome.personal,'roomCamp'))
    assert.equal(saved.roomCamp.receipt,receipt)
    same(dedicatedWelcome({roomCamp:saved.roomCamp},{roomCamp:saved.roomCamp}),{personal:{},shared:{}})
    ack(prior,true) // A delayed duplicate cannot release a different capture.
    if(!accept){
      ack(first,false)
      await until(()=>failed)
      assert.equal(visibleBeforeCommit,false)
      assert.ok(!host.view.pack.bag.wall)
      return {seed,failed,visibleBeforeCommit}
    }
    const beforeGuest=guest.frames
    committed=true
    ack(first,true)
    await until(()=>host.frame.campReply?.seq===seq&&host.view.pack.bag.wall===1)
    const reply=host.frame.campReply
    const {state,input,authority,result}=reply.decision
    same(result,applyCommand(state,input,authority))
    same([result.receipt,result.events],[receipt,[event]])
    assert.equal(visibleBeforeCommit,false)
    const beforeHost=host.frames
    await until(()=>host.frames>beforeHost&&guest.frames>beforeGuest)
    same(host.frame.campReply,reply)
    assert.equal(guest.replies,0)
    assert.ok(!JSON.stringify(guest.frame).includes('pack.taken'))
    // A normal inventory action and an unmarked legacy pickup leave the
    // retained decision intact. Neither may spend a second wall.
    const normal=host.act({cmd:'pack',kind:'take',k:'bedroll',source})
    await until(()=>host.frame.actionAck===normal&&host.view.pack.bag.bedroll===1)
    same(host.frame.campReply,reply)
    const legacy=host.act({cmd:'pack',kind:'take',k:'wall',source})
    await until(()=>host.frame.actionAck===legacy)
    same(host.frame.campReply,reply)
    assert.equal(host.view.pack.bag.wall,1)
    assert.equal(guest.replies,0)
    const late=guest.act(take)
    await until(()=>guest.frame.campReply?.seq===late)
    same(guest.frame.campReply,{seq:late,decision:null,reason:'stale_revision',
      resync:{world:receipt.world,target:receipt.target,revision:receipt.version,remaining:receipt.remaining}})
    assert.ok(!JSON.stringify(guest.frame).includes('pack.taken'))
    assert.ok(!guest.view.pack.bag.wall)

    const previous=host.frames
    guest.post('campAck',{seq})
    host.post('campAck',{seq:seq-1})
    await until(()=>host.frames>previous+1)
    same(host.frame.campReply,reply)
    host.post('campAck',{seq})
    await until(()=>!host.frame.campReply)
    const again=await load('host',2)
    assert.equal(again.replies,0)
    host.post('leave')
    const retry=again.act(take)
    await until(()=>again.frame.campReply?.seq===retry)
    host.post('campAck',{seq:retry}) // retired epoch
    const started=again.frames
    await until(()=>again.frames>started+1)
    const repeated=again.frame.campReply.decision.result
    same(repeated.receipt,receipt)
    same(repeated.events,[])
    assert.equal(again.view.pack.bag.wall,1)
    again.post('save',{seq:2})
    await until(()=>captures.length===1)
    const next=captures.shift()
    same(next.shared.roomCamp,saved.roomCamp)
    assert.equal(next.personal.host.bag.wall,1)
    assert.equal(next.personal.host.bag.bedroll,1)
    assert.equal(next.personal.guest.bag.wall,undefined)
    ack(next,true)
    return {seed,at:drop.p,range:distance(),receipt,replayEvents:repeated.events.length,visibleBeforeCommit,
      savedWall:next.personal.host.bag.wall,savedBedroll:next.personal.host.bag.bedroll}
  }finally{
    writer.close()
    await worker.terminate()
  }
}

export async function observe(){
  return [await exercise('0',true),await exercise('00',false)]
}

test('dedicated camp replies follow durable writes and stay with their requesting seat',{timeout:120000},async t=>{
  t.diagnostic('ROOM_WIRE '+JSON.stringify(await observe()))
})
