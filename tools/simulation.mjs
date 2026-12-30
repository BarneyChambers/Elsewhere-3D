import {parentPort,workerData} from 'node:worker_threads'
import {roomVisits} from '../src/world-depth/id/owner/room-visits.js'
import {WorldEngine} from './world-engine.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {roomCampAction,roomCampReply} from '../src/world-depth/host/owner/room-camp.js'
import {roomCounterAction} from '../src/stock/room-counter.js'
import {counterSeat} from '../src/world-depth/cash/client/bind.js'
import {counterFiles} from './counter-release.mjs'
import {action,readControls} from '../src/server-actions.js'
import {localCounter} from '../src/trade.js'
import {queueMountInput,sampleMount} from '../src/mount-wire.js'
import {encodeFrame,refreshAfterAction} from '../src/server-frame.js'
import {driveState} from '../src/vehicle-replay.js'
import {pose,trackPeer} from '../src/peer-motion.js'
import {packPeer} from '../src/peer-wire.js'
import {humanWear} from '../src/dna-format.mjs'
import {dist2} from '../src/geo.js'
import {Grid} from './population-grid.mjs'

// A worker owns one world. The HTTP process alone can write SQLite and
// bind a connection to a seat. Nothing received over the wire sets time,
// position, inventory, entities, ownership or a saved revision.
const {settings,shared,saves}=workerData
// Only a private dedicated checkpoint port receives the measured changes.
// Read both ends of the synchronous action. Neither its requested quantity
// nor intervening finds, purchases or meals attest to a transfer.
let stows=workerData.crewStows
function perform(c,data){
  const g=c.g,id=g.partner?.id,key=data?.k
  if(!stows||c.role!=='host'||!g.partner?.joined||id!==data?.source||typeof key!=='string'||
    !(data.cmd==='stow'||data.cmd==='pack'&&data.kind==='deposit'))return action(g,data)
  const held=g.bag[key]??0,from=g.cache[id]?.[key]??0
  const ok=action(g,data)
  const left=g.bag[key]??0,to=g.cache[id]?.[key]??0
  if(ok&&to>from&&held-left===to-from){
    // A withdrawal and a new stow replace the overlapping tail. Bound
    // each history by the number of units still present in the pack.
    stows=stows.filter(r=>r.entity===id&&(r.cargo!==key||r.to<=from))
    stows.push({entity:id,cargo:key,from,to,held,left})
  }
  return ok
}
const state=new SharedState(settings,shared)
if(workerData.household)state.restoreHousehold(workerData.household)
const engine=new WorldEngine(settings,{marketFiles:counterFiles(),bind(role,g){
  if(!state.body&&workerData.openingTrades)g.trades=workerData.openingTrades
  return state.bind(role,g)
}})
const clients=new Map(),inputs=new Map(),lastPersonal=new Map()
const send=message=>parentPort.postMessage(message)
const emit=(c,message)=>send({op:'emit',role:c.role,epoch:c.epoch,message})
const ready=c=>emit(c,{type:'ready',...settings.mode==='explore'&&{campVersion:1,districtVersion:1},
  ...counterSeat(c.g)&&{counterVersion:1}})
const {hz=30,snapHz=10,metrics=false}=workerData
const dt=1/hz
let serial=0,nextReport=0
const net={hz,snapHz,stepMs:0,frameMs:0,late:0,heap:0,active:0,zombies:0}
let last=performance.now(),elapsed=0,tick=0,dirty=false,lastCommit=last,nextAuto=last+12000
let stopped=false
const saveRequests=new Map()
let preparing,lastShared=shared,checkpointId=0
// A camp pickup or paid exchange moves stock between the room and a
// private bag. Hold the visible result until the writer commits both.
// Ordinary checkpoints still run in the background.
let pendingTransfer
function fail(error){
  if(stopped)return
  stopped=true
  clearInterval(clock)
  // Log the code location only. Never print a player's state or credentials.
  const line=error?.stack?.split('\n')[1]?.trim().slice(-140)
  console.error('Simulation stopped',error?.name,line)
  send({op:'failure'})
}
// Never block movement during a survey or send an optimistic map entry.
// Stage the new trail only in a detached personal checkpoint. The previous
// trail stays live until the gateway acknowledges this exact snapshot.
const visit=roomVisits({terrain:engine.terrain,send:emit,
  current:c=>!stopped&&clients.get(c.role)===c,
  async save(c,book,current){
    if(preparing)await preparing.promise
    if(!current()||preparing||pendingTransfer)return false
    const district={game:c.g,role:c.role,book}
    persist(district)
    if(preparing?.district!==district)return false
    return preparing.promise
  }
})
function persist(district){
  // At most one isolated graph is in flight. Save requests arriving during
  // preparation stay grouped for the next revision while physics continues.
  if(stopped||preparing)return
  const requests=Array.from(saveRequests.values())
  saveRequests.clear()
  const began=performance.now()
  try{
    const snapshot=state.captureGroup()
    if(pendingTransfer?.purchase){
      const {role,purchase:r,after}=pendingTransfer
      const player=snapshot?.personal[role],market=snapshot?.shared.roomTrades?.[r.sink]
      const journal=player?.roomCounter?.journal,lines=r.order??[r]
      const saved=journal?.books.at(-1)?.receipts.slice(-lines.length)
      if(journal?.latest!==r.request||player.roomCounter.seat!==role||
        (player.bag.coins??0)!==after.coins||market?.float!==after.till||
        lines.some(({item,request},i)=>saved?.[i]?.request!==request||
          player.bag[item]!==after.items[i].quantity||market.shelf[item]!==after.items[i].stock))
        throw Error('Missing counter transfer in checkpoint.')
    }else if(pendingTransfer){
      const {role,receipt,counter,coins,float}=pendingTransfer
      const player=snapshot?.personal[role]
      if(counter){
        if(!player||(player.bag.coins??0)!==coins||(snapshot.shared.roomTrades??snapshot.shared.trades)[counter]?.float!==float)
          throw Error('Missing trade in checkpoint.')
      }else if(!player?.bag.wall||snapshot.shared.roomCamp?.receipt.id!==receipt)
        throw Error('Missing camp pickup in checkpoint.')
    }
    if(!snapshot)return
    if(district){
      const player=snapshot.personal[district.role]
      if(!player)return
      player.districtStops=district.book
    }
    const token=++checkpointId
    saves.postMessage({token,...snapshot,requests,...stows&&{stows}})
    preparing={token,began,district,pendingTransfer,...snapshot,...Promise.withResolvers()}
    lastCommit=performance.now()
    preparing.captureMs=+(lastCommit-began).toFixed(2)
    nextAuto=lastCommit+12000
    dirty=false
  }catch(error){
    send({op:'invalid',requests})
    if(pendingTransfer)return fail(error)
    console.error('Server checkpoint rejected',error.name,error.stack?.split('\n')[1]?.trim().slice(-140))
    nextAuto=performance.now()+5000
    dirty=false
  }
}
function committed({token,ok,prepareMs,writeMs,household}){
  if(!preparing||preparing.token!==token)return
  net.checkpointId=token
  net.checkpointOk=ok
  net.checkpointMs=preparing.captureMs
  net.commitMs=+(performance.now()-preparing.began).toFixed(2)
  net.prepareMs=prepareMs
  net.writeMs=writeMs
  if(ok){
    if(household||state.chapter)state.restoreHousehold(household)
    lastShared=preparing.shared
    for(const [role,p] of Object.entries(preparing.personal))lastPersonal.set(role,p)
  }else{
    // Roll back absent seats before an already waiting transfer can
    // capture the room again. Connected players keep their live books.
    for(const role of Object.keys(preparing.personal))state.restoreDepartedOrders(role,lastShared)
    nextAuto=performance.now()+5000
  }
  const {district}=preparing
  if(ok&&district)district.game.districtStops=district.book
  const captured=preparing.pendingTransfer
  preparing.resolve(ok)
  preparing=null
  if(captured){
    // Never broadcast a speculative bag, event or acknowledgement. A
    // rejected write leaves the previous checkpoint authoritative.
    if(!ok)return fail(Error('Transfer checkpoint rejected.'))
    pendingTransfer=null
    captured.resolve()
  }else if(pendingTransfer)persist() // an earlier snapshot was already in flight
}
function disconnect(c){
  delete c.campReply
  delete c.counterReply
  if(c.g){
    state.unbind(c.role)
    // A synchronous capture failure leaves no commit callback.
    if(!preparing)state.restoreDepartedOrders(c.role,lastShared)
    engine.remove(c.role)
  }
  clients.delete(c.role)
  inputs.delete(c.role)
}
function samples(){
  const grid=new Grid(180),zombies=new Set()
  grid.drivers=new Map()
  grid.cabins=new Map()
  grid.dense=clients.size>=16
  net.active=0
  for(const c of clients.values()){
    if(!c.g||!c.active||c.travelling)continue
    net.active++
    const g=c.g
    if(g.driving)grid.cabins.set(g.driving,driveState(g,inputs.get(c.role)?.input||{}))
    for(const id of [g.driving,g.board?.pickup&&g.board.id,g.pilot?.id,!g.helmSeat&&g.helm?.id])if(id)grid.drivers.set(id,c.role)
    for(const z of g.enemies)if(z.hp>0)zombies.add(z.id)
    const data={seq:tick,...pose(g,inputs.get(c.role)?.paused??true,true),passenger:g.passenger||null,
      role:c.role,epoch:c.epoch,name:c.profile.name,outfit:c.profile.outfit}
    if(g.human)data.humanWear=humanWear(g.humanState)
    if(clients.size>2){
      data.meta={...g.dna&&{dna:g.dna},...g.human&&{human:g.human},
        name:data.name,outfit:data.outfit,appearance:data.appearance,wear:data.wear}
      data.identity=JSON.stringify(data.meta)
    }
    sampleMount(g,grid)
    grid.add(g.p,data)
  }
  net.zombies=zombies.size
  net.heap=Math.round(process.memoryUsage().heapUsed/1048576)
  return grid
}
function display(c,grid=samples()){
  const data=encodeFrame(c.g,c.frame,grid)
  const known=c.frame.known??=new Map(),near=[],visible=new Set()
  grid.near(c.g.p,210,v=>{
    if(c.role===v.role)return
    const d=dist2(c.g.p,v.p)
    if(d>(known.has(v.role)?210:185)**2&&!(c.g.passenger&&v.car?.id===c.g.passenger))return
    near.push({d,v})
  })
  near.sort((a,b)=>a.d-b.d)
  const message={type:'frame',tick,seq:c.applied||0,held:c.held||0,actionAck:c.actionAck||0,
    decisions:c.decisions?.splice(0),...c.campReply&&{campReply:c.campReply},
    net}
  // Read only this buyer's counts from the same committed simulation
  // state as the pack channel, including a late receipt after rejoining.
  const reply=c.counterReply
  if(reply){
    const r=reply.receipt
    message.counterReply=reply.ok?{...reply,frame:data.seq,inventory:[c.g.bag.coins??0,
      ...(r.order??[r]).map(row=>c.g.bag[row.item]??0)]}:reply
  }
  let tail=''
  if(clients.size<=2){
    message.peer=near[0]?.v||null
    const peer=message.peer,prior=peer&&known.get(peer.role)
    // Refresh sparse identities with the other baselines. A client can
    // discard its first frame while waiting for a streamed sector. Omit
    // unchanged fitted clothes, but always send a reset to the base look.
    if(peer&&(data.seq%16===1||prior?.epoch!==peer.epoch)){
      const {dna,human}=clients.get(peer.role).g
      if(dna||human)message.peer={...peer,...dna&&{dna},...human&&{human}}
    }else if(peer){
      const same=peer.appearance&&prior.appearance===peer.appearance
      const dry=peer.humanWear&&prior.humanWear===peer.humanWear
      if(same||dry)message.peer={...peer,...same&&{appearance:undefined},...dry&&{humanWear:undefined}}
    }
    known.clear()
    if(peer)known.set(peer.role,{epoch:peer.epoch,appearance:peer.appearance,humanWear:peer.humanWear})
  }else{
    const peers=[]
    for(const {v} of near){
      let cache=known.get(v.role)
      if(cache?.epoch!==v.epoch)known.set(v.role,cache={epoch:v.epoch})
      visible.add(v.role)
      // A sender usually has only one pose and one event tail for all
      // recipients. Serialize each variant once, including the optional
      // subscriber baseline. Never reuse across different event cursors.
      const full=data.seq%16===1||v.identity!==cache.identity
      const cursor=cache.event||0
      const key=full?'full':cache.humanWear!==v.humanWear?'conditionDelta':'delta'
      const versions=v[key]??=new Map()
      let raw=versions.get(cursor)
      if(!raw){
        raw=JSON.stringify(packPeer(v,cache,full))
        versions.set(cursor,raw)
      }else{
        cache.identity=v.identity
        cache.humanWear=v.humanWear
        if(v.events?.length)cache.event=v.events.at(-1)[0]
      }
      peers.push(raw)
    }
    for(const id of known.keys())if(!visible.has(id))known.delete(id)
    // Only JSON.stringify output is joined here. The gateway never clones
    // or parses the numerical rows a second time.
    tail=',"peers":['+peers.join(',')+']'
  }
  const raw=JSON.stringify(message).slice(0,-1)+',"data":'+data.raw+tail+'}'
  send({op:'frame',role:c.role,epoch:c.epoch,raw})
}
function idle(g){return {input:{},paused:true,camYaw:g.camYaw,pitch:g.pitch}}
function simulate(){
  const now=performance.now()
  if(pendingTransfer){last=now;return}
  if(saveRequests.size&&now-lastCommit>=100)persist()
  const gap=(now-last)/1000
  if(gap>4*dt)net.late++
  elapsed=Math.min(4*dt,elapsed+gap)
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
    const start=performance.now()
    engine.step(dt,inputs)
    state.sync()
    tick++
    for(const c of clients.values())if(c.g&&c.active&&!c.travelling){
      trackPeer(c.g)
      c.held=c.seq===c.applied?(c.held||0)+dt:dt
      c.applied=c.seq
      // Distribute fan-out over the tick interval. A catch-up burst only
      // schedules one fresh snapshot per receiver, never a stale backlog.
      c.phase+=snapHz
      if(c.phase>=hz){c.phase-=hz;c.due=true;render=true}
    }
    net.stepMs=+(performance.now()-start).toFixed(2)
    for(const [role,{input}] of inputs){
      input.tap=input.shove=false
      const g=clients.get(role)?.g
      if(!g?.driving&&!g?.helm)input.jump=false
    }
  }
  if(render){
    const start=performance.now(),grid=samples()
    for(const c of clients.values())if(c.due&&c.g&&c.active&&!c.travelling){
      c.due=false
      display(c,grid)
    }
    net.frameMs=+(performance.now()-start).toFixed(2)
    if(metrics&&now>=nextReport){
      console.log(JSON.stringify({event:'simulation',tick,...net}))
      nextReport=now+5000
    }
  }
  if(now>=nextAuto||dirty&&now-lastCommit>1500)persist()
}
const clock=setInterval(()=>{
  if(!stopped)try{simulate()}catch(error){fail(error)}
},Math.floor(1000/hz/3))

let departures
async function lifecycle(m){
  if(stopped)return
  const {role,epoch}=m
  const c=clients.get(role)
  if(m.op==='stop'){
    clearInterval(clock)
    if(preparing)await preparing.promise
    persist()
    if(preparing)await preparing.promise
    stopped=true
    engine.close()
    send({op:'stopped'})
  }else if(m.op==='load'){
    // Resume the live object on same-seat reconnection. A delayed leave
    // from a superseded connection cannot evict the replacement.
    if(c?.g){
      delete c.campReply
      delete c.counterReply
      Object.assign(c,{epoch,seq:0,applied:0,actionAck:0,held:0,decisions:[],active:false,frame:{}})
      inputs.delete(role)
      ready(c)
      return
    }
    if(preparing&&Object.hasOwn(preparing.personal,role))await preparing.promise
    const client={role,epoch,profile:m.profile,phase:serial++*snapHz%hz,seq:0,active:false,frame:{}}
    clients.set(role,client)
    const personal=lastPersonal.has(role)?lastPersonal.get(role):m.personal
    const saved=restoreState(settings,personal,lastShared??m.shared,role)
    const g=await engine.add(role,m.profile,saved)
    client.g=g
    inputs.delete(role)
    g.onSave=()=>{dirty=true}
    g.onDead=()=>{dirty=true}
    state.sync()
    ready(client)
  }else if(m.op==='leave'){
    // Coalesce adjacent departures waiting behind the same revision. Each
    // seat must be in a capture before unbinding mutates the live world.
    if(preparing)await preparing.promise
    if(departures===m.batch)departures=null
    const leaving=new Set()
    for(const event of m.batch){
      const client=clients.get(event.role)
      if(client?.epoch===event.epoch)leaving.add(client)
    }
    if([...leaving].some(client=>client.g))persist()
    for(const client of leaving)disconnect(client)
    if(!clients.size){
      if(preparing)await preparing.promise
      send({op:'idle'})
    }
  }else if(c?.g&&epoch===c.epoch&&m.op==='regroup'){
    if(!c.active||!m.trip&&!m.point&&![...clients.values()].some(v=>v!==c&&v.active)||c.g.dead||c.g.driving||c.g.pilot||c.g.helm){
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
parentPort.on('message',receive)
function receive(m){
  if(stopped)return
  if(m.op==='committed')return committed(m)
  // Keep the next authenticated actions, explicit saves and seat changes
  // in transport order while a stock transfer is outstanding.
  if(pendingTransfer){
    pendingTransfer.promise.then(()=>receive(m)).catch(fail)
    return
  }
  if(['load','leave','stop','regroup'].includes(m.op)){
    if(m.op==='leave'){
      // Never keep driving on the last controls while a save completes.
      const current=clients.get(m.role)
      if(current?.epoch===m.epoch){
        delete current.campReply
        delete current.counterReply
        current.active=false
        inputs.delete(m.role)
      }
      if(departures){departures.push(m);return}
    }
    departures=m.op==='leave'?[m]:null
    const event=departures?{op:'leave',batch:departures}:m
    queue=queue.then(()=>lifecycle(event)).catch(fail)
    return
  }
  const c=clients.get(m.role)
  if(!c?.g||c.epoch!==m.epoch||c.travelling)return
  try{
    if(m.op==='counterAck'){
      if(c.counterReply?.seq===m.seq)delete c.counterReply
    }else if(m.op==='campAck'){
      // Only the socket epoch that requested this exact command can clear
      // its frame copy. Keep the durable world receipt for explicit retries.
      if(c.campReply?.seq===m.seq)delete c.campReply
    }else if(m.op==='active'){
      c.active=true
      c.frame={}
      display(c)
    }else if(m.op==='save'){
      // A simultaneous group save needs one coherent world revision. The
      // browser already waits for a reply before issuing its next request.
      if(saveRequests.has(c.role))emit(c,{type:'saveError',seq:m.seq,message:'Save already in progress.'})
      else saveRequests.set(c.role,{role:c.role,epoch:c.epoch,seq:m.seq})
    }else if(m.op==='districts'||m.op==='districtCommit'){
      visit(c,m).catch(()=>{
        if(!stopped&&clients.get(m.role)===c&&c.epoch===m.epoch)emit(c,{type:'districts',seq:m.seq,book:null})
      })
    }else if(c.active&&m.op==='controls'){
      const data=readControls(m.data)
      if(!data||m.seq<=c.seq)return
      const prev=inputs.get(c.role)?.input
      if(prev){
        for(const key of ['tap','shove','jump'])if(prev[key]&&!(key==='jump'&&(c.g.driving||c.g.helm)))data.input[key]=true
      }
      c.seq=m.seq
      c.received=performance.now()
      queueMountInput(c.g,data,inputs.get(c.role),c.received)
      inputs.set(c.role,data)
    }else if(c.active&&m.op==='action'&&(!c.g.dead||m.data?.campTake===1)){
      // The flag identifies a reply, never a grant or a source of authority.
      const marked=m.data?.campTake===1
      // An exception in a native pickup may follow a real bag mutation.
      // The outer failure handler must retire that simulation before any
      // frame or later checkpoint can publish an incomplete transfer.
      const camp=roomCampAction(state,c.role,m.data,tick,Math.round(c.g.clock*60000))
      const trading=['buy','buyList','sell'].includes(m.data?.cmd)
      let ok,sale
      try{
        sale=!camp&&!marked&&roomCounterAction(state,c.role,m.data)
        if(sale)c.counterReply={seq:m.seq,...sale}
        ok=camp?camp.ok:sale?sale.ok:!marked&&!!perform(c,m.data)
        if(marked)c.campReply=roomCampReply(c.role,m.seq,camp?.decision,camp?.supplies)
        trackPeer(c.g)
        c.actionAck=m.seq
        const decisions=c.decisions??=[]
        if(decisions.length>=64)decisions.shift()
        decisions.push([m.seq,ok])
        refreshAfterAction(c.frame,m.data)
      }
      catch(error){
        if(camp||trading)return fail(error)
        emit(c,{type:'error',message:'That action was invalid. Reopen the world.'})
        return
      }
      state.sync()
      if(sale?.ok&&!sale.replayed){
        const {receipt:r}=sale,market=c.g.trades[r.sink]
        pendingTransfer={role:c.role,purchase:r,...Promise.withResolvers(),
          after:{coins:c.g.bag.coins??0,till:market.float,items:(r.order??[r]).map(({item})=>
            ({quantity:c.g.bag[item],stock:market.shelf[item]}))}}
        persist()
      }else if(!sale&&ok&&trading){
        const counter=localCounter(c.g).id
        pendingTransfer={role:c.role,counter,coins:c.g.bag.coins??0,float:c.g.trades[counter].float,
          ...Promise.withResolvers()}
        persist()
      }else if(camp?.decision?.result.events.length){
        pendingTransfer={role:c.role,receipt:camp.decision.input.id,...Promise.withResolvers()}
        persist()
      }else if(camp?.supplies||!camp&&!sale&&m.data.cmd!=='shot')dirty=true
    }
  }catch(error){fail(error)}
}
