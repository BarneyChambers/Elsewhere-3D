import {secondaryApplyCommand} from './secondary.js'

const base = Object.getPrototypeOf({})
const arrayBase = Object.getPrototypeOf([])
const id = value => typeof value === 'string' && value.length > 0

function field(value,key) {
  if (value === null || typeof value !== 'object') return undefined
  const descriptor = Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable && Object.hasOwn(descriptor,'value') ? descriptor.value : undefined
}

function validItems(items,parent) {
  if (!Array.isArray(items) || Object.getPrototypeOf(items) !== arrayBase ||
      Reflect.ownKeys(items).length !== items.length + 1) return false
  const seen = Object.create(null)
  for (let index = 0; index < items.length; index++) {
    const item = field(items,index)
    if (!id(item) || item === parent || Object.hasOwn(seen,item)) return false
    seen[item] = true
  }
  return true
}

function viewError(view) {
  if (!view || typeof view !== 'object' || Object.getPrototypeOf(view) !== base ||
      Reflect.ownKeys(view).length !== 4) return 'view'
  for (const key of ['world','selected','parent']) {
    if (!id(field(view,key))) return 'view.' + key
  }
  return validItems(field(view,'items'),view.parent) ? null : 'view.items'
}

// The caller supplies the complete current list of durable IDs, independent
// of labels, positions and sort order. The parent is an explicit navigation
// entry outside that list. Keep focus and pending outside the host save.
// Pass the last returned focus.id as selected until the user changes it.
export function focusApplyCommand(state,action,context,view) {
  const pending = field(context,'pending') ?? null
  const pendingInput = field(pending,'input')
  const pendingTarget = field(pendingInput,'target')
  const problem = viewError(view)
  const sameWorld = !problem && view.world === field(state,'world')
  const index = sameWorld ? view.items.indexOf(view.selected) : -1
  const parent = sameWorld && index === -1
  const missing = parent && view.selected !== view.parent

  function attach(result) {
    const active = sameWorld && !parent && field(field(result.pending,'input'),'target') === view.selected
    const focus = sameWorld ? {
      id:parent ? view.parent : view.selected,
      index,
      explanation:missing ? 'selection_removed' : null,
      pendingId:active ? result.display.pendingId : null
    } : null
    return {...result,focus}
  }

  function refuse(reason,path,reset = false,recovery = 'correct_request') {
    // A local refusal must never retain a request from a replaced seat.
    // Wait checks the saved body, session and authority without dispatching
    // or consuming a response. A checkpoint is only used on real responses.
    if (pending !== null) {
      const checked = secondaryApplyCommand(state,{type:'wait'},context)
      if (!checked.ok && (checked.ui === 'reset' || !reset)) return attach(checked)
    }
    const receipt = {field:path,recovery}
    const ui = reset ? 'reset' : 'keep'
    const requestId = field(pendingInput,'id')
    const display = {
      worldRevision:field(state,'worldRevision') ?? null,
      target:field(state,'target') ?? null,
      otherTargets:field(state,'otherTargets') ?? null,
      pendingId:!reset && id(requestId) ? requestId : null,
      ui,reason,receipt
    }
    return attach({ok:false,next:state,events:[],reason,receipt,ui,
      pending:reset ? null : pending,send:null,display})
  }

  if (problem) return refuse('invalid_view',problem)
  if (!sameWorld) return refuse('world_conflict','view.world',true,'reload_matching_world')

  const type = field(action,'type')
  // An acknowledgement already in flight can still carry an authenticated
  // checkpoint. Let the receiver settle it without moving the new selection.
  // An old request can never be resent on behalf of another row.
  const detached = pending !== null && (parent || pendingTarget !== view.selected)
  if (detached && type !== 'response')
    return refuse(missing ? 'selection_removed' : 'selection_changed','view.selected',true,'refresh_selection')
  if (type === 'interact' || type === 'refresh' || type === 'import') {
    const imported = type === 'import'
    const target = field(imported ? field(action,'input') : action,'target')
    if (parent) return refuse(missing ? 'selection_removed' : 'parent_selected','view.selected',true,'refresh_selection')
    if (id(target) && target !== view.selected)
      return refuse('selection_conflict',imported ? 'input.target' : 'action.target')
  }
  const result = secondaryApplyCommand(state,action,context)
  if (detached && result.pending !== null) {
    return attach({...result,ui:'reset',pending:null,send:null,
      display:{...result.display,ui:'reset',pendingId:null}})
  }
  return attach(result)
}
