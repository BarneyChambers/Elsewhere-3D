import {add,hash,heading,normal,random,sub,unit} from './geo.js'
import {mountPoint} from './mount-core.js'
import {militaryCeiling} from './military-roofs.js'
import {spawnAttire} from './wardrobe/encounters.js'
import {dutyRole} from './wardrobe/distributions.js'

export const roundSeat=key=>key==='sentinel-horde'?'sentinel':key==='gunship-horde'?'gunship':undefined

// Resolve before the round starts, then board the exact same chassis
// after the normal pursuit flood and population checks have completed.
export function deployment(g,d,key){
  const air=key==='gunship'
  const v=air?g.planes.get(d.planes?.find(f=>f.type==='kestrel')?.id):
    g.vehicles[d.vehicles.find(f=>f.military==='carrier')?.id]
  if(!v||!d.garrison)throw Error('The vehicle at this post is unavailable.')
  const p=air?v.p:g.p.slice(),u=unit(sub(d.origin,p)),yaw=heading(u)
  return {v,p,u,yaw,agl:air?13:0}
}

// A heavy guard in every group of four, interspersed with regular
// infantry. Use the military boundary and outfit rules of the actual lot.
const kit=[41,46,55,48,56,50,45,49,54,47,51,60]
export function outfitGuard(g,d,z,index,p){
  z.attire=spawnAttire(g,d,z.id,z.p,z.outfit,d.garrison.id,z.p,{preset:kit[index%kit.length]})
  z.outfit=dutyRole(z.outfit,z.attire)
  z.yaw=heading(sub(p,z.p))
}

// A staggered centre column, flanks and rear guard on the two real
// Glenfield aprons. This only proposes first-round positions to Horde.
// Every actor still has to pass its ordinary connectivity, clearance,
// spacing and exposure checks. A resupply round uses the usual circle.
const columns=[[27,0],[33,-9],[36,8],[43,-2],[47,-17],[49,12],[54,-10],[54,7]]
export function openingColumn(g){
  const key=roundSeat(g.firstVisit)
  if(!key||g.mode!=='horde'||g.seed!=='Halcyon'||g.benchmark||g.round.number!==1||g.round.travellers)return
  const {space}=g,d=space.get(g.p)
  const {v,p,u,yaw,agl}=deployment(g,d,key)
  const pivot=mountPoint({...v,p,u,yaw,y:agl?v.y+agl:g.y})
  const side=normal(u),r=random(hash('opening/'+key,g.nonce))
  return {
    next(attempt){
      const [depth,offset]=columns[(attempt-1)%columns.length]
      return add(add(p,u,depth+r(-5,5)),side,offset+r(-5.8,5.8))
    },
    visible(q){
      if(space.get(q)!==d||militaryCeiling(d,q)!=null)return false
      const y=space.height(q)+1.19
      return space.cast(pivot.p,pivot.y,q,y,.1,v.id)===1&&space.cast(p,v.y+.8,q,y,.25,v.id)===1
    },
    equip(z,index){outfitGuard(g,d,z,index,p)}
  }
}
