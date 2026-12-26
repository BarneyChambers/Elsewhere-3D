import {hash,random} from '../geo.js'
import {issue,implementsByUse} from './equipment.js'

// Every drawer issues one item from each of its disjoint lists in addition
// to the fixed stacks. The guide and route planner use the same manifests.
const line=(name,fixed,...draws)=>({name,fixed,draws,ids:[...Object.keys(fixed),...draws.flat()]})
export const militaryCases={
  arms:line('Military armoury',{ammo:192,grenade:3},
    issue.service,issue.precision,issue.support,implementsByUse.field,issue.ordnance),
  gear:line('Military field kit',{ruck:1,found_plateCarrier:1,found_webbing:1,found_tacticalGloves:1,found_combatPants:1},
    ['found_combatHelmet','found_tacticalHelmet','found_nvgHelmet'],
    ['found_combatBoots','found_tacticalBoots'],['found_kneePads','found_elbowPads']),
  rations:line('Military rations',{water:6,stew:3,porridge:3,beans:3,chocolate:2},
    ['jam','trailcakes','tea','brew'],['peaches','fish','sweetcorn']),
  aid:line('Military medical supplies',{kit:3,serum:3,bandage:4,water:2,tonic:2},
    ['fieldPad','rescueRoll'],['boostGel','tablets','salve']),
  command:line('Military command reserve',
    {ruck:1,found_heavyPlate:1,found_heavyHelmet:1,ammo:240,vaultRation:2,kit:2,serum:2},
    [...issue.deep,...issue.bottom])
}

// Add one portable stack per fitted weapon at the actual vehicle posts.
// Keep the original case IDs and draw order so old searches stay claimed
// and the same unopened armoury still has the same three guns.
const vehicleArms=(name,extra)=>line(name,{...militaryCases.arms.fixed,...extra},...militaryCases.arms.draws)
const hangar=vehicleArms('Military hangar armoury',{fw172:3})
const reloads=new Map([
  ['centre/3/arms',hangar],
  ['inner3/0/arms',hangar],
  ['inner0/0/arms',vehicleArms('Military Airlift hangar armoury',{fw172:3,fw174:3})],
  ['inner1/2/arms',vehicleArms('Military helipad armoury',{fw174:3})]
])

// A public map hint, a generic crate or a surface fixture named "HQ" must
// never unlock deep stock. Each polygon has just one command cache ID.
export function militaryLine(f){
  if(f.kind!=='crate'||f.storage||f.metro||f.reserve||f.vehicle||f.pickup||f.stall||
    f.post||f.issue||f.fitting||f.room||f.type==='stash'||typeof f.military!=='string'||!Object.hasOwn(militaryCases,f.military)||
    typeof f.militarySite!=='string'||!f.militarySite||typeof f.id!=='string')return
  const prefix=f.militarySite+'/military/'
  if(!f.id.startsWith(prefix)||f.id.length===prefix.length)return
  if((f.military==='command')!==(f.id===prefix+'hq'))return
  if(f.military==='arms')return reloads.get(f.id.slice(prefix.length))??militaryCases.arms
  return militaryCases[f.military]
}

export function militaryStock(f,seed){
  const source=militaryLine(f)
  if(!source)return {}
  const r=random(hash(f.id+'/issue',seed)),bag={...source.fixed}
  for(const group of source.draws)bag[r.pick(group)]=1
  return bag
}
