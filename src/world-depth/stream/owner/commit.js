import {eligibleSetResidency} from './eligible.js'

const u32 = value => Number.isInteger(value) && value >= 0 && value <= 4294967295
const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) &&
  a.length === b.length && a.every((value, index) => value === b[index])
const ids = values => Array.isArray(values) && values.every((value, index) =>
  typeof value === 'string' && value.length > 0 && values.indexOf(value) === index)
const receiptFields = ['id', 'revision', 'epoch', 'status', 'resources', 'cacheBytes', 'control']
const sameReceipt = (a, b) => a && b && receiptFields.every(name => a[name] === b[name])

// The contract checks geometry, generations and ownership. Also reconcile the
// saved visit with the measured deltas in the same accepted command history.
// An old receipt must never be returned for a different command in that save.
function savedVisit(state) {
  const stream = state.stream
  if (!stream) return null
  const commands = Object.create(null)
  let entering = true
  let number = 0
  let skippedInteractive = 0
  let mainThreadStalls = 0
  let last
  for (const entry of stream.journal) {
    const {receipt} = entry
    if (Object.hasOwn(commands, receipt.id)) return 'state.stream.journal'
    commands[receipt.id] = true
    // eligibleSetResidency has already parsed and checked each 18-field row.
    const row = JSON.parse(entry.payload)
    if (typeof row[0] !== 'string' || !row[0].length || !ids(row[7]) ||
        !ids(row[10]) || !ids(row[11]) || !u32(row[12]) || !u32(row[13])) {
      return 'state.stream.journal'
    }
    const near = row[7].length + row[10].length + row[11].length > 0
    if ((row[3] === 'release') === near || (near && row[6] !== 0)) return 'state.stream.journal'
    if (entering) {
      number++
      skippedInteractive = 0
      mainThreadStalls = 0
    }
    skippedInteractive += row[12]
    mainThreadStalls += row[13]
    if (!u32(number) || !u32(skippedInteractive) || !u32(mainThreadStalls)) return 'state.stream.visit'
    entering = row[3] === 'release'
    last = row
  }
  if (!sameList(last[7], stream.consumers)) return 'state.stream.consumers'
  if (!sameList(last[10], stream.interactions)) return 'state.stream.interactions'
  if (!sameList(last[11], stream.approaches)) return 'state.stream.approaches'
  const visit = stream.visit
  if (visit.number !== number || visit.skippedInteractive !== skippedInteractive ||
      visit.mainThreadStalls !== mainThreadStalls || visit.cacheBytes !== stream.cacheBytes ||
      visit.retainedObjects !== stream.resources) return 'state.stream.visit'
  const latest = stream.journal.at(-1).receipt
  // A host can advance other state between sector commands. Only compare a
  // host receipt belonging to this stream revision. Older saves may omit it.
  if (latest.revision === state.revision && Object.hasOwn(state, 'lastReceipt') &&
      !sameReceipt(state.lastReceipt, latest)) return 'state.lastReceipt'
  return null
}

// Clone plain save data without a JSON round trip. This also detaches nested
// host-owned data carried through by the contract without changing its shape.
function snapshot(value) {
  if (Array.isArray(value)) return value.map(snapshot)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(Object.entries(value).map(([name, child]) => [name, snapshot(child)]))
}

function complete(state, proposal, context) {
  const {next, receipt, events} = proposal
  const stream = next.stream
  const previous = state.stream
  const entry = stream.journal.at(-1)
  if (next.planKey !== state.planKey || next.revision !== state.revision + 1 ||
      !u32(next.revision) || receipt.revision !== next.revision || receipt.id !== context.id ||
      !sameReceipt(next.lastReceipt, receipt) || !sameReceipt(entry.receipt, receipt) ||
      stream.journal.length !== (previous?.journal.length ?? 0) + 1) return 'state.stream.journal'
  const old = previous?.active
  const active = stream.active
  const expected = []
  if (context.phase === 'ready') {
    if (!active || active.handle !== context.handle || active.collision !== context.handle || !active.view) {
      return 'state.stream.active'
    }
    expected.push(['bind', active])
    if (old) expected.push(['dispose', old])
  } else if (context.phase === 'release') {
    if (active !== null || stream.near) return 'state.stream.active'
    if (old) expected.push(['dispose', old])
  } else {
    if (active?.handle !== old?.handle || active?.collision !== old?.collision) return 'state.stream.active'
    if (context.phase === 'lost') expected.push(['invalidateView', old])
  }
  if (events.length !== expected.length) return 'state.stream.active'
  for (let index = 0; index < expected.length; index++) {
    const [type, bundle] = expected[index]
    const event = events[index]
    if (!bundle || event.type !== type || event.handle !== bundle.handle || event.epoch !== bundle.epoch ||
        !sameList(event.sector, stream.sector) ||
        event.key !== JSON.stringify([state.planKey, stream.sector, context.id, type, bundle.handle])) {
      return 'state.stream.active'
    }
  }
  const resources = active ? 1 : 0
  const bytes = active?.bytes ?? 0
  const control = Boolean(active?.view && stream.frame && stream.ground)
  if (stream.resources !== resources || stream.cacheBytes !== bytes || stream.control !== control ||
      receipt.status !== stream.status || receipt.epoch !== stream.epoch || receipt.resources !== resources ||
      receipt.cacheBytes !== bytes || receipt.control !== control) return 'state.stream.resources'
  const entering = !previous || previous.status === 'released'
  const totals = entering ? null : previous.visit
  const visit = stream.visit
  if (visit.number !== (previous?.visit.number ?? 0) + (entering ? 1 : 0) ||
      visit.skippedInteractive !== (totals?.skippedInteractive ?? 0) + (context.skippedInteractive ?? 0) ||
      visit.mainThreadStalls !== (totals?.mainThreadStalls ?? 0) + (context.mainThreadStalls ?? 0) ||
      visit.retainedObjects !== resources || visit.cacheBytes !== bytes) return 'state.stream.visit'
  return null
}

// Publication is a single host replacement of the returned envelope. No GPU
// work, mutation of accepted state, or early exposure of a staged effect.
export function commitSetResidency(state, input, context) {
  const proposal = eligibleSetResidency(state, input, context)
  if (!proposal.ok) return proposal
  const changed = proposal.next !== state
  const field = savedVisit(state) || (changed ? complete(state, proposal, context) : null)
  if (field) {
    const receipt = {field}
    if (changed && context.phase === 'ready') receipt.discard = [context.handle]
    return {ok:false, next:state, events:[], reason:'invalid_state', receipt}
  }
  // Reads and exact retries retain the accepted save and its latest receipt.
  // A historical retry returns its own receipt without republishing effects.
  if (!changed) return proposal
  return snapshot(proposal)
}
