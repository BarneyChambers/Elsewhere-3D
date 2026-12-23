import {districtFor} from '../Elsewhere/src/districts.js'
import {cityAt} from './regions.js'
import {rectangle} from './venues/structure.js'
import {chineseSheds} from './chinese-sheds.js'
import {russianSheds} from './russian-sheds.js'
import {arabianSheds} from './arabian-sheds.js'

function localSheds(lang){
  if(lang==='zh')return chineseSheds
  if(lang==='ru')return russianSheds
  if(lang==='ar')return arabianSheds
}

// The neighbourhood planner places an untagged seven-by-four metre store
// inside a residential block. Farms, named workshops, port equipment and
// mapped roofs keep their own venues, equipment, entrances and finishes.
export function blockShed(world,f,plan,venue){
  if(venue||f.tags.building!=='shed'||!/^p[012]\/-?\d+\/-?\d+\/b[^/]+\/shed$/.test(f.id)||
    Object.keys(f.tags).length!==1||f.propertyId||f.wing||f.split||f.port||f.ghost||f.airportId||
    plan.rise||plan.main||plan.utility||plan.shell)return
  const frame=rectangle(f)
  if(!frame||Math.abs(frame.w-7)>.001||Math.abs(frame.d-4)>.001)return
  const city=cityAt(world,f.id,frame.p)
  return localSheds(city?.lang)?.block?.(world,f,plan,frame,city)
}

// An unoccupied garden store is a separate scenery placement. Keep that
// record for subsequent plot clearance, its shadow, collision and search.
// The original draw still supplies the tone and the next plot decision.
export function gardenShed(tile,g,p,u,y){
  const quarter=districtFor(g.f.tags),draw=localSheds(quarter?.region)?.garden
  if(!draw)return false
  draw(tile,g,p,u,y,quarter)
  return true
}
