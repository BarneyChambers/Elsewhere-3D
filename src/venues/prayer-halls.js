import {add,basis,dot,normal,sub} from '../geo.js'
import {overlap} from '../interior-space.js'
import {walkingGrid} from '../floor-space.js'

// Width, entrance setback and rear walk. The centre door fixes the axis
// of the nave, prayer rows or processional path through the hall.
export const prayerBays=new Map([
  ['onion',[10.18,2.82,2.82]],['folded',[15.16,3.34,2.68]],
  ['friday',[12.64,2.86,2.86]],['square-minaret',[15.36,3.82,2.75]],
  ['pagoda',[8.34,3.08,3.08]],['carved-temple',[10.98,3.65,3.91]]
])

// Column centres are shared by the collision plan and the vault above it.
export function spans(g){
  return {r:g.w*.5-.29,d:g.d*.5-.29}
}

function fanPews(room,shapeOK){
  const {u,p}=room.gallery,grid=walkingGrid(room,add(room.door,normal(u),.87))
  const pews=room.fittings.filter(f=>f.type==='pew')
  grid.walk(room.fittings)
  const reachable=room.fittings.filter(f=>['pew','shelf','cabinet','bookcase','desk'].includes(f.type)&&grid.approach(f))
  for(const f of pews){
    f.prayer='folded'
    const x=dot(sub(f.p,p),u),a=Math.sign(x)*Math.min(.365,Math.abs(x)*.03)
    const axis=add(u.map(v=>v*Math.cos(a)),normal(u),Math.sin(a))
    if(!shapeOK(f.p,axis,f.w+.16,f.d+.16))continue
    if(!room.fittings.some(other=>other!==f&&overlap({...f,u:axis},other,.31)))f.u=axis
  }
  // At a tight end bay a rotated armrest can consume the gap to the
  // wall. Keep the original straight benches if any approach is lost.
  if(!grid.walk(room.fittings)||reachable.some(f=>!grid.approach(f)))for(const f of pews)f.u=u
}

export const matWidth=1.16,matLength=1.586

// Leave a clear entrance, stair landings, column bases and the perimeter
// walk outside the textile. Each prayer row faces the wall of the niche.
function rugs(room,shapeOK,width,depth){
  const {venue,u,door,fittings}=room,q=basis(door,u)
  const mosque=venue==='friday'||venue==='square-minaret',stone=venue==='carved-temple'
  const step=mosque?matWidth:1.34,row=mosque?matLength:2.069
  const across=stone?5:venue==='friday'?0:1
  const mats=room.mats=[]
  for(let z=3.073;z<depth-2.68;z+=row){
    const end=Math.floor((width-1.86)/step)
    for(let i=-end;i<=end;i++){
      if(Math.abs(i)<across)continue
      const p=q(i*step,z)
      const w=mosque?step:1.046,d=mosque?row:.94
      if(shapeOK(p,u,w,d)&&!fittings.some(f=>overlap(f,{p,u,w,d},.176)))mats.push(p)
    }
  }
}

export function prayerHall(room,place,shapeOK){
  const {gallery:g,venue,door,u,fittings}=room
  const {r,d}=spans(g),q=basis(g.p,u),entry=basis(door,u)
  const depth=Math.max(...room.p.map(p=>dot(sub(p,door),normal(u))))
  const width=Math.max(...room.p.map(p=>Math.abs(dot(sub(p,door),u))))
  const onion=venue==='onion',folded=venue==='folded',carved=venue==='carved-temple'
  const square=venue==='square-minaret',mosque=square||venue==='friday'

  // Start with the old plan to preserve the order of seats and storage.
  // An altar screen or a bank of pipes reuses the organ's actual footprint.
  const service=fittings.find(f=>['organ','prayerNiche','gong','lampStand'].includes(f.type))
  if(service)service.prayer=venue
  if(onion){
    place('sanctuaryDoors',entry(0,depth-.327),u)
    if(service){
      service.type='screenLeaf'
      const side=dot(sub(service.p,door),u)
      place('screenLeaf',entry(-side,depth-.836),u)
    }
  }else if(folded){
    fanPews(room,shapeOK)
    const lectern=fittings.find(f=>f.type==='lectern')
    if(lectern)lectern.prayer=venue
  }else if(venue==='pagoda'){
    const desk=fittings.find(f=>f.type==='desk')
    if(desk)desk.prayer=venue
  }else if(carved&&service){
    // Keep a circuit around the lamps between the columns and rear wall.
    if(place('lampStand',entry(0,depth*.5+2.32),u,service))place('stoneShrine',entry(0,depth-.621),u)
  }

  if(!folded){
    const type=onion?'drumPier':square?'arcadePost':mosque?'marblePost':carved?'carvedPost':'lacquerPost'
    const xs=square?[r/3,r]:carved?[r*.49,r]:[onion?4.998:r]
    for(const x of xs)for(const s of [-1,1])for(const t of [-1,1])place(type,q(x*s,d*t),u)
  }
  if(mosque)for(const x of [-2.66,-4.217,-5.214,-6.351,-7.63,-8.86]){
    const p=entry(x,depth-1.342)
    // The pulpit faces into the prayer hall. Reserve the foot of the steps
    // as well as the carved stair itself, even in a bay with two columns.
    const approach={p:add(p,normal(u),-1.573),u,w:1.282,d:1.202}
    if(fittings.some(f=>overlap(f,approach,.118)))continue
    if(fittings.some(f=>['shelf','cabinet','bookcase','desk'].includes(f.type)&&overlap(f,{p,u,w:1.18,d:1.923},.81)))continue
    const stand=place('minbar',p,u)
    if(stand){stand.prayer=venue;break}
  }
  if(!onion&&!folded)rugs(room,shapeOK,width,depth)
}
