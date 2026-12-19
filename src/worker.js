import {createWorld} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {route} from '../Elsewhere/src/path.js'
import {planIndoor} from '../Elsewhere/src/indoor.js'
import {planJourney} from '../Elsewhere/src/passenger-services.js'
import {parkingJourney} from '../Elsewhere/src/cycle-parking.js'
import {chooseSpawn,rallyPoint} from './spawn.js'
import {Land,mapRecords,transferList} from './tiles.js'
import {batchSphere,panoramaBlocks,sectorBlocks} from './mesh.js'
import {packSectorObstacles} from './sector-packet.js'
import {lookUpCars} from './classifieds-world.js'
import {lookUpShops} from './directory-world.js'
import {nearestMotor} from './motor-sites.js'
import {findAirfield} from './airfield-plan.js'
import {streetFeatures} from './street-lots.js'
import {centerBox,dist,pad} from './geo.js'
import {panorama} from './panorama.js'
import {departures,arrival} from './transit.js'
import {inspect} from './inspection.js'
import {validWorldRequest} from './worker-contract.js'
import {gameFormat,mapChanged} from './saves.js'
function packBlocks(mesh,files){
  if(!mesh)return
  const blocks=sectorBlocks(mesh)
  if(blocks){mesh.blocks=blocks;files.push(blocks.buffer)}
}
let land,world
self.onmessage=async ({data:q})=>{
  const id=q?.id,start=performance.now()
  let generated
  try{
    if(!validWorldRequest(q))throw Error('Invalid world request.')
    const {op}=q
    let data,files=[]
    if(!world&&q.seed!==undefined&&op!=='start'&&op!=='survey'&&op!=='tile'){
      world=createWorld(q.seed,{cacheScale:.42})
      land=new Land(world)
    }
    if(op==='start'){
      world=createWorld(q.seed,{cacheScale:.42})
      land=new Land(world)
      data={...chooseSpawn(world,q.nonce,q.point),seed:world.seed,generator:world.generatorId}
    }else if(op==='rally'){
      data=rallyPoint(world,q.nonce,q.point,q.attempt)
    }else if(op==='panorama'||op==='survey'){
      if(op==='survey'&&(!world||world.seed!==q.seed)){
        world=createWorld(q.seed,{cacheScale:.26})
        land=new Land(world)
      }
      data=panorama(land,q.origin,q.res,q.moved)
      files=[data.position.buffer,data.colour.buffer,data.indices.buffer,data.slope.buffer]
      const blocks=panoramaBlocks(data)
      if(blocks){data.blocks=blocks;files.push(blocks.buffer)}
      if(data.sheet)files.push(data.sheet)
    }else if(op==='departures'){
      data=departures(world,q.fixture)
    }else if(op==='board'){
      const point=arrival(world,q.trip)
      data=chooseSpawn(world,q.nonce,point)
      if(q.trip.ride){
        const station=world.query(centerBox(point,7),19).find(f=>f.id===q.trip.id&&f.isle?.role==='station')
        if(station)data.landing=station.structure.start
      }
    }else if(op==='tile'){
      // Startup helpers only build geometry. They never choose a spawn,
      // alter a save, or retain an independent game state.
      if(q.seed!==undefined&&(!world||world.seed!==q.seed)){
        world=createWorld(q.seed,{cacheScale:.21})
        land=new Land(world)
      }
      data=land.generate(q.i,q.j,q.detail,q.mode,q.coarse?'coarse':'full')
      generated=performance.now()
      // Avoid scanning the full vertex buffers on the main thread when
      // a new sector arrives in the middle of a drive.
      for(const mesh of [data.base,data.near,data.glass])if(mesh)mesh.sphere=batchSphere(mesh.data,true)
      files=transferList(data)
      packBlocks(data.base,files);packBlocks(data.near,files)
      packSectorObstacles(data,files)
    }else if(op==='near'){
      data=land.generate(q.i,q.j,0,q.mode,'near')
      generated=performance.now()
      data.sphere=batchSphere(data.data,true)
      files=[data.data.buffer,data.indices.buffer]
      packBlocks(data,files)
    }else if(op==='field'){
      data=mapRecords(streetFeatures(world,pad(q.box,64)),q.box)
    }else if(op==='classifieds'){
      data=lookUpCars(world,q.p)
    }else if(op==='directory'){
      data=lookUpShops(world,q.p)
    }else if(op==='airport'){
      data=findAirfield(world,q.p,q.terminal,q.departed)??null
    }else if(op==='garage'){
      data=nearestMotor(world,q.p)??null
    }else if(op==='route'){
      if(q.floors){
        if(dist(q.a,q.b)>1200)throw Error('Choose public passages within 1.2 km.')
        data=planIndoor(world,q.a,q.b,{mode:q.mode,...q.floors})
      }else if(q.mode==='park'){
        data=parkingJourney(world,q.a,q.b,{maxSnap:160})
      }else if(['transit','stepTransit','parkTransit','stepParkTransit'].includes(q.mode)){
        const parkBike=q.mode==='parkTransit'||q.mode==='stepParkTransit'
        data=planJourney(world,q.a,q.b,{access:q.mode.startsWith('step')?'wheelchair':'walk',maxSnap:160,parkBike})
      }else{
        if(dist(q.a,q.b)>6200)throw Error('For longer journeys, plan a route in World Atlas.')
        data=route(world,q.a,q.b,{mode:q.mode||'walk',buffer:500,maxSnap:160,roadbook:q.mode==='drive'})
      }
    }else if(op==='save'){
      if(q.progress.seed!==world.seed||q.progress.format!==gameFormat)throw Error('The survivor belongs to a different world.')
      if(mapChanged(q.progress))throw Error('Open a copy on the current map before exporting.')
      data=await saveWorld(world,{camera:{x:q.progress.p[0],y:q.progress.p[1],z:17},progress:q.progress,compact:true})
    }else if(op==='open'){
      data=await readWorldSave(q.text)
    }else if(op==='details'){
      data=inspect(world,q.p)
    }else throw Error('Unknown world request')
    const end=performance.now()
    const cost=[(generated??end)-start,end-(generated??end)]
    self.postMessage({id,data,generator:GENERATOR_ID,cost},files)
  }catch(err){self.postMessage({id,error:err.message,trace:err.stack})}
}

