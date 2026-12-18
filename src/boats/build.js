import {BoatMesh} from './mesh.js'
import {boatFinish} from './finish.js'
import {hull} from './hull.js'
import {cockpit} from './cockpit.js'
import {propulsion} from './propulsion.js'
import {fittings} from './fittings.js'
import {rigging} from './rigging.js'
import {workingDeck} from './working.js'
import {leisureDeck} from './leisure.js'
import {racingDeck} from './racing.js'
import {trim} from './trim.js'
export {poseBoat,disposeBoat} from './mesh.js'

// A game View lends its shared opaque and safety-glass shaders. Without
// a View, the same geometry uses exportable vertex-colour PBR materials.
export function buildBoat(plan,lod=0,view){
  const model=new BoatMesh(plan,lod,view)
  const paint=boatFinish(plan)
  hull(model,paint)
  cockpit(model,paint)
  propulsion(model,paint)
  fittings(model,paint)
  rigging(model,paint)
  workingDeck(model,paint)
  leisureDeck(model,paint)
  racingDeck(model,paint)
  trim(model,paint)
  return model.finish()
}
