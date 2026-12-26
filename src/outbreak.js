import {garrisonGroup} from './military-roster.js'
import {add,area,boxMid,centroid,contains,dir,dist2,heading,normal,random,hash,sub,tileAt} from './geo.js'
import {domestic} from './plots.js'

// Reuse the furnished floor's flood from its front door. A point sampled
// just inside a footprint could be in the middle of a wardrobe, behind
// a partition, on a staircase or even in an enclosed courtyard.
const dailyLife=new Set(['bed','cot','kitchen','kitchenette','couch','armchair','table','desk','wardrobe','fridge'])
export function household(tile,room,grid,out){
  if(!domestic.has(room.business))return
  const id=room.id+'/resident',r=random(hash(id,tile.seed))
  if(r()>(room.business==='apartments'?.31:.22))return
  const items=room.fittings,start=Math.floor(r()*items.length)
  for(let i=0;i<items.length;i++){
    const piece=items[(start+i)%items.length]
    if(!dailyLife.has(piece.type))continue
    const p=grid.approach(piece)
    if(!p||dist2(p,room.door)<2.6**2)continue
    tile.spawns.push({id,p,room:room.id,out,yaw:heading(sub(piece.p,p))})
    return
  }
}

// Each street spawn has an address or a stranded vehicle. The
// building's sector owns the encounter even if its pavement crosses a
// streaming boundary. A road on its own supplies no population.
export function streetPopulation(tile){
  const occupied=new Set(tile.spawns.map(f=>f.room))
  for(const f of tile.doors){
    if(occupied.has(f.id)||tile.ids?.get(f.id)?.ghost)continue
    const id=f.id+'/front',r=random(hash(id,tile.seed))
    if(r()>(f.store?.32:tile.doors.length>4?.17:.09))continue
    const p=add(add(f.p,f.out,r(1.9,4.6)),f.u,r(-1.4,1.4))
    tile.spawns.push({id,p})
  }
  for(const v of tile.wrecks){
    const id=v.id+'/occupant',r=random(hash(id,tile.seed))
    if(r()>(tile.doors.length?.12:.045))continue
    const p=add(add(v.p,v.u,r(-1.2,1.4)),normal(v.u),r()<.5?-1.86:1.86)
    tile.spawns.push({id,p,wreck:v.id})
  }
}

// Choose a gathering place from the actual source features. A large shop,
// terminal or station draws a denser crowd than an ordinary residential street.
export function gathering(d){
  if(d.garrison)return garrisonGroup(d)
  let score=0,site
  for(const f of d.features){
    if(f.kind!=='point'||tileAt(f.p[0])!==d.key)continue
    const t=f.tags
    const weight=t.railway==='station'||t.amenity==='hospital'||t.amenity==='ferry_terminal'?10
      :t.railway==='subway_entrance'||t.shop==='supermarket'||t.amenity==='school'?8
      :t.amenity==='marketplace'||t.amenity==='clinic'?6
      :t.aeroway==='gate'||t.highway==='bus_stop'?3
      :t.shop||t.amenity==='restaurant'||t.amenity==='pharmacy'?4:0
    if(weight<=score||weight<=4&&!d.doors.some(a=>dist2(a.p,f.p[0])<42**2))continue
    score=weight;site=f
  }
  const rng=random(hash('group/'+d.key,d.seed))
  const corner=!site&&d.doors.length>6&&d.spawns.find(s=>!s.metro&&!s.room&&!s.wreck)
  if(corner)score=2
  let anchor=site?.p[0]||corner?.p
  if(score){
    if(rng()>.18+score*.087)return null
  }else{
    // A patrol can still form in the open land between installations.
    // Sample the clipped area once, on its owning sector.
    const chance=rng()
    for(const f of d.features){
      if(f.kind!=='area'||!f.id)continue
      const t=f.tags,military=t.landuse==='military'
      const density=military?.115:t.landuse==='construction'||t.landuse==='quarry'?.07:t.natural==='beach'?.035:0
      if(!density||Math.abs(area(f.p))<80)continue
      const centre=military&&f.box&&tileAt(boxMid(f.box))===d.key
      if(!centre&&chance>density)continue
      const p=centroid(f.p)
      if(tileAt(p)!==d.key||!contains(p,f.p)||f.holes?.some(h=>contains(p,h)))continue
      site=f;anchor=p;score=military?3:1;break
    }
    if(!site)return null
  }
  let best=site?.kind==='area'?0:32**2,p=anchor
  for(const s of d.spawns){
    if(s.metro||s.room||s.wreck)continue
    const q=dist2(anchor,s.p)
    if(q<best){best=q;p=s.p}
  }
  if(p===anchor&&site){
    for(const door of d.doors){
      const q=dist2(anchor,door.p)
      if(q<best){best=q;p=add(door.p,door.out,3.1)}
    }
  }
  const name=site?.tags.name||d.rooms.find(f=>f.name)?.name||'Street'
  const size=score===10?rng.int(54,86):rng.int(3,6)+score*(score>=6?2:1)
  const id='group/'+d.key
  const spots=[]
  // Stable local offsets keep an individual tied to its site through
  // unload/reload. The game checks each offset against the streamed world.
  for(let i=0;i<size;i++){
    const angle=i*2.39996323+rng(-.36,.36)
    const offset=1+Math.sqrt(i)*1.17
    spots.push({id:id+'/'+i,p:add(p,dir(angle),offset),angle})
  }
  return {p,id,name,spots,site:site?.id}
}

