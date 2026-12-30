import {schemaCaptureRun} from './schema.js'

// A single call validates the current manifest, grant and full history
// before building the next version. The storage owner swaps the whole result
// in one transaction. It can drop an unpublished result and replay the same
// command, including after a lost acknowledgement. Never reissue its event.
export function commitCaptureRun(state,input,context) {
  const result=schemaCaptureRun(state,input,context)
  const events=Object.freeze(result.events)
  if(!result.ok||result.next===state)return Object.freeze({...result,events})
  const {next}=result
  // The verified, frozen row is the publication boundary. Expose the receipt
  // actually installed with its command, without a second mutable copy.
  const receipt=next.runs.at(-1).receipt
  return Object.freeze({ok:true,next,events,reason:null,receipt})
}
