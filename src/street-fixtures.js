import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {metroGround} from '../Elsewhere/src/growth.js'
import {footprint,site} from '../Elsewhere/src/network.js'
import {contains,dist2,lerp,segDist2,width} from './geo.js'
import {cityAt} from './regions.js'
import {chineseColumn} from './chinese-lamp-columns.js'
import {chineseBusPlate} from './chinese-bus-stops.js'
import {chineseShelter} from './chinese-bus-shelters.js'
import {chineseMast} from './chinese-utility-poles.js'
import {chineseLamp,chineseBench} from './chinese-street-fittings.js'
import {russianColumn} from './russian-lamp-columns.js'
import {russianMast} from './russian-masts.js'
import {benchIron,russianLamp,russianPlaque} from './russian-streets.js'
import {russianBusPlate,russianShelter} from './russian-transit.js'
import {arabianKerbs} from './arabian-kerbs.js'
import {arabianColumn} from './arabian-lamp-columns.js'
import {arabianMast} from './arabian-masts.js'
import {arabianLamp,arabianBench,arabianPlaque} from './arabian-street-fittings.js'
import {arabianBusPlate,arabianShelter} from './arabian-transit.js'

// Regions can supply individual fittings. A stop plate and shelter share
// a boarding pad, including the portion painted by a neighbouring sector.
const fixtures=new Map([
  ['zh',{mast:chineseMast,column:chineseColumn,lamp:chineseLamp,seat:0xc09767,bench:chineseBench,plate:chineseBusPlate,shelter:chineseShelter}],
  ['ru',{mast:russianMast,column:russianColumn,lamp:russianLamp,seat:0xdba875,bench:benchIron,plaque:russianPlaque,plate:russianBusPlate,shelter:russianShelter}],
  ['ar',{kerbs:arabianKerbs,mast:arabianMast,column:arabianColumn,lamp:arabianLamp,seat:0xe4b17a,bench:arabianBench,plaque:arabianPlaque,plate:arabianBusPlate,shelter:arabianShelter}]
])
export const streetFixtures=(tile,district=tile.district)=>fixtures.get(district?.lang)

// A bridge cut can retain only the source ID. The two ends are still
// present before the section, grade and speed suffixes. A parcel split
// such as p0/.../b...~ab/s is a local street, not a settlement pair.
const link=/^(p[012]\/-?\d+\/-?\d+|cape\/\d+|bay)~(p[012]\/-?\d+\/-?\d+|cape\/\d+|bay)(?=[:/]|$)/
function linkDistrict(tile,id,p,ends){
  const w=tile.world
  if(!w.places)return
  // Masts and interval lamps use the signed line. Surveyed lamps can
  // name its unsplit source. Include the country half in the distance
  // comparison and keep a post at an exact boundary on the rural side.
  const parent=id.replace(/\/(?:lamp|\d+)\/\d+\/\d+$/,'')
  const direct=tile.ids?.get(parent)
  let mid,best=Infinity
  for(const f of direct?[direct]:tile.paths||[]){
    if(f.kind!=='line'||f.id!==parent&&f.source!==parent&&!f.id.startsWith(parent+'/limit/'))continue
    const t=f.tags
    if(!['trunk','primary','secondary','tertiary','unclassified'].includes(t.highway))continue
    const reach=(width(t)*.5+5)**2
    const local=!t.bridge&&!t.tunnel&&t.motorroad!=='yes'&&
      +t.maxspeed===(t.highway==='trunk'?60:50)
    for(let i=1;i<f.p.length;i++){
      const d=segDist2(p,f.p[i-1],f.p[i])
      if(d>reach||d>best||d===best&&local)continue
      best=d
      mid=local&&lerp(f.p[i-1],f.p[i],.5)
    }
  }
  if(!mid)return
  // Match Atlas townSpeeds on the carriageway, not on the post. The
  // last pavement can lie outside the footprint. /limit/0 can be either
  // end, and a section wholly inside a settlement has no limit suffix.
  let owner
  for(const key of [ends[1],ends[2]]){
    const m=/^p([012])\/(-?\d+)\/(-?\d+)$/.exec(key)
    const town=m?site(w,+m[1],+m[2],+m[3]):coastalPlaces(w).find(t=>t.id===key)
    if(!town||!contains(mid,town.metro?metroGround(w,town).planning:footprint(w,town).p))continue
    if(!owner||dist2(mid,town.p)<dist2(mid,owner.p))owner=town
  }
  if(owner)return cityAt(w,owner.id,p)
}

// At a town approach the road can cross a whole sector without a house.
// Recover its town only for fittings on that road. A country palette
// has no town centre and cannot assign the sector an address.
export function roadDistrict(tile,id,p){
  if(tile.district||!tile.world||tile.isles||!id)return tile.district
  const ends=link.exec(id)
  const city=ends?linkDistrict(tile,id,p,ends):cityAt(tile.world,id,p)
  return city?.center&&fixtures.has(city.lang)?city:null
}
