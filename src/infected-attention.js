import {clamp,dist2,hash,roll} from './geo.js'
import {activeRadius,lamps} from './camp-light.js'
import {poweredFloor,switchedOff,unitAt} from './room-power.js'

export const litSubject=t=>t.torch||t.driving&&t.vehicles?.[t.driving]?.headlights
export const lowProfile=(g,t)=>t===g.partner?t.follow&&g.crouch:t.crouch

function illuminated(g,t,lights){
  if(!lights?.length)return false
  for(const lamp of lights){
    const radius=activeRadius(lamp,g.clock,t.y)
    if(!radius||dist2(lamp.p,t.p)>radius*radius)continue
    const y=lamp.y+(lamps[lamp.type]?.bulb??.49)
    if(g.space.cast(lamp.p,y,t.p,t.y+.94,.025,lamp.id,false,false,t.driving)>=.999)return true
  }
  return false
}

// Use the same circuits as the renderer, even on a headless host. The
// first lamp may be behind a wall while another lights the person.
function inShadow(g,t){
  const room=t.room??(t!==g&&g.space.room?.(t.p,t.y))
  let dark=g.dark
  if(room?.zones){
    const unit=unitAt(room,t.p)
    dark=unit?!poweredFloor(g,room.id)||!!g.unlit?.[unit.unit]:switchedOff(g,room)
  }
  return dark&&!illuminated(g,t,g.structures)&&!illuminated(g,t,g.coopWorld?.lights)
}

// Keep the broad phase cheap. Only a clear, uncertain sample needs the
// acquisition curve. An existing visual track may hold a fading silhouette
// a little longer at range. Walls, smoke and looking away still break it.
export function withinRange(g,z,t,d,aggression,light,sneak,following){
  const scale=(sneak?.49:1)*(g.rain>.6?.81:1)
  if(light)return d<43*scale
  if(g.mode!=='survival'||z.force)return d<(aggression>1?15*aggression:g.dark?15:31)*scale
  if(d>=(following?34:31)*scale)return false
  // Only the band between dark and daylight range needs a light query.
  return !!z.metro||d<(following?26:21)*scale||!inShadow(g,t)
}

// Private visitors stream positions. Recover a short visible stride
// only from two readings of that same person on one floor. A warp,
// a dropped connection or a crossing between seats conveys no heading.
export function observedMotion(z,t,time,same){
  if(t.velocity)return t.velocity.slice()
  if(!same||!z.memory||z.observedAt==null||Math.abs(z.memoryY-t.y)>.54)return
  const dt=time-z.observedAt
  if(dt<.025||dt>.42)return
  const x=(t.p[0]-z.memory[0])/dt,y=(t.p[1]-z.memory[1])/dt
  if(x*x+y*y<=7.5**2)return [x,y]
}

// The point is detached from the candidate. A shape in the edge of
// vision can draw a glance, but it cannot yet start a chase or a call.
// Scores belong to one observer and one subject on one storey.
function identity(g,t){
  if(t===g)return t.seatId||'self'
  if(t===g.partner)return 'companion'
  if(t===g.coopWorld?.visitor)return 'guest'
  return t.seatId||t.id
}
export function recognises(g,z,t,d,exposure,tracking){
  if(g.mode!=='survival'||z.force||tracking||d<=2.6||exposure===1&&(litSubject(t)||t.driving||t.pilot)){
    z.focus=undefined
    return true
  }
  const dx=t.p[0]-z.p[0],dy=t.p[1]-z.p[1]
  const centre=(dx*Math.sin(z.yaw)-dy*Math.cos(z.yaw))/Math.max(.01,Math.sqrt(dx*dx+dy*dy))
  const crouch=lowProfile(g,t),dark=!z.metro&&!litSubject(t)&&inShadow(g,t)
  const near=crouch?dark?3.4:5.2:dark?7.7:14.5
  if(exposure===1&&(d<=4.35&&!crouch||d<=near&&centre>.61)){
    z.focus=undefined
    return true
  }
  const far=clamp((d-near)/(dark?14:17))
  const side=clamp((.78-centre)/.88)
  const speed=t.speed??(t.velocity?Math.hypot(...t.velocity):0)
  const motion=clamp(speed/5.5)
  const duration=(.17+.6*far+.45*side+(crouch?.32:0)+(dark?.24:0)+(1-exposure)*.87)*
    (1-.48*motion)*(g.rain>.6?1.18:1)*(.88+.24*roll(hash(z.id),161))
  const f=z.focus,id=identity(g,t)
  const gap=f?g.time-f.at:Infinity
  // Never credit time spent behind cover, a paused clock, or a new seat.
  const same=gap>=0&&gap<.85&&f.id===id&&Math.abs(f.y-t.y)<1.05&&
    dist2(f.p,t.p)<(1.35+gap*8)**2
  const aided=z.alert>0&&z.memory&&!z.decoy&&Math.abs(z.memoryY-t.y)<1.2&&dist2(t.p,z.memory)<3.4**2
  // A missed sample breaks the interval. Keep a little familiarity,
  // but start the exposure clock again on the first clear frame.
  const elapsed=same&&!f.interrupted?Math.min(gap,.16):0
  const amount=same?Math.max(.045,f.amount-(gap-elapsed)*1.6)+
    elapsed*(aided?1.65:1)/duration:aided?.24:.045
  if(amount>=1){
    z.focus=undefined
    return true
  }
  z.focus={id,amount,at:g.time,p:t.p.slice(),y:t.y}
  z.sight=Math.min(z.sight,.09)
  return false
}
