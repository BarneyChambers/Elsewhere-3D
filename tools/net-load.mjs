// Deterministic server CPU and replication workload. Production Game + WorldEngine,
// with an intentionally flat collision fixture. No browser or network is simulated.
import {cpus,totalmem,platform} from 'node:os'
import {WorldEngine} from './world-engine.mjs'
import {SharedState} from '../src/shared-state.js'
import {infected} from '../src/horde.js'
import {makeFrame} from '../src/server-frame.js'
import {flat} from '../tests/fixture.mjs'

function stats(arr){
  const a=arr.slice().sort((x,y)=>x-y)
  return [.5,.95,.99].map(q=>+a[Math.max(0,Math.ceil(a.length*q)-1)].toFixed(3))
}
export async function measure(n,zombies,hz=30,ticks=300,spread=false){
  const settings={mode:'explore',seed:'Unit',nonce:2}
  const state=new SharedState(settings)
  const engine=new WorldEngine(settings,{bind:(role,g)=>state.bind(role,g),terrain:{
    async ask(op,{i,j}){
      if(op!=='start')return flat(i,j)
      const p=[spread?512*engine.games.size:0,0]
      return {p,centre:p.slice(),town:'Load',yaw:0,seed:settings.seed}
    }
  }})
  const players=[],inputs=new Map(),sim=[],broadcast=[],tick=[],bytes=[]
  try{
    for(let i=0;i<n;i++){
      const role=i===0?'host':i===1?'guest':'guest'+i
      const g=await engine.add(role,{name:'Player'+i,outfit:'hiker'})
      const p=[(spread?512*i:0)+(i%9-4)*1.2,(Math.floor(i/9)%9-4)*1.2]
      g.p=p
      players.push({g,context:{}})
      inputs.set(role,{input:{w:true,run:i%3===0},paused:false,camYaw:i,pitch:0})
    }
    for(let j=0;j<zombies;j++){
      const g=players[j%n].g,a=j*2.399963,r=7+Math.sqrt(j)*1.36
      const p=[(spread?512*(j%n):0)+Math.cos(a)*r,Math.sin(a)*r]
      g.enemies.push(infected('load/'+j,p,g.seedInt,true))
    }
    const start=process.memoryUsage().rss
    let visible=0,live=0
    for(let t=-hz;t<ticks;t++){
      for(const s of inputs.values())s.camYaw+=2/hz
      const begin=performance.now()
      engine.step(1/hz,inputs)
      state.sync()
      const middle=performance.now()
      if(t%(hz/10)===0){
        let size=0
        for(const {g,context} of players){
          const frame=makeFrame(g,context)
          size+=Buffer.byteLength(JSON.stringify(frame))
          if(frame.enemies)visible=Math.max(visible,frame.enemies.length)
          if(frame.hordeDelta)visible=Math.max(visible,frame.hordeDelta.count)
        }
        if(t>=0){bytes.push(size/n);broadcast.push(performance.now()-middle)}
      }
      if(t>=0){sim.push(middle-begin);tick.push(performance.now()-begin)}
    }
    live=new Set(players.flatMap(({g})=>g.enemies.filter(a=>a.hp>0).map(a=>a.id))).size
    return {players:n,zombies,live,visible,spread,hz,ticks,stepMs:stats(sim),frameBatchMs:stats(broadcast),
      tickMs:stats(tick),overBudget:tick.filter(ms=>ms>1000/hz).length,meanBytesPerSeatSec:Math.round(bytes.reduce((a,b)=>a+b,0)*hz/ticks),
      bytesPerSeat:stats(bytes),rssMiB:[start,process.memoryUsage().rss].map(v=>Math.round(v/1048576))}
  }finally{engine.close()}
}

const [n=2,z=50,hz=30,ticks=300,shape]=process.argv.slice(2)
if(![20,30,60].includes(+hz)||![n,z,ticks].every(k=>Number.isSafeInteger(+k)&&+k>0)||n>200||z>1000)throw Error('players 1..200, infected 1..1000, Hz 20/30/60, positive ticks, optional spread')
console.log(JSON.stringify({cpu:cpus()[0].model,platform:platform(),ram:totalmem(),node:process.version,
  ...await measure(+n,+z,+hz,+ticks,shape==='spread')}))
