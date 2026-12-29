// LIFE owns the routine projection. The host publishes next and its event together.
// All input fields are required and non-null. IDs are exact nonempty strings.
// resident is the resolved entity. home is its permanent residence. shift is a
// half-open local window {start,end} in integer ms from midnight, end <= one day.
// purpose is work or visit. destination is the requested activity site. route
// lists reversible walking edge IDs in outbound order. fallback is a public
// refuge at the same arrival node, accessible without crossing another edge.
// CLOCK supplies absolute nonnegative gameMs. ID supplies the world binding.
// The host supplies current places, edge legality and per-tier resident limits.
const day = 86400000
const integer = n => Number.isSafeInteger(n) && n >= 0
const id = s => typeof s === 'string' && s.length > 0 && s.trim() === s && !/[\r\n]/.test(s)
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const exact = (x, keys) => object(x) && Object.keys(x).length === keys.length && keys.every(k => Object.hasOwn(x, k))
const copy = x => JSON.parse(JSON.stringify(x))
const tiers = ['near', 'far']
const fields = ['resident', 'home', 'shift', 'purpose', 'destination', 'route', 'fallback']

function validWorld(key) {
  if (!id(key)) return false
  try {
    const [generator, seed] = JSON.parse(key)
    return typeof generator === 'string' && /^[a-f0-9]{64}$/.test(generator) && id(seed) && seed.length <= 80 &&
      key === JSON.stringify([generator, seed, 'world', 1])
  } catch {
    return false
  }
}

function unique(rows, key, valid) {
  if (!Array.isArray(rows)) return false
  const seen = new Set()
  for (const row of rows) {
    if (!object(row) || !id(row[key]) || seen.has(row[key]) || !valid(row)) return false
    seen.add(row[key])
  }
  return true
}

function inputError(input) {
  if (!object(input)) return ['invalid_input', 'input']
  for (const key of ['resident', 'home', 'destination', 'fallback']) {
    if (!id(input[key])) return ['invalid_id', 'input.' + key]
  }
  if (!['work', 'visit'].includes(input.purpose)) return ['invalid_purpose', 'input.purpose']
  const { shift, route } = input
  if (!exact(shift, ['start', 'end'])) return ['invalid_window', 'input.shift']
  if (!integer(shift.start) || shift.start >= day) return ['invalid_window', 'input.shift.start']
  if (!integer(shift.end) || shift.end <= shift.start || shift.end > day) return ['invalid_window', 'input.shift.end']
  if (!Array.isArray(route) || !route.length || route.length > 256) return ['invalid_route', 'input.route']
  const seen = new Set()
  for (let i = 0; i < route.length; i++) {
    if (!id(route[i]) || seen.has(route[i])) return ['invalid_edge', `input.route[${i}]`]
    seen.add(route[i])
  }
  if (input.home === input.destination) return ['invalid_destination', 'input.destination']
  if ([input.home, input.destination].includes(input.fallback)) return ['invalid_fallback', 'input.fallback']
  if (!exact(input, fields)) return ['invalid_input', 'input']
  return null
}

function intent(input) {
  const { resident, home, shift, purpose, destination, route, fallback } = input
  return JSON.stringify([resident, home, shift.start, shift.end, purpose, destination, route, fallback])
}

function validPerson(p) {
  return [p.role, p.home, p.occupation, p.wardrobe, p.socialRole].every(id) &&
    typeof p.dependent === 'boolean' && Array.isArray(p.memory) && Array.from(p.memory).every(id)
}

function validPlace(p) {
  return [p.node, p.occupation, p.door, p.socket].every(id) && ['left', 'right'].includes(p.side) &&
    ['home', 'work', 'social', 'public'].includes(p.kind) &&
    [p.open, p.legal, p.usable].every(v => typeof v === 'boolean')
}

function validEdge(e) {
  return id(e.from) && id(e.to) && e.from !== e.to && integer(e.ms) && e.ms > 0 && e.ms <= day &&
    ['left', 'right'].includes(e.side) && typeof e.legal === 'boolean'
}

// Retain every accepted command. The current projection has one row per
// resident even when the host rematerialises a far traveller in the near tier.
function validHistory(state) {
  const latest = new Map()
  if (!Array.isArray(state.history) || state.history.length !== state.revision) return false
  const ids = new Set()
  for (const [index, row] of state.history.entries()) {
    if (!object(row) || !object(row.receipt) || inputError(row.input)) return false
    const r = row.receipt
    const person = state.residents.find(p => p.resident === r.resident)
    if (!person || !id(r.commandId) || ids.has(r.commandId) || r.revision !== index + 1 ||
      r.planKey !== state.planKey || r.actor !== state.actor || r.payer !== state.payer || r.owner !== state.owner ||
      r.resident !== row.input.resident || r.home !== person.home || r.home !== row.input.home ||
      r.wardrobe !== person.wardrobe || r.occupation !== person.occupation || r.socialRole !== person.socialRole ||
      r.role !== person.role || !Array.isArray(r.memory) || !Array.from(r.memory).every(id) ||
      !integer(r.gameMs) || !tiers.includes(r.tier) || !['clear', 'storm'].includes(r.weather) ||
      !['travel', 'return', 'work', 'visit', 'recover', 'rest'].includes(r.activity) ||
      !['left', 'right'].includes(r.side) || !integer(r.elapsedMs) || !id(r.place) || !id(r.door) || !id(r.socket) ||
      r.destination !== row.input.destination || r.fallback !== row.input.fallback || r.purpose !== row.input.purpose ||
      JSON.stringify(r.route) !== JSON.stringify(row.input.route) || r.shift?.start !== row.input.shift.start ||
      r.shift?.end !== row.input.shift.end || (r.edge !== null && !row.input.route.includes(r.edge)) ||
      (latest.has(r.resident) && latest.get(r.resident).gameMs > r.gameMs)) return false
    ids.add(r.commandId)
    latest.set(r.resident, r)
  }
  return unique(state.routines, 'resident', r => JSON.stringify(r) === JSON.stringify(latest.get(r.resident))) &&
    latest.size === state.routines.length
}

function travelPosition(edges, elapsed, returning) {
  const path = returning ? [...edges].reverse() : edges
  for (const edge of path) {
    if (elapsed < edge.ms) {
      return { edge: edge.id, elapsedMs: elapsed, side: edge.side, from: returning ? edge.to : edge.from,
        to: returning ? edge.from : edge.to }
    }
    elapsed -= edge.ms
  }
  return null
}

export function chooseRoutine(state, input, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const error = inputError(input)
  if (error) return refuse(...error)
  if (!object(state) || state.schema !== 1 || !validWorld(state.planKey) ||
    ![state.actor, state.payer, state.owner].every(id) || !integer(state.revision)) return refuse('invalid_state', 'state')
  if (!unique(state.residents, 'resident', validPerson)) return refuse('invalid_residents', 'state.residents')
  if (!unique(state.places, 'id', validPlace)) return refuse('invalid_places', 'state.places')
  if (!unique(state.edges, 'id', validEdge)) return refuse('invalid_edges', 'state.edges')
  if (!object(state.budget) || !tiers.every(t => integer(state.budget[t]))) return refuse('invalid_budget', 'state.budget')
  if (!validHistory(state)) return refuse('invalid_history', 'state.history')
  if (!object(context) || context.authority !== 'host') return refuse('guest', 'context.authority')
  for (const key of ['actor', 'payer', 'owner']) {
    if (context[key] !== state[key]) return refuse('wrong_owner', 'context.' + key)
  }
  const { command, binding, clock, phase, tier, weather } = context
  if (!['inspect', 'commit'].includes(phase)) return refuse('invalid_phase', 'context.phase')
  if (!tiers.includes(tier)) return refuse('invalid_tier', 'context.tier')
  if (!['clear', 'storm'].includes(weather)) return refuse('invalid_weather', 'context.weather')
  if (!object(clock) || clock.planKey !== state.planKey) return refuse('wrong_world', 'context.clock.planKey')
  if (!integer(clock.gameMs)) return refuse('invalid_time', 'context.clock.gameMs')
  const person = state.residents.find(p => p.resident === input.resident)
  if (!person) return refuse('unknown_resident', 'input.resident')
  if (!object(binding) || binding.schema !== 1 || binding.planKey !== state.planKey ||
    binding.entity !== person.resident || binding.role !== person.role) return refuse('invalid_binding', 'context.binding')
  if (!object(command) || !id(command.id)) return refuse('invalid_command', 'context.command.id')
  const expected = { kind: 'chooseRoutine', actor: state.actor, payer: state.payer, world: state.planKey, target: input.resident }
  for (const key of Object.keys(expected)) {
    if (command[key] !== expected[key]) return refuse('command_mismatch', 'context.command.' + key)
  }
  if (!integer(command.revision)) return refuse('invalid_revision', 'context.command.revision')
  if (inputError(command.payload) || intent(command.payload) !== intent(input)) return refuse('payload_mismatch', 'context.command.payload')
  const old = state.history.find(row => row.receipt.commandId === command.id)
  if (old) {
    if (old.receipt.revision - 1 !== command.revision || intent(old.input) !== intent(input) ||
      old.receipt.tier !== tier || old.receipt.weather !== weather || old.receipt.gameMs !== clock.gameMs) {
      return refuse('id_conflict', 'context.command.id')
    }
    return { ok: true, next: state, events: [], reason: null, receipt: copy(old.receipt) }
  }
  if (command.revision !== state.revision || !integer(state.revision + 1)) return refuse('stale_revision', 'context.command.revision')
  const previous = state.routines.find(r => r.resident === person.resident)
  if (previous && previous.gameMs > clock.gameMs) return refuse('time_reversed', 'context.clock.gameMs')
  if (person.home !== input.home) return refuse('home_mismatch', 'input.home')
  if (input.purpose === 'work' && (person.dependent || person.occupation === 'none')) return refuse('incompatible_role', 'input.purpose')
  const findPlace = key => state.places.find(p => p.id === key)
  const home = findPlace(input.home)
  const requested = findPlace(input.destination)
  const fallback = findPlace(input.fallback)
  if (!home || home.kind !== 'home') return refuse('invalid_home', 'input.home')
  if (!fallback || fallback.kind !== 'public') return refuse('invalid_fallback', 'input.fallback')
  if (requested && (input.purpose === 'work' ? requested.kind !== 'work' || requested.occupation !== person.occupation :
    !['social', 'public'].includes(requested.kind))) return refuse('incompatible_role', 'input.destination')
  const edges = []
  let node = home.node
  let duration = 0
  for (const [index, key] of input.route.entries()) {
    const edge = state.edges.find(e => e.id === key)
    if (!edge || edge.from !== node || !edge.legal) return refuse('invalid_edge', `input.route[${index}]`)
    node = edge.to
    duration += edge.ms
    edges.push(edge)
  }
  if (requested && requested.node !== node) return refuse('unreachable', 'input.destination')
  if (fallback.node !== node) return refuse('unreachable', 'input.fallback')
  const { start, end } = input.shift
  if (duration > start || end + duration > day) return refuse('travel_outside_day', 'input.shift')
  const others = state.routines.filter(r => r.resident !== person.resident)
  if (others.filter(r => r.tier === tier).length >= state.budget[tier]) return refuse('tier_full', 'context.tier')
  const available = p => p && p.legal && p.open && p.usable &&
    !others.some(r => r.door === p.door || r.socket === p.socket)
  const local = clock.gameMs % day
  const outbound = local >= start - duration && local < start
  const returning = local >= end && local < end + duration
  const resting = local < start - duration || local >= end + duration
  const away = !resting && !returning
  const redirected = away && (weather === 'storm' || !available(requested))
  const place = away ? (redirected ? fallback : requested) : home
  if (!available(place)) return refuse('unavailable', away ? 'input.fallback' : 'input.home')
  const movement = outbound || returning ? travelPosition(edges, returning ? local - end : local - (start - duration), returning) : null
  const activity = resting ? 'rest' : returning ? 'return' : outbound ? 'travel' : redirected ? 'recover' : input.purpose
  const receipt = {
    commandId: command.id, revision: state.revision + 1, planKey: state.planKey,
    actor: state.actor, payer: state.payer, owner: state.owner, gameMs: clock.gameMs, tier, weather,
    resident: person.resident, role: person.role, home: person.home, occupation: person.occupation,
    wardrobe: person.wardrobe, socialRole: person.socialRole, memory: [...person.memory],
    shift: { start, end }, purpose: input.purpose, destination: input.destination, fallback: input.fallback,
    route: [...input.route], activity, redirected, place: place.id, door: place.door, socket: place.socket,
    edge: movement?.edge ?? null, elapsedMs: movement?.elapsedMs ?? 0, side: movement?.side ?? place.side,
    from: movement?.from ?? place.node, to: movement?.to ?? place.node
  }
  if (phase === 'inspect') return { ok: true, next: state, events: [], reason: null, receipt }
  const next = { ...state, revision: receipt.revision, routines: [...others, copy(receipt)],
    history: [...state.history, { input: copy(input), receipt: copy(receipt) }] }
  const event = { id: JSON.stringify([state.planKey, 'routine', command.id]), cause: command.id,
    owner: state.owner, kind: 'routine', subjects: [person.resident, place.id], gameMs: clock.gameMs,
    version: 1, detail: { activity, tier, redirected, revision: receipt.revision } }
  return { ok: true, next, events: [event], reason: null, receipt }
}
