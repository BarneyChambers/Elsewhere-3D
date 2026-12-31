import {receiveSetResidency} from './receive.js'

// Bind the verified resident bundle, even when a newer generation has
// already been requested. The view can disappear independently of collision.
// A replay's historical receipt never chooses a current attachment.
export function bindSetResidency(state, input, context) {
  const result = receiveSetResidency(state, input, context)
  if (!result.ok) return result
  const stream = result.next.stream
  const active = stream?.active
  const bundle = active ? {
    handle: active.handle,
    collision: active.collision,
    view: active.view,
    bounds: active.bounds.slice(),
    bytes: active.bytes,
    epoch: active.epoch,
    lod: active.lod,
    teardown: active.teardown
  } : null
  const bindings = {
    bundle,
    view: bundle?.view ? bundle.handle : null,
    collision: bundle?.collision ?? null,
    frame: stream?.frame ?? false,
    ground: stream?.ground ?? false,
    control: stream?.control ?? false
  }
  return {...result, bindings}
}
