import {add,dist2,hash,normal,random} from './geo.js'
import {boardAircraft} from './aircraft.js'
import {infected} from './horde.js'
import {mountPoint} from './mount-core.js'
import {profession} from './professions.js'
import {deployment,outfitGuard} from './military-horde.js'

// Each challenge is a single arrival in an ordinary Survival save. Scale
// the detail with the same presence setting as the relay reinforcements.
export function assaultSize(key,rules){
  const full=key==='sentinel'?32:key==='gunship'?36:0
  return Math.round(full*(rules?.population??1))
}

// Reposition one real vehicle. Its original ID owns the cargo, parking
// spot, ammunition and subsequent movements, including on a return visit.
export function deploy(g,d,key){
  const {v,p,u,yaw,agl}=deployment(g,d,key)
  if(agl){
    v.takeoff={p:p.slice(),u:v.u,yaw:v.yaw,y:v.y}
    Object.assign(v,{u,yaw,y:v.y+agl,agl,airborne:true,throttle:.75})
    boardAircraft(g,v)
    if(g.pilot!==v)throw Error('The Kestrel could not lift off.')
  }else{
    Object.assign(v,{p,u,yaw,y:g.y})
    g.drive(v,false,true)
    if(g.driving!==v.id)throw Error('The Sentinel could not reach the lane.')
    g.pitch=.147
  }
  g.skyYaw=yaw
  return v
}

// A breakout down the centre lane, with two flanking squads and a rear
// guard. Every fourth uniform carries the normal heavy armour protection.
// Test actual standing space and sight lines before adding any pursuers.
const groups=[[32,0],[38,-5],[38,5],[45,0]]
export function launchAssault(g,key,total){
  const d=g.space.get(g.p),v=deploy(g,d,key),space=g.space
  const pivot=mountPoint(v)
  const side=normal(v.u),prefix='assault/'+d.key+'/',r=random(hash(prefix,g.nonce))
  let n=0
  for(let i=0;n<total&&i<total*24;i++){
    const [depth,offset]=groups[n%groups.length]
    const p=i?add(add(v.p,v.u,depth+r(-3.4,3.4)),side,offset+r(-3.1,3.1)):add(v.p,v.u,depth)
    const y=space.height(p)
    if(space.get(p)!==d||space.water(p)||space.room(p,y)||space.solid(p,y,.44,1.9)||
      g.enemies.some(z=>dist2(z.p,p)<1.35**2)||space.cast(pivot.p,pivot.y,p,y+1.19,.1,v.id)<1)continue
    const id=prefix+n,role=profession(id,g.seedInt,d,p,d.garrison.id)
    const z=infected(id,p,g.seedInt,true,role)
    outfitGuard(g,d,z,n,v.p)
    g.enemies.push(z)
    n++
  }
  if(n!==total)throw Error('The garrison could not reach the crossing.')
}
