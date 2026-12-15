import {add,clamp,heading,normal,sub,turn} from './geo.js'
import {trainPosition,monorailSchedule,carriagePose} from './monorail.js'

// The exploration camera runs the same shuttle as the street renderer.
// Keep the last safe platform checkpoint while the passenger is in transit.
// Time, statistics and arrival all use the normal boarding transaction once.
export function startTrainTrip(g,station,ticket){
  if(g.trainTrip||g.mode!=='explore'||ticket?.kind!=='Monorail'||g.driving||g.flight||g.pilot)return false
  let route
  for(const d of g.space.sectors.values()){
    route=d.lines?.find(f=>f.id===ticket.line)
    if(route)break
  }
  if(!route)return false
  const stops=route.transit.stops
  const a=stops.findIndex(s=>s.id===station),b=stops.findIndex(s=>s.id===ticket.id)
  if(a<0||b<0||a===b)return false
  const sign=Math.sign(b-a),schedule=monorailSchedule(route)
  const first=schedule.legs.find(l=>l.from.id===station&&l.sign===sign)
  const last=schedule.legs.find(l=>l.to.id===ticket.id&&l.sign===sign)
  const face=g.prompt?.item?.side||1
  const checkpoint=g.snapshot()
  g.trainTrip={route,ticket,schedule,phase:first.start+9,end:last.end,sign,face,view:0,rate:1,checkpoint}
  g.prompt=g.room=null
  advanceTrainTrip(g,0)
  return true
}

export function advanceTrainTrip(g,dt){
  const r=g.trainTrip
  const phase=Math.min(r.end,r.phase+dt*r.rate),state=trainPosition(r.schedule,phase)
  const centre=carriagePose(r.route,state.at)
  // Never run beyond the sector being streamed. A slow machine can
  // continue to load tiles while the train waits at the current position.
  const dir=centre.u.map(k=>k*r.sign)
  if(dt>0&&!g.space.get(add(centre.p,dir,18))){r.waiting=true;return false}
  r.waiting=false
  g.time+=dt
  r.phase=phase;r.state=state
  const head=r.view===1
  const pose=carriagePose(r.route,state.at+r.sign*(head?10.5:-17.2))
  const eye=head?pose.p:add(pose.p,normal(pose.u),-4.27*r.face)
  const vector=head?dir:sub(centre.p,eye)
  const angle=heading(vector),tilt=(head?.045:.086)-r.sign*pose.pitch
  g.camYaw=dt?g.camYaw+turn(g.camYaw,angle)*clamp(dt*15):angle
  g.pitch=tilt;g.yaw=heading(dir)
  g.velocity=dir.map(k=>k*state.speed*r.rate)
  g.speed=state.speed*r.rate
  g.p=centre.p;g.y=centre.y-3.85
  r.camera={p:eye,y:pose.y-(head?2.04:1.3)}
  g.street=state.stopped?state.from.name:state.to.name
  return phase>=r.end
}

export function leaveTrainTrip(g){
  const {checkpoint,ticket}=g.trainTrip
  g.p=checkpoint.p.slice();g.pitch=checkpoint.pitch;g.camYaw=checkpoint.camYaw;g.yaw=checkpoint.yaw
  g.y=checkpoint.floor?.y??g.space.ground(g.p)
  g.velocity=[0,0];g.speed=0;g.trainTrip=null
  return ticket
}
