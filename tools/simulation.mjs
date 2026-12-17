import {parentPort,workerData} from 'node:worker_threads'
import {WorldEngine} from './world-engine.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {action,readControls} from '../src/server-actions.js'
import {makeFrame} from '../src/server-frame.js'
import {pose} from '../src/coop-session.js'

// A worker owns one world. The HTTP process alone can write SQLite and
// bind a connection to a seat. Nothing received over the wire sets time,
// position, inventory, entities, ownership or a saved revision.
const {settings,shared}=workerData
const state=new SharedState(settings,shared)
const engine=new WorldEngine(settings,{bind:(role,g)=>state.bind(role,g)})
const clients=new Map(),inputs=new Map(),lastPersonal=new Map()
const send=message=>parentPort.postMessage(message)
const emit=(c,message)=>send({op:'emit',role:c.role,epoch:c.epoch,message})
const other=role=>role==='host'?'guest':'host'
const dt=1/30
let last=performance.now(),elapsed=0,tick=0,dirty=false,lastCommit=last,nextAuto=last+12000
let stopped=false
function fail(error){
  if(stopped)return
  stopped=true
  clearInterval(clock)
  // Log the code location only. Never print a player's state or credentials.
  const line=error?.stack?.split('\n')[1]?.trim().slice(-140)
  console.error('Simulation stopped',error?.name,line)
  send({op:'failure'})
}
function persist(request){
  const personal={}
  let shared
  try{
    for(const c of clients.values()){
      if(!c.g)continue
      const snapshot=state.checkpoint(c.role)
      personal[c.role]=snapshot.personal
      lastPersonal.set(c.role,snapshot.personal)
      shared=snapshot.shared
    }
    if(!shared)return
    send({op:'commit',personal,shared,request})
    lastCommit=performance.now()
    nextAuto=lastCommit+12000
    dirty=false
  }catch(error){
    send({op:'invalid',request})
    console.error('Server checkpoint rejected',error.name,error.stack?.split('\n')[1]?.trim().slice(-140))
    nextAuto=performance.now()+5000
    dirty=false
  }
}
function disconnect(c){
  if(!c)return
  if(c.g){
    persist()
    state.unbind(c.role)
    engine.remove(c.role)
  }
  clients.delete(c.role)
  inputs.delete(c.role)
}
function display(c){
  const peer=clients.get(other(c.role))
  const remote=peer?.active&&peer.g?{seq:tick,...pose(peer.g,inputs.get(peer.role)?.paused??true,true),
    passenger:peer.g.passenger||null}:null
  const data=makeFrame(c.g,c.frame)
  emit(c,{type:'frame',tick,seq:c.seq,data,peer:remote})
}
function idle(g){return {input:{},paused:true,camYaw:g.camYaw,pitch:g.pitch}}
function simulate(){
  const now=performance.now()
  elapsed+=Math.min(.17,(now-last)/1000)
  last=now
  if(!clients.size||![...clients.values()].some(c=>c.active&&c.g&&!c.travelling)){
    elapsed=0
    return
  }
  for(const c of clients.values()){
    if(!c.g)continue
    if(!c.active||c.travelling)inputs.delete(c.role)
    else if(!c.received||now-c.received>900)inputs.set(c.role,idle(c.g))
  }
  let render=false
  while(elapsed>=dt){
    elapsed-=dt
    engine.step(dt,inputs)
    state.sync()
    tick++
    for(const [role,{input}] of inputs){
      input.tap=input.shove=false
      if(!clients.get(role)?.g?.driving)input.jump=false
    }
    if(tick%3===0)render=true
  }
  if(render)for(const c of clients.values())if(c.g&&c.active&&!c.travelling)display(c)
  if(now>=nextAuto||dirty&&now-lastCommit>1500)persist()
}
const clock=setInterval(()=>{
  if(!stopped)try{simulate()}catch(error){fail(error)}
},12)

async function lifecycle(m){
  if(stopped)return
  const {role,epoch}=m
  const c=clients.get(role)
  if(m.op==='stop'){
    clearInterval(clock)
    persist()
    stopped=true
    engine.close()
    send({op:'stopped'})
  }else if(m.op==='load'){
    // Resume the live object on same-seat reconnection. A delayed leave
    // from a superseded connection cannot evict the replacement.
    if(c?.g){
      Object.assign(c,{epoch,seq:0,active:false,frame:{}})
      inputs.delete(role)
      emit(c,{type:'ready'})
      return
    }
    const client={role,epoch,seq:0,active:false,frame:{}}
    clients.set(role,client)
    const personal=lastPersonal.has(role)?lastPersonal.get(role):m.personal
    const saved=restoreState(settings,personal,m.shared)
    const g=await engine.add(role,m.profile,saved)
    client.g=g
    inputs.delete(role)
    g.onSave=()=>{dirty=true}
    g.onDead=()=>{dirty=true}
    state.sync()
    emit(client,{type:'ready'})
  }else if(m.op==='leave'){
    if(c?.epoch===epoch)disconnect(c)
    if(!clients.size)send({op:'idle'})
  }else if(c?.g&&epoch===c.epoch&&m.op==='regroup'){
    if(!c.active||!m.trip&&!m.point&&!clients.get(other(role))?.active||c.g.dead||c.g.driving||c.g.pilot){
      emit(c,{type:'destination',point:null})
      return
    }
    c.travelling=true
    inputs.set(role,idle(c.g))
    const spot=m.trip?await engine.board(role,m.trip):m.point?await engine.travel(role,m.point):await engine.regroup(role)
    c.travelling=false
    if(spot){c.active=false;c.frame={};dirty=true}
    emit(c,{type:'destination',point:spot?.p||null})
  }
}

let queue=Promise.resolve()
parentPort.on('message',m=>{
  if(stopped)return
  if(['load','leave','stop','regroup'].includes(m.op)){
    queue=queue.then(()=>lifecycle(m)).catch(fail)
    return
  }
  const c=clients.get(m.role)
  if(!c?.g||c.epoch!==m.epoch||c.travelling)return
  try{
    if(m.op==='active'){
      c.active=true
      c.frame={}
      display(c)
    }else if(m.op==='save'){
      persist({role:c.role,epoch:c.epoch,seq:m.seq})
    }else if(c.active&&m.op==='controls'){
      const data=readControls(m.data)
      if(!data||m.seq<=c.seq)return
      const prev=inputs.get(c.role)?.input
      if(prev){
        for(const key of ['tap','shove','jump'])if(prev[key]&&!(key==='jump'&&c.g.driving))data.input[key]=true
      }
      c.seq=m.seq
      c.received=performance.now()
      inputs.set(c.role,data)
    }else if(c.active&&m.op==='action'&&!c.g.dead){
      // Reject individual invalid requests without taking down the world
      // or exposing one player's data to another participant.
      try{action(c.g,m.data)}
      catch{
        emit(c,{type:'error',message:'That action was invalid. Reopen the world.'})
        return
      }
      state.sync()
      dirty=true
    }
  }catch(error){fail(error)}
})
