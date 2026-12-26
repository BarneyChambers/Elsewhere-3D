import {dist2} from './geo.js'

// One transient observation per simulation seat. Nearby actors can all
// turn at once. A sighting may interrupt a murmur and a lunge always
// gets through. Only the source position at the time of the call travels.
const rank={investigate:1,packCall:2,spotted:2,warning:3}
const reach=24
const warningInterval=.381

// Only called as an attack begins. Preserve the single network call
// and its timing. A second local attack from the opposite side (or one
// after a visitor's warning) deserves its own bearing in sound and text.
export function warnLunge(h,z,y){
  const g=h.g,t=g.time,first=h.lunge
  const dx=z.p[0]-g.p[0],dz=z.p[1]-g.p[1]
  if(!first||t<first.at||t>=first.at+warningInterval){
    h.lunge={at:t,dx,dz,local:!z.onFriend}
    signalPursuit(h,z,'warning',y)
    return
  }
  if(z.onFriend||!z.see||z.attack!==1||t<h.nextFlank)return
  if(first.local&&dx*first.dx+dz*first.dz>=-.35*Math.hypot(dx,dz)*Math.hypot(first.dx,first.dz))return
  h.nextFlank=t+warningInterval
  g.sound('warning',z.p,1,y,z)
}

function muted(h,name,redirect){
  const old=h.call,now=h.g.time
  if(!old||now<old.at||rank[name]>rank[old.row[0]])return false
  // A successful lure can change the intent of a recent spotter.
  // Preserve the longer quiet interval for the rest of the pack.
  return now-old.at<(redirect&&rank[old.row[0]]===2?.83:1.35)
}
export function signalPursuit(h,z,name,y,redirect=false){
  if(name!=='warning'&&muted(h,name,redirect))return
  const g=h.g,row=[name,z.p[0],z.p[1],y]
  h.call={at:g.time,row}
  h.groan=Math.max(h.groan,g.time+1.35)
  if(dist2(g.p,z.p)<=reach**2)g.sound(name,z.p,1,y,z)
  // A partition assigns each pursuer to just one simulator. Let other
  // nearby listeners hear it once, on their own clocks. A bystander's
  // warning cannot displace an immediate threat to that listener.
  if(h.shared)for(const other of h.shared.listeners){
    if(other===g||other.dead||other.flight||Math.abs(other.y-y)>3||dist2(other.p,z.p)>reach**2)continue
    if(!muted(other.horde,name,redirect))other.horde.call={at:other.time,row}
  }
}

export function currentCall(g,listener,previous){
  const call=g.horde.call
  if(!call||previous===call||call.at>g.time||g.time-call.at>.35)return
  const [,x,z]=call.row
  if((listener[0]-x)**2+(listener[1]-z)**2<=reach**2)return call
}

export function validCall(row){
  return Array.isArray(row)&&row.length===4&&typeof row[0]==='string'&&Object.hasOwn(rank,row[0])&&
    Number.isFinite(row[1])&&Math.abs(row[1])<=2**39&&Number.isFinite(row[2])&&Math.abs(row[2])<=2**39&&
    Number.isFinite(row[3])&&Math.abs(row[3])<=2**20
}
export function hearCall(g,row){
  if(g.dead||g.flight||!validCall(row))return
  const [name,x,z,y]=row,p=[x,z]
  if(dist2(g.p,p)<=(reach+1)**2)g.sound(name,p,1,y)
}
