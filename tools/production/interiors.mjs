// Reproduce the interior sample for WLD-05, WLD-10 and WLD-11. Read the
// shipped starts and call the same generator that streams in a flight.
import {readFileSync} from 'node:fs'
import {World} from '../../Elsewhere/src/world.js'
import {Land} from '../../src/tiles.js'
import {tile,add,SIZE} from '../../src/geo.js'
import {postcards} from '../../src/postcards.js'
import {Game} from '../../src/game.js'
import {checkControls} from './indoor-controls.mjs'

import {homeStory} from '../../src/places.js'
import {walkingGrid,needsApproach} from '../../src/floor-space.js'
import {livingSpace} from '../../src/garage-space.js'

const layouts={},households={},workplaces={},extensions={}
const count=(group,key)=>{group[key]=(group[key]||0)+1}
const lands=new Map(),seen=new Set(),stops=[]
const controls={checks:{},errors:[]}
for(const {id,title,shelf} of postcards){
  if(shelf!==2&&shelf!==3)continue
  const s=JSON.parse(readFileSync(new URL('../../assets/postcards/'+id+'.json',import.meta.url)))
  if(!lands.has(s.seed))lands.set(s.seed,new Land(new World(s.seed)))
  const sector=lands.get(s.seed).generate(...s.p.map(tile),0)
  const game=new Game(s,{mode:'explore',nonce:s.nonce})
  game.integrate(sector)
  const stats={buildings:0,floors:0,homes:0,commonStart:0,bath:0,upper:0,upperHomes:0,aboveStore:0,homesAboveStore:0,
    shower:0,beds:0,kitchens:0,garages:0,checked:0,blocked:0,outOfReach:0,
    halls:0,wings:0,studios:0,apartments:0,divided:0,privateDoors:0,blockedPrivateDoors:0,workFloors:0,fittedWorkFloors:0,workDoorways:0,blockedWorkDoorways:0,
    unlitWorkFloors:0,missingSwitches:0,unreachableSwitches:0}
  for(const base of sector.rooms){
    const key=s.seed+'/'+base.id
    if(!base.fittings||seen.has(key))continue
    seen.add(key)
    stats.buildings++
    if(base.garage)stats.garages++
    // A sector owns a complete building even when the return wall is
    // over a streaming boundary. A diagonal entrance can cross the
    // fourth sector of a junction without a building vertex in it.
    const [west,north,east,south]=base.box.map(tile)
    for(let x=west;x<=east;x++)for(let z=north;z<=south;z++)
      if(!game.space.get([x*SIZE,z*SIZE]))game.integrate(lands.get(s.seed).generate(x,z,0))
    const door=sector.doors.find(d=>d.id===base.id)
    for(let level=0;level<(base.stairs?.levels||1);level++){
      const room=game.space.level(base,level)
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
      if(room.hall)stats.halls++
      else{
        const entry=level?room.door:add(room.door,door.out,-.87)
        const grid=walkingGrid(livingSpace(room,room.garage),entry)
        stats.checked++
        if(!grid.walk(room.fittings))stats.blocked++
        checkControls(game,room,level?room:sector,grid,controls,id)
        for(const f of room.fittings)if(needsApproach(f)&&!grid.approach(f))stats.outOfReach++
        if(home)for(const z of room.zones||[]){
          if(z.wing){
            stats.wings++
            count(extensions,z.role)
            if(z.role==='studioApartment')stats.studios++
            if(z.role==='apartment')stats.apartments++
            if(z.letter==='A')stats.divided++
          }
          if(!z.wing&&!z.unit)continue
          stats.privateDoors++
          if(!z.door||!grid.approach({p:z.door,u:z.gate||z.u,w:z.opening,d:.105,entrance:z.door}))stats.blockedPrivateDoors++
        }
        if(!home){
          stats.workFloors++
          if((room.workplace||room.office)&&room.zones?.length)stats.fittedWorkFloors++
          if(!room.luminaires?.length)stats.unlitWorkFloors++
          if(!room.switch)stats.missingSwitches++
          else if(!grid.approach(room.switch))stats.unreachableSwitches++
          for(const z of room.zones||[])if(z.door){
            stats.workDoorways++
            if(!grid.approach({p:z.door,u:z.u,w:z.opening,d:.105,entrance:z.door}))stats.blockedWorkDoorways++
          }
        }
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
      if(types.includes('shower')||room.fittings?.some(f=>f.shower))stats.shower++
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
console.log(JSON.stringify({totals,controls,layouts,households,extensions,workplaces,stops},null,2))
if(controls.errors.length||totals.homes!==totals.beds||totals.homes!==totals.bath||totals.homes!==totals.kitchens||
   totals.blocked||totals.outOfReach||totals.fittedWorkFloors!==totals.workFloors||
   totals.blockedPrivateDoors||totals.blockedWorkDoorways||totals.unlitWorkFloors||totals.missingSwitches||totals.unreachableSwitches)process.exitCode=1
