import * as power from './power-yard.js'
import * as water from './water-yard.js'
import * as service from './service-yard.js'

// Ground and skyline consume the same surveyed points. Each mesh belongs
// to the sector containing its anchor, even when the span crosses a seam.
const yards={wind:power,pylons:power,grid:power,solar:power,radio:service,
  water,sewage:water,heat:water,glass:water,waste:service}
function model(f){
  const a=f.yard
  return a&&a.type!=='lot'&&a.type!=='road'&&yards[a.code]
}
export function buildUtilities(tile){
  for(const f of tile.fs){
    const yard=model(f)
    if(yard&&tile.owns(f.yard.centre))yard.buildYard(tile,f)
  }
}

export function utilitySkyline(site,origin,vertex,indices){
  for(const f of site.parts){
    const yard=model(f)
    if(yard)yard.yardSkyline(f,origin,vertex,indices)
  }
}
