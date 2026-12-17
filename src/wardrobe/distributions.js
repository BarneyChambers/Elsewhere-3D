import {clamp,hash,pick,roll} from '../geo.js'
import {regions} from './regions.js'
import {costumes} from './costume-loot.js'

// Relative weights in each row, using stable catalogue IDs. The fraction
// of locals vs visitors is independent of how many roles share this row.
export const occupations={
  residential:{1:24,2:9,3:3,4:8,5:7,6:11,7:13,8:3,9:5,10:2,11:1,12:1,13:7,15:1,21:2,22:2},
  hospital:{101:29,102:21,103:23,37:12,38:13,29:2},
  airport:{23:15,24:19,29:14,104:21,14:10,17:6,4:8,22:4,36:3},
  construction:{16:57,105:21,106:13,26:9},
  military:{41:32,45:8,46:6,47:2,48:5,49:2,50:8,51:4,52:2,54:4,55:5,56:4,57:4,58:2,59:2,17:5,4:3},
  police:{31:49,32:8,33:6,34:17,4:12,29:8},
  prison:{119:53,107:29,4:12,29:6},
  farm:{18:45,116:35,17:8,26:4,6:8},
  restaurant:{19:35,108:39,20:12,22:14},
  fast_food:{20:63,22:27,108:8,95:2},
  beach:{14:39,110:29,109:14,6:8,84:5,27:5},
  church:{30:17,4:15,3:13,7:16,13:19,113:20},
  ski:{83:33,111:28,118:18,82:10,40:6,22:5},
  financial:{3:28,4:52,10:7,29:7,22:6},
  retail:{4:26,1:16,7:12,9:13,10:7,22:9,29:10,115:7},
  industrial:{17:24,26:15,105:19,112:35,16:7},
  wedding:{91:4,92:4,113:52,108:13,30:5,3:11,10:11},
  stadium:{76:11,77:7,114:47,29:11,115:18,20:6},
  research:{25:41,39:11,105:20,4:10,29:8,102:10},
  spaceport:{85:11,117:36,25:17,105:18,29:12,39:6},
  fire_station:{36:61,37:22,40:11,4:6},
  university:{5:59,25:11,120:6,4:14,115:10},
  mine:{28:56,105:17,17:12,26:7,16:8},
  garage:{17:54,26:11,105:8,112:17,22:10},
  maritime:{27:37,84:6,17:14,105:12,112:14,40:8,22:9},
  post_office:{21:49,22:25,4:16,112:10},
  transit:{4:23,5:19,22:11,29:12,115:13,26:9,16:13},
  gym:{8:43,78:15,79:13,7:11,5:12,4:6},
  circuit:{80:19,81:8,17:24,114:25,115:16,37:8},
  alpine:{82:38,40:14,118:10,69:15,9:14,2:9},
  wilderness:{69:29,9:16,27:14,18:12,82:11,116:9,40:9},
  festival:{15:18,11:15,12:11,115:23,29:9,5:15,20:9},
  costume_shop:{86:12,87:9,88:8,89:7,90:6,115:26,4:12,5:20},
  entertainment:{15:32,10:17,11:11,12:8,108:11,29:8,115:13},
  amusement_park:{115:30,20:19,114:26,29:15,17:10},
  settlement:{61:22,62:14,66:9,67:6,68:17,69:11,72:18,73:2,75:1},
  raiders:{63:28,64:12,65:21,68:12,71:6,73:6,74:11,75:4},
  cult:{70:68,61:14,64:11,75:7},
  contamination:{39:46,58:15,37:11,25:14,40:14},
  ceremonial:{56:11,90:7,3:19,113:23,115:20,114:20}
}
export const environments=Object.keys(occupations)
const localShare={restaurant:.47,fast_food:.46,retail:.42,church:.51,stadium:.78,airport:.64,
  military:.92,prison:.91,construction:.88,settlement:.93,raiders:.96,cult:.95,contamination:.91}
const novelty={costume_shop:.39,festival:.13,amusement_park:.11,stadium:.027,entertainment:.037}
const hazards={chemical:'contamination',radiation:'contamination',fire:'fire_station',flood:'maritime',
  avalanche:'alpine',mine:'mine'}
const factions={army:'military',military:'military',raiders:'raiders',cult:'cult',survivors:'settlement',settlement:'settlement'}

// The occupation is also used for drops and rare finds. Preserve its identity
// even where a specialist has to borrow the closest available uniform.
export const uniforms={
  MED:[102,101,37,38,25,101,101,38,102,102],
  CIV:[31,31,34,36,4,29,29,115,40,106],
  KIT:[19,19,19,19,19,19,108,108,20,20],
  OFC:[4,4,4,4,4,3,4,112,105,21],
  GAR:[17,17,17,17,4,26,3,17,17,17],
  BLD:[16,16,16,16,16,105,16,106,16,105],
  UTL:[26,112,26,112,112,105,26,17,16,26],
  TRN:[4,4,4,104,4,112,16,4,108,3],
  SEA:[23,112,27,104,112,105,23,84,112,27],
  AIR:[23,24,104,104,4,17,4,23,104,36],
  AGR:[116,18,116,116,18,18,116,18,116,25],
  RNG:[69,69,82,5,82,118,9,27,116,82],
  RTL:[4,4,7,4,9,16,10,69,4,11],
  HTL:[4,108,108,4,112,29,108,109,9,3],
  EDU:[4,9,4,9,25,116,4,105,26,3],
  STG:[115,115,7,4,9,9,115,10,26,115],
  REC:[76,115,8,109,79,8,114,8,118,112],
  PST:[21,22,21,22,112,17,112,4,112,22],
  MFG:[112,17,112,112,112,112,112,26,4,112],
  NBR:[7,6,6,7,4,113,1,9,13,14]
}
const homeRoles={music:11,reading:9,graphics:5,gaming:2,garden:6,repair:6,study:5,travel:14}
function draw(table,key,channel){
  let sum=0
  for(const id in table)sum+=table[id]
  let t=roll(key,channel)*sum
  for(const id in table)if((t-=table[id])<0)return +id
  throw Error('Invalid wardrobe distribution')
}
function civilian(c,key,climate){
  const urban=(c.density??.5)>.67,wealth=c.wealth??.5
  if(roll(key,2)<.13&&Object.hasOwn(homeRoles,c.activity))return homeRoles[c.activity]
  if(roll(key,3)<.18*clamp((wealth-.55)/.45))return pick([3,10,10,15],key,4)
  if(c.rural&&roll(key,5)<.21)return pick([6,9,18,116],key,6)
  if(urban&&roll(key,7)<.26)return pick([2,3,4,4,5,9,22],key,8)
  if(climate==='cold'&&roll(key,9)<.47)return pick([2,7,9,13],key,10)
  if(['hot','arid'].includes(climate)&&roll(key,9)<.52)return pick([1,5,6,6,8,14],key,10)
  return draw(occupations.residential,key,11)
}
export function selectPreset(c,key,climate,region){
  if(c.preset!==undefined)return c.preset
  const hazard=Object.hasOwn(hazards,c.hazard)&&hazards[c.hazard]
  const faction=Object.hasOwn(factions,c.faction)&&factions[c.faction]
  const env=hazard||faction||c.environment||'residential'
  if(!Object.hasOwn(occupations,env))throw Error('Unknown clothing environment '+env)
  // Dedicated channels keep ordinary jobs, loot and novelty rolls stable.
  // Existing rare occupations keep their recognisable uniforms.
  const infected=c.stage===undefined?c.infected:c.stage>=0
  if(infected&&!c.rare&&roll(key,60)<1/10000)return pick(costumes,key,61).preset
  const table=occupations[env],role=c.occupation
  const uniform=role&&uniforms[role.slice(0,3)]?.[Number(role.slice(4))-1]
  // Some local job families cover unrelated sites, e.g. the civic group
  // spans police, prison and fire stations. Don't flood one with another.
  if(uniform&&(c.rare||!hazard&&!faction&&(
    env==='residential'&&!role.startsWith('NBR')&&roll(key,15)<.69||
    table[uniform]&&roll(key,16)<.56)))return uniform
  if(roll(key,12)<(novelty[env]??.00045))return pick([93,94,95,96,97,99,100],key,13)
  if(env==='residential'&&c.days>2&&roll(key,14)<.21*clamp((c.days-2)/30))
    return draw(occupations.settlement,key,20)
  if(env==='residential'||roll(key,0)>=(localShare[env]??.74))return civilian(c,key,climate)
  if(env==='police'&&c.rural&&roll(key,17)<.33)return 35
  if(env==='ceremonial'&&regions[region].ceremony&&roll(key,18)<.18)return regions[region].ceremony
  const chosen=draw(table,key,1)
  if(chosen===41)return ({arid:42,cold:43,hot:44})[climate]??41
  if(env==='military'&&chosen===52&&c.coast&&roll(key,19)<.35)return 53
  return chosen
}
export const clothingKey=(seed,id)=>hash(id+'/wardrobe',typeof seed==='number'?seed:hash(seed))
