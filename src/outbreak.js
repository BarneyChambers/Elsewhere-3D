import {add,dir,dist2,random,hash} from './geo.js'

// Choose a gathering place from the actual source features. A large shop,
// terminal or station draws a denser crowd than an ordinary residential street.
export function gathering(d){
  let score=0,site
  for(const f of d.features){
    if(f.kind!=='point')continue
    const t=f.tags
    const weight=t.railway==='station'||t.amenity==='hospital'||t.aeroway==='gate'||t.amenity==='ferry_terminal'?10
      :t.railway==='subway_entrance'||t.shop==='supermarket'||t.amenity==='school'?8
      :t.highway==='bus_stop'||t.amenity==='marketplace'||t.amenity==='clinic'?6
      :t.shop||t.amenity==='restaurant'||t.amenity==='pharmacy'?4:0
    if(weight>score){score=weight;site=f}
  }
  const rng=random(hash('group/'+d.key,d.seed))
  if(!site&&d.rooms.length>6&&d.spawns.length)score=2
  if(!score||rng()>.21+score*.11)return null
  const anchor=site?.p[0]||d.spawns[0].p
  let best=32**2,p=anchor
  for(const s of d.spawns){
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
  const size=score===10?rng.int(54,86):rng.int(4,8)+score*3
  const id='group/'+d.key
  const spots=[]
  // Stable local offsets keep an individual tied to its site through
  // unload/reload. The game checks each offset against the streamed world.
  for(let i=0;i<size;i++){
    const angle=i*2.39996323+rng(-.36,.36)
    const offset=1+Math.sqrt(i)*1.17
    spots.push({id:id+'/'+i,p:add(p,dir(angle),offset),angle})
  }
  return {p,id,name,spots}
}

