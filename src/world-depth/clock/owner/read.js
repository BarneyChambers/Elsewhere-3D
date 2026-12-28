import {schemaAdvanceCalendar} from './schema.js'

/**
 * Read an authenticated calendar request without publishing its proposal.
 * Keep the original record intact until the contract has checked its shape,
 * command binding, saved receipts and admitted clock. Only the six input
 * values cross the read boundary. The contract supplies a detached receipt.
 * A refusal retains the original state and previous receipt verbatim.
 */
export function readAdvanceCalendar(state,input,context) {
  const result=schemaAdvanceCalendar(state,input,context)
  if(!result.ok)return result
  const {tick,gameMs,phase,mode,paused}=input
  const events=Object.freeze([...result.receipt.eventIds])
  const record=Object.freeze({tick,gameMs,phase,mode,events,paused})
  return {ok:true,input:record,events:[],reason:null,receipt:result.receipt}
}
