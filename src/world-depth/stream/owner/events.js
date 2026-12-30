import {orderSetResidency} from './order.js'

// The host publishes a fact together with its proposed save. The fact key
// identifies the command at its target revision. Individual bundle effects
// keep the owner's keys and execution order, including bind before dispose.
// A consumer can therefore acknowledge a replacement as one transition.
function residencyFact(result, phase) {
  const {next, receipt, events} = result
  const {stream} = next
  const sector = stream.sector.slice()
  const key = JSON.stringify([next.planKey, sector, receipt.id, 'residency', receipt.revision])
  return {
    type: 'residency',
    key,
    command: receipt.id,
    cause: phase,
    targetRevision: receipt.revision,
    sector,
    epoch: receipt.epoch,
    status: receipt.status,
    near: stream.near,
    collision: stream.active?.collision ?? null,
    control: receipt.control,
    visit: {...stream.visit},
    effects: events.map(effect => ({...effect, sector: effect.sector.slice()}))
  }
}

// Ordering owns candidate signatures and the contract owns the journal.
// A new journal entry is the commit boundary even for changes with no GPU
// work, such as an observer leaving or a frame becoming safe for control.
// Never turn a rejected sender-owned handle into an outgoing disposal.
export function eventsSetResidency(state, input, context, candidates) {
  const result = orderSetResidency(state, input, context, candidates)
  if (!result.ok || result.next === state) return result
  const fact = residencyFact(result, context.phase)
  return {...result, events: [fact]}
}
