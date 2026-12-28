import {schemaAdvanceCalendar} from './schema.js'

/**
 * Resolve one command against the authenticated calendar snapshot. Keep the
 * exact input and context so that validation, retained clocks, pending pages
 * and hot or archived retries have the same receipts as advanceCalendar.
 * Only the host publishes a successful commit proposal.
 */
export function eligibleAdvanceCalendar(state,input,context) {
  return schemaAdvanceCalendar(state,input,context)
}

/**
 * Inspect competing host records for the same payload against one snapshot.
 * Each record is a complete inspection context, including its own binding and
 * command. Never copy authority or a world key from a neighbouring record.
 * A receipt for an already published revision is a retry, not new work.
 * Keep the first eligible occurrence of each command in encounter order.
 * Deadline order and bounded settlement belong to the calendar contract.
 */
eligibleAdvanceCalendar.select=function select(state,input,contexts) {
  if(!Array.isArray(contexts))return []
  const eligible=[]
  for(let i=0;i<contexts.length;i++){
    const slot=Object.getOwnPropertyDescriptor(contexts,i)
    if(!slot?.enumerable||!Object.hasOwn(slot,'value'))continue
    const context=slot.value
    if(!context||typeof context!=='object')continue
    const phase=Object.getOwnPropertyDescriptor(context,'phase')
    if(!phase?.enumerable||phase.value!=='inspect')continue
    const result=eligibleAdvanceCalendar(state,input,context)
    if(!result.ok)continue
    const receipt=result.receipt
    if(BigInt(receipt.revision)<=BigInt(state.revision))continue
    if(eligible.some(row=>row.commandId===receipt.commandId))continue
    eligible.push(receipt)
  }
  return eligible
}
