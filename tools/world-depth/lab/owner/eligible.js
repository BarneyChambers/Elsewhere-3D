import {schemaCaptureRun} from './schema.js'

// Eligibility is a read-only predicate over one candidate and the host's
// current state. Evaluate every candidate against that same state. Only an
// ok receipt belongs in the set, keyed by its verified runKey. The host
// retains the original command for a separate captureRun commit or retry.
// Never merge a candidate's manifest, grant or saved runs into the host.
function inspection(context) {
  if(context===null || typeof context!=='object' || Array.isArray(context))return context
  const phase=Object.getOwnPropertyDescriptor(context,'phase')
  if(!phase || !phase.enumerable || !Object.hasOwn(phase,'value') || phase.value!=='commit')
    return context

  // Preserve non-data properties for rejection by the schema without reading
  // them. A spread here would invoke accessors and discard hidden fields.
  const descriptors=Object.getOwnPropertyDescriptors(context)
  descriptors.phase.value='inspect'
  return Object.create(Object.getPrototypeOf(context),descriptors)
}

export function eligibleCaptureRun(state,input,context) {
  // The accepted owner checks the entire saved history before exposing an
  // original receipt. It binds the grant, mode, pair, world, route, command,
  // revision, controls, ordered actions and raw counters before admission.
  // Inspect preserves refusal bundles and never reserves capacity or emits.
  return schemaCaptureRun(state,input,inspection(context))
}
