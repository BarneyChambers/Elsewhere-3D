import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {add,centerBox,dist,heading,normal,sub,tileAt} from '../src/geo.js'
import {spawnCar} from '../src/exploration-cars.js'
import {choiceKey} from '../src/interaction-choice.js'
import {workshopTrailer} from '../src/tow.js'
import {hitch,socket} from '../src/caravan.js'
import {openWorldStore} from './world-store.mjs'
import {stageRoom} from './net-stage.mjs'
import {routeLine,steer} from './net-road-control.mjs'

const cargo={water:8,wood:5}

// A generated motorway crosses forest, grassland and forest again.
export function motorway(game){
  const world=createWorld(game.seed)
  const features=world.query(centerBox([-18951,17361],3600),13,{roadsOnly:true})
  const road=features.find(f=>f.id==='p0/0/0~p0/0/1:18')
  assert.equal(road?.tags.highway,'motorway')
  const path=routeLine(road.p)
  return {world,road,path,lane:-1.4,start:24}
}

// Load each observer on the verge before admission. They leave only after
// the moving car has entered and exited their normal area of interest.
export async function prepareRoad(worldDir,game,players,metres,towing){
  const {world,road,path,lane,start}=motorway(game)
  const end=start+metres+7
  assert(end<path.length,'Requested journey exceeds the generated road')
  const position=i=>{
    if(i<2)return path.at(start,lane)
    const where=players===3?(end+start)/2:start+260+(end-start-520)*(i-2)/(players-3)
    return path.at(where,lane-6)
  }
  let car,choice,trailer
  const room=await stageRoom(worldDir,game,players,position,(g,i)=>{
    if(!i){
      g.camYaw=position(0).yaw
      const result=spawnCar(g,5,0)
      assert(result.v,result.error)
      car=result.v
      if(towing){
        trailer=workshopTrailer(g,car,'journey').id
        g.cache[trailer]={...cargo}
      }
    }
    if(i>=2)return
    const desired=add(car.p,normal(car.u),i?-1.88:1.88)
    const spot=g.space.safeSpot(desired,.4,true,2.2)
    assert(spot,'No seat approach')
    g.p=spot
    g.y=g.space.ground(g.p)
    g.yaw=g.camYaw=heading(sub(car.p,g.p))
    g.updateContext()
    const offer=g.interactionChoices.find(f=>f.action==='car'&&f.item.id===car.id)
    assert(offer,'Car outside reach')
    if(!i)choice='pick/'+choiceKey(offer)
  })
  return {room,road:road.id,path,world,lane,start,end,choice,car:car.id,trailer}
}

function verifyArrival(worldDir,plan,group,revision){
  const db=openWorldStore(worldDir,1,true)
  try{
    for(const c of group.slice(0,2)){
      const {personal,shared,revision:stored}=db.load(plan.room,c.welcome.role)
      assert(stored>=revision)
      assert(!personal.driving&&!personal.passenger)
      assert(dist(personal.p,c.state.p)<.5,'Wrong disembarkation point')
      const car=shared.vehicles[plan.car]
      assert(car&&dist(car.p,plan.path.at(plan.end).p)<8,'Wrong saved car location')
      if(plan.trailer){
        assert.equal(car.tow,plan.trailer)
        assert.equal(shared.caravans[plan.trailer].puller,car.id)
        assert.deepEqual(shared.cache[plan.trailer],cargo)
      }
    }
  }finally{db.close()}
}

export async function runRoad({plan,group,wait,report,seconds,rtt,worldDir,replay}){
  const [driver,rider,...others]=group
  const {path,end,car:id,choice,lane,start}=plan
  const track={s:start,maxError:0,top:0,end,lane}
  const tiles=new Set(),biomes=[],witnesses=new Set(),departed=new Set(),traffic=new Set()
  const log=report.drive={road:plan.road,driverBoard:false,riderBoard:false,maxGap:0,tiles:0,biomes,seen:[],departed:[]}
  const observed=new Set()
  const car=c=>c.state.transport?.cars.find(v=>v.id===id)
  function checkTrailer(c,v){
    if(!plan.trailer)return
    const t=c.state.transport.trailers.find(t=>t.id===plan.trailer)
    assert(t&&t.puller===v.id&&v.tow===t.id,'Lost caravan')
    const gap=dist(hitch(v),socket(t))
    log.maxHitchGap=Math.max(log.maxHitchGap||0,gap)
    assert(gap<.01,'Drawbar disconnected')
  }
  const control=(input,yaw)=>{
    driver.input(input,yaw)
    replay?.input(driver,input,yaw)
  }
  const stopped=v=>v&&!v.rolling&&!v.airborne&&Math.hypot(v.v,v.lateral||0)<.16&&Math.abs(v.spin||0)<.1
  const brake={pad:{gas:0,steer:0,opposed:false,lock:true,slow:false}}
  let stopSeq,parked=false
  let driving=false,arrived=false,previous,lastMove,progress=start,samples=0,metres=0,nextReading=0
  const started=performance.now()
  const active=new Set()
  for(const c of others)c.onFrame=m=>{
    if(c.state.transport?.drivers?.[id]==='host'&&m.peers?.some(r=>r[0]==='host')&&m.peers?.some(r=>r[0]==='guest'))
      traffic.add(c.welcome.role)
  }
  driver.onFrame=(m,peers)=>{
    replay?.frame(driver,m,peers)
    const riderPath=peers.find(p=>p.role==='guest')?.rideBoard
    if(riderPath?.id===id)observed.add(riderPath.exit?'passenger exit':'passenger entry')
    const {transport,time,p}=driver.state
    const rss=Math.round(process.memoryUsage().rss/2**20)
    report.peakRssMiB=Math.max(report.peakRssMiB,rss)
    const sec=(performance.now()-started)/1000
    if(report.sustain&&sec>=nextReading){
      const timeline=report.samples??=[]
      timeline.push({sec:Math.round(sec),rss,heap:m.net.heap,active:m.net.active,late:m.net.late,
        metres:Math.round(metres),frames:report.serverFrames,checkpoint:m.net.checkpointId})
      nextReading+=10
    }
    if(driving)active.add(m.net.active)
    const v=car(driver)
    const keys=m.peers?.map(r=>r[0])??[]
    for(const other of others){
      const role=other.welcome.role
      if(keys.includes(role))witnesses.add(role)
      else if(witnesses.has(role)&&!departed.has(role)){
        departed.add(role)
        other.left=performance.now()
        other.close()
      }
    }
    if(transport?.board)log.driverBoard=true
    if(arrived&&transport?.driving===id&&v){
      // A zero-speed sample may have been sent before a final throttle
      // command. Keep the brake down through both dismounts and wait for
      // the command acknowledgement before requesting the passenger exit.
      parked=m.seq>=stopSeq&&stopped(v)
      control(brake,v.yaw)
      return
    }
    if(!driving||arrived)return
    assert(v&&transport.driving===id,'Lost driver seat')
    checkTrailer(driver,v)
    assert(v.hp>0&&!v.tumble,'Car disabled or rolled')
    if(previous)metres+=dist(previous,p)
    previous=p
    const key=tileAt(p)
    if(!tiles.has(key)){
      tiles.add(key)
      const biome=plan.world.habitatAt(...p).biome
      if(biome&&biome!==biomes.at(-1))biomes.push(biome)
    }
    const input=steer(path,v,track,rtt,13)
    if(end-track.s<4&&Math.abs(v.v)<2.3){
      arrived=true
      control(brake,v.yaw)
      stopSeq=driver.seq
      return
    }
    if(!lastMove||track.s>progress+.8){lastMove=time;progress=track.s}
    if(time-lastMove>7)throw Error('Car stopped at '+track.s.toFixed(1)+' m')
    control(input,v.yaw)
    samples++
    if(samples%10===0)driver.send({type:'ping',t:Math.floor(performance.now())})
  }
  rider.onFrame=(m,peers)=>{
    replay?.frame(rider,m,peers)
    const driverPath=peers.find(p=>p.role==='host')?.car?.board
    if(driverPath?.id===id)observed.add(driverPath.exit?'driver exit':'driver entry')
    const {transport,p}=rider.state
    if(transport?.rideBoard)log.riderBoard=true
    if(!driving||arrived)return
    const v=car(rider)
    assert(v&&transport.passenger===id,'Lost passenger seat')
    checkTrailer(rider,v)
    log.maxGap=Math.max(log.maxGap,dist(v.p,p))
    rider.input({},v.yaw)
  }
  try{
    driver.act({cmd:'key',k:'KeyE',choice})
    await wait(()=>driver.state.transport?.driving===id&&!driver.state.transport.board,'driver boarding')
    rider.act({cmd:'rideAlong',source:id})
    await wait(()=>rider.state.transport?.passenger===id&&!rider.state.transport.rideBoard,'passenger boarding')
    driving=true
    await wait(()=>parked&&stopped(car(rider)),'road journey',seconds*1000)
    driving=false
    rider.act({cmd:'rideAlong',source:id})
    await wait(()=>!rider.state.transport?.passenger&&!rider.state.transport?.rideBoard,'passenger disembarking')
    driver.act({cmd:'key',k:'KeyE'})
    await wait(()=>!driver.state.transport?.driving&&!driver.state.transport?.board,'driver disembarking')
    await wait(()=>!driver.commands.size&&!rider.commands.size,'vehicle command acknowledgements')
    driver.send({type:'save',seq:1})
    await wait(()=>driver.saved,'road checkpoint')
    log.revision=driver.saved.revision
    verifyArrival(worldDir,plan,group,log.revision)
    assert(tiles.size>=3&&new Set(biomes).size>=2,'Did not cross the biome boundary')
    assert(track.maxError<5,'Car left the road')
    if(others.length)assert(active.has(group.length)&&active.has(2),'Missing change in active population')
    assert(log.driverBoard&&log.riderBoard,'Missing boarding transition')
    assert.equal(observed.size,4,'A seat transition did not reach the other occupant')
    assert(log.maxGap<.02,'Passenger drifted off chassis')
    assert.equal(witnesses.size,others.length,'Missing roadside peer')
    assert.equal(departed.size,others.length,'Roadside peer not retired')
    assert.equal(traffic.size,others.length,'Missing roadside observer')
    replay?.verify()
  }finally{
    for(const c of group)c.onFrame=null
    Object.assign(log,{elapsed:+((performance.now()-started)/1000).toFixed(2),tiles:tiles.size,metres:Math.round(metres),
      observed:[...observed],seen:[...witnesses],departed:[...departed],
      traffic:[...traffic],active:[...active],samples,track})
  }
}
