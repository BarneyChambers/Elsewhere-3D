import {suppressMotel} from './motel-guest.js'
import {clearDistrictVisits} from './world-depth/id/client/district-walk.js'
import {releaseCompileRegions} from './world-depth/reg/client/release.js'
import {clearGuide} from './world-depth/arc/client/places.js'
import {CoopWorld} from './coop-world.js'
import {checkpoint,restoreCheckpoint,applyShared} from './coop-save.js'
import {restoreState,applyState} from './shared-state.js'
import {controls} from './server-actions.js'
import {applyFrame} from './server-frame.js'
import {counterReceipt,interruptCounter} from './stock/counter-receipt.js'
import {confirmLift,resumeJourney} from './itinerary.js'
import {dist2} from './geo.js'
import {counterRequest,reconnectCounter,confirmCounter} from './stock/room-receipt.js'
import {confirmedWait} from './reunion.js'
import {receiptAck} from './forecourt/channel.js'
import {attachShooting} from './shot-network.js'
import {pose,PeerMotion} from './peer-motion.js'
import {unpackPeer} from './peer-wire.js'
import {validDNA,humanContract,publicHuman,validPublicHuman,humanWear} from './dna-format.mjs'
import {equipHuman} from './human/persistence.js'
import {worldContract,worldIdentity} from '../Elsewhere/src/world-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {NetworkMonitor} from './network-monitor.js'
import {bindApplyCommand,committedCampReply,bindRoomCamp,sameCampSeat,retainCampTake,sameCampTake,campClaimScope} from './world-depth/host/client/bind.js'
import {runId} from './saves.js'
import {campSeat,campTake,validCampClock} from './world-depth/host/owner/camp.js'
import {MovementHistory} from './prediction.js'
import {rideCandidate} from './passenger-motion.js'
import {advanceCrowd} from './horde-wire.js'
import {advanceRaids} from './raid-channel.js'
export {pose,PeerMotion}

const tick=1000/15
const ready=socket=>socket?.readyState===1
const maxQueue=32768

// A receipt records the physical station, which may differ from the lift
// fixture used to board. Keep the two identities separate and local.
function watchArrival(session,trip,hint){
  const g=session.game,ticket=hint?.ticket
  if(!g||!session.dedicated||!session.token||!trip||!ticket?.origin||
    trip.id!==ticket.id||trip.line!==ticket.line||ticket.boarding&&ticket.boarding.id!==trip.source)return
  return {g,room:session.room,token:session.token,role:session.role,world:worldIdentity(session.settings),
    origin:ticket.origin,id:trip.id,line:trip.line,from:g.p.slice(),prior:g.tickets?.[0]?.at??-1,
    journeys:g.stats.journeys||0,plan:g.routePlan,route:g.route,change:hint.change}
}

// Only a fresh full frame for the same seat can resolve an uncertain fare.
// Never replay boarding, spend time, or move the actor a second time.
function confirmArrival(session,frame){
  const pending=session.unconfirmedArrival
  const {g,change}=pending,stamp=frame.tickets?.[0],arrival=frame.arrival
  const sameSeat=g===session.game&&pending.role===session.role&&pending.room===session.room&&
    pending.token===session.token&&pending.world===worldIdentity(session.settings)
  // Streaming can drop the first frame and a busy snapshot may defer
  // receipts. Allow one ordinary full refresh before releasing the hold.
  pending.first??=frame.seq
  const full=frame.seq%16===1
  if(sameSeat&&frame.seq-pending.first<16&&
    (!full||!Object.hasOwn(frame,'tickets')||!frame.stats||stamp&&!arrival))return
  session.unconfirmedArrival=null
  if(!sameSeat||!full||!stamp||stamp.origin!==pending.origin||stamp.id!==pending.id||stamp.line!==pending.line||
    stamp.at<=pending.prior||!Number.isSafeInteger(pending.journeys)||frame.stats?.journeys!==pending.journeys+1||
    dist2(stamp.p,pending.from)>8**2||dist2(stamp.p,frame.p)<.01||
    typeof arrival?.town!=='string'||!arrival.town.trim()||arrival.town.length>256||/[\p{Cc}\p{Bidi_Control}]/u.test(arrival.town)||
    !Array.isArray(arrival.centre)||arrival.centre.length!==2||
    !arrival.centre.every(n=>Number.isFinite(n)&&Math.abs(n)<=2**39))return
  if(change&&pending.plan===g.routePlan&&pending.route===g.route&&change.marker===g.marker&&
    !resumeJourney(g,change))return
  g.town=arrival.town
  g.centre=arrival.centre.slice()
  g.street=''
}

export function inviteRoom(hash){
  const id=new URLSearchParams(hash.replace(/^#/,'')).get('join')
  return /^[a-f0-9]{32}$/.test(id||'')?id:null
}

// A temporary invitation reveals only the mode. A durable invitation names
// exactly one preview. Keep its identity through the first claim and retries.
export function guestJoin(room,worlds){
  if(worlds===undefined)return {type:'join',room}
  if(!Array.isArray(worlds)||worlds.length!==1||worlds[0]?.room!==room)return null
  try{
    const {game}=worlds[0]
    const {seed,nonce,mode}=game
    const planKey=viewWorldKey(seed,game.generator),worldId=worldIdentity(game)
    if(!['survival','explore'].includes(mode)||nonce<0||nonce>2147483647||
       game.worldContract!==undefined&&game.worldContract!==worldContract||
       game.planKey!==undefined&&game.planKey!==planKey||
       game.worldId!==undefined&&game.worldId!==worldId)return null
    return {type:'join',room,seed,nonce,mode,planKey,worldId}
  }catch{return null}
}

// This is a private client checkpoint, never a field in saveWorld. Compare
// a browser fingerprint of the original seat on recovery. It confers no
// authority. The live room must independently confirm the grant and receipt.
async function fingerprint(value){
  const bytes=new TextEncoder().encode(JSON.stringify(value))
  return Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)))
}

async function campRecord(saved){
  const {input,data,pending,origin,join,room,invites,nonce,owner,epoch}=saved
  const body={v:1,generation:pending.generation,input,data}
  const seat=[origin,join,room,invites,pending.invite,pending.connection,nonce,owner,epoch,body]
  return JSON.stringify({...body,seat:await fingerprint(seat)})
}

function sendCamp(send){
  const deliver=send()
  if(deliver)queueMicrotask(deliver)
}

export class CoopSession{
  #campStore
  #campSeat
  #recovering
  #lastCamp
  get lastCamp(){
    return this.#lastCamp&&{input:structuredClone(this.#lastCamp.input)}
  }
  constructor({hello={},origin,change,socket=url=>new WebSocket(url),camp}){
    this.hello=hello.human===undefined?hello:{...hello,human:publicHuman(hello.human)}
    if(hello.human!==undefined&&!this.hello.human)throw Error('Invalid human appearance')
    this.origin=origin
    this.change=change
    this.socket=socket
    this.state='connecting'
    this.monitor=new NetworkMonitor()
    this.commandGeneration=0
    if(camp){
      this.camp=campSeat(camp,(session,retry,data,pending)=>
        session===this&&sameCampTake(this.#lastCamp,this,retry,data,pending))
      const {owner,epoch}=camp.room.state
      this.#campSeat=[owner,epoch,camp.connection]
      // Headless hosts without Web Storage retain their in-memory path.
      // A denied or failed browser write must not dispatch the pickup.
      try{this.#campStore=globalThis.localStorage??(globalThis.window?null:undefined)}
      catch{this.#campStore=null}
    }
    this.remotes=new Map()
    this.seq=this.attempts=0
    this.writeSeq=this.writeAfter=0
  }
  inviteFor(index){
    const key=this.invites?.[index]??(index===0?this.room:null)
    return key?(this.inviteOrigin||this.origin)+'/#join='+key:''
  }
  get invite(){return this.inviteFor(0)}
  // Keep the network profile and the survivor's saved name unchanged.
  partnerRole(peer){
    if(!peer||peer.name!==this.profile?.name)return ''
    const role=peer.role||this.game?.peer?.role
    if(role)return role==='host'?'Host':'Guest'+(role.slice(5)?' '+role.slice(5):'')
    return this.host?'Guest':'Host'
  }
  partnerName(peer){
    const role=this.partnerRole(peer)
    return peer.name+(role?' ('+role+')':'')
  }
  get status(){
    if(this.state==='closed')return this.problem||'Room closed'
    if(this.state==='connecting')return 'Connecting…'
    if(this.state==='retry')return 'Reconnecting…'
    if(this.dedicated&&this.requested&&!this.simReady)return 'Loading world on server…'
    if(this.saveProblem)return 'Save failed · press Esc'
    if(this.dedicated&&this.online>2)return this.online+' online · '+this.remotes.size+' nearby'
    if(!this.other)return this.dedicated?'Dedicated server · 1 of '+(this.maxPlayers||2):this.durable?'Online · 1 of 2':this.host?'Waiting for a guest':'Waiting for the host'
    const peer=this.game?.peer
    return this.partnerName(this.other)+(peer?.dead?' · fallen':peer?.passenger?' · passenger':this.game?.passenger?' · driving':
      peer?.paused?' · in menu':this.game&&!peer?' · waiting':' · connected')
  }
  connect(){
    const url=new URL('/ws',this.origin)
    url.protocol=url.protocol==='https:'?'wss:':'ws:'
    let socket
    try{socket=this.ws=this.socket(url.href)}
    catch{return this.finish('Could not open a multiplayer connection.')}
    const failed=reason=>{
      if(this.ws!==socket)return
      clearGuide(this.game)
      const waiting=this.awaitingCommand
      // Preserve the logical take only across a dropped transport. Closing
      // a view, switching maps or leaving deliberately must never resend it.
      if(waiting?.dedicatedCamp&&!waiting.replay&&waiting.socket===socket&&
         waiting.game===this.game&&!this.suspended){
        const {request,pending,actor,world,nonce,owner,invites}=waiting
        this.roomRecovery={request,pending,actor,world,nonce,owner,invites}
      }
      this.ws=null
      this.resetDistricts()
      const interrupted=interruptCounter(this.replica)
      if(interrupted)this.refresh?.('exchange',interrupted)
      this.districtVersion=0
      this.resolveCommand(null,true)
      this.campDelivery=null
      this.failDestination=null
      this.simReady=false
      this.destination?.(null)
      clearTimeout(this.deadline)
      if(reason==='destination')socket.close(4000,'Destination timeout')
      else socket.close()
      if(!this.room)return this.finish('Could not reach the game server. Check the connection and try again.')
      this.cancelSaves('Disconnected before the server confirmed the save.')
      this.setPeer(null)
      this.state='retry'
      this.disconnected??=performance.now()
      if(performance.now()-this.disconnected>45000)return this.finish('Connection lost. The room reservation expired.')
      this.change()
      this.retry=setTimeout(()=>this.connect(),Math.min(4500,400*2**this.attempts++)+Math.random()*250)
    }
    this.failDestination=()=>failed('destination')
    this.deadline=setTimeout(failed,10000)
    socket.onopen=()=>{
      if(this.ws!==socket)return
      const hello=this.reclaim?{...this.hello,room:this.room}:this.room?
        {type:'resume',room:this.room,token:this.token,build:this.hello.build}:this.hello
      const seed=this.settings?.seed??this.hello.seed
      let planKey
      try{
        if(this.hello.generator!==undefined&&this.hello.generator!==GENERATOR_ID||
           this.hello.worldContract!==undefined&&this.hello.worldContract!==worldContract)
          return this.finish('Incompatible atlas. Reload Elsewhere 3D.')
        if(seed!==undefined)planKey=viewWorldKey(seed,this.hello.generator)
        if(this.hello.planKey!==undefined&&this.hello.planKey!==planKey)
          return this.finish('World identity mismatch.')
      }catch{return this.finish('Invalid world seed.')}
      socket.send(JSON.stringify({...hello,planKey,worldId:this.hello.worldId,protocol:2,worldContract,humanContract}))
    }
    socket.onclose=failed
    socket.onmessage=e=>{
      if(this.ws!==socket)return
      let m
      this.monitor.incoming+=e.data.length
      try{m=JSON.parse(e.data)}catch{return this.finish('Unreadable reply from the room server.')}
      const now=performance.now()
      if(m.type==='error'){
        // A restarted server remembers the world but has lost its live seat tokens.
        if(this.durable&&m.code==='resumeExpired'&&!this.reclaim){
          this.reclaim=true
          return failed()
        }
        return this.finish(m.message)
      }
      if(m.type==='welcome'){
        clearTimeout(this.deadline)
        // Validate before adopting a room, player token, or saved world.
        // Legacy temporary servers can acknowledge a seat without settings.
        if(m.generator!==undefined&&m.generator!==GENERATOR_ID||
           m.worldContract!==undefined&&m.worldContract!==worldContract)
          return this.finish('Incompatible atlas. Reload Elsewhere 3D.')
        if(this.hello.worldId!==undefined||m.game!==undefined||m.seed!==undefined||m.planKey!==undefined||m.worldId!==undefined||m.dedicated||m.durable||this.settings){
          try{
            const key=viewWorldKey(m.game.seed,m.game.generator)
            const expected=this.settings?.seed??this.hello.seed
            if(this.hello.worldId!==undefined&&
                 (m.room!==this.hello.room||!m.durable||worldIdentity(m.game)!==this.hello.worldId)||
               m.planKey!==undefined&&m.planKey!==key||
               m.game.planKey!==undefined&&m.game.planKey!==key||
               expected!==undefined&&key!==viewWorldKey(expected)||
               m.seed!==undefined&&m.seed!==m.game.seed||
               m.game.worldContract!==undefined&&m.game.worldContract!==worldContract||
               (m.dedicated||m.worldId!==undefined)&&m.worldId!==worldIdentity(m.game))
              return this.finish('Incompatible atlas. Reload Elsewhere 3D.')
          }catch{return this.finish('Incompatible atlas. Reload Elsewhere 3D.')}
        }
        this.resolveCommand(null,true)
        this.commandGeneration++
        this.remoteCamp=false
        this.campDelivery=null
        this.commandResult=null
        const returning=!!this.room
        // A restarted durable room can replace an expired transport. Keep
        // the pending read until the ready frame verifies the original seat.
        if(!returning||!m.dedicated||!m.durable)this.roomRecovery=null
        this.room=m.room;this.token=m.token;this.host=m.role==='host';this.settings=m.game
        this.humans=m.humanContract===humanContract
        this.profile=m.profile||{name:this.hello.name,outfit:this.hello.outfit,...this.hello.dna&&{dna:this.hello.dna},
          ...this.humans&&this.hello.human&&{human:this.hello.human}}
        if(this.profile.human!==undefined&&(!this.humans||!validPublicHuman(this.profile.human)))
          return this.finish('Incompatible appearance. Reload Elsewhere 3D.')
        this.durable=!!m.durable
        this.dedicated=!!m.dedicated
        this.role=m.role;this.invites=m.invites;this.online=m.online
        this.maxPlayers=m.maxPlayers;this.guestNames=m.guestNames||[]
        this.reclaim=false
        this.personal=m.personal
        this.inviteOrigin=m.inviteOrigin
        this.state='online';this.attempts=0;this.disconnected=null
        this.setPeer(m.peer)
        if(this.dedicated){
          this.shared=m.shared
          this.revision=m.revision
          if(this.requested)this.load()
        }else this.authority(m,returning)
        if(!this.dedicated&&this.game&&this.durable){
          this.active()
          this.save()
        }
        this.change()
      }else if(m.type==='ready'&&this.dedicated){
        const first=!this.simReady
        this.districtVersion=m.districtVersion
        this.counterVersion=m.counterVersion===1?1:undefined
        this.remoteCamp=!this.camp&&m.campVersion===1&&this.settings?.mode==='explore'
        this.simReady=true
        this.loaded?.(true)
        if(this.game&&!this.suspended){
          this.active()
          if(first&&this.districtVersion===1)this.districtReady?.()
        }
      }else if(m.type==='autosave'){
        this.revision=m.revision
        if(this.host&&this.dedicated&&m.crewStatus)this.crewProblem=m.message
        // An unrelated autosave does not acknowledge the host's transfer.
        this.saveProblem=m.ok?this.crewProblem||'':'Server save failed. Retry before leaving.'
        if(m.ok)this.savedAt=new Date()
      }else if(m.type==='frame'&&this.game&&this.dedicated&&!this.suspended){
        if(m.data.seq<=(this.replica.last||0))return
        try{
          this.monitor.receive(m,now,this.replica)
          this.replica.ack=m.seq;this.replica.held=m.held
          if(this.replica.partsWait)receiptAck(this.replica.partsWait,m)
          if(applyFrame(this.game,m.data,this.replica)){
            const receipt=counterReceipt(this.replica,m)
            if(receipt)this.refresh?.('exchange',receipt)
            if(this.awaitingCommand?.dedicatedCamp||!this.awaitingCommand&&this.campDelivery)this.resolveRoomCamp(m)
            else this.resolveCommand(m.commandReply)
            this.peers(m,now)
            if(this.simReady&&this.unconfirmedArrival)confirmArrival(this,m.data)
            confirmLift(this.game,m.data)
            if(m.counterReply)confirmCounter(this,m.counterReply)
            else if(this.counterVersion===1&&m.data.trades)this.refresh?.('exchange')
            if(confirmedWait(this.replica,m))this.refresh?.('crewWait')
          }
        }
        catch{return this.finish('Could not apply the server update. Reopen the world.')}
      }else if(m.type==='districtOffer'||m.type==='districts'){
        const request=this.districtRequest
        if(request&&m.seq===request.seq){
          if(m.type==='districtOffer')request.confirm()
          else request.finish(m)
        }
      }else if(m.type==='destination'){
        this.destination?.(m.point)
      }else if(m.type==='leader'){
        this.authority(m,true)
        this.change()
      }else if(m.type==='shared'){
        this.revision=m.revision
        this.shared=m.shared
        this.game?.coopLive?.doors.clear()
        this.game?.coopLive?.stock.clear()
      }else if(m.type==='saved'||m.type==='saveError'){
        if(this.writing?.seq!==m.seq)return
        if(m.type==='saved'||this.host&&this.dedicated&&m.worldSaved){
          this.revision=Math.max(this.revision,m.revision)
          this.crewProblem=m.crewStatus?m.message:''
        }
        this.written(m.type==='saved'?'':m.message||'Server save failed.')
      }else if(m.type==='peer'){
        if(this.dedicated){
          this.online=m.online;this.other=m.peer
          if(this.host&&m.guestSeat)this.guestNames[m.guestSeat-1]=m.guestName
        }else this.setPeer(m.peer)
        this.change()
      }else if(m.type==='pong')this.rtt=Math.max(0,Math.round(now-m.t))
      else if(this.other&&m.type==='pose')this.motion.add({...m,human:this.other.human},now)
      else if(this.other&&m.type==='world')this.world?.receive(m.data)
    }
  }
  peers(m,now){
    const next=new Map()
    let seats
    const accept=(role,epoch,decode)=>{
      const prior=this.remotes.get(role)
      const motion=prior&&prior.epoch===epoch?prior:new PeerMotion()
      motion.epoch=epoch
      const sample=decode(motion.frames.at(-1)?.data)
      if(!sample)return
      if(sample.helm){
        const b=this.game.boats.get(sample.helm),seat=sample.helmSeat
        const driver=this.game.boatDriver?.(sample.helm)
        if(!driver||!b?.plan.seats[seat]||(seat===0)!==(role===driver)||seat===1&&b.crew||
            b===this.game.helm&&seat===this.game.helmSeat)return
        const key=sample.helm+'/'+seat
        seats??=new Set()
        if(seats.has(key))return
        seats.add(key)
      }
      motion.add(sample,now)
      if(motion.frames.length)next.set(role,motion)
    }
    if(m.peer)accept(m.peer.role,m.peer.epoch,last=>{
      const peer=m.peer
      if(!last)return peer
      return {...peer,...peer.dna===undefined&&last.dna&&{dna:last.dna},
        ...peer.human===undefined&&last.human&&{human:last.human}}
    })
    if(m.peers)for(const row of m.peers)
      accept(row[0],row[1],last=>unpackPeer(row,m.tick,Math.round(m.data.time*1000),last))
    this.remotes=next
    this.motion=next.values().next().value||this.motion
  }
  sendPacket(packet){
    const raw=JSON.stringify(packet)
    this.monitor.sent+=raw.length
    this.ws.send(raw)
  }
  load(){
    if(!this.dedicated)return
    this.requested=true
    if(this.awaitingCommand?.dedicatedCamp)this.resolveRoomCamp(null,true)
    this.remoteCamp=false
    this.simReady=false
    if(ready(this.ws))this.ws.send('{"type":"load"}')
  }
  async waitReady(){
    if(this.simReady||!this.dedicated)return this.#recovering
    if(this.state==='closed')throw Error(this.problem)
    const ok=await new Promise(resolve=>{
      const timeout=setTimeout(()=>resolve(false),120000)
      this.loaded=value=>{clearTimeout(timeout);resolve(value)}
    })
    this.loaded=null
    if(!ok)throw Error(this.problem||'The world server took too long to load. Reopen your world.')
    return this.#recovering
  }
  regroup(point,trip,hint){
    if(!this.simReady||!ready(this.ws)||this.destination||this.unconfirmedArrival)return null
    const pending=watchArrival(this,trip,hint)
    return new Promise(resolve=>{
      const socket=this.ws
      // A destination has no request ID. After a lost confirmation the
      // old socket cannot distinguish a late answer from the next trip.
      // Resume this seat on a fresh connection without replaying a fare.
      const lost=()=>{
        if(this.ws!==socket||this.destination!==finish)return
        // A stalled close handshake must not strand the player online.
        // Invalidate this socket and schedule recovery before onclose.
        this.failDestination()
      }
      const timer=setTimeout(lost,30000)
      let sent=false
      const finish=this.destination=p=>{
        if(sent&&pending&&this.ws!==socket&&this.game===pending.g)this.unconfirmedArrival=pending
        this.destination=null
        clearTimeout(timer)
        resolve(p)
      }
      try{socket.send(JSON.stringify({type:'regroup',point,trip}));sent=true}
      catch{lost()}
    })
  }
  // The local owner of a typed request retains its authenticated input and
  // snapshot before dispatch. Never send the take again as a legacy action.
  // Only the sequence number and a reply cross this presentation boundary.
  retainCommand(state,request){
    if(this.awaitingCommand||!this.dedicated||!this.simReady||!ready(this.ws)||this.suspended||
       !this.game?.serverReplica||this.game.roadSeat!==this.role||this.state!=='online')return false
    const {input,authority,pending}=request||{}
    if(!this.settings||this.settings.seed!==this.game.seed||this.settings.mode!==this.game.mode||
       this.settings.nonce!==this.game.nonce||typeof input?.id!=='string'||!input.id||
       !['pack.take','pack.inspect'].includes(input.kind)||authority?.actor!==this.role||
       pending?.generation!==this.commandGeneration||pending.connection!==authority.connection||
       state?.world!==viewWorldKey(this.game.seed)||state.mode!=='trusted-host')return false
    // A valid pending request must reset on disconnect.
    const reset=bindApplyCommand(this.game,state,null,{...request,session:null})
    if(reset.reason!=='not_connected'||reset.ui!=='reset')return false
    const retained=structuredClone({state,request})
    const seq=++this.seq
    this.awaitingCommand={...retained,seq,game:this.game,role:this.role,socket:this.ws,
      room:this.room,world:worldIdentity(this.settings),invites:JSON.stringify(this.invites)}
    this.commandResult=null
    this.monitor.action(seq,{cmd:input.kind},true)
    return seq
  }
  resolveCommand(reply,offline=false,local){
    if(this.awaitingCommand?.dedicatedCamp){
      if(offline)this.resolveRoomCamp(null,true)
      return
    }
    const waiting=this.awaitingCommand
    if(!waiting)return
    const {seq,game,state,request,role,socket,room,world,invites,camp}=waiting
    const changedSeat=this.game!==game||this.role!==role||game.roadSeat!==role||
      this.room!==room||!this.settings||camp&&(!camp.current(this)||this.camp!==camp)||
      world!==worldIdentity(this.settings)||game.nonce!==this.settings.nonce||game.mode!==this.settings.mode||
      JSON.stringify(this.invites)!==invites
    const replaced=changedSeat||this.ws!==socket
    // The close event may still be queued when a local reply arrives.
    if(camp&&!replaced&&(!ready(socket)||!this.simReady||this.suspended||this.state!=='online'))offline=true
    if(!offline&&!replaced&&(reply?.seq!==seq||camp&&!local))return
    if(!offline&&replaced)this.commandGeneration++
    const session=offline?null:{...request.pending,generation:this.commandGeneration}
    const context={...request,session}
    // Replay the local owner's dispatch clock. Keep the original claim
    // intact for recovery and never take timing from a reply packet.
    if(camp&&local?.clock){
      const {tick,gameMs}=local.clock
      context.input={...request.input,tick}
      context.authority={...request.authority,tick,gameMs}
    }
    let result=bindApplyCommand(game,state,reply?.packet,context)
    if(camp&&!replaced&&!offline){
      if(!reply.packet)result={ok:false,ui:'reset',reason:'pickup_unavailable'}
      else if(result.ok&&result.events.length&&!committedCampReply(reply.packet,local.posted))
        result={ok:false,ui:'reset',reason:'refresh_required'}
      else if(result.ui==='clear'){
        // Publish the real actor's inventory, never a predicted bag delta.
        if(!applyFrame(game,local.frame(this.replica.last),this.replica))
          result={ok:false,ui:'reset',reason:'refresh_required'}
        else camp.observed()
      }
    }
    if(camp&&!result.pending){
      if(!offline&&!replaced&&(result.ui==='clear'||result.reason==='pickup_unavailable'))
        this.#clearCamp(request.input.id)
      if(changedSeat)this.#lastCamp=null
      this.resumeCamp=!waiting.campRetry&&!changedSeat&&(offline||result.reason==='refresh_required')
    }
    this.monitor.settle(seq,result)
    if(!result.pending)this.awaitingCommand=null
    const {ok,reason,receipt,ui}=result
    this.commandResult={ok,reason,receipt,ui}
    if(!offline)this.refresh?.('hostCommand')
  }
  recoverRoomCamp(){
    const saved=this.roomRecovery
    if(!saved)return
    this.roomRecovery=null
    const g=this.game
    if(!this.remoteCamp||!this.durable||!this.simReady||!ready(this.ws)||this.suspended||
       !g||!sameCampSeat(saved,{role:this.role,room:this.room,generation:this.commandGeneration,
         invites:JSON.stringify(this.invites),owner:runId(this.settings),world:viewWorldKey(g.seed),
         nonce:g.nonce}))return
    // Receipt-only transport has a fresh sequence. The server cannot use
    // this to begin a new take, even if the original never arrived.
    this.sendRoomCamp(saved.request,true)
  }
  sendRoomCamp(data,replay=false){
    const g=this.game,actor=this.role,settings=this.settings
    if(!this.remoteCamp||this.awaitingCommand||this.state!=='online'||!g.serverReplica||
       g.roadSeat!==actor||g.mode!=='explore'||g.mode!==settings?.mode||
       g.nonce!==settings.nonce||g.seed!==settings.seed||!this.room)return false
    if(this.ws.bufferedAmount>262144){
      this.ws.close(4000,'Action queue congested')
      return false
    }
    const seq=++this.seq
    const pending={generation:this.commandGeneration,invite:this.room,connection:actor}
    this.campDelivery=null
    const request=replay?data:Object.freeze({...data,campTake:1,camYaw:g.camYaw%(Math.PI*2),pitch:g.pitch})
    this.awaitingCommand={dedicatedCamp:true,game:g,seq,actor,socket:this.ws,token:this.token,request,replay,
      invites:JSON.stringify(this.invites),world:viewWorldKey(g.seed),owner:runId(settings),
      count:data.count===undefined?1:data.count,nonce:g.nonce,pending,bulk:data.cmd==='all'||data.kind==='all'}
    this.commandResult=null
    this.monitor.action(seq,{cmd:'pack.take'},true)
    try{
      this.sendPacket({type:'action',seq,data:replay?{...request,campReplay:true}:request})
      return true
    }catch{
      this.resolveRoomCamp(null,true)
      return false
    }
  }
  resolveRoomCamp(frame,offline=false){
    const retired=!this.awaitingCommand?.dedicatedCamp
    const waiting=retired?this.campDelivery:this.awaitingCommand
    if(!waiting?.dedicatedCamp)return
    const {seq,socket,actor,pending,token,world,nonce,owner,invites}=waiting
    const game=retired?this.game:waiting.game
    const live=!offline&&this.remoteCamp&&this.dedicated&&this.simReady&&!this.suspended&&
      this.state==='online'&&this.ws===socket&&ready(socket)&&this.token===token&&
      this.game===game&&this.role===actor&&game.roadSeat===actor&&game.serverReplica&&
      this.room===pending.invite&&this.commandGeneration===pending.generation&&
      this.settings&&runId(this.settings)===owner&&this.settings.seed===game.seed&&
      world===viewWorldKey(game.seed)&&game.nonce===nonce&&game.mode==='explore'&&
      JSON.stringify(this.invites)===invites
    if(live&&(!Number.isSafeInteger(frame?.actionAck)||frame.actionAck<seq))return
    const reply=frame?.campReply
    // A later delta can repeat the decision while omitting the first
    // accepted inventory. Wait for an actual pack channel before clearing
    // a transfer. A receipt replay alone doesn't move the wall again.
    if(live&&reply?.seq===seq&&reply.reason!=='stale_revision'&&!frame.data?.pack&&
       (retired||waiting.replay||reply.supplies||reply.decision?.result?.events?.length))return
    const session={generation:this.commandGeneration,invite:this.room,connection:this.role}
    let result
    if(!live||reply?.seq!==seq)
      result={ok:false,ui:'reset',reason:offline?'not_connected':live?'request_conflict':'session_changed'}
    else if(waiting.bulk&&reply.decision===null&&reply.supplies===true&&reply.reason===undefined)
      result={ok:true,ui:'clear'}
    else result=bindRoomCamp(game,waiting,reply.decision,frame.tick,session,frame)
    if(result.pending){
      // Give the next full inventory baseline a chance to arrive.
      waiting.firstStale??=frame.data.seq
      if(frame.data.seq-waiting.firstStale<16)return
      result={ok:false,ui:'reset',reason:'refresh_required'}
    }
    // Travel can retire the UI before the reply, or while the server is
    // moving this seat and ignoring messages. Keep only transport context
    // for the same connection. Never republish an old command to a new UI.
    this.campDelivery=null
    if(offline&&this.ws===socket&&ready(socket))this.campDelivery={...waiting,game:null}
    if(live&&reply?.seq===seq&&result.ui==='clear'){
      // A dropped frame cannot acknowledge its own delivery. Wait until
      // both the native inventory and this seat's decision are verified.
      this.campDelivery={...waiting,game:null}
      try{this.sendPacket({type:'campAck',seq})}
      catch{ /* The next connection starts with an empty transport queue. */ }
    }
    if(retired)return
    this.monitor.settle(seq,result)
    this.awaitingCommand=null
    const {ok,reason,receipt,ui}=result
    this.commandResult={ok,reason,receipt,ui}
    if(!offline)this.refresh?.('hostCommand')
  }
  ownsCampTake(data){
    // During reconnect the old panel cannot predict a local take.
    if(this.remoteCamp||!this.camp&&this.dedicated&&!this.simReady&&this.game?.mode==='explore')
      return campTake(data,this.game)
    return !!this.camp&&(campTake(data,this.game)||this.camp.owns(data))
  }
  // Use a separate private slot for each authorised seat. No invitation
  // or connection is written verbatim in either the key or the value.
  async #campKey(){
    const scope=campClaimScope(this,this.#campSeat,worldIdentity(this.settings))
    return 'elsewhere3d.camp.'+(await fingerprint(scope)).join('.')
  }
  #clearCamp(id){
    const saved=this.#lastCamp
    if(!saved?.entry||saved.input.id!==id)return
    const {key,record}=saved.entry
    try{
      if(this.#campStore.getItem(key)===record)this.#campStore.removeItem(key)
    }catch{} // An uncleared record can only request the same receipt.
    delete saved.entry
  }
  async #writeCamp(send){
    const waiting=this.awaitingCommand,saved=this.#lastCamp
    try{
      const [key,record]=await Promise.all([this.#campKey(),this.checkpointCampTake()])
      if(this.awaitingCommand!==waiting||this.#lastCamp!==saved)return
      if(!record||this.#campStore.getItem(key)!==null)throw Error('Pickup record unavailable')
      this.#campStore.setItem(key,record)
      if(this.#campStore.getItem(key)!==record)throw Error('Pickup record unavailable')
      saved.entry={key,record}
    }catch{
      if(this.awaitingCommand===waiting){
        this.#lastCamp=null
        this.awaitingCommand=null
        this.commandResult={ok:false,ui:'reset',reason:'pickup_unavailable'}
        this.monitor.settle(waiting.seq,this.commandResult)
        this.refresh?.('hostCommand')
        waiting.game.message('Could not save this pickup. Check local storage before retrying.')
      }
      return
    }
    sendCamp(send)
  }
  async #readCamp(){
    const ws=this.ws,game=this.game
    try{
      const key=await this.#campKey()
      if(this.ws!==ws||this.game!==game)return
      const record=this.#campStore.getItem(key)
      if(!record)return
      // Only restoreCampTake can authenticate this record against the
      // newly welcomed live seat. A missing receipt cannot make a take.
      const send=await this.restoreCampTake(record)
      if(!send)return
      this.#lastCamp.entry={key,record}
      sendCamp(send)
    }catch{} // Keep an unreadable claim separate from the public save.
  }
  // Retain before dispatch, independently from the public world. A repeat
  // never rolls forward the original connection or creates another record.
  async checkpointCampTake(){
    const waiting=this.awaitingCommand
    if(!waiting?.camp||waiting.campRetry||!this.#lastCamp||!this.durable)return null
    try{return await campRecord(this.#lastCamp)}catch{return null}
  }
  async restoreCampTake(record){
    const {ws,game,camp}=this
    const fresh=()=>camp&&this.camp===camp&&this.ws===ws&&this.game===game&&
      !this.#lastCamp&&!this.awaitingCommand&&!this.seq&&this.commandGeneration===1&&
      this.durable&&this.dedicated&&this.simReady&&!this.suspended&&ready(ws)&&
      this.state==='online'&&camp.current(this)
    if(!fresh()||typeof record!=='string'||record.length>16384)return false
    try{
      const {v,generation,input,data}=JSON.parse(record)
      if(v!==1||!Number.isSafeInteger(generation)||generation<1||generation>=4294967295||
         !input?.id||!data||!validCampClock(input.tick))return false
      const task=camp.prepare(this,data,input)
      if(!task)return false
      const {request}=task
      if(JSON.stringify({...input,tick:request.input.tick})!==JSON.stringify(request.input))return false
      const saved=retainCampTake({camp,game,room:this.room,socket:null,
        invites:JSON.stringify(this.invites),request:{...request,input}},data,this)
      saved.pending.generation=generation
      if(await campRecord(saved)!==record||!fresh())return false
      // A newly welcomed connection succeeds the retained one, even when
      // the old client had already reconnected earlier in the run.
      this.commandGeneration=generation+1
      this.#lastCamp=saved
      const send=this.prepareCampTake(data,input)
      if(send)return send
      this.#lastCamp=null
      this.commandGeneration=1
      return false
    }catch{return false}
  }
  retryCampTake(data=this.#lastCamp?.data){
    const prior=this.#lastCamp
    if(!prior||prior.camp!==this.camp||!this.camp.current(this))return false
    return this.dispatchCampTake(data,prior.input)
  }
  prepareCampTake(data,retry){
    const read=retry!==undefined
    if(!data||!this.camp||read&&!retry?.id||!read&&!campTake(data,this.game))return false
    const task=this.camp.prepare(this,data,retry)
    if(!task||read&&!sameCampTake(this.#lastCamp,this,retry,data,task.request.pending))return false
    const seq=this.retainCommand(task.state,task.request)
    if(!seq)return false
    const waiting=this.awaitingCommand
    waiting.camp=this.camp
    waiting.campRetry=read
    if(!read)this.#lastCamp=retainCampTake(waiting,data,this)
    this.resumeCamp=false
    // Bind the send and its reply to this seat.
    let sent=false
    return ()=>{
      if(sent||this.awaitingCommand!==waiting)return
      sent=true
      if(this.game!==waiting.game||this.camp!==waiting.camp||this.ws!==waiting.socket||
        !ready(this.ws)||this.suspended||!this.simReady||this.state!=='online'||
        this.commandGeneration!==waiting.request.pending.generation||
        JSON.stringify(this.invites)!==waiting.invites||!this.settings||
        worldIdentity(this.settings)!==waiting.world){
        this.resolveCommand(null,true)
        return
      }
      const packet=task.commit()
      // The request owner, never packet.result.next, supplies the checkpoint.
      if(task.checkpoint)waiting.request.checkpoint=structuredClone(task.checkpoint)
      return ()=>{
        if(this.awaitingCommand===waiting)this.resolveCommand({seq,packet},false,task)
      }
    }
  }
  dispatchCampTake(data,retry){
    if(this.#recovering||this.durable&&!retry&&this.#campStore===null)return false
    const send=this.prepareCampTake(data,retry)
    if(!send)return false
    if(this.durable&&!retry&&this.#campStore)this.#writeCamp(send)
    else sendCamp(send)
    return true
  }
  command(data){
    if(this.#recovering||!this.dedicated||!this.game||!data||!this.simReady||!ready(this.ws)||this.suspended)return false
    if(this.ownsCampTake(data))return this.remoteCamp?this.sendRoomCamp(data):this.dispatchCampTake(data)
    if(this.ws.bufferedAmount>262144){
      this.ws.close(4000,'Action queue congested')
      return false
    }
    const counter=counterRequest(this,data,this.seq+1)
    if(counter===false)return false
    if(counter)this.waitingCounter=counter
    this.monitor.action(++this.seq,data)
    this.sendPacket({type:'action',seq:this.seq,
      data:{...data,camYaw:this.game.camYaw%(Math.PI*2),pitch:this.game.pitch}})
    return true
  }
  input(input,paused,now){
    if(this.#recovering||!this.dedicated||!this.game||!this.simReady||!ready(this.ws)||this.suspended)return
    // A short mounted click can begin and end between two 25 Hz packets.
    // Flush both changes, then keep a held burst on the usual cadence.
    const triggers=paused?0:(input.mountFire?1:0)+(input.mountHeavy?2:0)
    const edge=triggers!==(this.triggers||0)||!paused&&(input.mountLoad||input.mountCycle||
      input.tap||input.shove||input.jump&&!this.game.driving&&!this.game.helm)
    if(!edge&&paused===this.paused&&now<this.nextControl)return
    if(this.ws.bufferedAmount>maxQueue&&!edge)return
    if(this.ws.bufferedAmount>262144)return this.ws.close(4000,'Input queue congested')
    const data=controls(this.game,input,paused)
    this.controlSeq=++this.seq
    this.monitor.inputs++
    this.sendPacket({type:'controls',seq:this.controlSeq,data})
    this.triggers=triggers
    this.paused=paused
    this.nextControl=now+(paused?400:1000/25)
  }
  // Ownership controls invites. Simulation follows the server's choice of
  // active player, including when only the invited player is online.
  authority(m,returning){
    const changed=this.leader!==(m.leader??this.host)
    const current=!changed&&this.leader&&this.revision===m.revision
    this.leader=m.leader??this.host
    this.revision=m.revision
    this.shared=m.shared
    if(!returning||!this.game||!this.durable)return
    if(changed)this.bindWorld()
    if(!current&&this.shared)applyShared(this.game,this.shared)
    if(this.leader){
      this.game.coopDirty?.stock.clear()
      this.game.coopDirty?.doors.clear()
    }
  }
  restore(){
    if(this.dedicated)return restoreState(this.settings,this.personal,this.shared,this.role)
    return this.durable?restoreCheckpoint(this.settings,this.personal,this.shared):null
  }
  prepare(g){
    // A local room builds terrain before attaching its co-op world.
    suppressMotel(g)
    // A saved survivor may predate the seat's appearance code or vice versa.
    if(validDNA(this.profile?.dna))g.dna=this.profile.dna
    if(this.profile?.human&&g.human!==this.profile.human)equipHuman(g,this.profile.human)
    if(this.dedicated){
      g.serverReplica=true
      g.roadSeat=this.role
      g.traffic.active=false
      if(!this.personal&&this.shared)applyState(g,this.shared)
      return
    }
    if(this.durable&&this.shared)applyShared(g,this.shared,this.personal)
  }
  active(){
    if(this.dedicated){
      if(!this.simReady)return
      this.nextControl=0
      this.triggers=0
      this.controlSeq=0
      this.remotes.clear()
      this.resolveCommand(null,true)
      this.monitor.pending.clear()
      this.replica={refresh:this.refresh,panel:this.panel,prediction:new MovementHistory()}
      if(this.game)attachShooting(this.game,data=>this.command(data))
      if(this.resumeCamp){
        this.resumeCamp=false
        this.retryCampTake()
      }
    }
    if(this.durable&&ready(this.ws)&&this.state==='online'){
      this.ws.send('{"type":"active"}')
      this.recoverRoomCamp()
      if(this.dedicated)reconnectCounter(this)
      // Restore before controls or menu commands can consume the first
      // sequence. A reconnect instead uses the retained in-memory request.
      if(this.#campStore&&!this.#recovering&&!this.seq&&this.commandGeneration===1&&
          this.dedicated&&this.camp.current(this)){
        this.#recovering=this.#readCamp().finally(()=>{this.#recovering=null})
      }
    }
  }
  get saveStatus(){
    if(this.state!=='online')return 'Offline · waiting for the world server'
    if(this.saveProblem)return this.saveProblem
    if(this.writing||this.queued)return 'Saving to server…'
    return this.savedAt?'Saved to server · '+this.savedAt.toLocaleTimeString():'Server autosave enabled'
  }
  // Coalesce inventory bursts. One outstanding write and one pending request
  // keep revisions ordered, and Save and leave waits for the newest state.
  save(){
    if(!this.durable)return Promise.resolve(true)
    if(this.dedicated&&(!this.simReady||this.suspended))return Promise.resolve(false)
    if(!this.game?.ready||this.state!=='online'||!ready(this.ws))return Promise.resolve(false)
    if(this.queued)return this.queued.promise
    let resolve
    const promise=new Promise(r=>{resolve=r})
    this.queued={promise,resolve}
    this.flush()
    return promise
  }
  flush(){
    if(!this.queued||this.writing)return
    const delay=this.writeAfter-performance.now()
    if(delay>0){
      this.writeTimer=setTimeout(()=>this.flush(),Math.ceil(delay))
      return
    }
    if(!this.game?.ready||!ready(this.ws)||this.ws.bufferedAmount>262144)
      return this.cancelSaves('Network busy. Retry the save before leaving.')
    const seq=++this.writeSeq
    this.writing={seq,resolve:this.queued.resolve}
    this.queued=null
    this.writeAfter=performance.now()+1100
    try{
      const raw=JSON.stringify(this.dedicated?{type:'save',seq}:
        {type:'checkpoint',seq,revision:this.revision,...checkpoint(this.game,this.leader)})
      if(new TextEncoder().encode(raw).length>1048576)throw Error('Save exceeds 1 MB. Export a backup.')
      this.ws.send(raw)
      this.ackTimer=setTimeout(()=>{
        this.cancelSaves('Save timed out. Reconnecting…')
        this.ws?.close(4000,'Save timeout')
      },10000)
    }catch(e){this.written(e.message||'Could not save this survivor.')}
  }
  written(problem){
    clearTimeout(this.ackTimer)
    this.saveProblem=problem
    if(!problem)this.savedAt=new Date()
    this.writing.resolve(!problem)
    this.writing=null
    this.flush()
  }
  cancelSaves(problem){
    clearTimeout(this.writeTimer);clearTimeout(this.ackTimer)
    if(this.writing||this.queued)this.saveProblem=problem
    this.writing?.resolve(false);this.queued?.resolve(false)
    this.writing=this.queued=null
  }
  setPeer(profile){
    if(this.dedicated){
      this.remotes.clear()
      if(this.game)this.game.peers=[]
    }
    if(profile?.human!==undefined&&(!this.humans||!validPublicHuman(profile.human))){
      profile={...profile}
      delete profile.human
    }
    this.other=profile
    this.motion=new PeerMotion()
    this.lastWear=undefined
    this.lastPose=null;this.nextPose=this.nextPing=0
    if(this.game)this.game.ridePeer=this.game.peer=null
    this.world?.reset()
  }
  attach(g,refresh,panel){
    this.suspended=false
    if(this.game===g){
      if(this.dedicated)this.active()
      return
    }
    this.detach()
    this.game=g
    if(this.state==='closed')return
    if(this.dedicated)g.sendWardrobe=appearance=>this.command({cmd:'wardrobe',appearance})
    this.refresh=refresh
    this.panel=panel
    if(!this.dedicated)this.bindWorld()
    this.active()
  }
  bindWorld(){
    this.world?.dispose()
    this.world=new CoopWorld(this.game,{host:this.leader,refresh:this.refresh,send:data=>{
      if(!this.other||!ready(this.ws)||this.ws.bufferedAmount>maxQueue)return false
      this.ws.send(JSON.stringify({type:'world',data}))
      return true
    }})
    this.lastPose=null;this.nextPose=0
  }
  watchDistricts(onLost,onReady){
    return releaseCompileRegions(this,onLost,onReady)
  }
  resetDistricts(){
    this.districtRequest?.finish(null)
    clearDistrictVisits(this.game)
    this.districtLost?.()
  }
  suspend(){
    interruptCounter(this.replica)
    this.resetDistricts()
    this.roomRecovery=null
    clearGuide(this.game)
    this.resolveCommand(null,true)
    this.suspended=true
    if(this.game){this.game.ridePeer=this.game.peer=null;this.game.peers=[]}
    this.world?.stale()
    this.lastPose=null;this.nextPose=0
  }
  detach(){
    interruptCounter(this.replica)
    this.resetDistricts()
    this.releaseDistrictWatch?.()
    this.waitingCounter=this.counterReceipt=null
    this.roomRecovery=null
    clearGuide(this.game)
    this.resolveCommand(null,true)
    this.commandResult=null
    this.unconfirmedArrival=null
    this.world?.dispose()
    this.monitor.hide()
    this.remotes.clear()
    if(this.game){this.game.ridePeer=this.game.peer=null;this.game.peers=[];delete this.game.sendWardrobe;delete this.game.shots;delete this.game.motionHistory}
    this.game=this.world=null
  }
  step(now,dt,paused){
    if(this.state!=='online'||!ready(this.ws))return
    if(now>=this.nextPing&&this.ws.bufferedAmount<maxQueue){
      this.ws.send(JSON.stringify({type:'ping',t:Math.round(now)}))
      this.nextPing=now+(this.dedicated?1000:4000)
    }
    const g=this.game
    if(!g)return
    if(this.dedicated){
      const at=performance.now()
      advanceCrowd(g,this.replica,at)
      if(g.raids?.actors.size)advanceRaids(g,at)
      this.monitor.frame(this,now,dt)
      const peers=g.peers=[]
      let driver
      for(const motion of this.remotes.values()){
        const sample=motion.sample(now)
        if(!sample)continue
        if(sample.helm)this.replica.fleet?.follow(g,sample,motion)
        if(g.passenger&&sample.car?.id===g.passenger&&this.replica.prediction.rider?.follow(g,sample,motion))driver=sample
        peers.push(sample)
      }
      this.replica.fleet?.align(g,peers)
      g.peer=driver||peers[0]||null
      g.peerRole=this.partnerRole(g.peer)
      g.ridePeer=g.helm?null:rideCandidate(g,peers)
      return
    }
    if(!this.other)return
    const sample=this.motion.sample(now)
    g.peer=sample?{...this.other,...sample}:null
    g.peerRole=this.partnerRole(g.peer)
    if(now>=this.nextPose){
      this.nextPose=Math.max(now+tick*.75,this.nextPose+tick)
      if(this.ws.bufferedAmount<maxQueue){
        const data=pose(g,paused)
        const key=JSON.stringify(data)
        const wear=this.humans&&g.human?humanWear(g.humanState):undefined
        const changed=wear&&(wear!==this.lastWear||now>=this.refreshWear)
        if(key!==this.lastPose||changed||now-this.sent>=1000){
          this.ws.send(JSON.stringify({type:'pose',seq:++this.seq,...data,...changed&&{humanWear:wear}}))
          if(changed){this.lastWear=wear;this.refreshWear=now+1000}
          this.lastPose=key;this.sent=now
        }
      }
    }
    this.world.update(dt,g.peer)
  }
  finish(problem){
    clearTimeout(this.deadline);clearTimeout(this.retry)
    this.loaded?.(false);this.destination?.(null)
    this.cancelSaves(problem||'Session closed.')
    if(ready(this.ws)&&!problem)this.ws.send(JSON.stringify({type:'leave'}))
    const socket=this.ws
    this.ws=null
    this.campDelivery=null
    this.failDestination=null
    socket?.close()
    this.detach()
    this.other=this.token=null
    this.problem=problem
    this.state='closed'
    if(problem)this.change()
  }
}
