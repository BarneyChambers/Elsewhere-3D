import {together} from './company.js'
import {publicLevel} from './itinerary.js'
import {departureProblem} from './reunion.js'
import {add,clamp,heading,normal,sub,turn} from './geo.js'
import {serviceMotion} from './isle-carriages.js'
import {trainPosition,monorailSchedule,carriagePose} from './monorail.js'
import {waterbusSchedule,waterbusPose} from './waterbus.js'

// The exploration camera runs the same shuttle as the street renderer.
// Keep the last safe platform checkpoint while the passenger is in transit.
// Time, statistics and arrival all use the normal boarding transaction once.
export function startTrainTrip(g,station,ticket){
  if(departureProblem(g))return false
  const boat=ticket?.kind==='Waterbus'
  if(g.trainTrip||g.mode!=='explore'||!boat&&!ticket?.ride&&ticket?.kind!=='Monorail'||g.driving||g.flight||g.pilot||g.helm)return false
  let route
  for(const d of g.space.sectors.values()){
    route=d.lines?.find(f=>f.id===ticket.line)
    if(route)break
  }
  if(!route||boat!==(route.tags.route==='ferry'))return false
  if(route.transit.service&&route.transit.service!==ticket.kind)return false
  const stops=route.transit.stops
  const a=stops.findIndex(s=>s.id===station),b=stops.findIndex(s=>s.id===ticket.id)
  if(a<0||b<0||a===b)return false
  const sign=boat?1:Math.sign(b-a),schedule=boat?waterbusSchedule(route):monorailSchedule(route)
  const first=schedule.legs.find(l=>l.from.id===station&&l.sign===sign)
  const last=schedule.legs.find(l=>l.to.id===ticket.id&&l.sign===sign)
  const face=g.prompt?.item?.side||1
  // A long ride streams out the departure floor. Record the passenger
  // promised on the panel while we can still check the path to the lift.
  // Only the ordinary platform checkpoint is saved during a ride.
  const passenger=together(g,15)?g.partner:null
  const boardingLevel=publicLevel(g)
  const checkpoint=g.snapshot()
  const phase=first.start+schedule.dwell-3,end=last.end+(last.end<=first.start?schedule.period:0)
  g.trainTrip={route,ticket,schedule,phase,end,sign,face,boat,view:0,rate:1,checkpoint,
    boardingY:g.y,boardingLevel,passenger}
  g.prompt=g.room=null
  advanceTrainTrip(g,0)
  return true
}

export function advanceTrainTrip(g,dt){
  const r=g.trainTrip
  const phase=Math.min(r.end,r.phase+dt*r.rate),state=trainPosition(r.schedule,phase)
  const centre=r.boat?waterbusPose(r.route,state.at):carriagePose(r.route,state.at)
  // Never run beyond the sector being streamed. A slow machine can
  // continue to load tiles while the train waits at the current position.
  const dir=centre.u.map(k=>k*r.sign)
  if(dt>0&&!g.space.get(add(centre.p,dir,18))){r.waiting=true;return false}
  r.waiting=false
  g.time+=dt
  r.phase=phase;r.state=state
  const head=r.view===1
  const info=serviceMotion[r.route.transit.service]
  const offset=info?head?info.length*.5+.44:-info.length*.5-6:head?10.5:-17.2
  const pose=r.boat?waterbusPose(r.route,state.at+(head?3.96:-13.6)):
    carriagePose(r.route,state.at+r.sign*offset)
  const eye=head||r.boat?pose.p:add(pose.p,normal(pose.u),-4.27*r.face)
  const vector=head?dir:sub(centre.p,eye)
  const angle=heading(vector),tilt=(head?.045:.086)-r.sign*(pose.grade??pose.pitch)
  g.camYaw=dt?g.camYaw+turn(g.camYaw,angle)*clamp(dt*15):angle
  g.pitch=tilt;g.yaw=heading(dir)
  g.velocity=dir.map(k=>k*state.speed*r.rate)
  g.speed=state.speed*r.rate
  g.p=centre.p;g.y=r.boat?1.12:info?centre.y:centre.y-3.85
  r.camera={p:eye,y:r.boat?(head?2.67:4.25):info?pose.y+(head?1.78:3.26):pose.y-(head?2.04:1.3)}
  g.street=state.stopped?state.from.name:state.to.name
  return phase>=r.end
}

export function leaveTrainTrip(g){
  const {checkpoint,ticket,boardingY}=g.trainTrip
  g.p=checkpoint.p.slice();g.pitch=checkpoint.pitch;g.camYaw=checkpoint.camYaw;g.yaw=checkpoint.yaw
  // By the last stop the original pier may be completely unstreamed.
  g.y=boardingY
  g.velocity=[0,0];g.speed=0;g.trainTrip=null
  return ticket
}
