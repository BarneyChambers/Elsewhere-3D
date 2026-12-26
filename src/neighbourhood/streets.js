import {add,area,dist2,dot,normal,sub} from '../geo.js'
import {markedPicture,pictureSubject} from '../interior-art.js'
import {walkingRoute} from '../walking-route.js'
import {placeKind} from '../places.js'

const printable=s=>Array.from(String(s).replace(/[\s\p{Cc}]+/gu,' ').trim()).slice(0,72).join('')

// Freeze the entrance and the actual subject. A reader in another town can
// still follow either half without a new lookup, even across a sector seam.
export function imprint(room,plate){
  const into=normal(room.u).map(x=>area(room.p)>0?x:-x)
  const d=sub(plate.p,room.door)
  const offset=[normal(into),into].map(axis=>Math.round(dot(d,axis)))
  return {id:room.id,p:room.door.slice(),name:printable(room.name),art:pictureSubject(room),
    offset,year:room.brief.year}
}

// Check both sides of the threshold and the space between them without
// opening the door or changing a single obstacle, even for a failed route.
export function approach(s,d){
  if(!d?.out||s.blocked.has(d.id)||d.roller||d.pocket)return
  const p=add(d.p,d.out,1.06),inside=add(d.p,d.out,-.87)
  if(!s.get(p)||!s.get(inside)||s.room(p,d.y))return
  const y=s.ground(p,d.y)
  if(!Number.isFinite(y)||Math.abs(y-d.y)>.39||s.water(p,y)||s.solid(p,y,.34,1.74)||
    s.solid(inside,d.y,.34,1.74))return
  for(const h of [.37,1.23])if(s.cast(p,y+h,inside,d.y+h,.34,d)<.999)return
  return {p,y}
}

export function clearFrame(s,room,plate){
  return s.room(plate.stand,room.y)===room&&!s.solid(plate.stand,room.y,.34,1.74)&&
    s.cast(plate.stand,room.y+1.32,plate.p,plate.y,.018)>.993
}

// Only run on a deliberate first reading. Prefer a different use across the
// street, skip every other story's addresses, and bound failed searches as
// well as successful ones. A remote house can tell a complete story alone.
export function otherImprint(g,room){
  const s=g.space,doors=s.nearby(room.door,'doors',112)
  const start=approach(s,doors.find(d=>d.id===room.id))
  if(!start)return
  const taken=new Set([room.id]),kind=placeKind(room)
  for(const {from,to} of g.localStories||[]){
    taken.add(from.id)
    if(to)taken.add(to.id)
  }
  const options=[]
  for(const d of doors){
    const distance=dist2(room.door,d.p)
    if(!d.out||distance<9**2||distance>112**2||taken.has(d.id)||!d.name||d.name===room.name)continue
    const site=s.room(add(d.p,d.out,-.87),d.y)
    if(site?.id!==d.id||site.level)continue
    const score=Math.abs(Math.sqrt(distance)-34)+(placeKind(site)===kind?14:0)
    options.push({d,site,score})
  }
  options.sort((a,b)=>a.score-b.score||(a.d.id<b.d.id?-1:a.d.id>b.d.id?1:0))
  let budget=1560
  for(const {d,site} of options.slice(0,16)){
    if(budget<40)break
    const end=approach(s,d)
    if(!end)continue
    const plate=markedPicture(site)
    if(!plate||!clearFrame(s,site,plate))continue
    const route=walkingRoute(s,start.p,start.y,end.p,(p,y)=>dist2(p,end.p)<.78**2&&
      Math.abs(y-end.y)<.35&&dist2(s.move(p,sub(end.p,p),y,.34,1.74),end.p)<1e-6,Math.min(480,budget))
    budget-=route.visits
    if(route.p)return imprint(site,plate)
  }
}
