import {bindSetResidency} from './bind.js'

function selection(binding) {
  if (!binding) return null
  return {...binding, at: binding.at.slice()}
}

// A presentation is an inspectable description of desired resources, not
// another effect queue. On a cold load the client can reconstruct both
// bindings from the same bundle. A lost view leaves collision addressable.
// Only the owner's ordered, keyed events authorize disposal or acquisition.
function describe(state, sector, bindings) {
  const stream = state.stream
  const {bundle, view, collision, frame, ground, control} = bindings
  return {
    schema: 1,
    planKey: state.planKey,
    revision: state.revision,
    units: {sector: 'index', bounds: 'm [west,north,east,south]', at: 'm [east,up,south]', cache: 'bytes'},
    sector: (stream?.sector ?? sector).slice(),
    epoch: stream?.epoch ?? null,
    bounds: stream ? stream.bounds.slice() : null,
    lod: stream?.lod ?? null,
    bytes: stream?.bytes ?? 0,
    status: stream?.status ?? 'absent',
    near: stream?.near ?? false,
    consumers: stream ? stream.consumers.slice() : [],
    interactions: stream ? stream.interactions.slice() : [],
    approaches: stream ? stream.approaches.slice() : [],
    binding: selection(stream?.binding),
    bundle,
    view,
    collision,
    frame,
    ground,
    control,
    resources: stream?.resources ?? 0,
    cacheBytes: stream?.cacheBytes ?? 0,
    visit: stream ? {...stream.visit} : null
  }
}

// Use the same host-owned state, six-field input and reply envelope as B01.
// A refusal leaves the installed presentation alone. In particular, a
// rejected fresh handle belongs only to the sender's discard list. On an
// accepted retry the receipt can be historical, so always project next.
export function presentSetResidency(state, input, context) {
  const {bindings, ...result} = bindSetResidency(state, input, context)
  if (!result.ok) return result
  return {...result, presentation: describe(result.next, input.sector, bindings)}
}
