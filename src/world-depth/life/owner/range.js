import { overlapChooseRoutine } from './overlap.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0

// The primary request is always included. Each additional partition is an
// array of { input, context } host commands, possibly overlapping another
// partition. A resident owns one live routine across both detail tiers.
// Revisions are global to the saved LIFE graph, including its reservations.
// Never split the graph, infer a new command revision or publish a prefix.
export function rangeChooseRoutine(state, input, context) {
  if (!record(context) || !Object.hasOwn(context, 'partitions')) {
    return overlapChooseRoutine(state, input, context)
  }
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const { partitions, ...primary } = context
  if (!Array.isArray(partitions)) return refuse('invalid_partitions', 'context.partitions')
  // Inspection and pending checkpoints belong to individual commands. A
  // batch contains only requests for publication, including resumed ones.
  if (primary.phase !== 'commit') return refuse('invalid_phase', 'context.phase')
  const requests = []
  function add(row, path, principal) {
    if (!record(row) || !Object.hasOwn(row, 'input') || !record(row.context)) {
      return refuse('invalid_request', path)
    }
    const scope = principal ? 'context' : path + '.context'
    const c = row.context
    if (Object.hasOwn(c, 'partitions')) return refuse('invalid_partitions', scope + '.partitions')
    if (c.phase !== 'commit') return refuse('invalid_phase', scope + '.phase')
    const command = c.command
    if (!record(command) || typeof command.id !== 'string' || !command.id.length) {
      return refuse('invalid_command', 'context.command.id')
    }
    if (!Number.isSafeInteger(command.revision) || command.revision < 0) {
      return refuse('invalid_revision', 'context.command.revision')
    }
    requests.push({ row, principal, revision: command.revision, id: command.id })
    return null
  }
  const error = add({ input, context: primary }, 'input', true)
  if (error) return error
  for (let i = 0; i < partitions.length; i++) {
    const group = partitions[i]
    const path = 'context.partitions[' + i + ']'
    if (!Array.isArray(group)) return refuse('invalid_partition', path)
    for (let j = 0; j < group.length; j++) {
      const invalid = add(group[j], path + '[' + j + ']', false)
      if (invalid) return invalid
    }
  }

  // A duplicate must pass the owner's historical replay checks. Dropping it
  // by ID alone would hide a changed payload, authority, time or tier.
  requests.sort((a, b) => compare(a.revision, b.revision) || compare(a.id, b.id))
  let working = state
  let primaryResult
  const events = []
  const residents = []
  for (const request of requests) {
    const { row } = request
    const result = overlapChooseRoutine(working, row.input, row.context)
    if (!result.ok) return refuse(result.reason, result.receipt.field)
    if (request.principal) primaryResult = result
    working = result.next
    for (const event of result.events) events.push(event)
    residents.push(result.receipt.resident)
  }

  // Use the latest saved row even when a partition replays an older receipt.
  // The primary receipt itself stays historical, as required by chooseRoutine.
  residents.sort(compare)
  const current = [...working.routines].sort((a, b) => compare(a.resident, b.resident))
  const owners = []
  let index = 0
  for (const routine of current) {
    if (routine.resident !== residents[index]) continue
    const { resident, revision, commandId } = routine
    owners.push({ resident, revision, commandId })
    while (residents[index] === resident) index++
  }
  if (index !== residents.length) return refuse('invalid_history', 'state.history')
  return {
    ...primaryResult,
    next: working,
    events,
    range: { version: 1, revision: working.revision, owners }
  }
}
