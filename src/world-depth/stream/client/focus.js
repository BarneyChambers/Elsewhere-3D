import {secondarySetResidency} from './secondary.js'

// The host saves focusResidency beside the outbox. Both are client records.
// Dispatch the accepted snapshot without either record to the owner. A list
// refresh uses inspect and never dispatches a new residency command.
const own = (object, key) => Object.hasOwn(object, key)
const plain = Object.getPrototypeOf({})
const list = Object.getPrototypeOf([])
const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && (Object.getPrototypeOf(value) === plain || Object.getPrototypeOf(value) === null)
const id = value => typeof value === 'string' && value.length > 0
const copy = value => JSON.parse(JSON.stringify(value))
const savedFields = ['planKey', 'parent', 'selected', 'removed', 'commands']
const commandFields = ['id', 'target', 'detached']

function field(object, key) {
  const entry = Object.getOwnPropertyDescriptor(object, key)
  return entry?.enumerable && own(entry, 'value') ? entry.value : undefined
}

// Check the actual persisted keys so changing the save shape cannot silently
// invalidate an otherwise valid queue on its first retry or after a reload.
function exactRecord(value, fields) {
  return record(value) && Reflect.ownKeys(value).length === fields.length &&
    fields.every(key => field(value, key) !== undefined)
}

// Only identities enter the save. Labels, coordinates, sort order and other
// display metadata are deliberately never read from the feature records.
function readList(view, fail) {
  if (!record(view)) return fail('invalid_focus', 'context.focus')
  for (const key of Reflect.ownKeys(view)) {
    if (!['parent', 'items', 'target'].includes(key)) return fail('unknown_field', 'context.focus')
  }
  const parent = field(view, 'parent')
  const target = field(view, 'target')
  const items = field(view, 'items')
  if (!id(parent)) return fail('invalid_id', 'context.focus.parent')
  if (own(view, 'target') && !id(target)) return fail('invalid_id', 'context.focus.target')
  if (!Array.isArray(items) || Object.getPrototypeOf(items) !== list ||
      Reflect.ownKeys(items).length !== items.length + 1) return fail('invalid_focus', 'context.focus.items')
  const ids = []
  for (let index = 0; index < items.length; index++) {
    const item = field(items, index)
    const path = 'context.focus.items[' + index + '].id'
    const key = record(item) ? field(item, 'id') : undefined
    if (!id(key)) return fail('invalid_id', path)
    if (key === parent || ids.includes(key)) return fail('duplicate_focus', path)
    ids.push(key)
  }
  return {parent, target, ids}
}

// Avoid spreading an untrusted record before the primary adapter has checked
// its descriptors. In particular keep the reply opaque to the focus layer.
function without(object, name) {
  const descriptors = Object.getOwnPropertyDescriptors(object)
  delete descriptors[name]
  return Object.defineProperties({}, descriptors)
}

function validCommand(row) {
  return exactRecord(row, commandFields) && id(field(row, 'id')) &&
    id(field(row, 'target')) && typeof field(row, 'detached') === 'boolean'
}

function validFocus(saved, state) {
  if (!exactRecord(saved, savedFields) || !id(field(saved, 'planKey')) ||
      field(saved, 'planKey') !== field(state, 'planKey') ||
      !id(field(saved, 'parent')) || !id(field(saved, 'selected'))) return false
  const removed = field(saved, 'removed')
  if (removed !== null && (!id(removed) || removed === saved.parent || saved.selected !== saved.parent)) return false
  const commands = field(saved, 'commands')
  if (!Array.isArray(commands) || Object.getPrototypeOf(commands) !== list ||
      Reflect.ownKeys(commands).length !== commands.length + 1) return false
  const stream = field(state, 'stream')
  const journal = record(stream) ? field(stream, 'journal') : undefined
  const pending = field(state, 'pendingResidency')
  const context = record(pending) ? field(pending, 'context') : undefined
  const pendingId = record(context) ? field(context, 'id') : undefined
  const ids = []
  let previous = -1
  for (let i = 0; i < commands.length; i++) {
    const row = field(commands, i)
    if (!validCommand(row) || ids.includes(row.id)) return false
    ids.push(row.id)
    if (row.id === pendingId) {
      if (i !== commands.length - 1 || (!row.detached && row.target !== saved.selected)) return false
      if (row.detached && (saved.removed !== row.target || saved.selected !== saved.parent)) return false
      continue
    }
    if (!Array.isArray(journal)) return false
    let found = false
    for (let j = previous + 1; j < journal.length; j++) {
      const entry = field(journal, j)
      const receipt = record(entry) ? field(entry, 'receipt') : undefined
      if (record(receipt) && field(receipt, 'id') === row.id) {
        previous = j
        found = true
        break
      }
    }
    if (!found) return false
  }
  return !own(state, 'pendingResidency') || ids.includes(pendingId)
}

function display(saved, ids, pending) {
  const command = saved.commands.find(row => row.id === pending?.context.id)
  return {
    parent: saved.parent,
    selected: saved.selected,
    index: ids.indexOf(saved.selected),
    removed: saved.removed,
    explanation: saved.removed === null ? null : 'The selected entry is no longer available. Showing its parent.',
    pending: command && !command.detached && command.target === saved.selected ? command.id : null
  }
}

// The list is a complete, host-owned snapshot for one parent in this world.
// target is the original durable selection for a command, even on a retry.
// An inspect may omit it. Removing a row detaches its pending UI action for
// good. The sector outbox still needs its own acknowledgement and cleanup.
// No replacement row or parent receives that action on acknowledgement.
export function focusSetResidency(state, input, context) {
  const fail = (reason, path) => ({ok: false, next: state, events: [], reason,
    receipt: {field: path}, secondary: null, focus: null})
  if (!record(state)) return fail('invalid_state', 'state')
  if (!record(context)) return fail('invalid_context', 'context')
  const hasSaved = own(state, 'focusResidency')
  const saved = field(state, 'focusResidency')
  if (hasSaved && !validFocus(saved, state)) return fail('invalid_state', 'state.focusResidency')
  if (!own(context, 'focus')) {
    if (hasSaved) return fail('missing_field', 'context.focus')
    return {...secondarySetResidency(state, input, context), focus: null}
  }
  const view = readList(field(context, 'focus'), fail)
  if (view.ok === false) return view
  const {parent, target, ids} = view
  if (hasSaved && saved.parent !== parent) return fail('parent_conflict', 'context.focus.parent')
  const inspect = field(context, 'phase') === 'inspect'
  const commandId = field(context, 'id')
  const prior = hasSaved ? saved.commands.find(row => row.id === commandId) : undefined
  if (!inspect && !id(target)) return fail('missing_field', 'context.focus.target')
  if (!inspect && prior && prior.target !== target) return fail('command_conflict', 'context.focus.target')
  const accepted = hasSaved ? without(state, 'focusResidency') : state
  const request = without(context, 'focus')
  const result = secondarySetResidency(accepted, input, request)
  if (!result.ok) return {...result, next: state, focus: null}

  // Primary validation established a plain data tree, including the journal.
  // A historical retry cannot publish a different list or revive a selection.
  const committed = !inspect && state.stream?.journal.some(row => row.receipt.id === commandId)
  if (committed) {
    if (!prior) return fail('command_conflict', 'context.focus.target')
    return {...result, next: copy(state), focus: display(saved, ids, state.pendingResidency)}
  }
  if (!hasSaved && own(state, 'pendingResidency')) return fail('unbound_command', 'state.pendingResidency')
  const selection = hasSaved ? copy(saved) : {
    planKey: state.planKey, parent, selected: target ?? parent, removed: null, commands: []
  }
  if (!hasSaved && selection.selected !== parent && !ids.includes(selection.selected)) {
    return fail('missing_selection', 'context.focus.target')
  }
  if (selection.selected !== parent && !ids.includes(selection.selected)) {
    selection.removed = selection.selected
    selection.selected = parent
    const outstanding = selection.commands.find(row => row.id === state.pendingResidency?.context.id)
    if (outstanding) outstanding.detached = true
  }
  if (inspect && target !== undefined && target !== selection.selected) {
    return fail('selection_conflict', 'context.focus.target')
  }
  if (!inspect && !prior) {
    if (target !== selection.selected) return fail('selection_conflict', 'context.focus.target')
    selection.commands.push({id: commandId, target, detached: false})
  }
  const next = {...result.next, focusResidency: selection}
  return {...result, next, focus: display(selection, ids, next.pendingResidency)}
}
