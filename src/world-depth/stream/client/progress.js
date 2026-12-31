import {visibilitySetResidency} from './visibility.js'

function read(value, key) {
  if (value === null || typeof value !== 'object') return undefined
  const d = Object.getOwnPropertyDescriptor(value, key)
  return d?.enumerable && Object.hasOwn(d, 'value') ? d.value : undefined
}

function output(status, display = null, cosmetic = false) {
  return Object.freeze({status, display, cosmetic})
}

function paintDue(paint) {
  const frame = read(paint, 'frame')
  const last = read(paint, 'last')
  return Number.isSafeInteger(frame) && frame >= 0 &&
    (last === null || (Number.isSafeInteger(last) && last >= 0 && frame - last >= 4))
}

// Keep one host-owned dispatch object for the current viewport. Callbacks
// close over that exact request. Replacing it supersedes the earlier work,
// including a retry with the same sector and generation. A stale callback
// never replaces the current display or owns the sender's GPU cleanup.
export function progressSetResidency(state, request, delivery = null, paint = null) {
  if (request === null && delivery === null) return output('idle')
  const access = read(request, 'access')
  const input = read(request, 'input')
  const context = read(request, 'context')
  if (!access || !input || !context || read(access, 'state') !== state ||
      read(access, 'input') !== input || read(context, 'expectedRevision') !== state?.revision ||
      (delivery !== null && read(delivery, 'request') !== request)) return output('superseded')
  if (delivery === null) return output('pending', null, paintDue(paint))

  // The reply is the only peer-supplied value. Leave its body opaque until
  // the receiver validates the schema and compares it to the owner result.
  const reply = read(delivery, 'reply')
  const id = read(reply, 'id')
  const generation = read(reply, 'generation')
  if (Number.isSafeInteger(id) && id !== read(context, 'requestId') ||
      Number.isSafeInteger(generation) && generation !== read(context, 'generation')) {
    return output('superseded')
  }
  const entries = Object.getOwnPropertyDescriptors(context)
  entries.reply = {value:reply, enumerable:true}
  const packet = Object.create(Object.getPrototypeOf(context), entries)
  const display = visibilitySetResidency(state, input, packet, access, read(request, 'reader'))
  // A generation reservation has settled but the corresponding geometry
  // has not arrived. Never let a cosmetic interval delay an actual reply.
  const status = !display.ok ? 'rejected' : display.shared.status === 'pending' ? 'pending' : 'resolved'
  return output(status, display)
}
