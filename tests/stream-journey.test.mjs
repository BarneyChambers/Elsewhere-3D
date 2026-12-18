import assert from 'node:assert/strict'
import test from 'node:test'
import {flat} from './fixture.mjs'
import {SIZE,HALF} from '../src/geo.js'
import {streamJourney,trips} from '../tools/stream-journey.mjs'

function open(i,j){
  const d=flat(i,j)
  d.seafloor=d.heights.map(()=>-14)
  d.shore=new Uint8Array(SIZE*SIZE).fill(1)
  const [x,z]=d.origin
  const box=[x-HALF,z-HALF,x+HALF,z+HALF]
  d.features=[{id:'sea',kind:'area',tags:{water:'sea'},box,
    p:[[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]]}]
  return d
}

test('a delayed tile can hold a speeding hull, then release it without a collision',async()=>{
  const ride=await streamJourney({...trips.sea,p:[0,0]},0,open,9500)
  assert(ride.terrain.waits>0)
  assert(ride.terrain.longestWaitMs<6000)
  assert(ride.travelled>=480&&ride.minIntegrity===100)
  assert.equal(ride.terrain.minMetres,0)
  assert(ride.peakQueued<=2&&ride.peakLoaded<=25)
})

test('boosted flight can outrun the ring, then waits for safe, bounded touchdown',async()=>{
  const ride=await streamJourney(trips.boost,2,(i,j)=>flat(i,j),5000)
  assert(ride.unloadedFrames>0)
  assert(ride.landed&&ride.travelled>=760)
  assert(ride.landingMs>0&&ride.landingMs<6000)
  assert(ride.peakQueued<=2&&ride.peakLoaded<=25)
})

test('ground travel remains on the loaded side of a hole until the worker catches up',async()=>{
  const ride=await streamJourney({...trips.street,p:[0,0],yaw:0},1,(i,j)=>flat(i,j),18500)
  assert.equal(ride.unloadedFrames,0)
  assert(ride.terrain.waits>0)
  assert(ride.travelled>=480&&ride.minIntegrity===100)
  assert(ride.received>0&&ride.terrain.minMetres===0)
})
