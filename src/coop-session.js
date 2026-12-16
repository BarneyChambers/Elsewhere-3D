import {CoopWorld} from './coop-world.js'
import {turn,dist2,mix,clamp} from './geo.js'

const round=n=>Math.round(n*1000)/1000
const tick=1000/15
const delay=105
const ready=socket=>socket?.readyState===1
const maxQueue=32768

// Absolute doubles preserve precision across the atlas. Send millimetres
// and milliradians, never animation bones, generated geometry or save files.
export function pose(g,paused){
  const v=g.driving&&g.vehicles[g.driving]
  return {p:g.p.map(round),y:round(g.y),yaw:round(g.yaw%(2*Math.PI)),
    speed:paused?0:round(v?v.v:g.speed),crouch:!!g.crouch,air:!!g.air,
    immersion:round(clamp(g.immersion)),dead:!!g.dead,paused,
    car:v?{id:v.id,model:v.model??0,variant:v.variant??0,scheme:v.scheme??0,
      ride:round(v.ride||0),pitch:round(v.pitch||0),bank:round(v.bank||0)}:null}
}

// Use receipt time, since the other player's clock is not our clock. Keep
// only the frames bracketing playback and a small allowance for bursts.
export class PeerMotion{
  frames=[]
  add(data,now){
    const last=this.frames.at(-1)
    if(last&&data.seq<=last.data.seq)return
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
    return {...l,car,p:[mix(l.p[0],r.p[0],f),mix(l.p[1],r.p[1],f)],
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
  }
  get invite(){return this.room?(this.inviteOrigin||this.origin)+'/#join='+this.room:''}
  get status(){
    if(this.state==='closed')return this.problem||'Room closed'
    if(this.state==='connecting')return 'Connecting…'
    if(this.state==='retry')return 'Reconnecting…'
    if(!this.other)return this.host?'Waiting for a guest':'Waiting for the host'
    const peer=this.game?.peer
    return this.other.name+(peer?.dead?' · fallen':peer?.paused?' · in menu':this.game&&!peer?' · waiting':' · connected')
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
      clearTimeout(this.deadline)
      socket.close()
      if(!this.room)return this.finish('Could not reach the game server. Check the connection and try again.')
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
      socket.send(JSON.stringify(this.room?
        {type:'resume',room:this.room,token:this.token,build:this.hello.build}:this.hello))
    }
    socket.onclose=failed
    socket.onmessage=e=>{
      if(this.ws!==socket)return
      let m
      try{m=JSON.parse(e.data)}catch{return this.finish('Unreadable reply from the room server.')}
      const now=performance.now()
      if(m.type==='error')return this.finish(m.message)
      if(m.type==='welcome'){
        clearTimeout(this.deadline)
        this.room=m.room;this.token=m.token;this.host=m.role==='host';this.settings=m.game
        this.inviteOrigin=m.inviteOrigin
        this.state='online';this.attempts=0;this.disconnected=null
        this.setPeer(m.peer)
        this.change()
      }else if(m.type==='peer'){
        this.setPeer(m.peer)
        this.change()
      }else if(m.type==='pong')this.rtt=Math.max(0,Math.round(now-m.t))
      else if(this.other&&m.type==='pose')this.motion.add(m,now)
      else if(this.other&&m.type==='world'&&this.game?.peer)this.world?.receive(m.data)
    }
  }
  setPeer(profile){
    this.other=profile
    this.motion=new PeerMotion()
    this.lastPose=null;this.nextPose=this.nextPing=0
    if(this.game)this.game.peer=null
    this.world?.reset()
  }
  attach(g,refresh){
    if(this.game===g)return
    this.detach()
    this.game=g
    if(this.state==='closed')return
    this.world=new CoopWorld(g,{host:this.host,refresh,send:data=>{
      if(!this.other||!ready(this.ws)||this.ws.bufferedAmount>maxQueue)return false
      this.ws.send(JSON.stringify({type:'world',data}))
      return true
    }})
    this.lastPose=null;this.nextPose=0
  }
  suspend(){
    if(this.game)this.game.peer=null
    this.world?.reset()
    this.lastPose=null;this.nextPose=0
  }
  detach(){
    this.world?.dispose()
    if(this.game)this.game.peer=null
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
    if(!sample&&g.peer)this.world.reset()
    g.peer=sample?{...this.other,...sample}:null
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
