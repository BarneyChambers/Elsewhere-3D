import {add,area,at,basis,normal} from '../geo.js'
import {walkingGrid} from '../floor-space.js'
import {livingSpace} from '../garage-space.js'

// The drawing, reticle and street search ask about the same pier. A frame
// on the other side of a partition, stair or garage is scenery only. One
// flood per occupied ground floor, discarded when its sector streams out.
const marked=new WeakMap()
export function plateFor(room,spots){
  if(!room||room.level||!room.walls?.length||!room.fittings||!room.finish||!room.door||!room.u||
      typeof room.name!=='string'||!room.name.trim()||!room.id||!Number.isSafeInteger(room.brief?.year)||!room.box||!room.p||
      room.ghost||room.gallery?.worship||room.venue==='bell-gable'&&!room.runner)return
  if(marked.has(room))return marked.get(room)
  const village=room.finish.shire
  // The publican's first pier belongs to the dartboard. Leave every number
  // visible and attach the corner to the chalk menu beside it instead.
  const index=village==='pub'?1:0
  const spot=spots()[index]
  let plate
  if(spot){
    const entry=add(room.door,normal(room.u),area(room.p)>0?.87:-.87)
    const grid=walkingGrid(livingSpace(room,room.garage),entry)
    if(grid.walk(room.fittings,room.pockets)){
      const {u,p,w}=spot
      const stand=grid.approach({p,u,w,d:1.8})||grid.approach({p,u,w,d:.36})
      if(stand)plate={index,p:add(p,normal(u),.048),u,stand,y:room.y+(village?1.741:1.68),w}
    }
  }
  marked.set(room,plate)
  return plate
}

// A brass photograph corner, a folded paper edge and an oxblood seal.
// Keep all three off the glass and within the original wall clearance.
export function goldCorner(m,spot,w,h,y){
  const pt=basis(spot.p,spot.u),side=Math.min(.25,w*.38,h*.59)
  const q=(x,b,z)=>at(pt(w*.5-side*x,z),y+h*.5-side*b)
  const triangle=(a,b,c,z,ink)=>m.tri(q(...a,z),q(...b,z),q(...c,z),ink)
  triangle([0,0],[1.04,0],[0,1.04],.045,0x432e21)
  triangle([0,0],[1,0],[0,1],.047,0xffe39a)
  triangle([.045,.045],[.865,.045],[.045,.865],.049,0xe09b38)
  triangle([0,.97],[.28,.69],[.28,.97],.048,0xfff2c6)
  triangle([.28,.69],[.38,.79],[.28,.97],.046,0x985234)
  function diamond(size,z,ink){
    const d=.31
    m.quad(q(d-size,d,z),q(d,d-size,z),q(d+size,d,z),q(d,d+size,z),ink)
  }
  diamond(.212,.051,0x8c3629)
  diamond(.092,.054,0xffea9e)
}
