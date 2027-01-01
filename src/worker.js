import {meetingVisit} from './world-depth/activities/episodes/courtyard.js'
import {createWorld} from '../Elsewhere/src/world.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {seedRequest} from './world-depth/start.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {planRoute} from '../Elsewhere/src/routing.js'
import {chooseSpawn,rallyPoint} from './spawn.js'
import {Land,mapRecords,transferList} from './tiles.js'
import {batchSphere,panoramaBlocks,sectorBlocks} from './mesh.js'
import {packSectorObstacles} from './sector-packet.js'
import {lookUpCars} from './classifieds-world.js'
import {lookUpShops} from './directory-world.js'
import {nearestMotor} from './motor-sites.js'
import {findAirfield} from './airfield-plan.js'
import {searchCommands} from './military-search.js'
import {streetFeatures} from './street-lots.js'
import {centerBox,pad} from './geo.js'
import {panorama} from './panorama.js'
import {departures,arrival} from './transit.js'
import {inspect} from './inspection.js'
import {validWorldRequest} from './worker-contract.js'
import {gameFormat,mapChanged,requireGameWorld} from './saves.js'
function packBlocks(mesh,files){
  if(!mesh)return
  const blocks=sectorBlocks(mesh)
  if(blocks){mesh.blocks=blocks;files.push(blocks.buffer)}
}
let land,world,primary=false
self.onmessage=async ({data:q})=>{
  const id=q?.id,start=performance.now()
  let generated
  try{
    if(!validWorldRequest(q))throw Error('Invalid world request.')
    const {op}=q
    let data,files=[],source
    const helper=op==='tile'||op==='survey'
    // A helper can visit several seeds. A live game must change its
    // world explicitly via start. Opening a file is a separate read.
    if(world&&op!=='start'&&op!=='open'&&q.seed!==undefined&&q.seed!==world.seed&&
       (primary||!helper))throw Error('World identity mismatch.')
    if(!world&&q.seed!==undefined&&op!=='start'&&op!=='open'&&!helper){
      world=createWorld(q.seed,{cacheScale:.42})
      land=new Land(world)
    }
    if(op==='start'){
      const {seed,planKey}=seedRequest(q.seed,q.planKey)
      const next=createWorld(seed,{cacheScale:.42})
      if(next.seed!==seed||next.generatorId!==GENERATOR_ID)throw Error('World identity mismatch.')
      const terrain=new Land(next)
      data={...chooseSpawn(next,q.nonce,q.point),seed:next.seed,generator:next.generatorId,planKey}
      world=next
      land=terrain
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
      if(data.soil)files.push(data.soil.buffer)
    }else if(op==='departures'){
      data=departures(world,q.fixture,'worker')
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
      data=land.generate(q.i,q.j,q.detail,q.mode,q.coarse?'coarse':'full',q.mazeNonce)
      generated=performance.now()
      // Avoid scanning the full vertex buffers on the main thread when
      // a new sector arrives in the middle of a drive.
      for(const mesh of [data.base,data.near,data.glass])if(mesh)mesh.sphere=batchSphere(mesh.data,true)
      files=transferList(data)
      packBlocks(data.base,files);packBlocks(data.near,files)
      packSectorObstacles(data,files)
    }else if(op==='near'){
      data=land.generate(q.i,q.j,0,q.mode,'near',q.mazeNonce)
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
    }else if(op==='gathering'){
      data=meetingVisit(land,q.number,q.nonce)
    }else if(op==='districts'){
      source=world
      const {districtDirections}=await import('./world-depth/reg/client/directions.js')
      data=districtDirections(source,q)
    }else if(op==='commands'){
      data=searchCommands(land,q.p)
    }else if(op==='garage'){
      data=nearestMotor(world,q.p,q.excluded)??null
    }else if(op==='route'){
      data=planRoute(world,q.a,q.b,{mode:q.mode,floors:q.floors,upperRoads:q.upperRoads},q.regional?'atlas':'field')
    }else if(op==='save'){
      if(q.progress.seed!==world.seed||q.progress.format!==gameFormat)throw Error('The survivor belongs to a different world.')
      if(mapChanged(q.progress))throw Error('Open a copy on the current map before exporting.')
      // Retain the world that initiated the asynchronous write even if
      // another start completes before the checksum is available.
      source=world
      data=await saveWorld(source,{camera:{x:q.progress.p[0],y:q.progress.p[1],z:17},progress:q.progress,compact:true})
    }else if(op==='open'){
      data=await readWorldSave(q.text)
      requireGameWorld(data)
      if(q.seed!==undefined&&q.seed!==data.seed)throw Error('World identity mismatch.')
      source=data
    }else if(op==='details'){
      data=inspect(world,q.p,land,q.selection)
    }else throw Error('Unknown world request')
    const end=performance.now()
    const cost=[(generated??end)-start,end-(generated??end)]
    source??=world
    const planKey=viewWorldKey(source.seed,source.generatorId)
    if(!helper&&op!=='open')primary=true
    self.postMessage({id,data,generator:GENERATOR_ID,planKey,cost},files)
  }catch(err){self.postMessage({id,error:err.message,trace:err.stack,...(err.view&&{view:err.view})})}
}

