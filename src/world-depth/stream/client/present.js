import {receiveSetResidency} from './receive.js'

// The accepted stream owns the requested generation. Its live bundle can
// still belong to an earlier generation while replacement is in flight.
// Keep both sets of geometry so a renderer never moves the old collision
// surface to the new bounds before the bind has actually committed.
function liveBundle(active) {
  if (!active) return null
  return {
    handle: active.handle,
    collision: active.collision,
    view: active.view,
    bounds: active.bounds.slice(),
    bytes: active.bytes,
    epoch: active.epoch,
    lod: active.lod,
    teardown: active.teardown
  }
}

function selection(binding) {
  if (!binding) return null
  return {...binding, at: binding.at.slice()}
}

// A presentation is an inspectable description of desired resources, not
// another effect queue. On a cold load the client can reconstruct both
// bindings from the same bundle. A lost view leaves collision addressable.
// Only the owner's ordered, keyed events authorize disposal or acquisition.
function describe(state, sector) {
  const stream = state.stream
  const bundle = liveBundle(stream?.active)
  const view = bundle?.view ? bundle.handle : null
  const collision = bundle?.collision ?? null
  const frame = stream?.frame ?? false
  const ground = stream?.ground ?? false
  const control = Boolean(stream?.control && view !== null && collision !== null && frame && ground)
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
  const result = receiveSetResidency(state, input, context)
  if (!result.ok) return result
  return {...result, presentation: describe(result.next, input.sector)}
}
