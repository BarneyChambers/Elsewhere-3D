import {randomBytes} from 'node:crypto'
import {WebSocket,WebSocketServer} from 'ws'

const id=bytes=>randomBytes(bytes).toString('hex')
const isRecord=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const text=(value,max)=>typeof value==='string'&&value.trim()&&[...value].length<=max&&
  !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(value)
const integer=(value,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=0&&value<=max
const near=(value,bound)=>Number.isFinite(value)&&Math.abs(value)<=bound
const outfits=['hiker','female-mechanic','fisherman']
const otherRole=slot=>slot.role==='host'?'guest':'host'
const open=ws=>ws?.readyState===WebSocket.OPEN

function validPose(m){
  const car=m.car
  return Object.keys(m).length===12&&integer(m.seq)&&Array.isArray(m.p)&&m.p.length===2&&
    m.p.every(n=>near(n,1e8))&&near(m.y,1e5)&&near(m.yaw,Math.PI*2+0.01)&&near(m.speed,1000)&&
    typeof m.crouch==='boolean'&&typeof m.air==='boolean'&&near(m.immersion,1)&&m.immersion>=0&&
    typeof m.dead==='boolean'&&typeof m.paused==='boolean'&&
    (car===null||isRecord(car)&&Object.keys(car).length===7&&text(car.id,128)&&
      !['__proto__','constructor','prototype'].includes(car.id)&&integer(car.model,9)&&
      integer(car.variant,299)&&integer(car.scheme,51)&&near(car.ride,1e5)&&near(car.pitch,7)&&near(car.bank,32))
}

// Refill both limits independently. Large world packets and tiny control messages
// consume different resources. Allow a short burst after a browser stalls.
function allowance(){
  let at=performance.now(),messages=60,bytes=262144
  return size=>{
    const now=performance.now(),dt=(now-at)/1000
    at=now
    messages=Math.min(60,messages+dt*50)-1
    bytes=Math.min(262144,bytes+dt*196608)-size
    return messages>=0&&bytes>=0
  }
}

function send(ws,message){
  if(open(ws))ws.send(JSON.stringify(message))
}
function reject(ws,message){
  if(!open(ws))return
  send(ws,{type:'error',message})
  ws.close(1008,'Room unavailable')
}
function seat(role,{name,outfit}){
  return {role,profile:{name:name.trim(),outfit},token:id(32),socket:null,timer:null}
}

// Rooms and their two reserved seats are owned by this process. A room ID
// permits joining the spare seat. Only the private token can reclaim a seat.
export function attachRooms(server,{origin,hostKey,tunnel,maxRooms=100,graceMs=45000,heartbeatMs=15000,helloMs=8000}={}){
  if(hostKey&&!/^[0-9a-f]{64}$/.test(hostKey))throw Error('HOST_KEY must be 64 lowercase hex characters.')
  if(origin){
    const url=new URL(origin)
    if(!['http:','https:'].includes(url.protocol)||url.pathname!=='/'||url.search||url.hash||url.username||url.password)
      throw Error('PUBLIC_ORIGIN must be the public HTTP(S) origin, without a path.')
    origin=url.origin
  }
  if(!integer(maxRooms,10000)||!maxRooms)throw Error('MAX_ROOMS must be an integer from 1 to 10000.')
  const rooms=new Map()
  const sockets=new WebSocketServer({noServer:true,perMessageDeflate:false,maxPayload:16384,
    maxFragments:32,maxBufferedChunks:256,closeTimeout:3000})

  function release(room,slot){
    clearTimeout(slot.timer)
    if(slot.role==='guest'){
      room.guest=null
      return
    }
    rooms.delete(room.id)
    if(room.guest){
      clearTimeout(room.guest.timer)
      reject(room.guest.socket,'The host closed this room.')
    }
  }
  function detach(ws,leaving=false){
    clearTimeout(ws.hello)
    const {room,slot}=ws
    if(!slot||slot.socket!==ws||!rooms.has(room.id))return
    slot.socket=null
    if(!leaving||slot.role==='guest')send(room[otherRole(slot)]?.socket,{type:'peer',peer:null})
    if(leaving)release(room,slot)
    else slot.timer=setTimeout(()=>release(room,slot),graceMs).unref()
  }
  function welcome(ws,m){
    if(!['host','join','resume'].includes(m.type)||typeof m.build!=='string'||!/^[a-f0-9]{64}$/.test(m.build))
      return reject(ws,'Reload the game and try again.')
    if(m.type!=='resume'&&(!text(m.name,24)||!outfits.includes(m.outfit)))
      return reject(ws,'Choose a name up to 24 characters and a valid outfit.')
    let room,slot
    if(m.type==='host'){
      if(hostKey&&m.hostKey!==hostKey)return reject(ws,'Only the server owner can create a room. Open your invitation link to join.')
      if(tunnel&&!tunnel.origin)return reject(ws,'The public link is still starting. Please try again.')
      if(!text(m.seed,64)||!integer(m.nonce,2147483647)||!['explore','survival'].includes(m.mode))
        return reject(ws,'Invalid world settings.')
      if(rooms.size>=maxRooms)return reject(ws,'The server is full. Try again later.')
      room={id:id(16),build:m.build,game:{seed:m.seed,mode:m.mode,nonce:m.nonce},host:seat('host',m),guest:null}
      slot=room.host
      rooms.set(room.id,room)
    }else{
      room=rooms.get(m.room)
      if(!room)return reject(ws,'Room expired. Ask the host for a new invite.')
      if(m.build!==room.build)return reject(ws,'Game versions differ. Both players should reload.')
      if(m.type==='join'){
        if(room.guest)return reject(ws,'This room is full.')
        if(!open(room.host.socket))return reject(ws,'The host is reconnecting. Try again shortly.')
        slot=room.guest=seat('guest',m)
      }else{
        slot=[room.host,room.guest].find(s=>s&&s.token===m.token)
        if(!slot)return reject(ws,'Your seat expired. Ask the host for a new invite.')
        clearTimeout(slot.timer)
        // A failed network may leave the old socket half-open. Its eventual
        // close event must never evict the replacement connection.
        reject(slot.socket,'This seat reconnected elsewhere.')
      }
    }
    clearTimeout(ws.hello)
    ws.room=room
    ws.slot=slot
    slot.socket=ws
    const other=room[otherRole(slot)]
    send(ws,{type:'welcome',room:room.id,token:slot.token,role:slot.role,game:room.game,
      ...(tunnel&&slot.role==='host'&&{inviteOrigin:tunnel.origin}),
      peer:open(other?.socket)?other.profile:null})
    send(other?.socket,{type:'peer',peer:slot.profile})
  }
  function connect(ws){
    ws.alive=true
    ws.hello=setTimeout(()=>reject(ws,'Room handshake timed out.'),helloMs).unref()
    const available=allowance()
    let sequence=-1
    ws.on('pong',()=>{ws.alive=true})
    ws.on('error',()=>ws.terminate())
    ws.on('close',()=>detach(ws))
    ws.on('message',(raw,binary)=>{
      if(!open(ws))return
      if(!available(raw.length))return reject(ws,'Too many updates. Reopen the game.')
      if(binary)return reject(ws,'Only text messages are supported.')
      let m
      try{m=JSON.parse(raw.toString())}catch{return reject(ws,'Unreadable update.')}
      if(!isRecord(m))return reject(ws,'Invalid message.')
      if(!ws.slot)return welcome(ws,m)
      const {room,slot}=ws
      if(m.type==='leave'){
        detach(ws,true)
        return ws.close(1000,'Left room')
      }
      if(m.type==='ping'&&integer(m.t))return send(ws,{type:'pong',t:m.t})
      if(m.type==='pose'&&validPose(m)){
        if(m.seq<=sequence)return
        sequence=m.seq
      }else if(m.type!=='world'||Object.keys(m).length!==2||!isRecord(m.data)||
        m.data.kind!==(slot.role==='host'?'snapshot':'intent')){
        return reject(ws,'Invalid game update.')
      }
      const peer=room[otherRole(slot)]?.socket
      if(!open(peer))return
      // Poses are replaceable. A persistently stalled peer must reconnect
      // for a fresh snapshot rather than accumulating an unbounded queue.
      if(peer.bufferedAmount>262144)return peer.terminate()
      if(m.type==='pose'&&peer.bufferedAmount>65536)return
      peer.send(raw,{binary:false})
    })
  }
  const heartbeat=setInterval(()=>{
    for(const ws of sockets.clients){
      if(!open(ws))continue
      if(!ws.alive){ws.terminate();continue}
      ws.alive=false
      ws.ping()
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
    if(sockets.clients.size>=maxRooms*2+32)return deny('503 Service Unavailable')
    sockets.handleUpgrade(req,socket,head,connect)
  }
  server.on('upgrade',upgrade)
  function close(){
    clearInterval(heartbeat)
    server.off('upgrade',upgrade)
    for(const room of rooms.values()){
      clearTimeout(room.host.timer)
      clearTimeout(room.guest?.timer)
    }
    rooms.clear()
    for(const ws of sockets.clients){
      clearTimeout(ws.hello)
      ws.close(1001,'Server restarting')
    }
    sockets.close()
  }
  return {close,canDownload:key=>!!key&&(key===hostKey||rooms.has(key))}
}
