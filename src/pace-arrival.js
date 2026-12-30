import {clamp,dist,dist2,dot,normal,sub} from './geo.js'
import {footprint} from './coach/plan.js'
import {roadTarget} from './road-recovery.js'
import {upperDestination} from './itinerary.js'

// Map pins are horizontal. Follow loaded support from the current tyre
// level, then compare it to the height the waypoint itself uses. A close
// pin through a flyover, on another floor or across a long detour is not
// evidence of an approach. No line-of-sight or collision claim is made.
function continuous(g,v,pin,gap){
  const space=g.space
  if(!space?.get||!space.get(pin))return false
  const plan=g.routePlan
  if(plan?.mode==='indoor'||plan?.endLevel||g.resumeRoute?.floors?.endLevel)return false
  const meeting=g.partner?.passbook?.meetings?.active?.site
  const height=space.height(pin)
  if(!Number.isFinite(height)||!Number.isFinite(v.y))return false
  if(meeting&&dist2(pin,meeting.p)<.01&&Math.abs(meeting.y-height)>1)return false
  const steps=Math.max(1,Math.ceil(gap/5))
  let y=v.y
  for(let j=1;j<=steps;j++){
    const t=j/steps
    const p=[v.p[0]*(1-t)+pin[0]*t,v.p[1]*(1-t)+pin[1]*t]
    if(!space.get(p))return false
    const next=space.height(p,y)
    if(Math.abs(next-y)>.28+gap/steps*.215||space.water(p,next))return false
    y=next
  }
  const upper=upperDestination(g)
  if(upper){
    const floor=space.publicFloor?.(pin,y)
    return !!floor?.upperRoad&&floor.id===upper&&Math.abs(floor.y-y)<.87
  }
  return Math.abs(height-y)<.87
}

export function setPin(g,s,pin){
  s.pin=pin?.slice()
  // Only use the survivor's own explicit Roadside return. Do not
  // search nearby decks or infer what is hidden at an unrelated pin.
  const saved=pin&&roadTarget(g)
  s.returnId=saved&&saved.id!==s.id&&dist2(saved.p,pin)<.01**2?saved.id:null
}
export function samePin(g,s){
  if(!s.pin||!g.marker||dist2(g.marker,s.pin)>=.01**2)return false
  if(!s.returnId)return true
  const saved=roadTarget(g)
  return saved?.id===s.returnId&&dist2(saved.p,s.pin)<.15**2
}
export function scanArrival(g,v,s){
  s.clearance=3
  if(!samePin(g,s))return false
  const gap=dist(v.p,s.pin)
  if(gap>(s.bike?165:118)||!continuous(g,v,s.pin,gap))return false
  if(s.returnId){
    const other=roadTarget(g)?.v
    if(!other?.u||!Number.isFinite(other.y)||Math.abs(other.y-g.space.height(s.pin))>.87)return false
    const body=footprint(other)
    const front=Math.abs(dot(other.u,v.u))*body.w*.5
    const side=Math.abs(dot(other.u,normal(v.u)))*(body.d*.5+Math.abs(body.offset||0))
    s.clearance=Math.max(3,footprint(v).w*.5+front+side+1.1)
  }
  return true
}

// An accelerator stop is not a brake. Start the coast before the last
// few car lengths, aiming for a crawl. Estimate the cue for service
// braking separately, allowing time to react, less grip and trailer load.
export function approachPin(g,v,s,coast){
  if(!s.sameDeck||v.v<0)return
  const delta=sub(s.pin,v.p),forward=dot(delta,v.u)
  if(forward<=0||Math.abs(dot(delta,normal(v.u)))>Math.min(6,3+forward*.055))return
  if(g.route&&g.directions?.remaining>forward*1.28+9)return
  const speed=v.v||0
  if(speed>2&&Math.abs(v.spin||0)*Math.min(2,forward/speed)>.5)return
  const grip=clamp(v.grip??1,.24,1.04)
  const service=clamp(grip*(s.bike?4.24:4.95)*(v.tow?.69:1)+9.81*s.window.slope,.91,7)
  const stop=s.clearance+speed*.8+speed*speed/(2*service)
  // A saved vehicle occupies the waypoint. Leave more leeway for a
  // change in grade and aim below the normal map-pin crawl.
  const crawl=(s.returnId?7:s.bike?9:11)/3.6
  const rate=s.returnId?coast*.78:coast
  const limit=Math.sqrt(crawl*crawl+2*rate*Math.max(0,forward-s.clearance-6))
  if(limit>=s.target&&forward>stop)return
  if(limit<s.target){
    s.target=limit
    s.road={reason:s.returnId?'Return':'Pin',cap:Math.round(limit*3.6)}
    s.ahead=forward
  }
  if(speed>.65&&forward<=stop)s.cue='Brake'
  else if(speed>s.target+.28&&!s.cue)s.cue='Lift'
  s.close=forward<s.clearance+5
  // Stopping short of the saved car leaves the map pin in place. Don't
  // feed throttle back into its bumper while the same pedal is held.
  if(s.returnId&&forward<=s.clearance+.6&&speed<=.65){
    s.release=true
    setPin(g,s,null)
  }
}
