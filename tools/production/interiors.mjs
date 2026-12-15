// Reproduce the housing sample for WLD-05, WLD-10 and WLD-11. Read the
// shipped starts and call the same generator that streams in a flight.
import {readFileSync} from 'node:fs'
import {World} from '../../Elsewhere/src/world.js'
import {Land} from '../../src/tiles.js'
import {tile} from '../../src/geo.js'
import {postcards} from '../../src/postcards.js'
import {upperRoom} from '../../src/interior.js'

const lands=new Map(),seen=new Set(),stops=[]
for(const {id,title,shelf} of postcards){
  if(shelf!==2&&shelf!==3)continue
  const s=JSON.parse(readFileSync(new URL('../../assets/postcards/'+id+'.json',import.meta.url)))
  if(!lands.has(s.seed))lands.set(s.seed,new Land(new World(s.seed)))
  const sector=lands.get(s.seed).generate(...s.p.map(tile),0)
  const stats={buildings:0,floors:0,homes:0,commonStart:0,bath:0,upper:0,upperHomes:0,aboveStore:0,homesAboveStore:0}
  for(const base of sector.rooms){
    const key=s.seed+'/'+base.id
    if(!base.fittings||seen.has(key))continue
    seen.add(key)
    stats.buildings++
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
      if(!home)continue
      const types=room.fittings.map(f=>f.type)
      stats.homes++
      if(types[0]==='shelf'&&types[1]==='bed'&&types[2]==='kitchen')stats.commonStart++
      if(types.some(t=>/bath|toilet|shower|washbasin/i.test(t)))stats.bath++
    }
  }
  stops.push({id,title,seed:s.seed,sector:sector.key,...stats})
}
const totals={}
for(const stop of stops){
  for(const [key,n] of Object.entries(stop))if(typeof n==='number')totals[key]=(totals[key]||0)+n
}
console.log(JSON.stringify({totals,stops},null,2))
