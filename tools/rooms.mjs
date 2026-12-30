import {randomBytes} from 'node:crypto'
import {createRequire} from 'node:module'
import {WebSocket,WebSocketServer} from 'ws'
import {validDNA,humanContract,validPublicHuman,readHumanWear} from '../src/dna-format.mjs'
import {startRoom} from './dedicated-room.mjs'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {worldContract,worldIdentity} from '../Elsewhere/src/world-contract.js'

// A world seed is an exact identifier. Player names keep the separate text
// policy below. Check persisted settings before displacing a returning seat.
export function roomWorldKey(settings,expected,request=settings){
  try{
    const key=viewWorldKey(settings.seed,settings.generator)
    if(request.seed!==undefined&&request.seed!==settings.seed||
       request.planKey!==undefined&&request.planKey!==key)return null
    if(request.generator!==undefined&&viewWorldKey(settings.seed,request.generator)!==key)return null
    if(settings.worldContract!==undefined&&settings.worldContract!==worldContract||
       request.worldContract!==undefined&&request.worldContract!==worldContract)return null
    if(request.worldId!==undefined&&request.worldId!==worldIdentity(settings))return null
    if(settings.planKey!==undefined&&settings.planKey!==key)return null
    return expected===undefined||expected===key?key:null
  }catch{return null}
}

const id=bytes=>randomBytes(bytes).toString('hex')
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const text=(value,max)=>typeof value==='string'&&value.trim()&&[...value].length<=max&&
  !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(value)
const integer=(value,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=0&&value<=max
const near=(value,bound)=>Number.isFinite(value)&&Math.abs(value)<=bound
const outfits=['hiker','female-mechanic','fisherman']
const otherRole=slot=>slot.role==='host'?'guest':'host'
const open=ws=>ws?.readyState===WebSocket.OPEN
const invite=key=>typeof key==='string'&&/^[a-f0-9]{32}$/.test(key)
const packetLimit=16384,checkpointLimit=1048576

// Keep the simulation checkpoint intact for the worker. The welcome
// packet must not reveal room receipts or other seats' alarm locations.
// Each pickup decision travels only on the requesting actor's frame.
export function dedicatedWelcome(personal,shared){
  const alarms=shared?.roomLures!==undefined
  if(alarms||shared?.roomCamp!==undefined){
    shared={...shared}
    delete shared.roomLures
    delete shared.roomCamp
  }
  if(alarms&&personal?.lures||personal?.roomCamp!==undefined){
    personal={...personal}
    if(alarms)delete personal.lures
    delete personal.roomCamp
  }
  return {personal,shared}
}

// A byte limit alone permits very deep JSON. Bound nesting before handing
// an untrusted command to worker_threads' recursive structured clone.
function boundedPacket(value,depth=0){
  if(!value||typeof value!=='object')return true
  if(depth>=12)return false
  for(const key of Object.keys(value))if(!boundedPacket(value[key],depth+1))return false
  return true
}

function validTrim(t){
  return isRecord(t)&&Object.keys(t).length===(t.crank===undefined?8:11)&&
    (t.crank===undefined||near(t.crank,6.284)&&integer(t.effort,2)&&typeof t.brake==='boolean')&&
    (t.operator===null||integer(t.operator,7))&&(t.finish===null||integer(t.finish,7))&&
    (t.livery===null||integer(t.livery,10))&&typeof t.rack==='boolean'&&
    typeof t.legacy==='boolean'&&typeof t.lights==='boolean'&&near(t.steer,4)&&near(t.travel,1e12)
}
// Keep this standalone for packaged relay servers without the game source.
// Accept only the shipped visual ids and the matching animation channel.
const originals=new Set(['courier','warden','grouse','burst','falcon','comet'])
function validKit(k){
  if(!Array.isArray(k)||k.length!==5&&k.length!==6)return false
  const [id,pitch,focus,phase,t]=k
  if(typeof id!=='string'||!near(pitch,1.58)||typeof focus!=='boolean'||!near(t,1)||t<0)return false
  const number=/^fw[0-9]{3}$/.test(id)?Number(id.slice(2)):0
  if(id==='grenade'||number>=151&&number<=175)return k.length===5&&phase==='toss'
  if(id==='sword'||number>=101&&number<=150)return k.length===5&&['idle','rising','return','turn','riposte'].includes(phase)
  return (originals.has(id)||number>=1&&number<=100||number>=176&&number<=190)&&
    (phase==='idle'||phase==='load'||phase==='shot')&&
    (k.length===5||['iron','reflex','scope','precision'].includes(k[5]))
}
function validPose(m){
  const car=m.car
  const custom=Object.hasOwn(m,'appearance')
  const equipped=Object.hasOwn(m,'kit')
  const condition=Object.hasOwn(m,'humanWear')
  return (!custom||typeof m.appearance==='string'&&m.appearance.length<=8192)&&
    (!condition||!!readHumanWear(m.humanWear))&&
    Object.keys(m).length===12+Number(custom)+Number(equipped)+Number(condition)&&
    (!equipped||car===null&&!m.dead&&!m.air&&validKit(m.kit))&&
    integer(m.seq)&&Array.isArray(m.p)&&m.p.length===2&&
    m.p.every(n=>near(n,1e8))&&near(m.y,1e5)&&near(m.yaw,Math.PI*2+0.01)&&near(m.speed,1000)&&
    typeof m.crouch==='boolean'&&typeof m.air==='boolean'&&near(m.immersion,1)&&m.immersion>=0&&
    typeof m.dead==='boolean'&&typeof m.paused==='boolean'&&
    (car===null||isRecord(car)&&Object.keys(car).length===(car.trim===undefined?7:8)&&
      (car.trim===undefined||validTrim(car.trim))&&text(car.id,128)&&
      !['__proto__','constructor','prototype'].includes(car.id)&&integer(car.model,9)&&
      integer(car.variant,299)&&integer(car.scheme,51)&&near(car.ride,1e5)&&near(car.pitch,7)&&near(car.bank,32))
}

// Refill both limits independently. Large world packets and tiny control messages
// consume different resources. Allow a short burst after a browser stalls.
function allowance(burst=60,rate=50,capacity=262144,refill=196608){
  let at=performance.now(),messages=burst,bytes=capacity
  return size=>{
    const now=performance.now(),dt=(now-at)/1000
    at=now
    messages=Math.min(burst,messages+dt*rate)
    bytes=Math.min(capacity,bytes+dt*refill)
    if(messages<1||bytes<size)return false
    messages--
    bytes-=size
    return true
  }
}

function send(ws,message){
  if(!open(ws))return
  // A slow dedicated socket must reconnect to a new baseline. Never drop
  // one delta in isolation and leave all subsequent frames inconsistent.
  if(ws.epoch&&ws.bufferedAmount>checkpointLimit)return ws.terminate()
  ws.send(typeof message==='string'?message:JSON.stringify(message))
}
function reject(ws,message,code){
  if(!open(ws))return
  send(ws,{type:'error',message,code})
  ws.close(1008,'Room unavailable')
}
function seat(role,member){
  const profile=member&&{name:member.name.trim(),outfit:member.outfit,...member.dna&&{dna:member.dna},
    ...member.human&&{human:member.human}}
  return {role,profile,token:id(32),socket:null,timer:null}
}

// Keep live seats in memory, with optional durable worlds behind them.
// Only the private token can replace a still-connected player.
export function attachRooms(server,{origin,hostKey,tunnel,maxRooms=100,graceMs=45000,heartbeatMs=15000,helloMs=8000,
  worldDir,maxWorlds=128,dedicated=false,serverBuild,maxPlayers=50,hz=30,snapHz=10,metrics=false,heapMb=2048,
  seatBudget=maxPlayers*maxRooms,householdProvider,crewProfile}={}){
  if(hostKey&&!/^[0-9a-f]{64}$/.test(hostKey))throw Error('HOST_KEY must be 64 lowercase hex characters.')
  if(origin){
    const url=new URL(origin)
    if(!['http:','https:'].includes(url.protocol)||url.pathname!=='/'||url.search||url.hash||url.username||url.password)
      throw Error('PUBLIC_ORIGIN must be the public HTTP(S) origin, without a path.')
    origin=url.origin
  }
  if(!integer(maxRooms,10000)||!maxRooms)throw Error('MAX_ROOMS must be an integer from 1 to 10000.')
  if(dedicated&&!worldDir)throw Error('Dedicated simulation requires WORLD_DIR.')
  if(!dedicated)maxPlayers=2
  if(!integer(maxPlayers,200)||maxPlayers<2)throw Error('MAX_PLAYERS must be an integer from 2 to 200.')
  if(![20,30,60].includes(hz))throw Error('SIM_HZ must be 20, 30 or 60.')
  if(!integer(snapHz,20)||snapHz<5)throw Error('SNAPSHOT_HZ must be an integer from 5 to 20.')
  if(!integer(heapMb,8192)||heapMb<512)throw Error('ROOM_HEAP_MB must be an integer from 512 to 8192.')
  if(!Number.isSafeInteger(seatBudget)||seatBudget<2)throw Error('Invalid server seat budget.')
  const storage=worldDir&&createRequire(import.meta.url)('./world-store.mjs')
  const store=storage&&storage.openWorldStore(worldDir,maxWorlds,dedicated,householdProvider,crewProfile)
  const rooms=new Map()
  const sockets=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:store&&!dedicated?checkpointLimit:packetLimit,
    maxFragments:store?128:32,maxBufferedChunks:512,closeTimeout:3000})

  function release(room,slot){
    clearTimeout(slot.timer)
    if(room.slots.get(slot.role)!==slot)return
    room.slots.delete(slot.role)
    if(store){
      if(!room.slots.size&&!room.sim&&rooms.get(room.id)===room)rooms.delete(room.id)
      return
    }
    if(slot.role==='guest')return
    rooms.delete(room.id)
    const guest=room.slots.get('guest')
    if(guest){
      clearTimeout(guest.timer)
      reject(guest.socket,'The host closed this room.')
    }
  }
  const connected=room=>room?[...room.slots.values()].filter(slot=>open(slot.socket)):[]
  const peerOf=(players,slot)=>players.find(p=>p!==slot)?.profile??null
  function presence(players,except){
    for(const slot of players)if(slot!==except){
      const change=slot.role==='host'&&except?
        {guestSeat:Number(except.role.slice(5))||1,guestName:except.profile.name}:null
      send(slot.socket,{type:'peer',peer:peerOf(players,slot),online:players.length,...change})
    }
  }
  // World authority follows the active simulation. Neither the invite nor
  // the saved identities change when the first player leaves or reconnects.
  function promote(room,role){
    if(room.leader===role)return
    const previous=room.slots.get(room.leader)?.socket,next=room.slots.get(role)?.socket
    room.leader=role
    if(!role)return
    const state={type:'leader',revision:room.revision,shared:JSON.parse(room.sharedText)}
    for(const ws of [previous,next])if(open(ws)){
      ws.handoff=performance.now()
      send(ws,{...state,leader:ws===next})
    }
  }
  function detach(ws,leaving=false){
    clearTimeout(ws.hello)
    const {room,slot}=ws
    if(!slot||slot.socket!==ws||rooms.get(room.id)!==room||room.slots.get(slot.role)!==slot)return
    slot.socket=null
    const other=room.slots.get(otherRole(slot))
    if(dedicated)presence(connected(room))
    else if(store||!leaving||slot.role==='guest')send(other?.socket,{type:'peer',peer:null})
    if(dedicated&&ws.loaded)room.sim?.post(ws,'leave')
    else if(!dedicated&&store&&room.leader===slot.role)promote(room,open(other?.socket)?other.role:null)
    if(leaving)release(room,slot)
    else slot.timer=setTimeout(()=>release(room,slot),graceMs).unref()
  }
  function welcome(ws,m){
    if(dedicated&&(m.protocol!==2||serverBuild&&m.build!==serverBuild))
      return reject(ws,'Reload Elsewhere 3D to connect to the dedicated server.')
    if(dedicated&&m.worldContract!==undefined&&m.worldContract!==storage.worldContract)
      return reject(ws,'World generator versions differ. Reload Elsewhere 3D.')
    if(!['host','join','resume'].includes(m.type)||typeof m.build!=='string'||!/^[a-f0-9]{64}$/.test(m.build))
      return reject(ws,'Reload the game and try again.')
    const requestedKey=m.seed===undefined?m.planKey:roomWorldKey(m)
    if(m.seed!==undefined&&!requestedKey)return reject(ws,'Invalid world settings.')
    if(m.dna!==undefined&&!validDNA(m.dna))return reject(ws,'Invalid survivor DNA.')
    if(m.human!==undefined&&(m.humanContract!==humanContract||!validPublicHuman(m.human)))
      return reject(ws,'Invalid or incompatible human appearance.')
    const returning=store&&m.type==='host'&&invite(m.room)
    if(!returning&&m.type!=='resume'&&(!text(m.name,24)||!outfits.includes(m.outfit)))
      return reject(ws,'Choose a name up to 24 characters and a valid outfit.')
    let room,slot,durable
    let roomId=m.room
    if(m.type==='host'){
      if(hostKey&&m.hostKey!==hostKey)return reject(ws,'Only the server owner can create a room. Open your invitation link to join.')
      if(tunnel&&!tunnel.origin)return reject(ws,'The public link is still starting. Please try again.')
    }
    if(m.type==='host'&&!Object.hasOwn(m,'room')){
      if(!roomWorldKey(m)||!integer(m.nonce,2147483647)||!['explore','survival'].includes(m.mode))
        return reject(ws,'Invalid world settings.')
      if(rooms.size>=maxRooms)return reject(ws,'The server is full. Try again later.')
      room={id:id(16),build:m.build,game:{seed:m.seed,mode:m.mode,nonce:m.nonce},leader:'host',slots:new Map()}
      slot=seat('host',m)
      if(store&&!store.create(room.id,room.game,slot.profile))
        return reject(ws,'Saved world limit reached. Open an existing world.')
    }else{
      if(!invite(m.room))return reject(ws,'Invalid world invitation.')
      const member=dedicated&&store.member(m.room)
      if(member){
        if(returning||member.seat>=maxPlayers)return reject(ws,'This seat is unavailable.')
        roomId=member.room
      }
      room=rooms.get(roomId)
      if(room&&m.build!==room.build)return reject(ws,'Game versions differ. All players should reload.')
      if(room&&!roomWorldKey(room.game,requestedKey,m))return reject(ws,'World identity mismatch.')
      if(m.type==='resume'){
        slot=room&&[...room.slots.values()].find(s=>s.invitation===m.room&&s.token===m.token)
        if(!slot)return reject(ws,'Your seat expired. Reopen your world.',store?'resumeExpired':undefined)
      }else if(store){
        if(!room&&rooms.size>=maxRooms)return reject(ws,'The server is full. Try again later.')
        slot=returning?seat('host'):seat(member?'guest'+member.seat:'guest',m)
        if(open(room?.slots.get(slot.role)?.socket))return reject(ws,'This player is already connected.')
      }else{
        if(!room||m.type!=='join')return reject(ws,'Room expired. Ask the host for a new invite.')
        if(room.slots.has('guest'))return reject(ws,'This room is full.')
        if(!open(room.slots.get('host').socket))return reject(ws,'The host is reconnecting. Try again shortly.')
        slot=seat('guest',m)
      }
    }
    if(store){
      const saved=store.load(room?.id??roomId,slot.role,slot.profile,game=>{
        const key=roomWorldKey(game,requestedKey,m)
        return !!key&&(!room||!!roomWorldKey(room.game,key))
      })
      if(saved?.worldMismatch)return reject(ws,'World identity mismatch.')
      if(!saved)return reject(ws,'Unknown world. Check the invitation.')
      const {game,profile,personal,shared,revision}=saved
      const key=roomWorldKey(game,requestedKey,m)
      if(!key||room&&!roomWorldKey(room.game,key))return reject(ws,'World identity mismatch.')
      room??={id:roomId,build:m.build,game,slots:new Map()}
      if(!open(room.slots.get(room.leader)?.socket))room.leader=slot.role
      room.sharedText=JSON.stringify(shared)
      room.revision=revision
      slot.profile=profile
      if(profile.human!==undefined&&(m.humanContract!==humanContract||!validPublicHuman(profile.human)))
        return reject(ws,'Incompatible saved appearance. Reload Elsewhere 3D.')
      durable={durable:true,leader:room.leader===slot.role,profile,personal,shared,revision}
      if(dedicated){
        ws.epoch=id(8)
        Object.assign(durable,dedicatedWelcome(personal,shared))
        durable.dedicated=true
        durable.leader=false
        durable.maxPlayers=maxPlayers
        durable.worldId=storage.worldIdentity(room.game)
        if(slot.role==='host'){
          durable.invites=store.invites(room.id,maxPlayers)
          durable.guestNames=store.guestNames(room.id,maxPlayers)
        }
      }
    }
    const planKey=roomWorldKey(room.game,requestedKey,m)
    if(!planKey)return reject(ws,'World identity mismatch.')
    const previous=room.slots.get(slot.role)
    if(dedicated&&previous?.socket?.loaded)room.sim?.post(previous.socket,'leave')
    clearTimeout(previous?.timer)
    reject(previous?.socket,'This seat reconnected elsewhere.')
    clearTimeout(ws.hello)
    rooms.set(room.id,room)
    room.slots.set(slot.role,slot)
    ws.room=room
    ws.slot=slot
    slot.socket=ws
    slot.invitation=m.room??room.id
    const players=connected(room)
    send(ws,{type:'welcome',room:slot.invitation,token:slot.token,role:slot.role,game:room.game,
      ...(m.protocol===2||m.planKey!==undefined?{planKey}:{}),
      ...m.humanContract===humanContract&&{humanContract},
      ...(tunnel&&slot.role==='host'&&{inviteOrigin:tunnel.origin}),
      ...durable,...dedicated&&{online:players.length},peer:peerOf(players,slot)})
    if(dedicated)presence(players,slot)
    else send(room.slots.get(otherRole(slot))?.socket,{type:'peer',peer:slot.profile})
  }
  function simulation(ws,m){
    const {room,slot}=ws
    if(slot.socket!==ws)return
    if(m.type==='load'&&!ws.loaded){
      let loaded=0
      for(const client of sockets.clients)if(client.loaded&&open(client))loaded++
      if(loaded>=seatBudget)return reject(ws,'Server capacity reached. Your character is saved. Try again shortly.')
      try{
        const saved=store.load(room.id,slot.role,slot.profile)
        if(!room.sim)room.sim=startRoom(room,store,{send,reject,hz,snapHz,metrics,heapMb,idle:failed=>{
          room.sim=null
          if(failed||!room.slots.size){
            for(const seat of room.slots.values())clearTimeout(seat.timer)
            if(rooms.get(room.id)===room)rooms.delete(room.id)
          }
        }})
        ws.loaded=true
        room.sim.post(ws,'load',{profile:slot.profile,personal:saved.personal,shared:saved.shared})
      }catch{reject(ws,'Cannot open the dedicated world. Try again shortly.')}
      return
    }
    if(!ws.simReady||!room.sim)return reject(ws,'Wait for the world to finish loading.')
    if(m.type==='active'&&ws.activations(0))return room.sim.post(ws,'active')
    if((m.type==='campAck'||m.type==='counterAck')&&integer(m.seq)&&m.seq>0&&m.seq<=ws.command)
      return room.sim.post(ws,m.type,{seq:m.seq})
    if(m.type==='save'&&integer(m.seq)&&m.seq>ws.saved){
      if(!ws.saves(0))return send(ws,{type:'saveError',seq:m.seq,message:'Please wait a moment before saving again.'})
      ws.saved=m.seq
      return room.sim.post(ws,'save',{seq:m.seq})
    }
    if(m.type==='districts'||m.type==='districtCommit'){
      const commit=m.type==='districtCommit'
      if(!integer(m.seq)||m.seq<=0||room.game.mode!=='explore'||
         Object.keys(m).length!==(commit?2:3)||!commit&&typeof m.remember!=='boolean'||
         (commit?m.seq!==ws.districtOpen:m.seq<=ws.districtSeq||!ws.visits(0)))
        return send(ws,{type:'districts',seq:integer(m.seq)?m.seq:0,book:null})
      ws.districtSeq=m.seq
      ws.districtOpen=commit?0:m.seq
      return room.sim.post(ws,m.type,{seq:m.seq,...!commit&&{remember:m.remember}})
    }
    if(m.type==='regroup'){
      if(m.point!=null&&(room.game.mode!=='explore'||!Array.isArray(m.point)||m.point.length!==2||!m.point.every(n=>near(n,2**39))))
        return send(ws,{type:'destination',point:null})
      if(m.trip&&(!isRecord(m.trip)||!text(m.trip.source,256)||!text(m.trip.id,256)||m.trip.line!=null&&!text(m.trip.line,256)))
        return send(ws,{type:'destination',point:null})
      if(!ws.regroups(0))return send(ws,{type:'destination',point:null})
      return room.sim.post(ws,'regroup',{point:m.point,trip:m.trip})
    }
    if((m.type==='controls'||m.type==='action')&&integer(m.seq)&&isRecord(m.data)){
      if(m.seq<=ws.command)return
      ws.command=m.seq
      return room.sim.post(ws,m.type,{data:m.data,seq:m.seq})
    }
    reject(ws,'Invalid dedicated server command.')
  }
  function save(ws,m){
    const {room,slot}=ws
    const fail=message=>send(ws,{type:'saveError',seq:integer(m.seq)?m.seq:0,message})
    if(!integer(m.seq)||m.seq<=ws.saved||!integer(m.revision)||
      m.personal!==null&&!isRecord(m.personal)||m.shared!==undefined&&!isRecord(m.shared))
      return fail('Invalid or obsolete checkpoint.')
    if(m.shared!==undefined){
      if(room.leader!==slot.role)return fail('World authority changed. Retry your personal save.')
      if(m.revision!==room.revision)return fail('World changed. Reopen the world before saving.')
    }
    let result
    try{result=store.save(room,slot,m)}
    catch{return fail('Could not write the checkpoint. Please try again.')}
    if(result.message)return fail(result.message)
    ws.saved=m.seq
    send(ws,{type:'saved',seq:m.seq,revision:room.revision})
    const peer=room.slots.get(otherRole(slot))?.socket
    if(result.changed&&open(peer)){
      if(peer.bufferedAmount>checkpointLimit)return peer.terminate()
      send(peer,{type:'shared',shared:m.shared,revision:room.revision})
    }
  }
  function connect(ws){
    ws.alive=true
    ws.hello=setTimeout(()=>reject(ws,'Room handshake timed out.'),helloMs).unref()
    const available=dedicated?allowance(120,100):allowance()
    const checkpoints=allowance(5,1,5*checkpointLimit,checkpointLimit)
    ws.saved=-1
    if(dedicated){
      ws.command=0
      ws.visits=allowance(3,1)
      ws.districtSeq=ws.districtOpen=0
      ws.regroups=allowance(1,1/3)
      ws.activations=allowance(3,.5)
      ws.saves=allowance(3,1)
    }
    let sequence=-1
    ws.on('pong',()=>{ws.alive=true})
    // ws already begins a close handshake for oversized frames. Give it a
    // chance to send the close code before the three-second timeout.
    ws.on('error',()=>{if(open(ws))ws.terminate()})
    ws.on('close',()=>detach(ws))
    ws.on('message',(raw,binary)=>{
      if(!open(ws))return
      if(binary)return reject(ws,'Only text messages are supported.')
      const large=raw.length>packetLimit
      if(large&&(!store||!ws.slot||!checkpoints(raw.length)))return reject(ws,'Oversized or excessive update.')
      let m
      try{m=JSON.parse(raw.toString())}catch{return reject(ws,'Unreadable update.')}
      if(!isRecord(m)||dedicated&&!boundedPacket(m))return reject(ws,'Invalid message.')
      if(!dedicated&&store&&ws.slot&&m.type==='checkpoint'){
        if(!large&&!checkpoints(raw.length)){
          if(!available(raw.length))return reject(ws,'Too many updates. Reopen the game.')
          return send(ws,{type:'saveError',seq:integer(m.seq)?m.seq:0,message:'Saving too often. Try again shortly.'})
        }
        return save(ws,m)
      }
      if(large)return reject(ws,'Oversized game update.')
      if(!available(raw.length))return reject(ws,'Too many updates. Reopen the game.')
      if(!ws.slot){
        try{return welcome(ws,m)}
        catch{return reject(ws,'Could not open the saved world. Please try again.')}
      }
      const {room,slot}=ws
      if(!dedicated&&store&&m.type==='active'){
        ws.active=true
        if(!room.slots.get(room.leader)?.socket?.active)promote(room,slot.role)
        return
      }
      if(m.type==='leave'){
        detach(ws,true)
        return ws.close(1000,'Left room')
      }
      if(m.type==='ping'&&integer(m.t))return send(ws,{type:'pong',t:m.t})
      if(dedicated)return simulation(ws,m)
      if(m.type==='pose'&&validPose(m)&&(m.humanWear===undefined||slot.profile.human)){
        if(m.seq<=sequence)return
        sequence=m.seq
      }else if(m.type!=='world'||Object.keys(m).length!==2||!isRecord(m.data)){
        return reject(ws,'Invalid game update.')
      }else if(m.data.kind!==(slot.role===room.leader?'snapshot':'intent')){
        // Allow in-flight packets from just before a handoff to drain.
        if(ws.handoff!==undefined&&performance.now()-ws.handoff<3000)return
        return reject(ws,'Invalid game update.')
      }
      const peer=room.slots.get(otherRole(slot))?.socket
      if(!open(peer))return
      // Poses are replaceable. A persistently stalled peer must reconnect
      // for a fresh snapshot rather than accumulating an unbounded queue.
      if(peer.bufferedAmount>(store?2*checkpointLimit+262144:262144))return peer.terminate()
      if(m.type==='pose'&&peer.bufferedAmount>65536)return
      peer.send(raw,{binary:false})
    })
  }
  let usage=metrics&&performance.eventLoopUtilization()
  const heartbeat=setInterval(()=>{
    let loaded=0,queuedBytes=0,peakSocketBytes=0
    for(const ws of sockets.clients){
      if(!open(ws))continue
      if(!ws.alive){ws.terminate();continue}
      if(metrics){
        if(ws.loaded)loaded++
        queuedBytes+=ws.bufferedAmount
        peakSocketBytes=Math.max(peakSocketBytes,ws.bufferedAmount)
      }
      ws.alive=false
      ws.ping()
    }
    if(metrics){
      const loop=performance.eventLoopUtilization(usage)
      usage=performance.eventLoopUtilization()
      console.log(JSON.stringify({event:'gateway',rooms:rooms.size,sockets:sockets.clients.size,loaded,
        queuedBytes,peakSocketBytes,rssMiB:Math.round(process.memoryUsage().rss/1048576),
        eventLoopUtilization:+loop.utilization.toFixed(3)}))
    }
  },heartbeatMs).unref()

  function upgrade(req,socket,head){
    const expected=tunnel?'http://127.0.0.1:'+server.address().port:origin||'http://'+req.headers.host
    function deny(status){
      socket.once('error',()=>socket.destroy())
      socket.end('HTTP/1.1 '+status+'\r\nConnection: close\r\n\r\n',()=>socket.destroy())
    }
    const fromTunnel=tunnel?.origin&&req.headers.origin===tunnel.origin
    if(req.url!=='/ws'||(!fromTunnel&&req.headers.origin!==expected))return deny('403 Forbidden')
    if(sockets.clients.size>=maxRooms*maxPlayers+32)return deny('503 Service Unavailable')
    sockets.handleUpgrade(req,socket,head,connect)
  }
  server.on('upgrade',upgrade)
  function close(){
    clearInterval(heartbeat)
    const simulations=[]
    server.off('upgrade',upgrade)
    for(const room of rooms.values()){
      if(room.sim)simulations.push(room.sim.stop())
      for(const seat of room.slots.values())clearTimeout(seat.timer)
    }
    rooms.clear()
    for(const ws of sockets.clients){
      clearTimeout(ws.hello)
      ws.close(1001,'Server restarting')
    }
    sockets.close()
    if(simulations.length)return Promise.allSettled(simulations).then(()=>store.close())
    if(store)store.close()
  }
  function catalog(key){
    const owner=hostKey?key===hostKey:key===undefined
    if(!store){
      // Preview a temporary invite without claiming its guest seat or
      // exposing the seed, host profile or any other live rooms.
      if(owner||key===undefined)return {temporary:true}
      const room=invite(key)&&rooms.get(key)
      return room&&open(room.slots.get('host')?.socket)?{temporary:true,mode:room.game.mode}:null
    }
    if(!owner&&!invite(key))return null
    const member=!owner&&dedicated&&store.member(key)
    if(member&&member.seat>=maxPlayers)return null
    const list=store.list(owner?undefined:key)
    if(!owner&&!list.length)return null
    return {worlds:list.map(world=>{
      const room=rooms.get(member?.room??world.room)
      const online=connected(room).length
      return {...world,online}
    })}
  }
  return {close,catalog,
    canDownload:key=>!!key&&(key===hostKey||rooms.has(key)||
      !!(store&&invite(key)&&(store.has(key)||store.member(key)?.seat<maxPlayers)))}
}
