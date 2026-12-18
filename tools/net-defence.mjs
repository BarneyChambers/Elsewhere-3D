import {guns} from '../src/field-kit.js'
import {reserve} from '../src/field-state.js'
import {dist,sub,heading} from '../src/geo.js'

// Aim from replicated poses and the prepared client's local collision map.
// The simulation still decides whether a shot is legal and what it strikes.
export function defend(c,track,report,space,surface,outcomes){
  const {p,y,enemies,pack,seq,time}=c.state
  if(pack?.equip?.gun!==c.weapon)return
  const targets=[]
  const aimed=track.aimed??=new Map(),blocked=track.blocked??=new Map()
  for(const fx of outcomes||[]){
    const id=aimed.get(fx.serial)
    if(!id)continue
    aimed.delete(fx.serial)
    if(!fx.hit&&!fx.rejected)blocked.set(id,time+(fx.reason==='wall'?1.7:.6))
  }
  for(const z of enemies||[]){
    const d=dist(z.p,p)
    if(!(z.hp>0&&d<16)||d>2&&(blocked.get(z.id)||0)>time)continue
    // A missing wire floor means a surface actor. The train and street
    // can overlap on the map even with twenty metres between them.
    const floor=z.floorY??(space.get(z.p)?space.height(z.p):surface)
    if(Math.abs(floor-y)>=1.9)continue
    if(space.get(p)&&space.get(z.p)&&space.cast(p,y+1.37,z.p,floor+1.18,.043)<.997)continue
    targets.push({d,z,floor})
  }
  targets.sort((a,b)=>a.d-b.d)
  if(c.state.actor.bleed>0&&pack.bag.bandage&&(!targets.length||targets[0].d>6)&&time>(track.careAt||0)){
    c.act({cmd:'use',k:'bandage',camYaw:c.state.yaw,pitch:0})
    track.careAt=time+5
  }
  const loaded=pack.loaded[c.weapon],gun=guns[c.weapon],spare=reserve(pack)
  // Bag counts include rounds already in other magazines. Switch to an
  // owned loaded weapon once the current one has exhausted the loose ammo.
  if(!loaded&&!spare){
    const id=['falcon','burst','warden','courier','grouse'].find(k=>pack.bag[k]&&pack.loaded[k])
    if(id){
      c.weapon=id
      delete track.loading
      c.act({cmd:'pack',kind:'selectGun',k:id})
    }
    return
  }
  if(track.loading!==undefined){
    if(loaded>track.loading||time>track.reloadAt||c.state.actor.stagger>0)delete track.loading
    else return
  }
  const desired=gun.size*(targets.length ? .15+.18*(c.i%4) : .85)
  if(loaded<desired&&(!loaded||!targets.length||targets[0].d>4)&&spare&&
    !(c.state.actor.stagger>0)&&time>track.reloadAt){
    track.loading=loaded
    c.act({cmd:'key',k:'KeyR'})
    track.reloadAt=time+gun.reload+.33
    return
  }
  if(!targets.length||time<track.fireAt||!pack.loaded[c.weapon]||c.shots.size>5)return
  const close=targets.filter(t=>t.d<targets[0].d+3)
  const {z,d,floor}=close[c.i%close.length]
  const yaw=heading(sub(z.p,p)),pitch=Math.atan2(y+1.37-floor-1.18,d)
  c.shots.set(++c.serial,performance.now())
  aimed.set(c.serial,z.id)
  report.fired++
  c.act({cmd:'shot',serial:c.serial,id:c.weapon,view:seq,focus:true,eye:false,camYaw:yaw,pitch,
    ray:[0,1.37,0,Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]})
  track.fireAt=time+gun.period-.001
  if(d<11&&time>(track.nextHold||0)){
    track.hold=time+3.2
    track.nextHold=time+4.5
  }
}
