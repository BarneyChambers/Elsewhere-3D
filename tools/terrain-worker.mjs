import {parentPort,workerData} from 'node:worker_threads'
import {createWorld} from '../Elsewhere/src/world.js'
import {chooseSpawn} from '../src/spawn.js'
import {districtDirections} from '../src/world-depth/reg/client/directions.js'
import {Land} from '../src/tiles.js'
import {packSectorObstacles} from '../src/sector-packet.js'
import {departures,arrival} from '../src/transit.js'
import {centerBox} from '../src/geo.js'
import {validWorldRequest} from '../src/worker-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {seedRequest} from '../src/world-depth/start.js'

// One atlas per active room. The simulation never waits synchronously for a
// zoom-19 query. Reuse generated sectors when both survivors visit the same
// neighbourhood, without sharing mutable door, obstacle or spawn records.
if(workerData.generator!==undefined&&workerData.generator!==GENERATOR_ID)throw Error('Terrain world mismatch.')
const {seed,planKey}=seedRequest(workerData.seed,workerData.planKey)
const {nonce,mode}=workerData
const atlas=createWorld(seed,{cacheScale:.21})
if(atlas.seed!==seed||atlas.generatorId!==GENERATOR_ID)throw Error('Terrain world mismatch.')
const land=new Land(atlas)
const recent=new Map()
function sector(i,j){
  const key=i+':'+j
  let data=recent.get(key)
  if(data)recent.delete(key)
  else{
    data=land.generate(i,j,0,mode,'full',nonce)
    // Preserve road cover, the surveyed collision geometry, hydrology,
    // fixtures, wildlife habitat and all other data used by Game.
    for(const field of ['base','near','glass','mask'])delete data[field]
    packSectorObstacles(data,[])
    if(recent.size>=9)recent.delete(recent.keys().next().value)
  }
  recent.set(key,data)
  return data
}

function destination({fixture,ticket}){
  const trip=departures(atlas,fixture,'host').trips.find(t=>t.id===ticket.id&&t.line===ticket.line)
  if(!trip)return null
  const p=arrival(atlas,trip)
  const start=chooseSpawn(atlas,nonce,p)
  if(trip.ride){
    const station=atlas.query(centerBox(p,7),19).find(f=>f.id===trip.id&&f.isle?.role==='station')
    if(station)start.landing=station.structure.start
  }
  return {...start,trip}
}

parentPort.on('message',request=>{
  const id=request?.id
  try{
    if(!validWorldRequest(request,true))throw Error('Invalid terrain request.')
    if(request.seed!==undefined&&request.seed!==seed||
       request.planKey!==undefined&&request.planKey!==planKey)throw Error('Terrain world mismatch.')
    const {op,point,i,j}=request
    const data=op==='districts'?districtDirections(atlas,request,'host')
      :op==='start'?{...chooseSpawn(atlas,nonce,point),seed}:op==='board'?destination(request):sector(i,j)
    // postMessage clones even on the first visit so later requests always
    // receive an untouched sector, never a transferred, detached buffer.
    // Preserve the original envelope for unkeyed diagnostic clients.
    const world=request.planKey!==undefined||workerData.planKey!==undefined?{seed,planKey}:{}
    parentPort.postMessage({id,data,generator:GENERATOR_ID,...world})
  }catch(error){parentPort.postMessage({id,error:error.message,...(error.view&&{view:error.view})})}
})
