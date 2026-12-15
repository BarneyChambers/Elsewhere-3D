// Reproduce the housing sample for WLD-05, WLD-10 and WLD-11. Read the
// shipped starts and call the same generator that streams in a flight.
import {readFileSync} from 'node:fs'
import {World} from '../../Elsewhere/src/world.js'
import {Land} from '../../src/tiles.js'
import {tile,add} from '../../src/geo.js'
import {postcards} from '../../src/postcards.js'
import {upperRoom} from '../../src/interior.js'

import {homeStory} from '../../src/places.js'
import {walkingGrid,needsApproach} from '../../src/floor-space.js'
import {livingSpace} from '../../src/garage-space.js'

const layouts={},households={},workplaces={}
const count=(group,key)=>{group[key]=(group[key]||0)+1}
const lands=new Map(),seen=new Set(),stops=[]
for(const {id,title,shelf} of postcards){
  if(shelf!==2&&shelf!==3)continue
  const s=JSON.parse(readFileSync(new URL('../../assets/postcards/'+id+'.json',import.meta.url)))
  if(!lands.has(s.seed))lands.set(s.seed,new Land(new World(s.seed)))
  const sector=lands.get(s.seed).generate(...s.p.map(tile),0)
  const stats={buildings:0,floors:0,homes:0,commonStart:0,bath:0,upper:0,upperHomes:0,aboveStore:0,homesAboveStore:0,
    shower:0,beds:0,kitchens:0,garages:0,checked:0,blocked:0,outOfReach:0}
  for(const base of sector.rooms){
    const key=s.seed+'/'+base.id
    if(!base.fittings||seen.has(key))continue
    seen.add(key)
    stats.buildings++
    if(base.garage)stats.garages++
    const door=sector.doors.find(d=>d.id===base.id)
    for(let level=0;level<(base.stairs?.levels||1);level++){
      const room=level?upperRoom(base,level):base
      const home=room.type==='home'&&!room.store&&!room.hall
      stats.floors++
      if(level){
        stats.upper++
        if(home)stats.upperHomes++
        if(base.store){
          stats.aboveStore++
          if(home)stats.homesAboveStore++
        }
      }
      if(!room.hall){
        const entry=level?room.door:add(room.door,door.out,-.87)
        const grid=walkingGrid(livingSpace(room,room.garage),entry)
        stats.checked++
        if(!grid.walk(room.fittings))stats.blocked++
        for(const f of room.fittings)if(needsApproach(f)&&!grid.approach(f))stats.outOfReach++
      }
      if(!home){
        count(workplaces,room.layout)
        continue
      }
      count(layouts,room.layout)
      count(households,homeStory(room))
      const types=room.fittings.map(f=>f.type)
      stats.homes++
      if(types[0]==='shelf'&&types[1]==='bed'&&types[2]==='kitchen')stats.commonStart++
      if(types.some(t=>/bath|toilet|shower|washbasin|cloakroom/i.test(t)))stats.bath++
      if(types.includes('shower'))stats.shower++
      if(types.includes('bed')||types.includes('cot'))stats.beds++
      if(types.some(t=>['kitchen','kitchenette','sinkUnit'].includes(t)))stats.kitchens++
    }
  }
  stops.push({id,title,seed:s.seed,sector:sector.key,...stats})
}
const totals={}
for(const stop of stops){
  for(const [key,n] of Object.entries(stop))if(typeof n==='number')totals[key]=(totals[key]||0)+n
}
console.log(JSON.stringify({totals,layouts,households,workplaces,stops},null,2))
