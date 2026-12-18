import {PerspectiveCamera} from 'three'
import {createWorld} from '../Elsewhere/src/world.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {sceneProbe} from '../src/scene-report.js'
import {readScene} from './scene-validation.mjs'

// A replay is paused at the captured state. It does not advance a survivor,
// run the AI again or use a newly chosen spawn for the same seed.
export function replayCamera(c){
  const camera=new PerspectiveCamera(c.fov,c.aspect,c.near,c.far)
  camera.zoom=c.zoom
  camera.position.fromArray(c.position)
  camera.quaternion.fromArray(c.rotation)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return {cam:camera,origin:c.origin.slice()}
}

export function compareProbes(report,space){
  const mismatches=[]
  for(const expected of report.probes){
    const actual=sceneProbe(space,expected.p,report.player.y)
    const changed=['surface','floor','wet','blocked'].filter(k=>expected[k]!==actual?.[k])
    if(changed.length)mismatches.push({expected,actual,changed})
  }
  return mismatches
}

export function replayScene(json,source=createWorld,createLand=w=>new Land(w)){
  const report=readScene(json)
  const world=source(report.seed,{cacheScale:.42})
  if(world.generatorId!==report.generator||world.seed!==report.seed)
    throw Error('Seed or generator mismatch while recreating the world')
  const land=createLand(world)
  const phases=new Map(report.doors.map(d=>[d.id,d.phase]))
  const space=new Space(report.clock,(id,open)=>phases.get(id)??Number(open))
  for(const d of report.doors)if(d.open)space.open.add(d.id)
  for(const [i,j] of report.tiles){
    const tile=land.generate(i,j,0,report.mode,'full')
    delete tile.base
    delete tile.near
    delete tile.glass
    space.add(tile)
  }
  // Dynamic faces are preserved at their captured endpoints. Putting the
  // copies into the query grid also lets the normal contact probe see them.
  space.index({key:'snapshot',cells:new Set(),doors:[]},structuredClone(report.moving))
  const view=replayCamera(report.camera)
  return {identity:worldIdentity(report),report,world,space,view,mismatches:compareProbes(report,space)}
}
