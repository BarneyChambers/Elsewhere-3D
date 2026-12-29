import { evaluateChooseRoutine } from './evaluate.js'

// A single command keeps the LIFE interface. For a host decision, input is
// an array of { priority, command } alternatives sharing one host context.
// Each command already binds its own ID and seven-field payload. Never edit
// a host command to make a candidate pass validation.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function data(row, name) {
  const field = Object.getOwnPropertyDescriptor(row, name)
  return field && Object.hasOwn(field, 'value') ? field.value : undefined
}

function compare(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  if (a.id === b.id) return 0
  return a.id < b.id ? -1 : 1
}

export function orderChooseRoutine(state, input, context) {
  if (!Array.isArray(input)) return evaluateChooseRoutine(state, input, context, 'order')
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(context)) return refuse('guest', 'context.authority')
  if (Object.hasOwn(context, 'command')) return refuse('ambiguous_command', 'context.command')
  if (!input.length) return refuse('no_candidates', 'input')
  const fields = []
  for (const name of Object.keys(context)) {
    const field = Object.getOwnPropertyDescriptor(context, name)
    if (!Object.hasOwn(field, 'value')) return refuse('invalid_context', 'context')
    fields.push([name, field.value])
  }
  const host = Object.fromEntries(fields)
  const rows = []
  for (let i = 0; i < input.length; i++) {
    const row = data(input, String(i))
    if (!record(row) || Object.keys(row).length !== 2) return refuse('invalid_candidate', 'input')
    const priority = data(row, 'priority')
    const command = data(row, 'command')
    if (!Number.isSafeInteger(priority) || !record(command)) return refuse('invalid_candidate', 'input')
    const id = data(command, 'id')
    if (typeof id !== 'string' || !id || id.trim() !== id || /[\r\n]/.test(id)) {
      return refuse('invalid_candidate', 'input')
    }
    rows.push({ priority, id, command })
  }
  // Check the entire decision before resolving anything. Equal IDs cannot
  // identify two alternatives, even when their declared priorities differ.
  rows.sort(compare)
  const ids = []
  const target = data(rows[0].command, 'target')
  const revision = data(rows[0].command, 'revision')
  for (const row of rows) {
    ids.push(row.id)
    if (data(row.command, 'target') !== target) return refuse('mixed_target', 'context.command.target')
    if (data(row.command, 'revision') !== revision) return refuse('mixed_revision', 'context.command.revision')
  }
  ids.sort()
  for (let i = 1; i < ids.length; i++) {
    if (ids[i] === ids[i - 1]) return refuse('duplicate_candidate', 'context.command.id')
  }
  // Each evaluation starts from the same snapshot. The first eligible row
  // wins. If none qualify, retain the highest-ranked refusal verbatim.
  // A replay is eligible even if the original site has since closed.
  let rejection
  for (const { command } of rows) {
    const result = evaluateChooseRoutine(state, data(command, 'payload'), { ...host, command }, 'order')
    if (result.ok) return result
    if (!rejection) rejection = result
  }
  return rejection
}
