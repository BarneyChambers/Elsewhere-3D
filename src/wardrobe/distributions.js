import {clamp,hash,pick,roll} from '../geo.js'
import {outfits} from '../professions.js'
import {regions} from './regions.js'
import {costumes} from './costume-loot.js'

// Relative weights in each row, using stable catalogue IDs. The fraction
// of locals vs visitors is independent of how many roles share this row.
export const occupations={
  residential:{1:24,2:9,3:3,4:8,5:7,6:11,7:13,8:3,9:5,10:2,11:1,12:1,13:7,15:1,21:2,22:2},
  hospital:{101:29,102:21,103:23,37:12,38:13,29:2},
  airport:{23:15,24:19,29:14,104:21,14:10,17:6,4:8,22:4,36:3},
  construction:{16:57,105:21,106:13,26:9},
  military:{41:4900,45:700,46:150,47:45,48:160,49:30,50:630,51:300,52:240,54:240,55:350,
    56:325,57:390,58:38,59:300,60:2,17:750,4:450},
  police:{31:64,32:2,33:1,34:14,4:12,29:7},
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
  contamination:{39:61,37:11,25:14,40:14},
  ceremonial:{90:7,3:24,113:29,115:20,114:20}
}
export const environments=Object.keys(occupations)
const localShare={restaurant:.47,fast_food:.46,retail:.42,church:.51,stadium:.78,airport:.64,
  military:.92,prison:.91,construction:.88,settlement:.93,raiders:.96,cult:.95,contamination:.91}
const novelty={costume_shop:.39,festival:.13,amusement_park:.11,stadium:.027,entertainment:.037}
const hazards={chemical:'contamination',radiation:'contamination',fire:'fire_station',flood:'maritime',
  avalanche:'alpine',mine:'mine'}
const factions={raiders:'raiders',cult:'cult',survivors:'settlement',settlement:'settlement'}

// Ordinary background infected. Each weight is in ten-thousandths. Once
// the tier is known, only the relative weights within that row matter.
export const infectedRarity=[
  {name:'Everyday',weight:8250,presets:{1:50,2:12,4:6,6:9,7:15,13:8}},
  {name:'Distinctive civilian',weight:1250,presets:{3:16,5:25,8:10,9:22,10:4,11:3,12:2,15:5,114:13}},
  {name:'Work clothes',weight:440,presets:{16:7,17:11,18:5,20:8,21:18,22:17,26:6,29:5,31:2,34:1,
    37:2,105:4,108:7,112:7}},
  {name:'Unusual',weight:55,presets:{14:10,19:6,27:6,30:6,36:3,40:2,61:25,65:6,68:5,69:5,75:7,113:16,120:3}},
  {name:'Novelty',weight:5,presets:{93:8,94:9,95:13,96:10,97:13,98:20,99:10,100:17}}
]
// Percent chance of drawing from a venue table instead of the street.
// The original civilian tables still serve living pedestrians.
export const infectedLocal={
  residential:0,hospital:64,airport:44,construction:70,military:92,police:68,prison:85,farm:58,
  restaurant:25,fast_food:24,beach:55,church:25,ski:64,financial:30,retail:12,industrial:44,
  wedding:56,stadium:46,research:55,spaceport:52,fire_station:69,university:33,mine:58,garage:53,
  maritime:35,post_office:52,transit:12,gym:35,circuit:26,alpine:23,wilderness:9,festival:19,
  costume_shop:13,entertainment:15,amusement_park:23,settlement:64,raiders:85,cult:82,
  contamination:72,ceremonial:23
}
const party={costume_shop:.04,festival:.013,amusement_park:.009,stadium:.002,entertainment:.004}
export const militaryPreset=id=>id>=41&&id<=60
export const everyday=id=>Object.hasOwn(infectedRarity[0].presets,id)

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
export const uniformFor=role=>role&&uniforms[role.slice(0,3)]?.[Number(role.slice(4))-1]

// Keep newly issued work uniforms and occupational pockets together.
// Existing saves and travelling pursuers retain their original job IDs.
const duties={
  16:'BLD-04',17:'GAR-01',18:'AGR-02',19:'KIT-01',20:'KIT-10',21:'PST-01',22:'PST-02',
  23:'AIR-01',24:'AIR-02',25:'EDU-05',26:'UTL-01',27:'SEA-03',29:'CIV-07',31:'CIV-01',32:'CIV-02',33:'CIV-01',34:'CIV-03',35:'CIV-01',
  36:'CIV-04',37:'MED-03',38:'MED-04',40:'CIV-09',76:'REC-01',79:'REC-05',82:'RNG-05',84:'SEA-08',
  101:'MED-02',102:'MED-01',104:'AIR-03',105:'BLD-10',106:'BLD-06',107:'CIV-07',108:'KIT-08',
  109:'REC-04',112:'MFG-02',115:'STG-01',116:'AGR-01',118:'RNG-06'}
const offDuty={1:'NBR-01',2:'NBR-07',4:'OFC-01',6:'NBR-03',7:'NBR-01',13:'NBR-09'}
export function dutyRole(role,attire){
  const id=attire&1023
  if(outfits[role]?.rare||uniformFor(role)===id)return role
  if(duties[id])return duties[id]
  if(offDuty[id]&&(/^(CIV|MED)-/.test(role)||role==='RNG-06'))return offDuty[id]
  return role
}

// Crowd's cheapest LOD has a fixed texture row per occupation. Match its
// silhouette to the selected clothing without changing a single drop.
const fallback={1:'EDU-09',2:'PST-02',3:'OFC-06',4:'OFC-04',5:'STG-01',6:'REC-02',7:'SEA-06',
  9:'EDU-01',13:'NBR-09',39:'GAR-03',103:'MED-07',...duties}
for(const [group,rows] of Object.entries(uniforms)){
  rows.forEach((id,i)=>{fallback[id]??=group+'-'+String(i+1).padStart(2,'0')})
}
export function fallbackOccupation(role,attire){
  const id=attire&1023
  if(!id||outfits[role]?.rare||uniformFor(role)===id)return role
  if(militaryPreset(id))return 'RNG-01'
  return fallback[id]??'OFC-04'
}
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
function background(c,key,climate){
  let t=roll(key,110)*10000
  for(const tier of infectedRarity){
    t-=tier.weight
    if(t>=0)continue
    // Clothing shifts within the selected tier, never promoting a rich
    // neighbourhood or a hot summer into a street of specialist uniforms.
    if(tier===infectedRarity[0]){
      if(climate==='cold'&&roll(key,112)<.36)return pick([1,2,7,13],key,113)
      if(['hot','arid'].includes(climate)&&roll(key,112)<.4)return pick([1,1,6],key,113)
      if(c.density>.67&&roll(key,114)<.24)return pick([1,2,4],key,115)
      if(c.rural&&roll(key,114)<.15)return pick([1,6,7],key,115)
    }
    if(tier===infectedRarity[1]&&c.wealth>.69&&roll(key,114)<.29)return pick([3,10,15],key,115)
    if(tier===infectedRarity[2]&&c.rural&&roll(key,114)<.37)return pick([17,18,18],key,115)
    return draw(tier.presets,key,111)
  }
  throw Error('Invalid infected rarity table')
}
function localPreset(c,key,climate,region,env){
  if(env==='police'&&c.rural&&roll(key,17)<.33)return 35
  if(env==='ceremonial'&&regions[region]?.ceremony&&roll(key,18)<.18)return regions[region].ceremony
  const chosen=draw(occupations[env],key,119)
  if(chosen===41)return ({arid:42,cold:43,hot:44})[climate]??41
  if(env==='military'&&chosen===52&&c.coast&&roll(key,19)<.35)return 53
  return chosen
}
export function selectPreset(c,key,climate,region){
  // Synthetic military contexts in the studio stand for a base interior.
  // An atlas sector always supplies an explicit containment result.
  const military=c.militaryZone??(c.environment==='military')
  const infected=c.stage===undefined?c.infected:c.stage>=0
  if(c.preset!==undefined){
    if(infected&&militaryPreset(c.preset)&&!military)throw Error('Military preset outside a military zone')
    return c.preset
  }
  const hazard=Object.hasOwn(hazards,c.hazard)&&hazards[c.hazard]
  const faction=Object.hasOwn(factions,c.faction)&&factions[c.faction]
  const venue=c.environment==='military'&&!military?'residential':c.environment
  const nearby=infected&&c.nearby!=='military'&&c.nearby
  const env=military?'military':hazard||faction||nearby||venue||'residential'
  if(!Object.hasOwn(occupations,env))throw Error('Unknown clothing environment '+env)
  const table=occupations[env],role=c.occupation
  const uniform=uniformFor(role)
  const rare=c.rare||outfits[role]?.rare
  if(rare&&uniform)return uniform
  if(infected){
    if(!rare&&roll(key,60)<1/10000)return pick(costumes,key,61).preset
    if(roll(key,116)<(party[env]??0))return draw(infectedRarity.at(-1).presets,key,117)
    const proximity=hazard||faction||military?1:c.proximity??1
    if(roll(key,118)*100>=infectedLocal[env]*proximity)return background(c,key,climate)
    if(uniform&&table[uniform]&&roll(key,120)<.3)return uniform
    return localPreset(c,key,climate,region,env)
  }
  // Some local job families cover unrelated sites, e.g. the civic group
  // spans police, prison and fire stations. Don't flood one with another.
  if(uniform&&!hazard&&!faction&&(
    env==='residential'&&!role.startsWith('NBR')&&roll(key,15)<.69||
    table[uniform]&&roll(key,16)<.56))return uniform
  if(roll(key,12)<(novelty[env]??.00045))return pick([93,94,95,96,97,99,100],key,13)
  if(env==='residential'&&c.days>2&&roll(key,14)<.21*clamp((c.days-2)/30))
    return draw(occupations.settlement,key,20)
  if(env==='residential'||roll(key,0)>=(localShare[env]??.74))return civilian(c,key,climate)
  return localPreset(c,key,climate,region,env)
}
export const clothingKey=(seed,id)=>hash(id+'/wardrobe',typeof seed==='number'?seed:hash(seed))
