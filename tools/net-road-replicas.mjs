import assert from 'node:assert/strict'
import {dist,tileAt} from '../src/geo.js'
import {applyFrame} from '../src/server-frame.js'
import {MovementHistory} from '../src/prediction.js'
import {PeerMotion} from '../src/peer-motion.js'
import {restoreState} from '../src/shared-state.js'
import {hitch,socket} from '../src/caravan.js'
import {WorldEngine} from './world-engine.mjs'

const view={addTile(){},removeTile(){}}
const idle={w:false,a:false,s:false,d:false,jump:false,run:false,slow:false,looking:false,hit:false}
const round=n=>+n.toFixed(6)
function stats(values){
  values.sort((a,b)=>a-b)
  return [.5,.95,.99,1].map(f=>round(values[Math.max(0,Math.ceil(f*values.length)-1)]??0))
}

// Reconstruct the two travellers on privately streamed geometry. The two
// replicas share an atlas worker, never the server's mutable physics scene.
// Advance with the previous held input before each acknowledgement, using
// the same history and passenger playhead as the graphical clients.
export async function roadReplicas(group,plan,report){
  const engine=new WorldEngine(group[0].welcome.game)
  const replicas=new Map()
  const errors=[]
  const summary=report.replay={driverFrames:0,pendingFrames:0,driverSteps:0,over16cm:0,over6m:0,
    riderFrames:0,riderSteps:0,extrapolated:0,missingTerrain:0,seatError:0,hitchError:0}
  const sectors=new Set()
  try{
    for(const c of group.slice(0,2)){
      const {game,role,personal,profile,shared}=c.welcome
      const g=await engine.add(role,profile,restoreState(game,personal,shared))
      g.serverReplica=true
      g.traffic.active=false
      replicas.set(c,{g,rx:{prediction:new MovementHistory()},motion:new PeerMotion(),stream:engine.streams.get(g)})
    }
    for(const [c,r] of replicas){
      const {g,rx}=r
      applyFrame(g,structuredClone(c.state),rx)
      r.last=performance.now()
      r.keys={...idle}
      r.seq=0
    }
  }catch(error){engine.close();throw error}
  function measure(g,driver){
    const v=g.vehicles[plan.car]
    if(!v)return
    if(!g.space.get(v.p))summary.missingTerrain++
    if(driver)sectors.add(tileAt(v.p))
    else{
      const d=dist(v.p,g.p)
      summary.seatError=Math.max(summary.seatError,d)
    }
    if(plan.trailer){
      const t=g.caravans[plan.trailer]
      assert(t&&v.tow===t.id&&t.puller===v.id,'Replica lost caravan')
      summary.hitchError=Math.max(summary.hitchError,dist(hitch(v),socket(t)))
    }
  }
  function step(r,now){
    const {g,stream,motion,rx,keys,seq}=r
    const history=rx.prediction
    // Cap catch-up separately from the one-second movement history.
    const elapsed=Math.min(200,now-r.last)
    if(elapsed<=0)return
    const n=Math.ceil(elapsed/(1000/60)),dt=elapsed/n/1000
    for(let i=0;i<n;i++){
      const t=now-elapsed+(i+1)*dt*1000
      stream.advance(view,0)
      const peer=motion.sample(t)
      if(g.passenger&&peer?.car?.id===g.passenger&&history.rider?.follow(g,peer,motion)){
        summary.riderSteps++
        if(motion.extrapolated>0)summary.extrapolated++
        measure(g,false)
      }
      history.record(g,keys,dt,seq)
      g.update(dt,keys)
      history.finish()
      if(g.driving&&!g.board){
        summary.driverSteps++
        measure(g,true)
      }
    }
    r.last=now
  }
  return {
    input(c,input,yaw){
      const r=replicas.get(c)
      r.seq=c.seq
      r.keys={...idle,...input}
      r.g.camYaw=yaw
    },
    frame(c,m,peers){
      const r=replicas.get(c)
      if(!r)return
      const {g,rx,motion}=r,now=performance.now()
      if(m.data.seq<=rx.last)return
      step(r,now)
      const driver=peers.find(p=>p.role==='host')
      if(driver)motion.add(structuredClone(driver),now)
      rx.ack=m.seq
      rx.held=m.held
      const active=g.driving===plan.car&&!g.board
      assert(applyFrame(g,structuredClone(m.data),rx),'Rejected vehicle frame')
      if(active&&g.driving===plan.car&&!g.board){
        summary.driverFrames++
        if(rx.prediction.drive)summary.pendingFrames++
        const d=rx.prediction.error
        errors.push(d)
        if(d>.16)summary.over16cm++
        if(d>6)summary.over6m++
      }
      if(g.passenger&&!g.rideBoard)summary.riderFrames++
    },
    verify(){
      assert(summary.driverFrames>20&&summary.pendingFrames>0,'No pending vehicle inputs were replayed')
      assert(summary.riderSteps>20&&summary.riderFrames>20,'No passenger playback')
      assert(sectors.size>=3,'Replica did not stream the route')
      assert(summary.seatError<.02,'Replica passenger left the chassis')
      assert(summary.hitchError<.02,'Replica drawbar disconnected')
    },
    close(){
      engine.close()
      Object.assign(summary,{sectors:sectors.size,driverErrorMetres:stats(errors)})
    }
  }
}
