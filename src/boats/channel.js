import {dist2} from '../geo.js'
import {validSeat} from '../shared-state.js'
import {boatIndex} from './catalogue.js'
import {validFleet} from './records.js'

const limit=48,originLimit=128,within=235**2
const finite=(x,bound)=>Number.isFinite(x)&&Math.abs(x)<=bound
const hullId=id=>typeof id==='string'&&id.length>5&&id.length<=512&&id.startsWith('boat/')
const point=p=>Array.isArray(p)&&p.length===2&&p.every(x=>finite(x,2**39))

// Parked boats float in the local sea. Occupied boats include the live
// suspension and helm controls so a prediction starts at the same phase.
// Never send meshes, inventories or camera preferences
// belonging to anyone else.
function encode(g,b,batch){
  const driver=(batch?.drivers?batch.drivers.get(b.id):g.driverOf?.(b.id))||
    (g.helm===b&&!g.helmSeat?g.seatId||'host':null)
  const flags=+b.lights+2*b.crew+4*b.waiting+8*b.grounded
  const row=[b.id,b.order.key,b.order.stamp,b.order.scheme,b.site,b.kind,...b.p,b.waterY,b.yaw,b.depth,
    b.v,b.spin,b.drift,b.fuel,b.hp,b.distance,flags,driver]
  if(driver)row.push(b.steer,b.throttle,b.y,b.heave,b.pitch,b.pitchRate,b.roll,b.rollRate,b.phase,b.trim)
  return row
}

function records(g,batch){
  const cache=batch&&(batch.boatRows??=new WeakMap())
  let records=cache?.get(g.boats)
  if(records)return records
  records=[]
  for(const b of g.boats.values())if(b.modified||b===g.helm){
    const row=encode(g,b,batch)
    records.push({b,row,size:JSON.stringify(row).length+1})
  }
  cache?.set(g.boats,records)
  return records
}

export function boatChannel(g,batch){
  const helm=g.helm,seat=g.helmSeat||0
  const local=helm?[helm.id,seat,!!(g.helmView??helm.first),seat?0:g.nextBoatHorn||0]:null
  // Only the passenger sees their own verified boarding point. It is
  // the fallback for a solo export while a destination ring is missing.
  if(local&&seat&&g.helmOrigin)local.push(g.helmOrigin.p.slice())
  const boats=records(g,batch),rows=[],away=[]
  if(!boats.length)return [null,rows,away]
  const near=[]
  for(const item of boats){
    const d=item.b===helm?-1:dist2(g.p,item.b.p)
    if(d<=within)near.push({d,item})
  }
  near.sort((a,b)=>a.d-b.d)
  const used=new Set()
  let budget=42000
  for(const {item:{b,row,size}} of near){
    if(size>budget||rows.length===limit)break
    rows.push(row)
    used.add(b.id)
    budget-=size
  }
  // A boat can now be hundreds of kilometres from its pier. Mark the
  // original berth vacant without revealing the distant driver's location.
  let left=12000
  for(const d of g.space.sectors.values())for(const site of d.boatSites||[]){
    if(used.has(site.id)||!g.boats.get(site.id)?.modified)continue
    const size=JSON.stringify(site.id).length+1
    if(size>left||away.length===originLimit)return [local,rows,away]
    left-=size
    used.add(site.id)
    away.push(site.id)
  }
  return [local,rows,away]
}

function decode(row){
  if(!Array.isArray(row)||(row.length!==19&&row.length!==29))return
  const [id,key,stamp,scheme,site,water,x,z,waterY,yaw,depth,v,spin,drift,fuel,hp,distance,flags,driver,
    steer,throttle,y,heave,pitch,pitchRate,roll,rollRate,phase,trim]=row
  if(!Number.isInteger(flags)||flags<0||flags>15||!finite(depth,20000)||depth<=0)return
  if(driver===null){
    if(row.length!==19||flags&6)return
  }else if(!validSeat(driver)||row.length!==29||!finite(steer,1)||!finite(throttle,1)||!Number.isFinite(y)||
    !finite(y-waterY,12)||!finite(heave,70)||!finite(pitch,1.7)||!finite(roll,1.7)||
    !finite(pitchRate,60)||!finite(rollRate,60)||!finite(phase,6.29)||!finite(trim,1)||trim<0)return
  const p=[x,z],order={key,stamp,scheme},lights=!!(flags&1),crew=!!(flags&2)
  const saved={id,order,p,y:waterY,yaw,site,water,v,spin,drift,fuel,hp,lights,crew,distance,first:false}
  if(!validFleet({boats:[saved],helm:driver?id:null,p}))return
  const motion={p,waterY,yaw,kind:water,depth,v,spin,drift,fuel,hp,distance,lights,crew,waiting:!!(flags&4),grounded:!!(flags&8)}
  if(driver)Object.assign(motion,{steer,throttle,y,heave,pitch,pitchRate,roll,rollRate,phase,trim})
  return {saved,driver,motion}
}

// Validate the complete replacement before touching the receipt cursor,
// actor, collision index or last usable hull. Missing deltas retain it.
export function readBoatChannel(g,f){
  for(const data of [f.actor,f.pack])if(data&&['boats','helm','helmSeat','helmView','helmOrigin','boatOccupied',
    'boatMoved','boatCrowded','boatDriver','bankForExport','serverReplica'].some(k=>Object.hasOwn(data,k)))return false
  const data=f.fleet
  if(data===undefined)return g.helm?false:null
  if(!Array.isArray(data)||data.length!==3||!Number.isFinite(f.time))return false
  const [local,rows,away]=data
  if(!Array.isArray(rows)||rows.length>limit||!Array.isArray(away)||away.length>originLimit)return false
  const boats=new Map(),drivers=new Set(),vacant=new Set()
  for(const row of rows){
    const b=decode(row)
    if(!b||boats.has(b.saved.id)||b.driver&&drivers.has(b.driver))return false
    boats.set(b.saved.id,b)
    if(b.driver)drivers.add(b.driver)
  }
  for(const id of away){
    if(!hullId(id)||boats.has(id)||vacant.has(id))return false
    vacant.add(id)
  }
  if(local!==null){
    if(!Array.isArray(local)||local.length!==4&&local.length!==5)return false
    const [id,seat,view,horn]=local,b=boats.get(id),t=f.transport||g
    if(local.length===5&&(!seat||!point(local[4])))return false
    if(!b?.driver||!Number.isInteger(seat)||seat<0||seat>=boatIndex.get(b.saved.order.key).seats||
      seat===1&&b.motion.crew||typeof view!=='boolean'||!Number.isFinite(horn)||horn<0||seat&&horn||
      !Number.isFinite(f.time)||horn>f.time+1.25||!point(f.p)||dist2(b.motion.p,f.p)>.0011**2||
      !Number.isFinite(f.y)||Math.abs(f.y-b.motion.waterY)>.0011||f.dead||f.flight||
      t.driving||t.passenger||t.pilot||t.board||t.rideBoard||f.actor?.swimming||f.actor?.air)return false
  }
  return {boats,vacant,local}
}
