import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {sceneFormat} from '../../../../src/scene-report.js'
import {eligibleCaptureRun} from '../owner/eligible.js'
import {receiveCaptureRun} from './receive.js'

function value(source,name) {
  if(!source||typeof source!=='object'||Array.isArray(source))return
  const property=Object.getOwnPropertyDescriptor(source,name)
  if(property?.enumerable&&Object.hasOwn(property,'value'))return property.value
}

// Optional consumer of scene-tools' validated captureScene report. The older
// preview keeps its own export and never implies that a run was committed.
// Only these six identity fields cross the boundary. Player, actor, camera,
// walls and save data do not supply samples or enter a rejection bundle.
export function bindCaptureRun(state,input,context,scene) {
  const check=eligibleCaptureRun(state,input,context)
  if(!check.ok)return check
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,usable:false})})
  if(context.phase!=='commit')return refuse('not_committed','context.phase')
  if(!scene)return refuse('missing_scene','scene')
  if(value(scene,'format')!==sceneFormat)return refuse('version_conflict','scene.format')
  if(value(scene,'generator')!==GENERATOR_ID||input.pair.generator!==GENERATOR_ID)
    return refuse('world_conflict','scene.generator')
  if(value(scene,'seed')!==input.seed)return refuse('world_conflict','scene.seed')
  if(value(scene,'mode')!==input.settings.mode)return refuse('mode_conflict','scene.mode')
  if(value(scene,'source')!==input.pair.game)return refuse('build_conflict','scene.source')
  if(value(scene,'atlas')!==input.pair.atlas)return refuse('build_conflict','scene.atlas')

  // The receiver checks request ID, generation, route and every byte of the
  // owner's calculated answer. Keep its no-op on a delayed acknowledgement.
  return receiveCaptureRun(state,input,context)
}
