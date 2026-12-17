import {bikeBoard} from './cycles/mount.js'
import {CoopWorld} from './coop-world.js'
import {checkpoint,restoreCheckpoint,applyShared} from './coop-save.js'
import {restoreState,applyState} from './shared-state.js'
import {controls} from './server-actions.js'
import {applyFrame} from './server-frame.js'
import {turn,dist2,mix,clamp} from './geo.js'
import {isBike} from './cycles/catalogue.js'
import {factoryOrder} from './coach/catalogue.js'
import {peerAppearance,readAppearance} from './wardrobe/gameplay.js'

const round=n=>Math.round(n*1000)/1000
const tick=1000/15
const delay=105
const ready=socket=>socket?.readyState===1
const maxQueue=32768

// One optional visual sample rides the existing motion packet. Never
// transfer inventory, ammunition, targets or gameplay events to this peer.
function held(g){
  if(g.dead||g.driving||g.passenger||g.board||g.seat||g.air||g.swimming||g.vault||g.evading||g.interaction||g.flight)return
  const toss=g.effects?.toss,cut=g.melee?.active
  if(cut?.kind==='shove')return
  const id=toss?toss.id||'grenade':g.equip?.gun||g.equip?.blade
  if(!id)return
  let phase='idle',t=0
  if(toss){phase='toss';t=toss.progress}
  else if(cut&&g.equip.blade){phase=cut.kind;t=cut.age/cut.move.end}
  else if(g.reload?.id===id){phase='load';t=g.reload.progress}
  else if(g.shotFX?.id===id&&g.time-g.shotFX.time<1){phase='shot';t=g.time-g.shotFX.time}
  const sample=[id,round(clamp(g.pitch||0,-1.58,1.58)),!!g.focus,phase,round(clamp(t))]
  // Only the mounted sight is visible. Other saved preferences stay private.
  if(g.equip?.gun===id&&g.gunOptics?.[id])sample.push(g.gunOptics[id])
  return sample
}

// Absolute doubles preserve precision across the atlas. Send millimetres
// and milliradians. Checkpoints use a separate, acknowledged message.
export function pose(g,paused,dedicated=false){
  // Dedicated rooms own the board path and the shared vehicle. The
  // lightweight relay only accepts a vehicle once seated.
  const board=dedicated&&g.board?.bike?g.board:null
  const v=g.vehicles[g.driving||board?.id]
  const kit=held(g),appearance=peerAppearance(g)
  return {...kit&&{kit},p:g.p.map(round),y:round(g.y),yaw:round(g.yaw%(2*Math.PI)),
    ...(appearance&&{appearance}),
    speed:paused?0:round(v?v.v:g.speed),crouch:!!g.crouch,air:!!g.air,
    immersion:round(clamp(g.immersion)),dead:!!g.dead,paused,
    car:v?{id:v.id,...board?{board:{...board},p:v.p,y:v.y,yaw:v.yaw,tip:v.tip}: {},model:v.model??0,variant:v.variant??v.model??0,scheme:v.scheme??factoryOrder(v).scheme,
      trim:{operator:v.operator??null,finish:v.finish??null,livery:v.livery??null,
        rack:!!v.rack,legacy:!Number.isInteger(v.variant),lights:!!v.headlights,
        steer:round(v.wheelAngle||0),travel:round(v.travel||0),
        ...isBike(v)?{crank:round(v.crank||0),effort:v.sprinting?2:v.pedalling?1:0,brake:!!v.brake}:{}},
      ride:round(v.ride||0),pitch:round(v.pitch||0),bank:round(v.bank||0)}:null}
}

// Use receipt time, since the other player's clock is not our clock. Keep
// only the frames bracketing playback and a small allowance for bursts.
export class PeerMotion{
  frames=[]
  add(data,now){
    const last=this.frames.at(-1)
    if(last&&data.seq<=last.data.seq)return
    if(Object.hasOwn(data,'wardrobe'))return
    if(data.appearance){
      try{
        const wardrobe=last?.data.appearance===data.appearance?last.data.wardrobe:readAppearance(data.appearance)
        data={...data,wardrobe}
      }catch{return}
    }
    if(last&&(now-last.at>450||dist2(last.data.p,data.p)>35**2||
       last.data.car?.id!==data.car?.id||Math.abs(last.data.y-data.y)>15))this.frames.length=0
    this.frames.push({data,at:now})
    if(this.frames.length>8)this.frames.shift()
  }
  sample(now){
    const frames=this.frames,t=now-delay
    while(frames.length>1&&frames[1].at<=t)frames.shift()
    const [a,b]=frames
    if(!a||now-frames.at(-1).at>5000)return null
    if(!b||t<=a.at)return now-a.at>350?{...a.data,speed:0}:a.data
    const f=(t-a.at)/(b.at-a.at),l=a.data,r=b.data
    const car=l.car?{...l.car,ride:mix(l.car.ride,r.car.ride,f),
      pitch:mix(l.car.pitch,r.car.pitch,f),bank:mix(l.car.bank,r.car.bank,f)}:null
    if(car?.board&&r.car.board?.id===car.board.id&&car.board.exit===r.car.board.exit){
      car.board={...car.board,elapsed:mix(car.board.elapsed,r.car.board.elapsed,f)}
      bikeBoard(car.board,car)
    }
    if(car?.trim&&r.car.trim)car.trim={...car.trim,
      steer:mix(car.trim.steer,r.car.trim.steer,f),travel:mix(car.trim.travel,r.car.trim.travel,f)}
    // Pedals cross angle zero every turn. Interpolating the raw angles
    // would kick the remote rider backwards through a full revolution.
    if(car?.trim?.crank!=null&&r.car.trim?.crank!=null)
      car.trim.crank+=turn(car.trim.crank,r.car.trim.crank)*f
    const left=l.kit,right=r.kit
    let kit=left
    if(left&&right&&left[0]===right[0]){
      kit=left.slice()
      kit[1]=mix(left[1],right[1],f)
      if(left[3]===right[3]&&right[4]>=left[4])kit[4]=mix(left[4],right[4],f)
    }
    return {...l,...kit&&{kit},car,p:[mix(l.p[0],r.p[0],f),mix(l.p[1],r.p[1],f)],
      y:mix(l.y,r.y,f),yaw:l.yaw+turn(l.yaw,r.yaw)*f,speed:mix(l.speed,r.speed,f)}
  }
}

export function inviteRoom(hash){
  const id=new URLSearchParams(hash.replace(/^#/,'')).get('join')
  return /^[a-f0-9]{32}$/.test(id||'')?id:null
}

export class CoopSession{
  constructor({hello,origin,change,socket=url=>new WebSocket(url)}){
    this.hello=hello
    this.origin=origin
    this.change=change
    this.socket=socket
    this.state='connecting'
    this.seq=this.attempts=0
    this.writeSeq=this.writeAfter=0
  }
  get invite(){return this.room?(this.inviteOrigin||this.origin)+'/#join='+this.room:''}
  get status(){
    if(this.state==='closed')return this.problem||'Room closed'
    if(this.state==='connecting')return 'Connecting…'
    if(this.state==='retry')return 'Reconnecting…'
    if(this.dedicated&&this.requested&&!this.simReady)return 'Loading world on server…'
    if(this.saveProblem)return 'Save failed · press Esc'
    if(!this.other)return this.dedicated?'Dedicated server · 1 of 2':this.durable?'Online · 1 of 2':this.host?'Waiting for a guest':'Waiting for the host'
    const peer=this.game?.peer
    return this.other.name+(peer?.dead?' · fallen':peer?.passenger?' · passenger':this.game?.passenger?' · driving':
      peer?.paused?' · in menu':this.game&&!peer?' · waiting':' · connected')
  }
  connect(){
    const url=new URL('/ws',this.origin)
    url.protocol=url.protocol==='https:'?'wss:':'ws:'
    let socket
    try{socket=this.ws=this.socket(url.href)}
    catch{return this.finish('Could not open a multiplayer connection.')}
    const failed=()=>{
      if(this.ws!==socket)return
      this.ws=null
      this.simReady=false
      clearTimeout(this.deadline)
      socket.close()
      if(!this.room)return this.finish('Could not reach the game server. Check the connection and try again.')
      this.cancelSaves('Disconnected before the server confirmed the save.')
      this.setPeer(null)
      this.state='retry'
      this.disconnected??=performance.now()
      if(performance.now()-this.disconnected>45000)return this.finish('Connection lost. The room reservation expired.')
      this.change()
      this.retry=setTimeout(()=>this.connect(),Math.min(4500,400*2**this.attempts++)+Math.random()*250)
    }
    this.deadline=setTimeout(failed,10000)
    socket.onopen=()=>{
      if(this.ws!==socket)return
      const hello=this.reclaim?{...this.hello,room:this.room}:this.room?
        {type:'resume',room:this.room,token:this.token,build:this.hello.build}:this.hello
      socket.send(JSON.stringify({...hello,protocol:2}))
    }
    socket.onclose=failed
    socket.onmessage=e=>{
      if(this.ws!==socket)return
      let m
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
        const returning=!!this.room
        this.room=m.room;this.token=m.token;this.host=m.role==='host';this.settings=m.game
        this.profile=m.profile||{name:this.hello.name,outfit:this.hello.outfit}
        this.durable=!!m.durable
        this.dedicated=!!m.dedicated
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
        this.simReady=true
        this.loaded?.(true)
        if(this.game&&!this.suspended)this.active()
      }else if(m.type==='autosave'){
        this.revision=m.revision
        this.saveProblem=m.ok?'':'Server save failed. Retry before leaving.'
        if(m.ok)this.savedAt=new Date()
      }else if(m.type==='frame'&&this.game&&this.dedicated&&!this.suspended){
        if(m.peer&&this.other)this.motion.add(m.peer,now)
        try{applyFrame(this.game,m.data,this.replica)}
        catch{return this.finish('Could not apply the server update. Reopen the world.')}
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
        if(m.type==='saved')this.revision=Math.max(this.revision,m.revision)
        this.written(m.type==='saved'?'':m.message||'Server save failed.')
      }else if(m.type==='peer'){
        this.setPeer(m.peer)
        this.change()
      }else if(m.type==='pong')this.rtt=Math.max(0,Math.round(now-m.t))
      else if(this.other&&m.type==='pose')this.motion.add(m,now)
      else if(this.other&&m.type==='world')this.world?.receive(m.data)
    }
  }
  load(){
    if(!this.dedicated)return
    this.requested=true
    this.simReady=false
    if(ready(this.ws))this.ws.send('{"type":"load"}')
  }
  async waitReady(){
    if(this.simReady||!this.dedicated)return
    if(this.state==='closed')throw Error(this.problem)
    const ok=await new Promise(resolve=>{
      const timeout=setTimeout(()=>resolve(false),80000)
      this.loaded=value=>{clearTimeout(timeout);resolve(value)}
    })
    this.loaded=null
    if(!ok)throw Error(this.problem||'The world server took too long to load. Reopen your world.')
  }
  regroup(point,trip){
    if(!this.simReady||!ready(this.ws)||this.destination)return null
    return new Promise(resolve=>{
      const timer=setTimeout(()=>this.destination?.(null),30000)
      this.destination=p=>{this.destination=null;clearTimeout(timer);resolve(p)}
      this.ws.send(JSON.stringify({type:'regroup',point,trip}))
    })
  }
  command(data){
    if(!this.dedicated||!this.game||!data||!this.simReady||!ready(this.ws)||this.suspended)return false
    this.ws.send(JSON.stringify({type:'action',seq:++this.seq,
      data:{...data,camYaw:this.game.camYaw%(Math.PI*2),pitch:this.game.pitch}}))
    return true
  }
  input(input,paused,now){
    if(!this.dedicated||!this.game||!this.simReady||!ready(this.ws)||this.suspended)return
    const edge=!paused&&(input.tap||input.shove||input.jump&&!this.game.driving)
    if(!edge&&paused===this.paused&&now<this.nextControl)return
    if(this.ws.bufferedAmount>maxQueue)return
    const data=controls(this.game,input,paused)
    this.ws.send(JSON.stringify({type:'controls',seq:++this.seq,data}))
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
    if(this.dedicated)return restoreState(this.settings,this.personal,this.shared)
    return this.durable?restoreCheckpoint(this.settings,this.personal,this.shared):null
  }
  prepare(g){
    if(this.dedicated){
      g.serverReplica=true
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
      this.replica={refresh:this.refresh,panel:this.panel}
    }
    if(this.durable&&ready(this.ws)&&this.state==='online')this.ws.send('{"type":"active"}')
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
    this.other=profile
    this.motion=new PeerMotion()
    this.lastPose=null;this.nextPose=this.nextPing=0
    if(this.game)this.game.peer=null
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
  suspend(){
    this.suspended=true
    if(this.game)this.game.peer=null
    this.world?.stale()
    this.lastPose=null;this.nextPose=0
  }
  detach(){
    this.world?.dispose()
    if(this.game){this.game.peer=null;delete this.game.sendWardrobe}
    this.game=this.world=null
  }
  step(now,dt,paused){
    if(this.state!=='online'||!ready(this.ws))return
    if(now>=this.nextPing&&this.ws.bufferedAmount<maxQueue){
      this.ws.send(JSON.stringify({type:'ping',t:Math.round(now)}))
      this.nextPing=now+4000
    }
    const g=this.game
    if(!g||!this.other)return
    const sample=this.motion.sample(now)
    g.peer=sample?{...this.other,...sample}:null
    if(this.dedicated){
      if(g.passenger&&sample?.car?.id===g.passenger){
        // Follow the interpolated chassis on the same clock as its mesh.
        g.p=sample.p.slice();g.y=sample.y;g.yaw=sample.yaw
      }
      return
    }
    if(now>=this.nextPose){
      this.nextPose=Math.max(now+tick*.75,this.nextPose+tick)
      if(this.ws.bufferedAmount<maxQueue){
        const data=pose(g,paused)
        const key=JSON.stringify(data)
        if(key!==this.lastPose||now-this.sent>=1000){
          this.ws.send(JSON.stringify({type:'pose',seq:++this.seq,...data}))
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
    socket?.close()
    this.detach()
    this.other=this.token=null
    this.problem=problem
    this.state='closed'
    if(problem)this.change()
  }
}
