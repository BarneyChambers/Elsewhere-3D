import {centroid,hash,dist,dist2,normal,sub,unit,centerBox} from './geo.js'
import {streetFeatures} from './street-lots.js'

// Brand and reserves depend only on the Elsewhere parcel. The map, the
// streamed tile and the route finder can all describe an unvisited site.
export const brands=[
  {name:'Sunray',color:0xae3722,trim:0xffb42e,ink:0x263b46,style:1},
  {name:'Petrel',color:0x17616d,trim:0xd4eaac,ink:0x883623,style:3},
  {name:'Comet',color:0x234d71,trim:0xff9231,ink:0x672f27,style:4}
]
export function motorSite(f){
  // The other parking polygons include church grounds and public squares.
  if(f.kind!=='area'||f.tags.amenity!=='parking'||!f.id.endsWith('/carpark')||
    f.tags.access!=='customers'||f.p.length!==4||f.holes?.length)return
  const w=dist(f.p[0],f.p[1]),d=dist(f.p[1],f.p[2])
  if(Math.min(w,d)<11)return
  const n=hash(f.id),brand=n%brands.length
  return {id:f.id,type:'garage',p:centroid(f.p),brand,name:brands[brand].name+' Motor Service'+(f.highwayStop?' · Motel':''),
    reserve:80+(n>>>8)%91,limit:1+(n>>>16)%3}
}
export function forecourtAxis(f,site,aisle){
  // Service lanes often reach the plot diagonally. Point the drive-through
  // down the actual access line so the player need not turn between posts.
  const from=aisle?.p[0]
  if(!from||dist2(site.p,from)<.01)return unit(sub(f.p[1],f.p[0]))
  return normal(unit(sub(from,site.p)))
}

export function nearestMotor(world,p,excluded){
  const skip=excluded?.length&&new Set(excluded)
  let best,d2=Infinity
  for(const radius of [960,2100]){
    for(const f of streetFeatures(world,centerBox(p,radius),19)){
      const slot=motorSite(f)
      if(!slot||skip&&skip.has(slot.id))continue
      const d=dist2(p,slot.p)
      if(d<d2&&d<=radius*radius){best=slot;d2=d}
    }
    if(best)break
  }
  return best
}

