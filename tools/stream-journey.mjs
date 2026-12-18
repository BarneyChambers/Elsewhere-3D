// Exercise the live simulation and sector scheduler. Generate collision
// packets once per route, then deliver copies on a fixed virtual clock.
// This excludes texture upload, drawing and actual CPU/GPU timings.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {Worker} from 'node:worker_threads'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {Game} from '../src/game.js'
import {add,clamp,dist,dot,facing,right,sub,tileAt,tileKey,turn} from '../src/geo.js'
import {toggleFlight} from '../src/flight.js'
import {input} from '../src/play-clock.js'
import {startingSectors} from '../src/travel-load.js'
import {SectorStream} from '../src/sector-stream.js'
import {unpackObstacles} from '../src/sector-packet.js'
import {validWorldReply,validWorldResult} from '../src/worker-contract.js'
import {terrainSummary} from '../src/performance-trace.js'
import {boatOrder} from '../src/boats/catalogue.js'
import {makeBoat,floatBoat} from '../src/boats/motion.js'
import {syncHelm} from '../src/boats/gameplay.js'
import {passage} from '../src/boats/berths.js'

export const trips={
  street:{name:'street',seed:'Halcyon',p:[437.11425002688554,999.0235272995349],yaw:2.9835793438620133,hold:18500},
  grassland:{name:'grassland',seed:'Halcyon',p:[13200,21250],yaw:0,hold:1400},
  sea:{name:'sea',seed:'Harbour',p:[-220384,5900000],yaw:0,hold:9500},
  boost:{name:'boost',seed:'Halcyon',p:[13200,21000],yaw:Math.PI/2,hold:5000}
}
const profiles=[
  {quality:'Performance',hz:30,detail:512,delay:300},
  {quality:'Balanced',hz:60,detail:1024,delay:180},
  {quality:'High',hz:90,detail:1024,delay:100}
]
const rounded=n=>Math.round(n*100)/100
const nonce=1701,mode='explore'

async function withTerrain(route,play){
  const worker=new Worker(new URL('./terrain-worker.mjs',import.meta.url),{
    workerData:{seed:route.seed,nonce,mode},resourceLimits:{maxOldGenerationSizeMb:512}})
  const cache=new Map()
  let error
  worker.on('error',e=>{error=e})
  async function read(i,j){
    const key=tileKey(i,j)
    if(!cache.has(key)){
      if(error)throw error
      assert(cache.size<160,'Route exceeded sector allowance')
      const request={id:cache.size+1,op:'tile',i,j}
      const awaited=once(worker,'message',{signal:AbortSignal.timeout(30000)})
      worker.postMessage(request)
      const [reply]=await awaited
      if(reply.error)throw Error(reply.error)
      assert(validWorldReply(reply)&&reply.id===request.id&&reply.generator===GENERATOR_ID)
      assert(validWorldResult(request,reply.data,true))
      cache.set(key,reply.data)
    }
    const data=structuredClone(cache.get(key))
    if(data.solids?.boxes)data.solids=unpackObstacles(data.solids)
    return data
  }
  try{return await play(read)}
  finally{await worker.terminate()}
}

async function start(route,read){
  const {seed,name,p,yaw}=route
  const g=new Game({seed,p:p.slice(),town:name,centre:p.slice(),yaw},{mode,nonce,testKit:false})
  for(const [i,j] of startingSectors(p))g.integrate(await read(i,j))
  g.readyAtSpawn()
  g.camYaw=g.yaw=yaw
  g.pitch=0
  if(name==='boost'){
    toggleFlight(g)
    g.flight.y+=90;g.y+=90
  }else if(name==='street'){
    const id='drive/stream',u=facing(yaw)
    g.p=add(p,right(yaw),1.54);g.y=g.space.height(g.p)
    g.vehicles[id]={id,p:g.p.slice(),u,y:g.y,yaw,model:0,v:13.5,hp:100,fuel:95,modified:true}
    g.driving=id;g.reindex()
  }else if(name==='sea'){
    const order=boatOrder('stream',{key:'record'})
    const b=makeBoat({id:'boat/stream',order,p,yaw,site:'launch'})
    const q=passage(g,b,p,yaw)
    assert(q.ok&&q.kind==='sea','Open-water departure')
    b.y=b.waterY=q.level;b.depth=q.depth;b.kind=q.kind;b.modified=true
    g.boats.set(b.id,b);g.helm=b
    floatBoat(g,b,0,true);syncHelm(g,b);g.reindex()
  }
  return g
}

export async function streamJourney(route,tier,read,hold=route.hold){
  const {name}=route,{quality,hz,detail,delay}=profiles[tier]
  const g=await start(route,read)
  const from=g.p.slice(),flight=name==='boost',onFoot=name==='grassland'
  const target=flight?768:480,dt=1/hz
  const frames=[],jobs=[],detailRequests=new Set(),crossings=new Set()
  let time=0,requests=0,received=0,peakLoaded=0,peakQueued=0,landing=null,unloadedFrames=0,minIntegrity=100
  let travelled=0,peakSpeed=0,maxOffset=0,trafficFrames=0
  // One worker, no simultaneous jobs. Delay is measured in simulated
  // milliseconds from the previous delivery. The first reply is held.
  const worker={ask(op,{i,j,detail}){
    assert.equal(op,'tile')
    detailRequests.add(detail)
    requests++
    return new Promise(resolve=>jobs.push({i,j,resolve,at:time+(requests===1?hold:delay)}))
  }}
  const stream=new SectorStream(worker,g,()=>time)
  const view={addTile(){received++},removeTile(){}}
  const keys=input(),side=right(route.yaw),forward=facing(route.yaw)
  keys.w=true;keys.run=onFoot||flight
  try{
    const limit=hz*(flight?12:onFoot?180:90)
    for(let step=0;step<limit;step++){
      time=(step+1)*1000/hz
      if(jobs[0]?.at<=time+1e-6){
        const next=jobs.shift()
        next.resolve(await read(next.i,next.j))
        await Promise.resolve()
      }
      if(g.driving){
        // Follow the straight first section of Goldmere Road (A57).
        // Correct tyre drift using only normal throttle and analogue steer.
        const v=g.vehicles[g.driving],offset=dot(sub(v.p,from),side)
        maxOffset=Math.max(maxOffset,Math.abs(offset))
        let pass=0
        for(const car of Object.values(g.vehicles)){
          if(car===v)continue
          const lateral=dot(sub(car.p,from),side)
          if(lateral<0||lateral>2.7)continue
          const ahead=dot(sub(car.p,v.p),forward)
          if(ahead>-12&&ahead<51)pass=Math.max(pass,clamp((51-ahead)/27)*clamp((ahead+12)/7))
        }
        const error=turn(v.yaw,route.yaw)-Math.atan2(offset+pass*.86,14)
        // A car ahead can itself be queued at the unloaded edge. Brake
        // behind it and keep that delay separate from a missing road.
        let allowed=13.7
        for(const car of g.traffic.cars.values()){
          const along=dot(sub(car.p,v.p),forward)
          if(along<=0||along>=37||Math.abs(car.y-v.y)>3||Math.abs(dot(sub(car.p,v.p),side))>2.18)continue
          allowed=Math.min(allowed,Math.sqrt(Math.max(0,7*(along-8))))
        }
        if(allowed<13.7)trafficFrames++
        keys.jump=allowed===0&&v.v<1
        keys.s=v.v>allowed+.35&&!keys.jump
        keys.w=v.v<allowed-.08&&!keys.jump
        keys.pad={steer:clamp(error*2.3-(v.spin||0)*.43,-1,1)}
      }
      g.update(dt,keys)
      assert(!g.dead&&Number.isFinite(g.y)&&g.p.every(Number.isFinite))
      if(!g.space.get(g.p)){
        unloadedFrames++
        assert(g.flight,'Travel left the loaded surface')
      }
      crossings.add(tileAt(g.p))
      const vehicle=g.helm??g.vehicles[g.driving]
      if(vehicle){
        minIntegrity=Math.min(minIntegrity,vehicle.hp)
        if(g.helm){
          assert(!g.helm.grounded,'Unexpected contact at '+g.p)
          if(g.waitingTerrain)assert(passage(g,g.helm,g.helm.p,g.helm.yaw).ok)
        }
      }
      travelled=dist(g.p,from)
      peakSpeed=Math.max(peakSpeed,g.speed)
      if(flight&&landing===null&&travelled>=target-1e-6){
        landing=time
        keys.w=false;keys.run=false
        toggleFlight(g)
      }
      if(!onFoot||step%3===0||g.waitingTerrain||stream.ready.length)stream.advance(view,detail)
      const ahead=stream.readyDistance()
      const waitingForGround=!!(g.waitingTerrain||g.flight?.pending||g.helm?.waiting)
      frames.push({frameMs:dt*1000,waitingForGround,groundAheadM:ahead==null?null:rounded(ahead)})
      peakLoaded=Math.max(peakLoaded,g.space.sectors.size)
      peakQueued=Math.max(peakQueued,jobs.length+stream.ready.length)
      assert(peakLoaded<=25&&peakQueued<=2)
      if(flight?landing!=null&&!g.flight:travelled>=target)break
    }
    assert(travelled>=target-.01,name+' stopped after '+rounded(travelled)+' m at '+g.p+' offset '+maxOffset+' integrity '+minIntegrity)
    if(g.driving)assert(maxOffset<1.55,'Driver left the lane')
    assert.equal(minIntegrity,100,'Damaged at '+g.p)
    assert(!g.flight&&g.space.get(g.p),'Landing failed')
    assert(received>0&&crossings.size>=4)
    return {name,quality,hz,initialHoldMs:hold,subsequentDelayMs:delay,detailRequests:[...detailRequests],
      travelled:rounded(travelled),seconds:rounded(time*.001),peakSpeed:rounded(peakSpeed),crossings:crossings.size-1,
      ...(g.driving&&{maxOffset:rounded(maxOffset),followingSeconds:rounded(trafficFrames/hz)}),
      ...(flight&&{landingMs:rounded(time-landing),landed:true}),
      minIntegrity,received,peakLoaded,peakQueued,unloadedFrames,terrain:terrainSummary(frames)}
  }finally{stream.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const filter=process.argv.slice(2)
  if(filter.some(name=>!Object.hasOwn(trips,name)))throw Error('Choose a journey from '+Object.keys(trips).join(', '))
  const rows=[]
  for(const route of Object.values(trips)){
    if(filter.length&&!filter.includes(route.name))continue
    await withTerrain(route,async read=>{
      for(let tier=0;tier<profiles.length;tier++){
        const row=await streamJourney(route,tier,read)
        rows.push(row)
        console.error(row.name,row.quality,row.travelled,'metres',row.terrain.waitMs,'ms waiting')
      }
    })
  }
  console.log(JSON.stringify({generator:GENERATOR_ID,
    measure:'Simulation on terrain worker packets with scheduled delivery, no GPU, draw or wall timings',rows},null,2))
}
