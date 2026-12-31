import { receiveValidateRecipe } from './receive.js'

// PACK is an offline inspection. A successful inspection makes source data
// available to tooling without installing a package or opening a device.
const copy = value => JSON.parse(JSON.stringify(value))

function assetView(entry, source) {
  const { id, kind, owner, licence, uses, lifetime, proxy, bytes, dependencies, exclusions } = entry
  const asset = {
    id, kind, owner, licence, uses, lifetime, proxy, bytes, dependencies, exclusions,
    data: source.bytes.slice()
  }
  if (kind === 'mesh') {
    asset.unit = entry.unit
    asset.collision = entry.collision
    asset.anchors = entry.anchors
    asset.triangles = entry.triangles
    asset.bounds = entry.bounds
    if (Object.hasOwn(entry, 'label')) asset.label = entry.label
  } else if (kind === 'image') {
    asset.width = entry.width
    asset.height = entry.height
  } else {
    asset.frames = entry.frames
    asset.channels = entry.channels
    asset.rate = entry.rate
  }
  return asset
}

function manifest(receipt, resources) {
  const byId = Object.create(null)
  for (const source of resources) byId[source.id] = source
  const assets = []
  const removal = { voice: [], scene: [], package: [] }
  // The reader has already reconstructed the dependency closure, permissions,
  // byte counts, per-kind lifetimes, LOD bounds and development proxy policy.
  // Only that closure can contribute bytes or removal instructions.
  for (const entry of receipt.inventory) {
    assets.push(assetView(entry, byId[entry.id]))
    removal[entry.lifetime].push(entry.id)
  }
  const fallback = receipt.fallback
  const label = receipt.texts.find(row => row.key === fallback.label)
  return {
    planKey: receipt.planKey,
    recipe: receipt.recipe,
    source: receipt.source,
    licence: receipt.licence,
    build: receipt.build,
    status: 'validated',
    available: assets.map(asset => asset.id),
    metres: receipt.metres,
    bounds: receipt.bounds,
    fallback: { id: fallback.id, label: fallback.label, text: label.value },
    texts: receipt.texts,
    anchors: receipt.anchors,
    roles: receipt.roles,
    previews: receipt.previews,
    assets,
    bytes: receipt.bytes,
    removal
  }
}

/**
 * Present the original local request and its untrusted validateRecipe reply.
 * next remains the caller's previously committed save. The receipt describes
 * available offline variants and their release boundaries, never live handles.
 * A refusal exposes only the reader's diagnostic and unchanged state.
 */
export function presentValidateRecipe(state, input, context, reply) {
  const result = receiveValidateRecipe(state, input, context, reply)
  if (!result.ok) return result
  return {
    ok: true,
    next: copy(result.next),
    events: [],
    reason: null,
    receipt: manifest(result.receipt, context.resources)
  }
}
