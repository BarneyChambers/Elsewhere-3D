import {schemaDescribeAction} from './schema.js'

// Legacy contract rows are local to the enclosing plan. A scoped batch uses
// an explicit host reference list. Each reference authorises one action,
// actor, role and mode in one version of one world. Removed roles disappear
// from that list. Neither distance nor priority grants permission.
const owns = (record, key) => Object.hasOwn(record, key)
const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)
const version = value => Number.isSafeInteger(value) && value >= 0

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parent = Object.getPrototypeOf(value)
  if (parent !== null && Object.getPrototypeOf(parent) !== null) return false
  return Reflect.ownKeys(value).every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return typeof key === 'string' && field.enumerable && owns(field, 'value')
  })
}

function rows(value, valid) {
  if (!Array.isArray(value) || Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let index = 0; index < value.length; index++) {
    const field = Object.getOwnPropertyDescriptor(value, index)
    if (!field?.enumerable || !owns(field, 'value') || !valid(field.value)) return false
  }
  return true
}

function candidate(row) {
  return record(row) && id(row.actor) && id(row.role) && typeof row.eligible === 'boolean' &&
    Number.isSafeInteger(row.priority) && Number.isFinite(row.distance2) && row.distance2 >= 0
}

function reference(row) {
  return record(row) && id(row.planKey) && id(row.key) && id(row.actor) && id(row.role) &&
    version(row.version) && ['hold', 'tap', 'toggle', 'assisted'].includes(row.mode) &&
    typeof row.permission === 'boolean' && typeof row.active === 'boolean'
}

function allowed(row, context) {
  return row.eligible && (!owns(row, 'planKey') || row.planKey === context.planKey) &&
    (!owns(row, 'permission') || row.permission === true) &&
    (!owns(row, 'mode') || row.mode === context.mode) &&
    (!owns(row, 'active') || row.active === true) &&
    (!owns(row, 'version') || (version(row.version) && row.version === context.activeVersion))
}

function eligibleRows(context, key) {
  const {candidates, references, activeVersion, planKey, mode} = context
  if (!rows(candidates, candidate)) return null
  const scoped = owns(context, 'references') || owns(context, 'activeVersion')
  if (!scoped) {
    // Preserve the contract's duplicate-role check for existing local lists.
    // A foreign role must never shadow a local role with the same ID.
    return candidates.filter(row => !owns(row, 'planKey') || row.planKey === planKey)
      .map(row => ({...row, eligible: allowed(row, context)}))
  }
  if (!version(activeVersion) || !rows(references, reference)) return null
  const permissions = Object.create(null)
  for (const ref of references) {
    if (ref.planKey !== planKey || ref.version !== activeVersion || ref.mode !== mode || ref.key !== key) continue
    // Ambiguous authority for a role fails closed, independently of order.
    if (owns(permissions, ref.role)) return null
    permissions[ref.role] = ref
  }
  return candidates.filter(row => {
    if (!allowed(row, context) || row.planKey !== planKey || row.version !== activeVersion) return false
    const ref = permissions[row.role]
    return !!ref && ref.active && ref.permission && ref.actor === row.actor
  })
}

function actionRequest(input, context) {
  // Never read an accessor to manufacture an action key. The schema owns
  // malformed input receipts and the contract owns malformed context receipts.
  if (!record(context) || !record(input) || !owns(input, 'key') || !id(input.key) ||
      context.phase === 'exit' || !owns(context, 'candidates')) {
    return context
  }
  const candidates = eligibleRows(context, input.key)
  // A malformed collection takes the normal invalid_focus path. The contract
  // alone ranks the surviving roles, describes cues and records accepted edges.
  return {...context, candidates}
}

// Prompt readers and replay checks need the same scoped candidates as
// the owner. Leave legacy unscoped requests on their original paths.
export function scopedActionRequest(input, context) {
  if (!context || (!owns(context, 'references') && !owns(context, 'activeVersion'))) return context
  return actionRequest(input, context)
}

export function eligibleDescribeAction(state, input, context) {
  return schemaDescribeAction(state, input, actionRequest(input, context))
}
