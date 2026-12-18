import {passage} from './berths.js'
import {syncHelm} from './gameplay.js'
import {advanceHull,floatBoat} from './motion.js'

// Keep the small part of a controller sample that can change helm motion.
// Do not retain a caller-owned pad object between animation frames.
export function helmInput(input){
  const {w,a,s,d,jump,slow,gas,steer,pad}=input
  return {w,a,s,d,jump,slow,gas,steer,pad:pad&&{gas:pad.gas,steer:pad.steer,
    opposed:pad.opposed,lock:pad.lock,slow:pad.slow}}
}

export function replayHelm(g,f,steps,ack,held,reset){
  const b=g.helm
  if(reset||g.helmSeat>0)steps.length=0
  const commands=[]
  let skip=held||0
  for(const step of steps){
    if(step.helm!==b.id||!step.input)continue
    const used=step.seq===ack?Math.min(skip,step.dt):0
    skip-=used
    if(step.dt>used+1e-6)commands.push({dt:step.dt-used,input:step.input})
  }
  // Keep at most the latest second even when the server clock stalled.
  let remaining=1
  for(let i=commands.length-1;i>=0;i--){
    if(commands[i].dt>=remaining){
      commands[i].dt=remaining
      commands.splice(0,i)
      break
    }
    remaining-=commands[i].dt
  }
  if(commands.length){
    const waves={time:f.time,seedInt:g.seedInt,rain:g.rain,localWeather:g.localWeather}
    const clear=(p,yaw)=>passage(g,b,p,yaw)
    for(const {dt,input} of commands){
      // Re-evaluate contact after the new geography and nearby boats are
      // installed. Damage, fuel, notices and sounds belong to the server.
      const hit=advanceHull(b,input,dt,clear,false,g.space)
      b.waiting=hit?.reason==='unloaded'
      b.grounded=!!hit&&!b.waiting
      if(b.waiting){g.waitingTerrain=hit.missing;break}
      waves.time+=dt
      floatBoat(waves,b,dt)
    }
  }
  syncHelm(g,b)
}
