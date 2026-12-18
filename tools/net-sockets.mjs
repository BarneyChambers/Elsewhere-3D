// Exercise the actual gateway, simulation and atlas over ephemeral loopback
// sockets. The load generator cannot connect to an external server.
// node tools/net-sockets.mjs --tls --players 5 --rtt 100 --jitter 12 --loss 3 --seconds 15 --travel
// Add --survival --horde 250 (or 500 or 1000) without --travel for a dense infected trial.
// --together delays activation until the whole group has loaded its terrain.
// --restore copies an online backup into a clean gateway process and checks all saved seats.
// --defend alternates short steps on the same street instead of spiralling away from the group.
// --replicas replays pending inputs and passenger motion on independent client maps during a drive.
// --contend 20 races for one structure, one boot item and one passenger seat.
// --drive 4000 follows a generated road with a passenger and optional roadside observers.
// --underground walks through trains at two connected stations in Survival.
// --interchange visits all three platforms of a deep station and climbs back out.
// --tunnelRestart reopens the dedicated room between the two stations.
// --mixed rotates a sidearm, SMG and rifle through the active seats.
// --conserve slows fire after 20 seconds to stretch the starting ammunition over a longer soak.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomBytes} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,readFile,rm} from 'node:fs/promises'
import {createServer as httpServer} from 'node:http'
import {createServer as httpsServer} from 'node:https'
import {cpus,tmpdir,totalmem} from 'node:os'
import {join} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {parseArgs} from 'node:util'
import {WebSocket} from 'ws'
import {stressHorde} from './net-horde.mjs'

const defaults={players:2,seconds:10,rtt:0,jitter:0,loss:0,kbps:0,duplicate:0,hz:30,snapHz:10,heap:1024,seed:17,horde:0,drive:0,contend:0}
const options=Object.fromEntries(Object.keys(defaults).map(k=>[k,{type:'string'}]))
for(const key of ['tls','legacy','travel','survival','restart','restore','sustain','together','defend','mixed','conserve','trailer','underground','replicas','tunnelRestart','interchange'])
  options[key]={type:'boolean'}
const {values}=parseArgs({options})
if(Number(values.contend)){
  values.players??=4
  values.together??=true
  values.seconds??=60+8*Number(values.contend)
}
if(values.interchange)values.underground=true
if(values.underground){values.survival=true;values.players??=4;values.seconds??=600;values.together??=true}
if(values.drive&&values.seconds===undefined)values.seconds=Math.ceil(60+Number(values.drive)/8)
for(const [k,v] of Object.entries(defaults)){
  values[k]=Number(values[k]??v)
  assert(Number.isSafeInteger(values[k])&&values[k]>=0,'Invalid '+k)
}
const {players,seconds,rtt,jitter,loss,kbps,duplicate,hz,snapHz,heap,legacy,tls}=values
const wireFormat=!legacy&&players>2&&await import('../src/peer-wire.js')
const horde=!legacy&&values.survival&&await import('../src/horde-wire.js')
assert(players>=2&&players<=(legacy?2:200)&&seconds>=2&&seconds<=86400)
assert(loss<=100&&duplicate<=100&&jitter<=2000&&rtt<=5000)
assert(!values.survival||!values.travel,'Travel requires Exploration')
assert(!values.restore||!legacy,'Recovery exercise requires the dedicated gateway')
assert(!values.mixed||!legacy,'Mixed weapons require individual shot acknowledgements')
assert(!values.contend||!legacy&&players>=3&&!values.drive&&!values.survival&&!values.travel&&
  !values.defend&&!values.mixed&&!values.conserve,'Contention requires at least three dedicated Exploration seats')
assert(!values.replicas||values.drive,'Client vehicle replay requires --drive')
assert(!values.tunnelRestart||values.underground,'A tunnel restart requires --underground')
assert(!values.underground||!legacy&&!values.horde&&!values.drive&&!values.defend&&!values.mixed&&!values.conserve,
  'The station journey uses natural Survival groups and its own movement and equipment commands')
assert(!values.trailer||values.drive,'The caravan requires --drive')
assert(!values.drive||!legacy&&!values.survival&&!values.travel&&!values.defend&&!values.mixed&&!values.conserve,
  'The drive uses a dedicated Exploration room with vehicle controls')
assert(!values.drive||values.drive>=(players>2?600:300)&&values.drive<=4800,
  'Choose a drive of 300–4800 m, at least 600 m with roadside observers')
assert(!values.horde||(horde&&[250,500,1000].includes(values.horde)),'--horde requires Survival and 250, 500 or 1000 infected')
// Replace only the worker constructor imported by this loopback room.
// No test command, setting or bootstrap is exposed by the shipped gateway.
const hook=values.horde?await stressHorde(players,values.horde):null
const {attachRooms}=await import('./rooms.mjs')
hook?.deregister()
const now=()=>performance.now()
const build=randomBytes(32).toString('hex'),hostKey=randomBytes(32).toString('hex')
const game=values.underground?{seed:'Halcyon',nonce:29,mode:'survival'}:{seed:'Rye',nonce:2,mode:values.survival?'survival':'explore'}
const worldDir=await mkdtemp(join(tmpdir(),'elsewhere-network-'))
const report={node:process.version,cpu:cpus()[0].model,ramGiB:+(totalmem()/2**30).toFixed(2),
  transport:tls?'wss':'ws',game,...values,started:new Date().toISOString(),sent:0,received:0,
  serverFrames:0,stalls:0,reorders:0,duplicates:0,peakDelayedBytes:0,peakSocketBytes:0,peakRssMiB:0,
  peakPeers:0,peakZombies:0,fired:0,confirmed:0,rejected:0,hit:0,reasons:{},remoteShots:0}
const times={}
function sample(name,ms){
  if(!Number.isFinite(ms))return
  const series=times[name]??={values:[],count:0}
  series.values[series.count++%65536]=ms
}
function summary(){
  return Object.fromEntries(Object.entries(times).map(([name,{values,count}])=>{
    values.sort((a,b)=>a-b)
    return [name,{count,ms:[.5,.95,.99].map(p=>+values[Math.ceil(p*values.length)-1].toFixed(2))}]
  }))
}
let server,rooms,origin,ca,error,measuring=false
const clients=new Set(),kills=new Set()
function fail(e){error??=e}
async function wait(test,label,timeout=15000){
  const end=now()+timeout
  while(!test()){
    if(error)throw error
    if(now()>end)throw Error('Timeout waiting for '+label)
    await pause(10)
  }
  if(error)throw error
}
async function start(){
  if(tls){
    const key=join(worldDir,'loopback.key'),cert=join(worldDir,'loopback.crt')
    if(!ca){
      execFileSync(process.env.OPENSSL||'openssl',['req','-new','-newkey','rsa:2048','-nodes','-x509','-days','1',
        '-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1','-keyout',key,'-out',cert],{stdio:'pipe',windowsHide:true})
      ca=await readFile(cert)
    }
    server=httpsServer({key:await readFile(key),cert:ca})
  }else server=httpServer()
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  origin=(tls?'https':'http')+'://127.0.0.1:'+server.address().port
  rooms=attachRooms(server,{origin,hostKey,worldDir,dedicated:true,serverBuild:build,maxPlayers:players,
    maxRooms:1,hz,snapHz,heapMb:heap})
}
async function stop(){
  const flushed=rooms?.close()
  rooms=null
  for(const c of clients)c.close()
  if(server?.listening)await new Promise(resolve=>server.close(resolve))
  await flushed
}

// Model ordered delivery, not raw IP loss. A simulated lost message stalls
// this direction for an extra RTT. Reordered arrivals must wait their turn.
// Bandwidth and delay are per direction, per connection. Hard fail on overload.
function direction(client,deliver,seed){
  let wire=0,arrival=0,queued=0
  const pending=[]
  function drain(){
    const delay=Math.ceil(pending[0].due-now())
    const timer=setTimeout(()=>{
      client.timers.delete(timer)
      while(pending.length&&pending[0].due<=now()){
        const {raw,size}=pending.shift()
        queued-=size
        if(client.ws.readyState===WebSocket.OPEN)try{deliver(raw,size)}catch(e){fail(e)}
      }
      if(pending.length)drain()
    },Math.max(1,delay))
    client.timers.add(timer)
  }
  function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/2**32}
  return (raw,size=Buffer.byteLength(raw))=>{
    if(queued+size>2097152||pending.length>=2048)return fail(Error('Impairment queue exhausted'))
    queued+=size
    report.peakDelayedBytes=Math.max(report.peakDelayedBytes,queued)
    const t=now()
    wire=Math.max(wire,t)+(kbps?size*8/kbps:0)
    let due=wire+Math.max(0,rtt/2+(random()*2-1)*jitter)
    if(random()*100<loss){due+=Math.max(30,rtt);report.stalls++}
    if(due<arrival)report.reorders++
    arrival=Math.max(arrival,due)
    pending.push({raw,size,due:arrival})
    if(pending.length===1)drain()
  }
}

async function connect(i,hello){
  const began=now()
  const ws=new WebSocket(origin.replace(/^http/,'ws')+'/ws',{origin,ca,perMessageDeflate:false})
  const c={i,ws,timers:new Set(),seq:0,serial:0,state:{},frames:0,sent:0,received:0,commands:new Map(),
    shots:new Map(),remote:new Map(),profiles:new Map(),maxPeers:0,moved:0,crowd:{},deaths:new Set(),close(){
      clients.delete(c)
      for(const t of c.timers)clearTimeout(t)
      c.timers.clear()
      ws.terminate()
    }}
  clients.add(c)
  const seed=values.seed*1009+i*2
  const outbound=direction(c,(raw,size)=>{
    if(measuring){c.sent+=size;report.sent+=size}
    ws.send(raw)
    report.peakSocketBytes=Math.max(report.peakSocketBytes,ws.bufferedAmount)
  },seed)
  const inbound=direction(c,(m,size)=>{
    if(measuring){c.received+=size;report.received+=size}
    if(m.type==='error'||m.type==='saveError')throw Error(m.message)
    if(m.type==='frame'){
      const t=now()
      if(values.horde&&m.net?.active===players)report.peakZombies=Math.max(report.peakZombies,m.net.zombies)
      if(measuring){
        if(c.last)sample('frameGap',t-c.last)
        c.last=t
        report.serverFrames++
        if(i===0&&m.net){
          sample('step',m.net.stepMs)
          sample('frame',m.net.frameMs)
          if(m.net.checkpointId&&m.net.checkpointId!==report.net?.checkpointId){
            assert(m.net.checkpointOk,'Background checkpoint failed')
            sample('capture',m.net.checkpointMs)
            sample('prepare',m.net.prepareMs)
            sample('write',m.net.writeMs)
            sample('commit',m.net.commitMs)
          }
          report.peakZombies=Math.max(report.peakZombies,m.net.zombies||0)
          report.net=m.net
        }
      }
      c.frames++
      Object.assign(c.state,m.data)
      if(m.data.hordeDelta&&horde){
        horde.decodeHorde(c.state,m.data,c.crowd)
        for(const z of c.state.enemies||[])if(z.hp<=0)c.deaths.add(z.id)
      }
      const peers=m.peers?.map(row=>{
        const peer=wireFormat.unpackPeer(row,m.tick,Math.round(m.data.time*1000),c.profiles.get(row[0]))
        assert(peer,'Missing peer baseline')
        c.profiles.set(peer.role,peer)
        return peer
      })||(m.peer?[m.peer]:[])
      c.maxPeers=Math.max(c.maxPeers,peers.length)
      report.peakPeers=Math.max(report.peakPeers,peers.length)
      for(const peer of peers){
        const id=peer.role??peer.id??peer.name
        for(const [seq,,type] of peer.events||[])if(seq>(c.remote.get(id)||0)){
          c.remote.set(id,seq)
          if(type==='shot')report.remoteShots++
        }
      }
      for(const [seq,cmd] of c.commands){
        const ack=cmd.action?(legacy?m.seq:m.actionAck):m.seq
        if(ack>=seq){
          c.commands.delete(seq)
          if(cmd.sample)sample(cmd.action?'actionAck':'inputAck',t-cmd.t)
        }
      }
      for(const shot of m.data.shots||[])if(c.shots.has(shot.serial)){
        sample('shotResult',t-c.shots.get(shot.serial))
        c.shots.delete(shot.serial)
        if(shot.rejected)report.rejected++
        else report.confirmed++
        if(shot.hit)report.hit++
        if(values.mixed){
          const row=report.weaponShots[c.weapon]
          if(shot.rejected)row.rejected++
          else row.accepted++
          if(shot.hit)row.hits++
        }
        if(shot.down)for(const [id,hp] of shot.targets||[])if(hp===0)kills.add(id)
        report.reasons[shot.reason]=(report.reasons[shot.reason]||0)+1
      }
      if(measuring&&c.spawn)c.moved=Math.max(c.moved,Math.hypot(c.spawn[0]-c.state.p[0],c.spawn[1]-c.state.p[1]))
      c.onFrame?.(m,peers)
    }else if(m.type==='pong')sample('ping',now()-m.t)
    else c[m.type]=m
  },seed+1)
  ws.on('message',data=>{
    const message=JSON.parse(data.toString())
    if(message.type==='error')fail(Error(message.message))
    else inbound(message,data.length)
  })
  ws.on('error',fail)
  ws.on('close',()=>{if(clients.has(c))fail(Error('Unexpected server disconnect for player '+i))})
  c.send=m=>outbound(JSON.stringify(m))
  c.command=(type,data)=>{
    const seq=++c.seq
    if(c.commands.size>=2048)throw Error('Input acknowledgements stalled')
    c.commands.set(seq,{t:now(),action:type==='action',sample:measuring})
    const packet={type,seq,data}
    c.send(packet)
    if(!legacy&&duplicate&&seq*37%100<duplicate){c.send(packet);report.duplicates++}
  }
  c.input=(input={},camYaw=0)=>c.command('controls',{camYaw,pitch:0,paused:false,input})
  c.act=data=>c.command('action',data)
  await once(ws,'open')
  c.send({...hello,build,protocol:2})
  await wait(()=>c.welcome,'welcome')
  assert.equal(c.welcome.role,i===0?'host':i===1?'guest':'guest'+i)
  assert.deepEqual(c.welcome.game,game)
  c.play=async cohort=>{
    c.send({type:'load'})
    await wait(()=>c.ready,'terrain',120000)
    if(cohort)await wait(()=>cohort.every(v=>v.ready),'group terrain',120000)
    c.send({type:'active'})
    await wait(()=>c.frames,'spawn')
    c.spawn=c.state.p.slice()
    sample('join',now()-began)
  }
  return c
}

function aimAtNearest(state,yaw){
  const {p,y,enemies}=state
  let distance=95,pitch=0
  for(const z of enemies||[]){
    if(!(z.hp>0))continue
    const dx=z.p[0]-p[0],dz=z.p[1]-p[1],d=Math.hypot(dx,dz)
    if(d>=distance)continue
    distance=d
    yaw=Math.atan2(dx,-dz)
    pitch=Math.atan2(y+1.37-(z.floorY??y)-1.18,d)
  }
  return {camYaw:yaw,pitch,ray:[0,1.37,0,Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]}
}
async function scenario(){
  if(values.underground){
    const {prepareJourney,runJourney}=await import('./net-journey.mjs')
    return {plan:await prepareJourney(worldDir,game,players,values.interchange),run:runJourney}
  }
  if(values.drive){
    const {prepareRoad,runRoad}=await import('./net-road.mjs')
    return {plan:await prepareRoad(worldDir,game,players,values.drive,values.trailer),run:runRoad}
  }
  if(values.contend){
    const {prepareContention,runContention}=await import('./net-contention.mjs')
    return {plan:await prepareContention(worldDir,game,players),run:runContention}
  }
}
async function equip(group,weapons){
  if(values.mixed)report.weaponShots={}
  for(const c of group){
    c.weapon=weapons[c.i%weapons.length]
    if(values.mixed)report.weaponShots[c.weapon]??={accepted:0,rejected:0,hits:0}
    c.act({cmd:'pack',kind:'selectGun',k:c.weapon})
  }
  try{
    await wait(()=>group.every(c=>c.state.pack?.equip.gun===c.weapon),'equipment')
  }finally{
    report.preExerciseDeaths=group.filter(c=>c.state.dead).length
  }
}

async function exercise(){
  const route=await scenario(),plan=route?.plan
  await start()
  const host=await connect(0,{type:'host',hostKey,...game,...plan&&{room:plan.room},name:'Player 0',outfit:'hiker'})
  const keys=host.welcome.invites||[host.welcome.room]
  const joinSeat=i=>({type:'join',room:keys[i-1],name:'Player '+i,outfit:'fisherman'})
  const group=[host,...await Promise.all(Array.from({length:players-1},(_,i)=>connect(i+1,joinSeat(i+1))))]
  await Promise.all(group.map(c=>c.play(values.together&&group)))
  if(!legacy)await wait(()=>group.every(c=>(c.peer||c.welcome).online===players),'presence')
  if(route){
    if(values.drive)await wait(()=>group.slice(0,2).every(c=>c.maxPeers),'driver and passenger visibility')
    else await wait(()=>group.every(c=>c.maxPeers>=players-1),'peer visibility')
    if(values.underground)await equip(group,['fw096'])
    const replay=values.replicas?await (await import('./net-road-replicas.mjs')).roadReplicas(group,plan,report):null
    let transferMs=0
    async function reopen(){
      measuring=false
      const began=now()
      await stop()
      await start()
      const owner=await connect(0,{type:'host',hostKey,room:plan.room})
      const other=await Promise.all(group.slice(1).map(c=>connect(c.i,joinSeat(c.i))))
      const recovered=[owner,...other]
      await Promise.all(recovered.map(c=>c.play(recovered)))
      await wait(()=>recovered.every(c=>c.maxPeers>=players-1),'tunnel peers')
      for(const c of recovered){
        const old=group[c.i]
        assert(c.welcome.revision>=host.saved.revision)
        assert.deepEqual(c.welcome.profile,old.welcome.profile)
        assert.deepEqual(c.state.pack.bag,old.state.pack.bag)
        c.weapon=c.state.pack.equip.gun
        for(const id of old.deaths)c.deaths.add(id)
      }
      group.splice(0,group.length,...recovered)
      transferMs=now()-began
      measuring=true
      return transferMs
    }
    const began=now()
    measuring=true
    try{
      await route.run({plan,group,wait,report,kills,seconds,rtt,worldDir,replay,reopen:values.tunnelRestart&&reopen})
    }finally{
      measuring=false
      const end=now()
      replay?.close()
      // Roadside observers deliberately leave as the car travels on.
      const seatSeconds=group.reduce((n,c)=>n+((c.left||end)-began-transferMs)/1000,0)
      report.snapshotHz=+(report.serverFrames/seatSeconds).toFixed(2)
      report.inBytesPerPlayerSec=Math.round(report.received/seatSeconds)
      report.outBytesPerPlayerSec=Math.round(report.sent/seatSeconds)
      report.moved=group.filter(c=>c.moved>.1).length
    }
    return verifySave(group,joinSeat,group[1])
  }
  await wait(()=>group.every(c=>c.maxPeers>=players-1),'peer visibility')
  if(values.horde)await wait(()=>report.peakZombies>=values.horde,'requested live infected count')
  await equip(group,values.mixed?['burst','falcon','fw003']:['burst'])
  const startTime=now()
  measuring=true
  // Paced 25 Hz input, intermittent sprint, jumps, crouch and reload.
  // A single missed timer is coalesced instead of causing a catch-up burst.
  const sustain=values.survival||values.sustain
  let cycle=-1,nextReading=0
  while(now()<startTime+seconds*1000){
    if(error)throw error
    const index=Math.max(cycle+1,Math.floor((now()-startTime)/40))
    cycle=index
    for(const c of group){
      if(c.state.dead){
        report.firstDeath={seat:c.i,second:+((now()-startTime)/1000).toFixed(2)}
        throw Error('Player died in test workload')
      }
      const yaw=(index*.026+c.i*.6)%(2*Math.PI)
      const step=index%125
      const shot=values.conserve&&index>=500?step===0||step===42:step<74&&step%7===0
      // Exploration interrupts reload to probe empty-magazine rejections.
      // Survival gives reload time to finish before a sprint and jump.
      const input=values.defend?{d:step<12,a:step>=41&&step<53,focus:step<75}:
        {w:true,run:sustain?step>=114:step>=75&&step<97,
          jump:step===(sustain?114:83),focus:step<75}
      if(legacy&&shot)input.tap=true
      c.input(input,values.defend?c.i*.6:yaw)
      if(shot){
        report.fired++
        if(!legacy){
          if(c.shots.size>=64)throw Error('Shot acknowledgements stalled')
          c.shots.set(++c.serial,now())
          c.act({cmd:'shot',serial:c.serial,id:c.weapon,view:c.state.seq,focus:true,eye:false,
            ...aimAtNearest(c.state,yaw)})
        }
      }
      if(step===74)c.act({cmd:'key',k:'KeyR'})
      if(step===105||step===118)c.act({cmd:'key',k:'KeyC'})
      if(index%25===0)c.send({type:'ping',t:Math.floor(now())})
    }
    const rss=Math.round(process.memoryUsage().rss/2**20)
    report.peakRssMiB=Math.max(report.peakRssMiB,rss)
    if(values.sustain&&index>=nextReading){
      const timeline=report.samples??=[]
      timeline.push({sec:Math.round((now()-startTime)/1000),rss,heap:report.net?.heap,
        pending:group.reduce((n,c)=>n+c.commands.size,0),late:report.net?.late,frames:report.serverFrames,
        zombies:report.net?.zombies,accepted:report.confirmed,rejected:report.rejected,checkpoint:report.net?.checkpointId})
      nextReading+=250
    }
    await pause(Math.max(1,startTime+40*(index+1)-now()))
  }
  measuring=false
  const elapsed=(now()-startTime)/1000
  report.inBytesPerPlayerSec=Math.round(report.received/elapsed/players)
  report.outBytesPerPlayerSec=Math.round(report.sent/elapsed/players)
  report.snapshotHz=+(report.serverFrames/elapsed/players).toFixed(2)
  report.minPeers=Math.min(...group.map(c=>c.maxPeers))
  report.moved=group.filter(c=>c.moved>.1).length
  assert(report.moved>0,'No movement')
  for(const c of group)c.input()
  await wait(()=>group.every(c=>!c.commands.size&&!c.shots.size),'input, action and shot acknowledgements')
  if(!legacy){
    assert.equal(report.fired,report.confirmed+report.rejected)
    assert(report.confirmed>0,'No accepted shots')
    assert(report.remoteShots>0,'No remote shots')
    if(values.mixed)for(const [id,row] of Object.entries(report.weaponShots))
      assert(row.accepted>0,'No accepted shots from '+id)
    if(values.survival){
      report.kills=kills.size
      await pause(rtt+250)
      report.allObserved=[...kills].filter(id=>group.every(c=>c.deaths.has(id))).length
      for(const c of group)assert(!c.state.enemies?.some(z=>z.hp>0&&kills.has(z.id)),'Living replica after kill')
    }
  }
  if(values.travel){
    const begin=now(),start=host.state.p
    host.send({type:'regroup',point:[start[0]+320,start[1]]})
    await wait(()=>host.destination,'travel',45000)
    assert(host.destination.point,'Destination rejected')
    host.send({type:'active'})
    await wait(()=>Math.hypot(host.state.p[0]-start[0],host.state.p[1]-start[1])>128,'new sector')
    report.travelMs=Math.round(now()-begin)
  }
  host.send({type:'save',seq:1})
  await wait(()=>host.saved,'checkpoint')
  return verifySave(group,joinSeat,group.at(-1))
}

async function verifySave(group,joinSeat,guest){
  const host=group[0]
  const recovery=values.restore?await import('./net-recovery.mjs'):null
  const snapshot=recovery&&await recovery.captureRecovery(worldDir,group,kills)
  const i=guest.i,ammo=guest.state.pack.bag.ammo
  // The station party fires only on confirmed threats. It requires at
  // least one confirmed hit and a kill across the party. A rear guard
  // may keep a full magazine, or the last round can empty the ammo slot.
  if(!values.drive&&!values.contend&&!values.underground)assert(ammo<360,'Guest ammo unchanged')
  guest.close()
  const began=now()
  const again=await connect(i,{type:'resume',room:guest.welcome.room,token:guest.welcome.token})
  await again.play()
  assert.equal(again.state.pack.bag.ammo,ammo)
  if(values.contend){
    assert(!again.state.transport.passenger)
    for(const k of ['diary','wall'])assert.equal(again.state.pack.bag[k],guest.state.pack.bag[k])
  }
  assert.equal(again.welcome.profile.name,'Player '+i)
  assert(again.welcome.revision>=host.saved.revision)
  report.resumedMs=Math.round(now()-began)
  if(values.restart){
    await stop()
    await start()
    const reopened=await connect(i,joinSeat(i))
    assert.equal(reopened.welcome.personal.bag.ammo,ammo)
    assert(reopened.welcome.revision>=host.saved.revision)
    if(values.survival)for(const id of kills)
      assert(Object.hasOwn(reopened.welcome.shared.killed,id),'Missing persisted death')
    report.restored=true
  }
  if(snapshot){
    await stop()
    const started=now()
    const transport=tls?{key:await readFile(join(worldDir,'loopback.key')),cert:ca}:null
    const fresh=await recovery.recoveryServer(snapshot.directory,{serverBuild:build,maxPlayers:players,hz,snapHz,heapMb:heap},transport)
    try{
      origin=fresh.origin
      const first=await connect(i,joinSeat(i))
      snapshot.verify(first)
      const owner=await connect(0,{type:'host',hostKey:fresh.hostKey,room:host.welcome.room})
      snapshot.verify(owner)
      for(let j=1;j<group.length;j++)if(j!==i)snapshot.verify(await connect(j,joinSeat(j)))
      assert.equal(snapshot.remaining(),0)
      await first.play()
      await owner.play()
      await wait(()=>first.maxPeers&&owner.maxPeers,'recovered peer visibility')
      owner.send({type:'save',seq:1})
      await wait(()=>owner.saved,'new checkpoint on recovered gateway')
      assert(owner.saved.revision>snapshot.metrics.revision)
      report.recovery={...snapshot.metrics,seats:players,guestFirst:true,saved:owner.saved.revision,
        restoreMs:Math.round(now()-started)}
    }finally{
      for(const c of clients)c.close()
      await fresh.close()
    }
  }
}
try{
  await exercise()
  report.ok=true
}catch(e){
  report.ok=false
  report.error=e.message
  process.exitCode=1
}finally{
  await stop()
  await rm(worldDir,{recursive:true,force:true,maxRetries:5})
  console.log(JSON.stringify({...report,latency:summary()}))
}
