import {add,dist2,heading,right} from './geo.js'
import {inWell} from './stairs.js'

// Use the same openings, furniture and ground as the live world. A pin can
// land on a roof, a hillside or a whole district without a suitable room.
export function findShelter(space,origin){
  const walls=new Set(),options=[]
  space.each(origin,88,s=>{if(s.glazing)walls.add(s.glazing)})
  for(const wall of walls){
    const cuts=wall.levels[0]||[]
    for(const cut of cuts){
      if(cut.door||cut.boards?.length||cut.b>1.03||cut.h+cut.b<1.71||cut.w<1.04)continue
      const at=add(wall.a,wall.u,cut.x),d=dist2(at,origin)
      if(d>88**2)continue
      const bonus=Math.min(3,cut.w)*6+Math.min(4,cuts.length)*2
      options.push({at,wall,score:Math.sqrt(d)-bonus})
    }
  }
  options.sort((a,b)=>a.score-b.score)
  let best
  for(const {at,wall,score} of options.slice(0,128)){
    if(best&&score>=best.score)break
    const {out,y}=wall,yaw=heading(out)
    // Leave room for the over-shoulder camera and face an offset from the
    // sash, so the first-person and third-person views are both usable.
    const p=add(add(at,out,-1.91),right(yaw),-.21)
    const target=add(at,out,1.96)
    if(!space.get(p)||!space.get(target)||space.water(p)||space.water(target)||
       space.stepAt(p,.42)||space.solid(p,y,.515)||space.solid(target,space.height(target),.56))continue
    const room=space.room(p)
    if(room?.id!==wall.room||!room.door||room.stairs&&inWell(room.stairs,p)||
       space.room(target)||Math.abs(space.height(target)-y)>.52)continue
    const near=add(at,out,.71),far=add(at,out,3.55)
    if(!space.get(far)||space.water(far)||space.room(far)||space.solid(near,y,.34)||
       space.project(p,y+1.42,far,space.height(far)+1.36,.054)<.999||
       space.cast(near,y+.79,far,space.height(far)+.8,.32)<.999)continue
    const door=dist2(room.door,at)
    if(door<2.55**2)continue
    const rank=score+Math.max(0,9-Math.sqrt(door))*1.6
    if(!best||rank<best.score)best={at,wall,p,y,yaw,target,name:room.name,score:rank}
  }
  return best
}

// A short staggered front row. Horde.wave applies exactly the same checks
// for water, connectivity, spacing and obstacles as for the main wave.
export function frontRow({at,wall:{u,out}},i,r){
  const row=Math.floor(i/7),column=i%7
  const side=Math.ceil(column/2)*(column%2?1:-1)
  return add(add(at,out,1.91+row*1.34+r(-.13,.13)),u,side*1.31+r(-.16,.16))
}
