import {admitSeed} from '../../Elsewhere/src/world-depth/admit.js'
import {compileWorld} from '../../Elsewhere/src/world-depth/index.js'
import {viewWorldKey} from '../../Elsewhere/app/view-link.js'
import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {runId} from '../saves.js'

// A label for the ordinary seed field. It carries no location, mode or rewards.
export const showcaseSeed = 'Estuary'

function refuse(code,field){
  const problem=Error(code)
  problem.code=code
  problem.field=field
  throw problem
}

// The atlas owns admission and world identity. A transport can provide an
// expected key, but it cannot choose a different seed or generator.
export function seedRequest(text,expected){
  let seed
  try{seed=admitSeed(text)}catch{refuse('invalid_seed','seed')}
  const planKey=viewWorldKey(seed)
  if(expected!==undefined&&expected!==planKey)refuse('world_mismatch','planKey')
  return Object.freeze({seed,planKey})
}

// Keyboard and example controls submit the same read of the visible field.
// If a control normalises a code unit, restore the previous text and stop.
export function submitSeed(field,begin,example){
  if(!field||typeof begin!=='function')refuse('invalid_entry','field')
  if(example!==undefined){
    const {seed}=seedRequest(example)
    const previous=field.value
    field.value=seed
    if(field.value!==seed){
      field.value=previous
      refuse('invalid_entry','field.value')
    }
  }
  return begin(seedRequest(field.value))
}

// A placement provider belongs to the world owner. Never accept its rows
// from a button, URL, private-room message or a saved progress record.
export function compileStart(request,world,session){
  if(!request||typeof request!=='object'||!Object.hasOwn(request,'seed')||
    !Object.hasOwn(request,'planKey')||Object.keys(request).length!==2)
    refuse('invalid_entry','request')
  const {seed,planKey}=seedRequest(request.seed)
  if(planKey!==request.planKey)refuse('world_mismatch','planKey')
  if(world?.seed!==seed)refuse('world_mismatch','world.seed')
  if(world.generatorId!==GENERATOR_ID)refuse('world_mismatch','generatorId')
  const plan=compileWorld(world)
  if(plan.key!==planKey)refuse('world_mismatch','plan.key')

  // Select the progress owner only after every role and return is present.
  // Reuse the save owner's tuple so another mode or a copied slot stays apart.
  const {mode,nonce,slot}=session||{}
  if(session?.seed!==seed)refuse('world_mismatch','session.seed')
  if(!['explore','survival','horde'].includes(mode))refuse('mode_conflict','session.mode')
  if(!Number.isSafeInteger(nonce)||nonce<0)refuse('invalid_entry','session.nonce')
  if(slot!==undefined&&(typeof slot!=='string'||!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(slot)))
    refuse('invalid_entry','session.slot')
  const progress=Object.freeze({planKey:plan.key,mode,run:runId({seed,mode,nonce,slot})})
  return Object.freeze({plan,progress})
}
