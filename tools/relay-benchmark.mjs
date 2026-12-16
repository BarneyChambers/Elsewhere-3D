import {WebSocket} from 'ws'
import {once} from 'node:events'
import {monitorEventLoopDelay} from 'node:perf_hooks'
import {setTimeout as wait} from 'node:timers/promises'
import {createGameServer} from './serve.mjs'
const {server,stop}=createGameServer()
server.listen(0,'127.0.0.1')
await once(server,'listening')
const origin='http://127.0.0.1:'+server.address().port
const clients=[],latency=[],errors=[]
const roomCount=Number(process.argv[2]||10)
const seconds=Number(process.argv[3]||8)
if(!Number.isInteger(roomCount)||roomCount<1||roomCount>100||!Number.isInteger(seconds)||seconds<1||seconds>60)throw Error('Use 1–100 rooms and 1–60 seconds.')
const build='a'.repeat(64)
const pose={type:'pose',seq:0,p:[-3721091.5,8773036.3],yaw:1,y:80,speed:3,crouch:false,air:false,
  immersion:0,dead:false,paused:false,car:null}
let count=0,bytes=0,sent=0
async function dial(hello){
  const ws=new WebSocket(origin.replace('http','ws')+'/ws',{origin})
  const sentAt=new Map()
  clients.push({ws,sentAt,hello})
  await once(ws,'open')
  ws.send(JSON.stringify({...hello,build,outfit:'hiker',name:'Benchmark'}))
  const [info]=await once(ws,'message')
  ws.on('message',raw=>{
    const msg=JSON.parse(raw)
    if(msg.type==='pose'||msg.type==='world'){
      count++
      bytes+=raw.length
      if(msg.type==='pose')latency.push(performance.now()-times[msg.seq])
    }
    if(msg.type==='error')errors.push(msg.message)
  })
  return JSON.parse(info)
}
const times=[]
await Promise.all(Array.from({length:roomCount},async()=>{
  const host=await dial({type:'host',seed:'Test',nonce:12,mode:'explore'})
  const guest=await dial({type:'join',room:host.room})
  if(guest.role!=='guest')throw Error('failed to join')
}))
const histogram=monitorEventLoopDelay({resolution:10})
histogram.enable()
const begin=performance.now()
const updates=[{kind:'snapshot',entries:'a'.repeat(4500)},{kind:'intent',entries:'b'.repeat(256)}]
const oncePerFrame=(hz,fn)=>new Promise(resolve=>{
  let i=0
  const step=()=>{
    fn()
    i++
    if(i>=seconds*hz)return resolve()
    setTimeout(step,Math.max(0,begin+i*1000/hz-performance.now()))
  }
  step()
})
const worldTimer=oncePerFrame(8,()=>{
  for(const {ws,hello} of clients){
    ws.send(JSON.stringify({type:'world',data:updates[Number(hello.type==='join')]}))
    sent++
  }
})
const poseTimer=oncePerFrame(15,()=>{
  pose.seq=times.length;times.push(performance.now())
  for(const {ws} of clients){ws.send(JSON.stringify(pose));sent++}
})
await Promise.all([worldTimer,poseTimer,wait(seconds*1000)])
const end=performance.now()
await wait(100)
histogram.disable()
latency.sort((a,b)=>a-b)
console.log({roomCount,clients:clients.length,seconds:(end-begin)/1000,sent,count,bytes,
  actions:latency.length,poseP50ms:latency[Math.floor(latency.length*.5)],poseP95ms:latency[Math.floor(latency.length*.95)],
  poseP99ms:latency[Math.floor(latency.length*.99)],loopP99ms:histogram.percentile(99)/1e6,errors})
if(errors.length||count!==sent)process.exitCode=1
for(const {ws} of clients)ws.terminate()
stop()
