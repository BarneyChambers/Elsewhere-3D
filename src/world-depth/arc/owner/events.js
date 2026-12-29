import {orderMoveChapter} from './order.js'

// The contract emits a decisive action followed by its dependent effects.
// A feed consumer advances once per household revision. Keep the original
// action ID and every dependent effect ID so the host can publish the whole
// transaction atomically and retain its existing delivery keys.
function committedFacts(events) {
  if(events.length<2)return events
  const [action,...effects]=events
  const fact=Object.freeze({...action,related:Object.freeze(effects)})
  return Object.freeze([fact])
}

/**
 * Project only the selected command. The ordered owner validates the complete
 * envelope and reconstructs saved history before issuing any effects. Its
 * receipt and next snapshot remain authoritative, including when an alternative
 * wins or a historical command is acknowledged after a later chapter cut.
 *
 * Inspections can describe a future revision. Only a changed snapshot with
 * actual contract effects represents a new fact. Never infer a grant from an
 * action name, a receipt, an issue tick or a difference in clock position.
 */
export function eventsMoveChapter(state,input,context,order) {
  const result=orderMoveChapter(state,input,context,order)
  if(!result.ok||result.next===state||!result.events.length)return result
  const events=committedFacts(result.events)
  return events===result.events?result:Object.freeze({...result,events})
}

Object.defineProperty(eventsMoveChapter,'graph',{
  value:orderMoveChapter.graph,enumerable:true
})
