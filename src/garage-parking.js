import {add,dist2,facing,hash,heading,normal} from './geo.js'
import {garageDrop,inBay,shutterHeight} from './garage-space.js'
import {paintRoll,schemes} from './paint-range.js'
import {carSpec,range} from './range.js'

// A household owns the roll, even if the door and the middle of the car
// lie in different sectors. Independent streams keep a visit reproducible.
const family=range.filter(v=>['city','tour','trail','trade'].includes(v.style)&&v.model!==2)
const special=range.filter(v=>['lux','sport','muscle','flare','race'].includes(v.style))
const body=(s)=>[s.halfLength?s.halfLength+.066:2.23,s.halfLength?s.halfWidth+.064:.965]

export function parkHomeCars(tile){
  for(const room of tile.rooms){
    const bay=room.garage
    if(!bay||room.level)continue
    const id=room.id+'/garage-car'
    if(hash(id+'/home',tile.seed)%100>=70)continue
    const premium=hash(id+'/type',tile.seed)%100<(room.tier>0?52:room.tier<0?9:22)
    const pool=premium?special:family
    const start=hash(id+'/series',tile.seed)%pool.length
    for(let i=0;i<pool.length;i++){
      const {model,number,tune,trail}=pool[(start+i)%pool.length]
      const [length,width]=body(tune)
      // Centre between the inside face of the shutter and the tool bench.
      // Leave a continuous walkable aisle along the house partition.
      const depth=(bay.d-.77)*.5
      if(depth-length<.72||width+.82+.15>bay.width*.5||width+.23>bay.w*.5||
        tune.roof+.21>shutterHeight)continue
      const p=add(bay.door,bay.out,-depth),scheme=paintRoll(id,tile.seed)
      tile.vehicles.push({id,homeGarage:room.id,owner:tile.key,p,y:room.y-garageDrop,
        yaw:heading(bay.out),parked:true,model,variant:number,trail,scheme,paint:schemes[scheme].body})
      break
    }
  }
}

// Loaded saves can already have a different car, barricade or survivor in
// the space. Test against the car footprint rather than the whole room.
export function garageOccupied(g,v,returning){
  const [length,width]=body(carSpec(v)),out=facing(v.yaw)
  const box={p:v.p,u:normal(out),out,width:2*width,d:2*length}
  // A survivor or structure in a basement should not reserve the vehicle
  // bay directly overhead when an underground save is reloaded.
  const overlap=(o,w,d)=>(!v.military||o.y==null||o.y+(o.h??1.82)>v.y&&o.y<v.y+carSpec(v).roof)&&
    dist2(v.p,o.p)<(length+width+w+d)**2&&
    inBay(box,o.p,o.u||facing(o.yaw||0),w,d)
  if(!g.driving&&!g.flight&&!g.pilot&&!g.helm&&overlap(g,.7,.7))return true
  for(const fleet of [g.vehicles,g.wreckage]){
    for(const b of Object.values(fleet)){
      if(b===returning||dist2(v.p,b.p)>64)continue
      const [l,r]=body(carSpec(b))
      if(overlap(b,l*2,r*2))return true
    }
  }
  for(const b of Object.values(g.caravans))if(overlap(b,5.38,2.69))return true
  for(const b of g.structures)if(b.w&&b.d&&!b.story&&overlap(b,b.w,b.d))return true
  return false
}
