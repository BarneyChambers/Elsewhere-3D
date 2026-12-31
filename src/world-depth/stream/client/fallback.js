import {releaseSetResidency} from './release.js'

// The budget belongs to this viewport, never to the six-field request,
// transport reply, or journal. A missing budget keeps the full report.
// Pass the original descriptors through to the receiver without reading
// untrusted properties or converting an inherited envelope to a record.
const plain = Object.getPrototypeOf({})

function settings(context) {
  if (!context || typeof context !== 'object' || !Object.hasOwn(context, 'budgetBytes')) {
    return {request: context, budget: null}
  }
  const base = Object.getPrototypeOf(context)
  if (base !== plain && base !== null) return {request: context, budget: null}
  const entries = Object.getOwnPropertyDescriptors(context)
  const budget = entries.budgetBytes
  if (!budget.enumerable || !Object.hasOwn(budget, 'value') ||
      !Number.isInteger(budget.value) || budget.value < 0 || budget.value > 4294967295) {
    return null
  }
  delete entries.budgetBytes
  return {request: Object.create(base, entries), budget: budget.value}
}

// Version one condensed reports omit repeated field names. The layout is
// fixed, including null slots. Both forms reference the same detached
// presentation and sync data. Neither allocates a second resource bundle.
// The requested extent and pending generation can differ from the actual
// live bundle. Reconstruct the view and collision from the latter only.
function details(p, sync, condensed) {
  if (condensed) {
    return [
      p.sector, p.epoch, p.bounds, p.lod, p.near,
      p.consumers, p.interactions, p.approaches, p.binding, p.bundle,
      sync.view, sync.collision, sync.frame, sync.ground, sync.pending, p.visit
    ]
  }
  return {
    sector: p.sector,
    epoch: p.epoch,
    bounds: p.bounds,
    lod: p.lod,
    near: p.near,
    consumers: p.consumers,
    interactions: p.interactions,
    approaches: p.approaches,
    binding: p.binding,
    bundle: p.bundle,
    view: sync.view,
    collision: sync.collision,
    frame: sync.frame,
    ground: sync.ground,
    pending: sync.pending,
    visit: p.visit
  }
}

// The owner remains authoritative for event ordering, counters and retry
// receipts. Use current residency even on a historical acknowledgement.
// A complete frame from a previous viewport cannot grant fresh control.
export function fallbackSetResidency(state, input, context) {
  const options = settings(context)
  if (!options) {
    return {
      ok: false, next: state, events: [], reason: 'invalid_budget',
      receipt: {field: 'context.budgetBytes'}
    }
  }
  const result = releaseSetResidency(state, input, options.request)
  if (!result.ok) return result
  const {presentation: p, sync} = result
  const condensed = options.budget !== null && p.cacheBytes >= options.budget
  const fallback = {
    schema: 1,
    tier: condensed ? 'condensed' : 'full',
    source: p.binding?.source ?? p.binding?.entity ?? p.bundle?.handle ?? null,
    control: sync.control,
    details: details(p, sync, condensed)
  }
  return {...result, fallback}
}
